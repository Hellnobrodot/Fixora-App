-- Only one location per parcel. No GPS coordinates in notifications.
create table private.parcel_positions(
 parcel_id uuid primary key references private.parcels on delete cascade,
 latitude float8 not null check(latitude between -90 and 90),
 longitude float8 not null check(longitude between -180 and 180),
 seen_at timestamptz not null default now()
);
revoke all on private.parcel_positions from public,anon,authenticated;
create function public.parcel_position(parcel_key uuid, lat float8 default null, lon float8 default null, stop_share boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rider_id uuid; result jsonb;
begin
 select p.rider into rider_id from private.parcels p join public.orders o on p.sale=o.id
 where p.id=parcel_key and auth.uid() in (p.rider,p.seller,o.customer_id)
 and p.stage='transit' and o.status not in('refunded','cancelled','delivered') for share of p;
 if not found then return null;end if;
 if lat is not null or lon is not null or stop_share then
  if rider_id is distinct from auth.uid() then raise exception 'Only the assigned rider can share';end if;
  if stop_share then delete from private.parcel_positions where parcel_id=parcel_key;return null;end if;
  insert into private.parcel_positions values(parcel_key,lat,lon,now())
  on conflict(parcel_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,seen_at=excluded.seen_at;
 end if;
 select jsonb_build_object('latitude',latitude,'longitude',longitude,'seen',seen_at)
 into result from private.parcel_positions where parcel_id=parcel_key and seen_at>now()-interval '5 minutes';
 return result;
end $$;
revoke all on function public.parcel_position(uuid,float8,float8,boolean) from public,anon;
grant execute on function public.parcel_position(uuid,float8,float8,boolean) to authenticated;
create function private.forget_position() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from private.parcel_positions where parcel_id=new.id;
 return new;
end $$;
create trigger forget_position after update of stage on private.parcels for each row
 when(new.stage<>'transit') execute function private.forget_position();
