-- Run after the minimum supported client uses checkout_cart. Older apps insert directly.
begin;
do $$
begin
 if to_regprocedure('public.checkout_cart(jsonb,text)') is null then
   raise exception 'Install the checkout migration first';
 end if;
end $$;
revoke insert,update,delete on public.orders,public.order_items from public,anon,authenticated;
drop policy if exists "Customers create own orders" on public.orders;
drop policy if exists "Customers create own order items" on public.order_items;
commit;
