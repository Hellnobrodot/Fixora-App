create table public.member_blocks (
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 blocked_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(owner_id,blocked_id), check(owner_id<>blocked_id)
);
create index member_blocks_target on public.member_blocks(blocked_id);
alter table public.member_blocks enable row level security;
revoke all on public.member_blocks from public, anon, authenticated;
grant select,insert,delete on public.member_blocks to authenticated;
create policy own_blocks on public.member_blocks for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));

create function private.guard_social_action() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid; target uuid;
begin
 if tg_table_name='messages' then
  if exists(select 1 from public.conversation_members m join public.conversations c on c.id=m.conversation_id join public.member_blocks b on
  (b.owner_id=new.sender_id and b.blocked_id=m.user_id) or (b.owner_id=m.user_id and b.blocked_id=new.sender_id)
  where m.conversation_id=new.conversation_id and not coalesce(c.is_group,false)) then raise exception 'Messaging is unavailable between these accounts'; end if;
  return new;
 elsif tg_table_name='follows' then actor:=new.follower_id;target:=new.following_id;
 elsif tg_table_name='story_likes' then actor:=new.user_id;select user_id into target from public.stories where id=new.story_id;
 else
  if tg_table_name='comments' then actor:=new.author_id; else actor:=new.user_id;end if;
  select author_id into target from public.posts where id=new.post_id;
 end if;
 if exists(select from public.member_blocks where (owner_id=actor and blocked_id=target) or (owner_id=target and blocked_id=actor)) then raise exception 'Interaction unavailable between these accounts';end if;
 return new;
end $$;
revoke all on function private.guard_social_action() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['messages','follows','comments','post_likes','story_likes','post_reposts'] loop
 execute format('create trigger guard_blocked before insert on public.%I for each row execute function private.guard_social_action()',t);
 end loop;
end $$;
create function private.remove_blocked_follows() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.follows where (follower_id=new.owner_id and following_id=new.blocked_id) or (follower_id=new.blocked_id and following_id=new.owner_id);
 return new;
end $$;
revoke all on function private.remove_blocked_follows() from public,anon,authenticated;
create trigger clear_follows after insert on public.member_blocks for each row execute function private.remove_blocked_follows();

create table public.member_requests(id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references public.profiles on delete cascade,kind text not null check(kind in ('problem','deletion')),details text not null check(length(details) between 1 and 2000),created_at timestamptz default now());
alter table public.member_requests enable row level security;
revoke all on public.member_requests from public,anon,authenticated;
grant insert(kind,details) on public.member_requests to authenticated;
create policy submit_request on public.member_requests for insert to authenticated with check(owner_id=(select auth.uid()));

create function public.my_fixora_sessions() returns table(device text,last_seen timestamptz,current_device boolean)
language sql stable security definer set search_path='' as $$
select left(s.user_agent,100), coalesce(s.refreshed_at::timestamptz,s.updated_at,s.created_at),s.id::text=auth.jwt()->>'session_id'
from auth.sessions s where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()) order by 2 desc
$$;
revoke all on function public.my_fixora_sessions() from public,anon;
grant execute on function public.my_fixora_sessions() to authenticated;
