create table private.listing_history(
 product uuid primary key references public.products on delete cascade,
 old_price numeric, dropped timestamptz, high_stock integer);
revoke all on private.listing_history from public,anon,authenticated;
create function private.track_listing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.listing_history values(new.id,case when old.price>new.price then old.price end,case when old.price>new.price then now() end,greatest(old.stock_quantity,new.stock_quantity))
 on conflict(product) do update set high_stock=greatest(listing_history.high_stock,excluded.high_stock),
 old_price=case when new.price<>old.price then excluded.old_price else listing_history.old_price end,
 dropped=case when new.price<>old.price then excluded.dropped else listing_history.dropped end;
 return new;
end $$;
create trigger listing_price after update of price,stock_quantity on public.products for each row execute function private.track_listing();
create function public.listing_stats(ids uuid[]) returns table(id uuid,likes bigint,discount boolean,scarce boolean,fresh boolean) language sql stable security definer set search_path='' as $$
 select p.id,(select count(*) from public.fixora_watches w where w.product=p.id),
 h.dropped>now()-interval '30 days' and h.old_price>p.price,
 p.stock_quantity between 1 and 2 and h.high_stock>2,
 p.created_at>now()-interval '7 days'
 from public.products p left join private.listing_history h on h.product=p.id
 where p.id=any(ids[1:100]) and p.is_active
$$;
create table public.best_offers(
 id uuid primary key default gen_random_uuid(), product uuid not null references public.products on delete cascade,
 buyer uuid not null references auth.users, seller uuid not null references auth.users,
 amount numeric(12,2) not null check(amount>0), state text not null default 'pending',
 purchase uuid unique references public.orders, created_at timestamptz default now());
alter table public.best_offers enable row level security;
revoke all on public.best_offers from public,anon,authenticated;
grant select on public.best_offers to authenticated;
create policy participants on public.best_offers for select to authenticated using(auth.uid() in(buyer,seller));
create unique index pending_offer on public.best_offers(product,buyer) where state='pending';
create function public.send_best_offer(listing uuid,price_input numeric) returns void language plpgsql security definer set search_path='' as $$
declare p public.products;
begin
 select * into p from public.products where id=listing and is_active and not coalesce(auction_enabled,false) and stock_quantity>0 and seller_id<>auth.uid() for update;
 if not found or price_input<=0 or price_input>=p.price or round(price_input,2)<>price_input then raise exception 'Choose a positive offer below the asking price'; end if;
 insert into public.best_offers(product,buyer,seller,amount) values(p.id,auth.uid(),p.seller_id,price_input);
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
 values(p.seller_id,auth.uid(),'order_update','best_offer',p.id,'New offer of '||p.currency||' '||price_input||' for '||p.name);
end $$;
create function public.decide_offer(offer_key uuid,approve boolean) returns void language plpgsql security definer set search_path='' as $$
declare p public.products; b public.best_offers; ref uuid;
begin
 select * into p from public.products where id=(select product from public.best_offers where id=offer_key) and seller_id=auth.uid() for update;
 select * into b from public.best_offers where id=offer_key and product=p.id and seller=auth.uid() and state='pending' for update;
 if not found then raise exception 'Offer unavailable';end if;
 if approve then
 if not p.is_active or p.auction_enabled or coalesce(p.stock_quantity,0)<1 or b.amount>p.price then raise exception 'Check price and availability';end if;
 insert into public.orders(customer_id,order_number,status,subtotal,delivery_fee,total,currency,delivery_address)
 values(b.buyer,'FX-'||gen_random_uuid(),'pending',b.amount,0,b.amount,p.currency,'Delivery address required') returning id into ref;
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity) values(ref,p.id,p.name,b.amount,1);
 end if;
 update public.best_offers set state=case when approve then 'accepted' else 'declined' end,purchase=ref where id=b.id;
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
 values(b.buyer,b.seller,'order_update',case when approve then 'order' else 'best_offer' end,coalesce(ref,p.id),case when approve then 'Offer accepted. Complete payment for ' else 'Offer declined for ' end||p.name);
end $$;
revoke all on function public.send_best_offer(uuid,numeric),public.decide_offer(uuid,boolean) from public,anon;
grant execute on function public.send_best_offer(uuid,numeric),public.decide_offer(uuid,boolean) to authenticated;
create or replace function public.paystack_session(op text,account uuid,testing boolean,order_key uuid default null,
 units int default null,reference_id text default null,hosted text default null,amount_minor bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p private.checkout_refs; o public.orders; total_minor bigint; item record;
begin
 if op='start' then
  if account is null or (order_key is null)=(units is null) then raise exception 'Invalid checkout';end if;
  perform pg_advisory_xact_lock(hashtextextended(account::text,4321));
  if order_key is null then
   if units not in (1,5,10,20,50,100,300,500) then raise exception 'Choose a coin pack';end if;
   total_minor:=units*100;
   select * into p from private.checkout_refs where member=account and sandbox=testing and coins=units and paid_at is null and created_at>now()-interval '20 minutes' order by created_at desc limit 1;
  else
   select * into o from public.orders where id=order_key and customer_id=account and status='pending' and currency='GHS' and delivery_fee=0 and total=subtotal and total>0 for update;
   if not found or exists(select from private.seller_settlements where order_id=order_key and kind='sale')
    or exists(select from private.parcels where sale=order_key and (demo is not null or stage<>'placed'))
    or not exists(select from private.parcels where sale=order_key) then raise exception 'Order cannot be paid'; end if;
   if exists(select from public.order_items i left join public.products t on t.id=i.product_id
    where i.order_id=order_key and (t.id is null or t.seller_id is null or t.seller_id=account or not t.is_active
      or t.currency is distinct from 'GHS' or (t.price is distinct from i.unit_price and not exists(select from public.best_offers b where b.purchase=order_key and b.product=t.id and b.seller=t.seller_id and b.buyer=account and b.amount=i.unit_price and i.quantity=1 and b.state='accepted')) or i.quantity<=0
      or t.price<=0 or (not testing and (t.name ilike '%test%' or t.description ilike '%test listing%'))))
    or exists(select i.product_id from public.order_items i join public.products t on t.id=i.product_id
       where i.order_id=order_key group by i.product_id,t.stock_quantity having sum(i.quantity)>coalesce(t.stock_quantity,0))
    or (select sum(i.unit_price*i.quantity) from public.order_items i where i.order_id=order_key) is distinct from o.total
   then raise exception 'Check prices and stock before paying';end if;
   total_minor:=o.total*100;
   select * into p from private.checkout_refs where purchase=order_key and sandbox=testing;
  end if;
  if p.ref is null then
   if (select count(*) from private.checkout_refs where member=account and created_at>now()-interval '10 minutes')>=12 then raise exception 'Try again later';end if;
   insert into private.checkout_refs(ref,member,purchase,coins,minor,sandbox) values('FX-'||gen_random_uuid(),account,order_key,units,total_minor,testing) returning * into p;
  end if;
 else
  select * into p from private.checkout_refs where ref=reference_id and sandbox=testing and (member=account or (account is null and op='settle')) for update;
  if not found then raise exception 'Unknown payment';end if;
  if op='link' then
   update private.checkout_refs set checkout_url=hosted where ref=p.ref returning * into p;
  elsif op='settle' then
   if p.minor is distinct from amount_minor then raise exception 'Incorrect amount'; end if;
   if p.paid_at is null then
    if p.purchase is null then
     if not testing then
      insert into private.gift_credits(member,balance) values(p.member,p.coins)
       on conflict(member) do update set balance=private.gift_credits.balance+excluded.balance;
     end if;
    else
     select * into o from public.orders where id=p.purchase and customer_id=p.member for update;
     if o.status is distinct from 'pending' or o.total*100 is distinct from p.minor or o.currency<>'GHS' then raise exception 'Order needs reconciliation';end if;
     if not testing then
      for item in select product_id,sum(quantity) qty from public.order_items where order_id=o.id group by product_id order by product_id loop
       update public.products set stock_quantity=stock_quantity-item.qty where id=item.product_id and stock_quantity>=item.qty;
       if not found then raise exception 'Stock needs reconciliation';end if;
      end loop;
      for item in select t.seller_id,sum(i.quantity*i.unit_price) amount from public.order_items i join public.products t on t.id=i.product_id where i.order_id=o.id group by t.seller_id loop
       insert into private.seller_settlements(reference,seller_id,order_id,kind,currency,amount)
       values(p.ref||'-'||item.seller_id,item.seller_id,o.id,'sale','GHS',item.amount);
       insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
       values(item.seller_id,p.member,'order_update','sale',o.id,'Payment received. Prepare this order for delivery.');
      end loop;
      update public.orders set status='confirmed',updated_at=now() where id=o.id;
     end if;
    end if;
    update private.checkout_refs set paid_at=now() where ref=p.ref returning * into p;
   end if;
  elsif op<>'status' then raise exception 'Invalid operation';end if;
 end if;
 return jsonb_build_object('ref',p.ref,'amount',p.minor,'url',p.checkout_url,'paid',p.paid_at is not null,'test',p.sandbox);
end $$;
