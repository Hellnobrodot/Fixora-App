create or replace function public.delivery_inbox() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',x.id,'order_id',o.id,'number',o.order_number,'created_at',o.created_at,
  'code',x.code,'role',case when o.customer_id=auth.uid() then 'buyer' when x.seller=auth.uid() then 'seller' else 'rider' end,
  'seller_id',x.seller,'shop',coalesce(s.shop_name,v.username),'address',o.delivery_address,'pickup',x.pickup,
  'rider',r.username,'rider_id',r.id,
  'status',case when o.status in ('cancelled','refunded') then 'cancelled' else x.stage end,
  'items',(select jsonb_agg(jsonb_build_object('name',i.product_name,'quantity',i.quantity,'image',p.image_urls[1])) from public.order_items i join public.products p on i.product_id=p.id where i.order_id=x.sale and p.seller_id=x.seller)
 ) order by o.created_at desc),'[]')
 from private.parcels x join public.orders o on o.id=x.sale join public.profiles v on v.id=x.seller
 left join public.shop_profiles s on s.user_id=x.seller left join public.profiles r on r.id=x.rider
 where auth.uid() in(o.customer_id,x.seller,x.rider)
$$;
revoke all on function public.delivery_inbox() from public,anon;
grant execute on function public.delivery_inbox() to authenticated;
