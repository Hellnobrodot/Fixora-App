create table private.buyer_info(member uuid primary key references auth.users on delete cascade,address text,method_selected boolean not null default false);
revoke all on private.buyer_info from public,anon,authenticated;
create function public.buyer_info(destination text default null,method_selected boolean default null) returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();addr text;
begin
 if me is null then raise exception 'Sign in';end if;
 if destination is not null and (length(trim(destination)) not between 5 and 220 or trim(destination)='Delivery address required') then raise exception 'Enter a complete delivery address';end if;
 if destination is not null or method_selected is not null then
 insert into private.buyer_info as b values(me,trim(destination),coalesce(method_selected,false))
 on conflict(member) do update set address=coalesce(excluded.address,b.address),method_selected=coalesce($2,b.method_selected);
 end if;
 select address into addr from private.buyer_info where member=me;
 if destination is not null then
 update public.orders set delivery_address=addr where customer_id=me and delivery_address='Delivery address required' and status='pending';
 end if;
 return addr;
end $$;
create function private.check_buyer_info() returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid;b private.buyer_info;
begin
 if tg_table_name='orders' then who:=new.customer_id;
 elsif tg_table_name='product_bids' then who:=new.bidder_id;
 else who:=new.buyer;end if;
 select * into b from private.buyer_info where member=who;
 if b.address is null or not b.method_selected then raise exception 'The buyer must save a delivery address and select a payment method first.';end if;
 if tg_table_name='orders' then new.delivery_address:=b.address;end if;
 return new;
end $$;
create trigger check_buyer before insert on public.orders for each row execute function private.check_buyer_info();
create trigger check_buyer before insert on public.product_bids for each row execute function private.check_buyer_info();
create trigger check_buyer before insert on public.best_offers for each row execute function private.check_buyer_info();
create function private.repair_queue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.repairer_id is null then return new;end if;
 if tg_op='INSERT' then
 perform pg_advisory_xact_lock(hashtextextended(new.customer_id::text||new.repairer_id::text,47));
 if exists(select from public.repair_requests r where r.customer_id=new.customer_id and r.repairer_id=new.repairer_id and r.status not in ('cancelled','completed','rejected','not_fixed') and
 lower(regexp_replace(concat_ws('|',r.device_category,r.device_brand,r.device_model,r.issue,coalesce(r.issue_details,'')),'[[:space:]]+','','g'))=
 lower(regexp_replace(concat_ws('|',new.device_category,new.device_brand,new.device_model,new.issue,coalesce(new.issue_details,'')),'[[:space:]]+','','g'))) then
 raise exception 'This repair is already open. Check Repair orders for its status.';end if;
 elsif old.status in ('requested','matching') and new.status='accepted' and exists(select from public.repair_requests r where r.customer_id=new.customer_id and r.repairer_id=new.repairer_id and (r.created_at,r.id)<(new.created_at,new.id) and r.status not in ('cancelled','completed','rejected','not_fixed')) then
 raise exception 'Finish the earlier request from this customer first.';end if;
 return new;
end $$;
create trigger validate_repair_queue before insert or update of status on public.repair_requests for each row execute function private.repair_queue();
create function private.remind_repairs() returns void language sql security definer set search_path='' as $$
insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
select r.repairer_id,r.customer_id,'repair_update','repair',r.id,'Open repair · '||left(r.issue,72)||' · '||replace(r.status,'_',' ')||'. Review the latest details.'
from (select distinct on (customer_id,repairer_id) * from public.repair_requests where repairer_id is not null and status not in ('cancelled','completed','rejected','not_fixed') order by customer_id,repairer_id,created_at,id) r
where r.updated_at<now()-interval '24 hours' and not exists(select from public.notifications n where n.entity_id=r.id and n.recipient_id=r.repairer_id and n.created_at>now()-interval '24 hours')
and not exists(select from public.member_blocks where (owner_id,blocked_id) in ((r.customer_id,r.repairer_id),(r.repairer_id,r.customer_id)))
$$;
revoke all on function private.remind_repairs() from public,anon,authenticated;
select cron.schedule('fixora-open-repairs','0 10 * * *','select private.remind_repairs()');
CREATE OR REPLACE FUNCTION public.fixora_move(parcel_key uuid, action text, place text DEFAULT ''::text, handle text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x private.parcels; o public.orders; u uuid:=auth.uid(); msg text; photo text; dest uuid;
begin
 select * into x from private.parcels where id=parcel_key for update;
 select * into o from public.orders where id=x.sale for update;
 if u is null or o.id is null or o.status in ('cancelled','delivered','refunded') then raise exception 'Order unavailable';end if;
 place:=trim(coalesce(place,''));
 if length(place)>220 then raise exception 'Shorten the location';end if;
 if u=x.seller and action='assign' and x.stage='placed' then
   select id into x.rider from public.profiles where lower(username)=lower(ltrim(trim(handle),'@')) and id not in (x.seller,o.customer_id);
   if x.rider is null then raise exception 'Enter a separate rider account';end if;
   if length(trim(coalesce(o.delivery_address,'')))<5 or o.delivery_address='Delivery address required' then raise exception 'The buyer must save a delivery address first';end if;
   place:=coalesce((select nullif(trim(operating_area),'') from public.shop_profiles where user_id=x.seller limit 1),'Seller handoff');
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
end $function$
;
