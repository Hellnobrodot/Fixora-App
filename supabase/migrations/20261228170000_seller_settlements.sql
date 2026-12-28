-- Only a trusted payment service may record settled transfers. Never infer a
-- payment from an order, delivery event or client-supplied amount.
create table private.seller_settlements(
 reference text primary key check(length(trim(reference))>0),
 seller_id uuid not null references auth.users,
 order_id uuid references public.orders,
 kind text not null check(kind in ('sale','payout','refund')),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 amount numeric(16,2) not null check(amount>0 and amount<'Infinity'::numeric),
 settled_at timestamptz not null default now(),
 check((kind='payout')=(order_id is null))
);
create index settlement_seller on private.seller_settlements(seller_id,settled_at desc);
create unique index settlement_sale on private.seller_settlements(seller_id,order_id) where kind='sale';
alter table private.seller_settlements enable row level security;
revoke all on private.seller_settlements from public,anon,authenticated;
create function public.my_shop_statement() returns jsonb language sql security definer stable set search_path='' as $$
with entries as (
 select * from private.seller_settlements where seller_id=auth.uid()
), totals as (
 select currency,sum(case when kind='sale' then amount else -amount end) balance
 from entries group by currency
), recent as (
 select * from entries order by settled_at desc limit 100
)
select jsonb_build_object('balances',coalesce((select jsonb_object_agg(currency,balance) from totals),'{}'::jsonb),
 'history',coalesce((select jsonb_agg(jsonb_build_object('id',e.reference,'kind',e.kind,'amount',e.amount,'currency',e.currency,'date',e.settled_at,
 'buyer',coalesce(nullif(b.full_name,''),b.username),'items',(select jsonb_agg(jsonb_build_object('name',i.product_name,'quantity',i.quantity,'image',p.image_urls[1]))
 from public.order_items i join public.products p on p.id=i.product_id where i.order_id=e.order_id and p.seller_id=e.seller_id))
 order by e.settled_at desc) from recent e left join public.orders o on o.id=e.order_id left join public.profiles b on b.id=o.customer_id),'[]'::jsonb));
$$;
revoke all on function public.my_shop_statement() from public,anon;
grant execute on function public.my_shop_statement() to authenticated;
