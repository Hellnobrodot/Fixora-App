-- Hearts are repeatable reactions; only the first per non-host account grows reach.
create table private.live_likes (
 room uuid references private.broadcasts on delete cascade,
 member uuid references auth.users on delete cascade,
 primary key(room,member)
);
create table private.live_deliveries (
 room uuid references private.broadcasts on delete cascade,
 recipient uuid references auth.users on delete cascade,
 host uuid not null references auth.users on delete cascade,
 sent_at timestamptz not null default now(),
 primary key(room,recipient)
);
create index live_delivery_limit on private.live_deliveries(recipient,sent_at desc);
revoke all on private.live_likes,private.live_deliveries from public,anon,authenticated;

-- Keep the existing push dispatcher for all other activity. Live is inbox only.
drop trigger fixora_push on public.notifications;
create trigger fixora_push after insert on public.notifications for each row
 when (new.entity_type is distinct from 'live') execute function private.fixora_dispatch();

-- Resolve a viewer link without granting an owner a start ticket via a URL.
create function public.fixora_watch_live(broadcast_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from private.broadcasts b where b.id=broadcast_id and b.owner<>auth.uid()
   and b.started is not null and b.ended is null and b.heartbeat>now()-interval '40 seconds'
   and private.audience_allowed(b.owner,auth.uid())) then
   raise exception 'This live video is unavailable';
 end if;
 return public.fixora_live_ticket(broadcast_id);
end $$;
revoke all on function public.fixora_watch_live(uuid) from public,anon,authenticated;
grant execute on function public.fixora_watch_live(uuid) to authenticated;

create function private.live_boost() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 broadcaster uuid; likes int; batch int; viewer uuid; host_name text;
begin
 select b.owner into broadcaster from private.broadcasts b
 where b.id=new.room and b.owner<>new.sender and b.ended is null and b.started is not null
 and b.heartbeat>now()-interval '40 seconds' for update;
 if not found or new.sender is distinct from auth.uid()
   or not private.audience_allowed(broadcaster,new.sender)
   or not exists(select from private.live_pass l where l.member=new.sender and l.room=new.room
      and l.connection_id is not null and l.active and l.expires>now() and l.last_seen>now()-interval '35 seconds')
 then return new; end if;

 insert into private.live_likes values(new.room,new.sender) on conflict do nothing;
 if not found then return new; end if;
 select count(*) into likes from private.live_likes where room=new.room;
 -- Finite audience expansion, never a notification per tap.
 batch:=case likes when 1 then 5 when 3 then 10 when 10 then 20 when 25 then 30 when 50 then 35 else 0 end;
 if batch=0 then return new; end if;
 select left(coalesce(nullif(trim(full_name),''),username,'Someone you follow'),60)
 into host_name from public.profiles where id=broadcaster;

 for viewer in
   select f.follower_id from public.follows f
   left join public.user_settings s on s.user_id=f.follower_id
   where f.following_id=broadcaster and f.follower_id<>broadcaster
     and coalesce(s.community_notifications,true)
     and private.audience_allowed(broadcaster,f.follower_id)
     and not exists(select from private.live_pass l where l.room=new.room and l.member=f.follower_id and l.last_seen is not null)
     and not exists(select from private.live_likes k where k.room=new.room and k.member=f.follower_id)
     and not exists(select from private.live_deliveries d where d.room=new.room and d.recipient=f.follower_id)
   order by md5(f.follower_id::text||new.room::text) limit batch
 loop
   -- Cross-room throttling survives inbox deletion. Skip contested recipients.
   if not pg_try_advisory_xact_lock(hashtextextended(viewer::text,8437)) then continue; end if;
   if exists(select from private.live_deliveries d where d.recipient=viewer and
       ((d.host=broadcaster and d.sent_at>now()-interval '24 hours') or d.sent_at>now()-interval '1 hour'))
     or (select count(*) from private.live_deliveries d where d.recipient=viewer and d.sent_at>now()-interval '24 hours')>=3
   then continue; end if;
   insert into private.live_deliveries(room,recipient,host) values(new.room,viewer,broadcaster) on conflict do nothing;
   if found then
     insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
     values(viewer,broadcaster,'system','live',new.room,coalesce(host_name,'Someone you follow')||' is live on Fixora');
   end if;
 end loop;
 return new;
exception when others then
 -- A notification failure must never break reactions or media signaling.
 raise warning 'Live boost failed: %',sqlstate;
 return new;
end $$;
revoke all on function private.live_boost() from public,anon,authenticated;
create trigger live_boost after insert on private.live_events for each row
 when (new.kind='heart') execute function private.live_boost();

create index live_notice_room on public.notifications(entity_id,recipient_id) where entity_type='live';
create function private.clear_live_notices() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='broadcasts' then
   delete from public.notifications where entity_type='live' and entity_id=new.id;
 elsif tg_table_name='story_exclusions' then
   delete from public.notifications where entity_type='live' and actor_id=new.owner_id and recipient_id=new.viewer_id;
 elsif tg_table_name='member_blocks' then
   delete from public.notifications where entity_type='live' and
   ((actor_id=new.owner_id and recipient_id=new.blocked_id) or (actor_id=new.blocked_id and recipient_id=new.owner_id));
 elsif tg_table_name='follows' then
   delete from public.notifications where entity_type='live' and actor_id=old.following_id and recipient_id=old.follower_id;
 end if;
 return null;
end $$;
revoke all on function private.clear_live_notices() from public,anon,authenticated;
create trigger live_end_cleanup after update of ended on private.broadcasts for each row
 when(new.ended is not null) execute function private.clear_live_notices();
create trigger live_hidden_cleanup after insert on public.story_exclusions for each row execute function private.clear_live_notices();
create trigger live_block_cleanup after insert on public.member_blocks for each row execute function private.clear_live_notices();
create trigger live_unfollow_cleanup after delete on public.follows for each row execute function private.clear_live_notices();
