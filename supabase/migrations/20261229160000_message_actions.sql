alter table public.posts add column edited_at timestamptz;
create function private.limit_post_edits() returns trigger language plpgsql set search_path='' as $$
begin
 if new.created_at is distinct from old.created_at or new.author_id is distinct from old.author_id then raise exception 'Cannot change post origin'; end if;
 new.edited_at:=old.edited_at;
 if (new.body,new.media_urls,new.media_types) is distinct from (old.body,old.media_urls,old.media_types) then
 if now()>=old.created_at+interval '1 hour' then raise exception 'The one-hour edit window has closed.';end if;
 new.edited_at:=now();
 end if;
 return new;
end $$;
create trigger post_edits before update on public.posts for each row execute function private.limit_post_edits();
do $$ declare definition text:=pg_get_viewdef('public.posts_feed'::regclass,true);
begin
 execute 'create or replace view public.posts_feed with (security_invoker=true) as select f.*, p.edited_at from ('||rtrim(definition,';')||') f join public.posts p on p.id=f.id';
end $$;
create table public.hidden_messages(
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 message_id uuid not null references public.messages on delete cascade,
 primary key(user_id,message_id));
alter table public.hidden_messages enable row level security;
revoke all on public.hidden_messages from public,anon,authenticated;
grant select,insert on public.hidden_messages to authenticated;
create policy own_hides on public.hidden_messages for select using(user_id=(select auth.uid()));
create policy hide_visible on public.hidden_messages for insert with check(user_id=(select auth.uid()) and exists(select 1 from public.messages where id=message_id));
create policy hidden_for_me on public.messages as restrictive for select to authenticated using(not exists(select 1 from public.hidden_messages h where h.message_id=messages.id and h.user_id=(select auth.uid())));
create function private.limit_message_edits() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if pg_trigger_depth()>1 and new.story_id is null and old.story_id is not null then return new;end if;
 if (new.sender_id,new.conversation_id,new.created_at,new.id) is distinct from (old.sender_id,old.conversation_id,old.created_at,old.id)
 or old.deleted_at is not null then raise exception 'Message cannot be changed'; end if;
 new.edited_at:=old.edited_at;
 if new.deleted_at is not null then
 new.deleted_at:=now(); new.media_url:=null;new.story_id:=null;new.edited_at:=null;new.message_type:='system';
 new.body:=coalesce((select coalesce(nullif(full_name,''),username) from public.profiles where id=old.sender_id),'A member')||' deleted this message from the chat';
 elsif (new.body,new.media_url,new.message_type,new.story_id) is distinct from (old.body,old.media_url,old.message_type,old.story_id) then
 if now()>=old.created_at+interval '1 hour' then raise exception 'The one-hour edit window has closed.';end if;
 new.edited_at:=now();
 end if;
 return new;
end $$;
create trigger message_edits before update on public.messages for each row execute function private.limit_message_edits();
create or replace function public.fixora_inbox() returns table(id uuid,other_user jsonb,last_message jsonb,unread_count bigint)
language sql stable security invoker set search_path='' as $$
 select m.conversation_id,
 (select jsonb_build_object('id',p.id,'username',p.username,'full_name',p.full_name,'avatar_url',p.avatar_url)
 from public.conversation_members peer join public.profiles p on p.id=peer.user_id where peer.conversation_id=m.conversation_id and peer.user_id<>m.user_id limit 1),
 jsonb_build_object('body',latest.body,'created_at',latest.created_at,'sender_id',latest.sender_id),
 (select count(*) from public.messages x where x.conversation_id=m.conversation_id and x.sender_id<>m.user_id and x.deleted_at is null and (m.last_read_at is null or x.created_at>m.last_read_at))
 from public.conversation_members m left join lateral (select body,created_at,sender_id from public.messages x where x.conversation_id=m.conversation_id and (deleted_at is null or message_type='system') order by created_at desc limit 1) latest on true
 where m.user_id=auth.uid() order by latest.created_at desc nulls last
$$;
revoke all on function public.fixora_inbox() from public,anon;
