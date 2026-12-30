create table private.cart_receipts (
 buyer uuid not null, basket uuid[] not null, snapshot jsonb not null,
 purchase uuid not null references public.orders on delete cascade,
 primary key(buyer,basket)
);
revoke all on private.cart_receipts from public,anon,authenticated;

create function public.checkout_cart(lines jsonb,destination text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 me uuid := auth.uid();
 ids uuid[];
 actual jsonb;
 total_due numeric;
 receipt private.cart_receipts;
 purchase_id uuid := gen_random_uuid();
begin
 if me is null or jsonb_typeof(lines) is distinct from 'array'
 or jsonb_array_length(lines) not between 1 and 200 then
   raise exception 'Check your basket (1 to 200 lines).';
 end if;
 select array_agg((x->>'id')::uuid order by (x->>'id')::uuid),
        jsonb_agg(x order by (x->>'id')::uuid)
 into ids,lines from jsonb_array_elements(lines) x;
 perform pg_advisory_xact_lock(hashtextextended(me::text,42));
 select * into receipt from private.cart_receipts where buyer=me and basket=ids;
 if found then
   if lines <> receipt.snapshot then raise exception 'Basket already checked out.'; end if;
   return receipt.purchase;
 end if;
 perform from private.buyer_info where member=me and address=destination
   and length(trim(destination))>=5 and method_selected for update;
 if not found then raise exception 'Confirm your delivery address and payment method.'; end if;
 perform from public.cart_items where user_id=me order by id for update;
 perform from public.products where id in
 (select product_id from public.cart_items where user_id=me and id=any(ids))
 order by id for share;
 select jsonb_agg(jsonb_build_object('id',c.id,'product',p.id,'quantity',c.quantity,'price',p.price,'currency',p.currency) order by c.id),
 sum(c.quantity*p.price) into actual,total_due
 from public.cart_items c join public.products p on p.id=c.product_id
 where c.user_id=me and c.id=any(ids) and p.is_active and not coalesce(p.auction_enabled,false)
 and p.seller_id<>me and p.currency='GHS' and p.price>0 and c.quantity>0
 and p.stock_quantity>=c.quantity;
 if actual is distinct from lines or exists(select from public.cart_items where user_id=me and id<>all(ids))
 or (select count(distinct product_id) from public.cart_items where user_id=me and id=any(ids))<>cardinality(ids)
 then raise exception 'Price, availability or basket changed. Review your basket.'; end if;
 insert into public.orders(id,customer_id,order_number,status,subtotal,delivery_fee,total,currency,delivery_address)
 values(purchase_id,me,'FX-'||purchase_id,'pending',total_due,0,total_due,'GHS',destination);
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity)
 select purchase_id,p.id,p.name,p.price,c.quantity from public.cart_items c
 join public.products p on p.id=c.product_id where c.user_id=me and c.id=any(ids);
 insert into private.cart_receipts values(me,ids,lines,purchase_id);
 delete from public.cart_items where user_id=me and id=any(ids);
 return purchase_id;
end $$;
revoke all on function public.checkout_cart(jsonb,text) from public,anon;
grant execute on function public.checkout_cart(jsonb,text) to authenticated;
