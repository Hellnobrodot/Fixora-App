create function private.market_overview(scope_name text,start_day date) returns jsonb language sql stable set search_path='' as $$
with daily as (
 select start_day+i d from generate_series(0,current_date-start_day) i
), sales as (
 select settled_at::date d,sum(amount) filter(where kind='sale') sold,sum(amount) filter(where kind='refund') refunded,sum(amount) filter(where kind='payout') paid
 from private.seller_settlements where scope_name in ('owner','finance') and currency='GHS' and settled_at>=start_day group by 1
)
select jsonb_build_object(
 'settlements',case when scope_name in ('owner','finance') then
 (select jsonb_agg(jsonb_build_object('day',to_char(d,'DD Mon'),'sales',coalesce(sold,0),'refunds',coalesce(refunded,0),'payouts',coalesce(paid,0)) order by d) from daily left join sales using(d)) end,
 'top_items',case when scope_name in ('owner','finance','analyst') then
 (select jsonb_agg(t) from (select i.product_name,sum(i.quantity) units from public.order_items i where exists(select from private.seller_settlements s where s.order_id=i.order_id and s.kind='sale' and s.settled_at>=start_day) group by i.product_name order by units desc,i.product_name limit 5)t) end,
 'recent_orders',case when scope_name in ('owner','finance','support') then
 (select jsonb_agg(t) from (select order_number,status,currency,total from public.orders where created_at>=start_day order by created_at desc limit 5)t) end,
 'regions',case when scope_name in ('owner','analyst') then
 (select jsonb_agg(t) from (select initcap(trim(location)) region,count(*) members from public.profiles where trim(location)~'^[A-Za-z -]{2,35}$' group by 1 having count(*)>=5 order by members desc,region limit 5)t) end)
$$;
revoke all on function private.market_overview(text,date) from public,anon,authenticated;
do $$
declare original text:=pg_get_functiondef('public.operations(text,integer,text)'::regprocedure);
 marker text:=$m$(result->'data')||jsonb_build_object('enabled_sections',$m$;
begin
 if strpos(original,marker)=0 then raise exception 'Unexpected operations definition';end if;
 execute replace(original,marker,$m$(result->'data')||private.market_overview(r,start_day)||jsonb_build_object('enabled_sections',$m$);
end $$;
