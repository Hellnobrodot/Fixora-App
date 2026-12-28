create table private.purchase_reports(
 id uuid primary key default gen_random_uuid(), reporter uuid not null references auth.users on delete cascade,
 kind text not null, target uuid not null, reason text not null, created_at timestamptz default now(),
 unique(reporter,kind,target,reason));
alter table private.purchase_reports enable row level security;
create function public.report_purchase(kind_in text,target_in uuid,reason_in text) returns uuid language plpgsql security definer set search_path='' as $$
declare ref uuid;
begin
 if auth.uid() is null or not (
 (kind_in='message' and reason_in in ('Direct payment request','Suspected scam','Abuse') and exists(
 select from public.messages m join public.conversation_members c using(conversation_id)
 where m.id=target_in and c.user_id=auth.uid() and m.sender_id<>auth.uid()))
 or (kind_in='order' and reason_in in ('Return request','Refund request','Delivery issue') and exists(
 select from public.orders where id=target_in and customer_id=auth.uid()))) is true then raise exception 'Report unavailable'; end if;
 insert into private.purchase_reports(reporter,kind,target,reason) values(auth.uid(),kind_in,target_in,reason_in)
 on conflict(reporter,kind,target,reason) do update set reason=excluded.reason returning id into ref;
 return ref;
end $$;
create table private.accepted_bids(product_id uuid primary key,bid_id uuid unique not null,order_id uuid unique not null);
alter table private.accepted_bids enable row level security;
create function public.accept_fixora_bid(listing uuid,expected numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.products; b public.product_bids; ref uuid;
begin
 select * into p from public.products where id=listing and seller_id=auth.uid() and auction_enabled and is_active for update;
 if not found then raise exception 'Auction unavailable'; end if;
 select * into b from public.product_bids where product_id=listing order by amount desc limit 1;
 if not found or b.amount is distinct from expected or b.amount is distinct from p.current_bid or b.bidder_id=p.seller_id then raise exception 'Please refresh the highest bid';end if;
 insert into public.orders(customer_id,order_number,status,subtotal,delivery_fee,total,currency,delivery_address)
 values(b.bidder_id,'FX-'||gen_random_uuid(),'pending',b.amount,0,b.amount,p.currency,'Delivery address required') returning id into ref;
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity) values(ref,p.id,p.name,b.amount,1);
 insert into private.accepted_bids values(p.id,b.id,ref);
 update public.products set is_active=false where id=p.id;
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
 values(b.bidder_id,p.seller_id,'order_update','order',ref,'Your bid was accepted. Your order is pending and no payment has been taken. Never pay a seller directly.');
 return ref;
end $$;
revoke all on function public.report_purchase(text,uuid,text),public.accept_fixora_bid(uuid,numeric) from public,anon;
grant execute on function public.report_purchase(text,uuid,text),public.accept_fixora_bid(uuid,numeric) to authenticated;
create function private.refund_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
 values(new.customer_id,'order_update','order',new.id,'Order '||new.order_number||' was marked refunded. Check your original payment method and report any discrepancy in Orders.');
 return new;
end $$;
create trigger refund_notice after update of status on public.orders for each row when(new.status='refunded' and old.status is distinct from new.status and auth.role()='service_role') execute function private.refund_notice();
