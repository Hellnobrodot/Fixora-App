-- Hosted checkout. Secrets and card details never enter the mobile app.
create table private.checkout_refs(
 ref text primary key, member uuid not null references auth.users, purchase uuid references public.orders,
 coins int, minor bigint not null check(minor between 1 and 100000000), sandbox boolean not null,
 paid_at timestamptz, checkout_url text, created_at timestamptz not null default now(),
 check((coins is null)<>(purchase is null)),unique(purchase,sandbox)
);
alter table private.checkout_refs enable row level security;
revoke all on private.checkout_refs from public,anon,authenticated;
create index checkout_owner on private.checkout_refs(member,created_at desc);

create function private.lock_checkout_items() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.orders where id=new.order_id for update;
 if exists(select from private.checkout_refs where purchase=new.order_id) then raise exception 'Checkout has already started';end if;
 return new;
end $$;
create trigger lock_checkout_items before insert on public.order_items for each row execute function private.lock_checkout_items();

-- Only callable with server credentials. Never accept prices or balances from a client.
create function public.paystack_session(op text,account uuid,testing boolean,order_key uuid default null,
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
      or t.currency is distinct from 'GHS' or t.price is distinct from i.unit_price or i.quantity<=0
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
revoke all on function public.paystack_session from public,anon,authenticated;
grant execute on function public.paystack_session to service_role;

create function public.my_paystack_activity() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('coins',coalesce((select balance from private.gift_credits where member=auth.uid()),0),
 'testCoins',coalesce((select sum(coins) from private.checkout_refs where member=auth.uid() and sandbox and paid_at is not null),0),
 'orders',coalesce((select jsonb_object_agg(purchase::text,case when sandbox then 'Test payment verified' else 'Paid' end)
 from (select purchase,bool_and(sandbox) sandbox from private.checkout_refs where member=auth.uid() and purchase is not null and paid_at is not null group by purchase) r),'{}'))
$$;
revoke all on function public.my_paystack_activity from public,anon;
grant execute on function public.my_paystack_activity to authenticated;
