-- The signalling table is short lived. Keep only the metadata a chat needs.
create table public.chat_call_history(
 id uuid primary key,
 caller uuid not null references public.profiles on delete cascade,
 callee uuid not null references public.profiles on delete cascade,
 video boolean not null, created_at timestamptz not null,
 state text not null, answered_at timestamptz, ended_at timestamptz);
create index chat_calls_pair on public.chat_call_history(caller,callee,created_at desc);
alter table public.chat_call_history enable row level security;
revoke all on public.chat_call_history from public,anon,authenticated;
grant select on public.chat_call_history to authenticated;
create policy participants on public.chat_call_history for select to authenticated using((select auth.uid()) in (caller,callee));
create function private.keep_call() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.mesh then return new;end if;
 insert into public.chat_call_history(id,caller,callee,video,created_at,state,answered_at,ended_at)
 values(new.id,new.caller,new.callee,new.video,new.created_at,new.state,
 case when new.state='accepted' then clock_timestamp() end,
 case when new.state in ('ended','declined','cancelled') then clock_timestamp() end)
 on conflict(id) do update set state=excluded.state,
 answered_at=coalesce(chat_call_history.answered_at,excluded.answered_at),
 ended_at=coalesce(chat_call_history.ended_at,excluded.ended_at);
 return new;
end $$;
create trigger keep_call after insert or update of state on public.fixora_calls for each row execute function private.keep_call();
insert into public.chat_call_history(id,caller,callee,video,created_at,state)
select id,caller,callee,video,created_at,state from public.fixora_calls where not mesh on conflict do nothing;
alter publication supabase_realtime add table public.chat_call_history;
