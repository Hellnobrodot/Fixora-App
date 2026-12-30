create table public.inbox_controls(
 owner_id uuid primary key default auth.uid() references public.profiles on delete cascade,
 show_online boolean not null default true,show_seen boolean not null default true,
 allow_chats boolean not null default true,allow_voice boolean not null default true,allow_video boolean not null default true
);
alter table public.inbox_controls enable row level security;
revoke all on public.inbox_controls from public,anon,authenticated;
grant select,insert,update on public.inbox_controls to authenticated;
create policy personal_controls on public.inbox_controls for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create or replace function public.chat_presence(peer uuid) returns jsonb language sql stable security definer set search_path='' as $$
select case when coalesce(s.show_online,true) and p.active and p.seen>now()-interval '65 seconds' then jsonb_build_object('online',true)
when coalesce(s.show_seen,true) and not(p.active and p.seen>now()-interval '65 seconds') then jsonb_build_object('online',false,'seen',p.seen) end
from private.member_presence p left join public.inbox_controls s on s.owner_id=p.user_id where p.user_id=peer and exists(select from public.conversation_members a join public.conversation_members b using(conversation_id) where a.user_id=auth.uid() and b.user_id=peer) and not exists(select from public.member_blocks where (owner_id,blocked_id) in ((peer,auth.uid()),(auth.uid(),peer)));
$$;
create function private.enforce_inbox_controls() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='messages' then
 if exists(select from public.conversation_members m join public.conversations c on c.id=m.conversation_id join public.inbox_controls s on m.user_id=s.owner_id where m.conversation_id=new.conversation_id and m.user_id<>new.sender_id and not coalesce(c.is_group,false) and not s.allow_chats) then raise exception 'This person is not receiving direct messages'; end if;
 else
 if exists(select from public.member_blocks where (owner_id,blocked_id) in ((new.caller,new.callee),(new.callee,new.caller))) or exists(select from public.inbox_controls s where s.owner_id=new.callee and not(case when new.video then s.allow_video else s.allow_voice end)) then raise exception 'This person is unavailable for calls';end if;
 end if;
 return new;
end $$;
create trigger enforce_chat_preferences before insert on public.messages for each row execute function private.enforce_inbox_controls();
create trigger enforce_call_preferences before insert on public.fixora_calls for each row execute function private.enforce_inbox_controls();
