create table private.member_presence(user_id uuid primary key references auth.users on delete cascade,seen timestamptz not null,active boolean not null);
alter table private.member_presence enable row level security;
create function public.fixora_heartbeat(online boolean) returns timestamptz language sql security definer set search_path='' as $$
insert into private.member_presence values(auth.uid(),now(),online) on conflict(user_id) do update set seen=now(),active=excluded.active returning seen;
$$;
create function public.chat_presence(peer uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('seen',seen,'online',active and seen>now()-interval '65 seconds') from private.member_presence where user_id=peer and exists(select from public.conversation_members a join public.conversation_members b using(conversation_id) where a.user_id=auth.uid() and b.user_id=peer) and not exists(select from public.member_blocks where (owner_id,blocked_id) in ((peer,auth.uid()),(auth.uid(),peer)));
$$;
revoke all on function public.fixora_heartbeat(boolean),public.chat_presence(uuid) from public,anon;
grant execute on function public.fixora_heartbeat(boolean),public.chat_presence(uuid) to authenticated;
create policy owner_views on public.story_views as restrictive for select using(viewer_id=auth.uid() or exists(select from public.stories s where s.id=story_id and coalesce(s.author_id,s.user_id)=auth.uid()));
create policy owner_likes on public.story_likes as restrictive for select using(user_id=auth.uid() or exists(select from public.stories s where s.id=story_id and coalesce(s.author_id,s.user_id)=auth.uid()));
