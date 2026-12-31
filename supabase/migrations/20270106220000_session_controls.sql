create table private.recognized_sessions(id uuid primary key references auth.sessions on delete cascade);
alter table private.recognized_sessions enable row level security;
revoke all on private.recognized_sessions from public,anon,authenticated;
create function public.brelap_active() returns boolean language sql security definer stable set search_path='' as $$
select exists(select from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now()))
$$;
create function public.brelap_devices(operation text default 'list', device_key text default null) returns table(handle text,model text,is_here boolean,recognized boolean,started timestamptz,method text)
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not public.brelap_active() or (coalesce(auth.jwt()->>'aal','')<>'aal2' and exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified')) then raise exception 'Sign in and complete verification first'; end if;
 if operation in ('trust','forget','revoke') then
 select s.id into strict target from auth.sessions s where s.user_id=auth.uid() and encode(sha256(convert_to(s.id::text,'UTF8')),'hex')=device_key and (s.not_after is null or s.not_after>now()) for update;
 if operation='revoke' then
 if target::text=auth.jwt()->>'session_id' then raise exception 'Use sign out on this device';end if;
 delete from auth.sessions where id=target and user_id=auth.uid();
 elsif operation='trust' then insert into private.recognized_sessions values(target) on conflict do nothing;
 else delete from private.recognized_sessions where id=target; end if;
 end if;
 return query select encode(sha256(convert_to(s.id::text,'UTF8')),'hex'),coalesce(d.model,left(s.user_agent,70),'Device'),s.id::text=auth.jwt()->>'session_id',r.id is not null,s.created_at::timestamptz,
 (select a.authentication_method::text from auth.mfa_amr_claims a where a.session_id=s.id order by a.created_at limit 1)
 from auth.sessions s left join private.signin_models d on d.session_id=s.id left join private.recognized_sessions r on r.id=s.id where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()) order by 3 desc,5 desc;
end $$;
revoke all on function public.brelap_active(),public.brelap_devices(text,text) from public,anon;
grant execute on function public.brelap_active(),public.brelap_devices(text,text) to authenticated;
create policy read_own_support on public.member_requests for select to authenticated using(owner_id=(select auth.uid()) and kind='problem' and target_id is null and (select public.brelap_active()));
grant select on public.member_requests to authenticated;
