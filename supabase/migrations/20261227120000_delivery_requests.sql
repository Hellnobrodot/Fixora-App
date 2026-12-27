create table public.delivery_requests (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 service text not null check(service in ('Delivery','Cargo','Rides')),
 pickup text not null check(length(trim(pickup)) between 3 and 160),
 destination text not null check(length(trim(destination)) between 3 and 160),
 pickup_lat float8 not null check(pickup_lat between 4.5 and 11.3),
 pickup_lon float8 not null check(pickup_lon between -3.3 and 1.3),
 destination_lat float8 not null check(destination_lat between 4.5 and 11.3),
 destination_lon float8 not null check(destination_lon between -3.3 and 1.3),
 status text not null default 'pending' check(status in ('pending','accepted','in_transit','delivered','cancelled')),
 created_at timestamptz not null default now(),
 check (pickup_lat <> destination_lat or pickup_lon <> destination_lon)
);
create index delivery_customer_time on public.delivery_requests(customer_id,created_at desc);
alter table public.delivery_requests enable row level security;
revoke all on public.delivery_requests from anon,authenticated,public;
grant select,insert(service,pickup,destination,pickup_lat,pickup_lon,destination_lat,destination_lon),update(status) on public.delivery_requests to authenticated;
grant all on public.delivery_requests to service_role;
create policy read_own on public.delivery_requests for select to authenticated using(customer_id=(select auth.uid()));
create policy request_own on public.delivery_requests for insert to authenticated with check(customer_id=(select auth.uid()) and status='pending');
create policy cancel_own on public.delivery_requests for update to authenticated using(customer_id=(select auth.uid()) and status='pending') with check(customer_id=(select auth.uid()) and status='cancelled');
