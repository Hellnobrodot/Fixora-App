create table private.fixora_chat_snooze(
 owner_id uuid references auth.users on delete cascade,
 conversation_id uuid references public.conversations on delete cascade,
 until_at timestamptz not null, primary key(owner_id,conversation_id)
);
alter table private.fixora_chat_snooze enable row level security;
revoke all on private.fixora_chat_snooze from public,anon,authenticated;
create function public.fixora_mute_chat_alerts(thread uuid) returns void
language sql security definer set search_path='' as $$
 insert into private.fixora_chat_snooze
 select auth.uid(),thread,now()+interval '1 hour'
 where exists(select from public.conversation_members where user_id=auth.uid() and conversation_id=thread)
 on conflict(owner_id,conversation_id) do update set until_at=excluded.until_at
$$;
revoke all on function public.fixora_mute_chat_alerts(uuid) from public,anon;
grant execute on function public.fixora_mute_chat_alerts(uuid) to authenticated;

create function private.fixora_push_person(actor uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_strip_nulls(jsonb_build_object(
 'title',coalesce(nullif(left(trim(regexp_replace(p.full_name,'[[:cntrl:]]+',' ','g')),60),''),'Fixora'),
 'richContent',case when p.avatar_url like 'https://epnlgpakpkydkcfhjohl.supabase.co/storage/v1/object/public/avatars/%'
 and length(p.avatar_url)<512 then jsonb_build_object('image',p.avatar_url) end))
 from (values(actor)) as a(id) left join public.profiles p on p.id=a.id
$$;
revoke all on function private.fixora_push_person(uuid) from public,anon,authenticated;

create or replace function private.fixora_dispatch() returns trigger
language plpgsql security definer set search_path='' as $$
declare devices jsonb; person jsonb; description text;
begin
 if new.type='message' and exists(select from private.fixora_chat_snooze
 where owner_id=new.recipient_id and conversation_id=new.entity_id and until_at>now()) then return new;end if;
 person:=private.fixora_push_person(new.actor_id);
 if new.type='message' then person:=person||'{"categoryId":"fixoraChat"}'::jsonb; end if;
 description:=case
 when new.type='message' then 'Sent you a message'
 when new.type='like' then case when new.entity_type='story' then 'Liked your story' else 'Liked your post' end
 when new.type='follow' then 'Started following you'
 when new.type='comment' then 'Commented on your post'
 when new.type='reply' then 'Replied to your comment'
 when new.type='repost' then 'Shared your post'
 when new.entity_type='sale' then 'Placed an order in your shop'
 when new.entity_type='best_offer' then 'Your offer has an update'
 when new.entity_type='watched' then 'An item you were watching sold'
 when new.entity_type='repeat_view' then 'Viewed your listing again'
 when new.type='repair_update' then 'Your repair status has changed'
 when new.entity_type='delivery' then 'Your delivery status has changed'
 when new.type='vendor_approved' then 'Your application was approved'
 when new.type='order_update' then 'Your order has an update'
 else 'Open your notifications to see what changed' end;
 select jsonb_agg(person||jsonb_build_object('to',d.token,'channelId','activity','sound','default','priority','high','ttl',3600,
 'body',description,'data',jsonb_build_object('notificationId',new.id)))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.recipient_id and d.refreshed_at>now()-interval '90 days' and
 coalesce(case when new.type='message' then s.message_notifications when new.type='repair_update' or new.entity_type='delivery' then s.repair_updates
 when new.type in ('order_update','vendor_approved','system') then s.commerce_notifications else s.community_notifications end,true);
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 return new;
exception when others then raise warning 'Push enqueue failed: %',sqlstate; return new;
end $$;

create or replace function private.fixora_ring_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare devices jsonb;
begin
 select jsonb_agg(private.fixora_push_person(new.caller)||jsonb_build_object('to',d.token,'channelId','incoming-calls',
   'categoryId','fixoraCall','sound','default','ttl',40,'priority','high',
   'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
   'data',jsonb_build_object('callId',new.id)))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days'
   and coalesce(s.message_notifications,true);
 if devices is not null then
   perform private.fixora_queue_push(devices);
 end if;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $$;
