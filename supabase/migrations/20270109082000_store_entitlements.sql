create table private.store_membership (
 member uuid primary key references public.profiles(id) on delete cascade,
 tier text check (tier in ('Plus','Premium','Super')),
 expires timestamptz, snapshot_at timestamptz not null
);
alter table private.store_membership enable row level security;
revoke all on private.store_membership from anon,authenticated,public;
create function public.brelap_sync_store(account uuid, plan text, until_at timestamptz, observed_at timestamptz)
returns void language sql security definer set search_path='' as $$
 insert into private.store_membership(member,tier,expires,snapshot_at)
 select id,plan,until_at,observed_at from public.profiles where id=account
 on conflict(member) do update set tier=excluded.tier,expires=excluded.expires,snapshot_at=excluded.snapshot_at
 where private.store_membership.snapshot_at < excluded.snapshot_at
$$;
revoke all on function public.brelap_sync_store(uuid,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.brelap_sync_store(uuid,text,timestamptz,timestamptz) to service_role;
create or replace function private.plan_weight(who uuid) returns int stable language sql security definer set search_path='' as $$
 select coalesce(max(case tier when 'Super' then 6 when 'Premium' then 4 else 2 end),0) from (
 select tier from private.plan_orders where member=who and settled<=now() and expires>now()
 union all select tier from private.store_membership where member=who and tier is not null and expires>now()
 ) active
$$;
