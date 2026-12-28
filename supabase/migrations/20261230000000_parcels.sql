alter table public.notifications add column item_image text;
create table private.parcels(
 id uuid primary key default gen_random_uuid(), sale uuid references public.orders on delete cascade not null,
 seller uuid not null references public.profiles, rider uuid references public.profiles,
 pickup text, code text unique default 'FX-'||upper(left(replace(gen_random_uuid()::text,'-',''),12)),
 stage text not null default 'placed', events jsonb not null default '[]', demo numeric check(demo>0),unique(sale,seller)
);
revoke all on private.parcels from public,anon,authenticated;
create function private.pack_order() returns trigger language plpgsql security definer set search_path='' as $$
declare rec record;
begin
 for rec in select distinct on (i.order_id,p.seller_id) i.order_id,p.seller_id,p.name,p.image_urls[1] photo,o.customer_id,o.order_number,b.username
 from purchased i join public.products p on p.id=i.product_id join public.orders o on o.id=i.order_id
 join public.profiles b on b.id=o.customer_id where p.seller_id is not null loop
 insert into private.parcels(sale,seller) values(rec.order_id,rec.seller_id) on conflict do nothing;
 if found then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
 values(rec.seller_id,rec.customer_id,'order_update','sale',rec.order_id,
 concat('@',rec.username,' placed order ',rec.order_number,' · ',rec.name,'. Open to review and give to a rider.'),rec.photo);
 elsif exists(select from private.parcels where sale=rec.order_id and seller=rec.seller_id and (stage<>'placed' or demo is not null)) then
 raise exception 'Order already packed';
 end if;
 end loop;
 return null;
end $$;
drop trigger fixora_activity on public.order_items;
create trigger pack_order after insert on public.order_items referencing new table as purchased for each statement execute function private.pack_order();
insert into private.parcels(sale,seller) select distinct i.order_id,p.seller_id from public.order_items i join public.products p on p.id=i.product_id where p.seller_id is not null on conflict do nothing;

create function public.fixora_parcels(order_key uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object(
 'id',x.id,'order_id',o.id,'number',o.order_number,'created_at',o.created_at,
 'role',case when x.seller=auth.uid() then 'seller' when o.customer_id=auth.uid() then 'buyer' else 'rider' end,
 'shop',coalesce(s.shop_name,v.username),'buyer',b.username,'rider',r.username,'pickup',x.pickup,'address',o.delivery_address,
 'status',case when o.status in ('cancelled','refunded') then 'cancelled' else x.stage end,
 'code',x.code,'currency',o.currency,'events',x.events,'items',a.items,'total',a.amount,
 'payment',case when o.status in ('cancelled','refunded') then 'unverified' when x.demo=a.amount then 'test'
 when (select sum(case when kind='sale' then amount else -amount end) from private.seller_settlements where seller_id=x.seller and order_id=o.id and currency=o.currency)>=a.amount then 'settled' else 'unverified' end
) order by o.created_at desc),'[]')
from private.parcels x join public.orders o on o.id=x.sale join public.profiles b on b.id=o.customer_id
join public.profiles v on v.id=x.seller left join public.shop_profiles s on s.user_id=x.seller left join public.profiles r on r.id=x.rider
cross join lateral (select sum(i.quantity*i.unit_price) amount,jsonb_agg(jsonb_build_object('name',i.product_name,'quantity',i.quantity,'price',i.unit_price,'image',p.image_urls[1])) items
from public.order_items i join public.products p on p.id=i.product_id where i.order_id=x.sale and p.seller_id=x.seller) a
where (order_key is null and x.seller=auth.uid()) or (x.sale=order_key and auth.uid() in (x.seller,o.customer_id,x.rider))
$$;

create function public.fixora_move(parcel_key uuid,action text,place text default '',handle text default '') returns void
language plpgsql security definer set search_path='' as $$
declare x private.parcels; o public.orders; u uuid:=auth.uid(); msg text; photo text; dest uuid;
begin
 select * into x from private.parcels where id=parcel_key for update;
 select * into o from public.orders where id=x.sale for update;
 if u is null or o.id is null or o.status in ('cancelled','delivered','refunded') then raise exception 'Order unavailable';end if;
 place:=trim(coalesce(place,''));
 if length(place)>220 then raise exception 'Shorten the location';end if;
 if u=x.seller and action='assign' and x.stage='placed' then
   select id into x.rider from public.profiles where lower(username)=lower(ltrim(trim(handle),'@')) and id not in (x.seller,o.customer_id);
   if x.rider is null or length(place)<6 then raise exception 'Enter the public pickup address and a separate rider account';end if;
   x.pickup:=place;x.stage:='assigned';msg:='Rider assigned · Waiting for pickup';
 elsif u=x.rider and x.stage='assigned' and action='pickup' then
   x.stage:='transit';place:=x.pickup;msg:='Your package is on the way from '||x.pickup;
 elsif u=x.rider and x.stage='transit' and action='checkpoint' and length(place)>=2 then
   if x.events->-1->>'place'=place or jsonb_array_length(x.events)>200 or (x.events->-1->>'created_at')::timestamptz>now()-interval '15 seconds' then raise exception 'Wait before adding another checkpoint';end if;
   msg:='Package reached '||place;
 elsif u=x.rider and x.stage='transit' and action='arrive' then
   x.stage:='arrived';msg:='Rider reports arrival · Awaiting buyer confirmation';place:='';
 elsif u=o.customer_id and x.stage='arrived' and action='receive' then
   x.stage:='delivered';msg:='Delivery confirmed by buyer';place:='';
 else raise exception 'Action unavailable';end if;
 update private.parcels set rider=x.rider,pickup=x.pickup,stage=x.stage,events=events||jsonb_build_array(jsonb_build_object('status',x.stage,'place',place,'created_at',now())) where id=x.id;
 select p.image_urls[1] into photo from public.order_items i join public.products p on p.id=i.product_id where i.order_id=o.id and p.seller_id=x.seller limit 1;
 foreach dest in array array[x.seller,o.customer_id,x.rider] loop
 if dest<>u then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
 values(dest,u,'order_update','parcel',x.sale,concat(case when dest=x.rider and action='assign' then 'Pickup request · Tap to confirm collection' else msg end,' · ',x.code),photo);
 end if;
 end loop;
 if x.stage='delivered' and not exists(select from private.parcels where sale=x.sale and stage<>'delivered') then update public.orders set status='delivered',updated_at=now() where id=x.sale;
 elsif action='pickup' and o.status<>'shipped' and not exists(select from private.parcels where sale=x.sale and stage in ('placed','assigned')) then update public.orders set status='shipped',updated_at=now() where id=x.sale; end if;
end $$;
revoke all on function public.fixora_parcels(uuid),public.fixora_move(uuid,text,text,text) from public,anon;
grant execute on function public.fixora_parcels(uuid),public.fixora_move(uuid,text,text,text) to authenticated;

-- Parcel pickup already sends a richer, tracked notification to this buyer.
drop trigger fixora_activity on public.orders;
create trigger fixora_activity after update on public.orders for each row
 when (new.status<>'shipped' or old.status='shipped') execute function private.fixora_activity();
