alter table public.service_offers add column starting boolean not null default false;
create table private.interest(
 id uuid primary key default gen_random_uuid(),product uuid references public.products on delete cascade, viewer uuid references public.profiles on delete cascade,
 visits int not null default 1,last_visit timestamptz not null default now(), seller uuid not null,amount numeric,offered timestamptz,accepted uuid,unique(product,viewer));
alter table private.interest enable row level security;
revoke all on private.interest from anon,public,authenticated;
create function public.product_interest(op text,listing uuid default null,ticket uuid default null,price_input numeric default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();p public.products;v private.interest;b uuid;ref uuid;
begin
 if me is null then raise exception 'Sign in first';end if;
 if op='stats' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'likes',s.likes,'views',(select coalesce(sum(visits),0) from private.interest where product=s.id and seller=me),
 'visitors',(select count(*) from private.interest where product=s.id and seller=me),
 'leads',(select jsonb_agg(jsonb_build_object('id',i.id,'visits',i.visits,'price',i.amount) order by i.last_visit desc) from private.interest i where i.product=s.id and i.seller=me and i.visits>=3 and i.accepted is null and not s.auction_enabled)))
 from (select a.id,a.auction_enabled,(select count(*) from public.fixora_watches w where w.product=a.id) likes from public.products a where a.seller_id=me) s),'[]');
 end if;
 if op='send' then select product into listing from private.interest where id=ticket and seller=me;end if;
 select * into p from public.products where id=listing and is_active for update;
 if not found then raise exception 'Listing unavailable';end if;
 if op='view' then
 if me=p.seller_id then return '{}';end if;
 insert into private.interest(product,viewer,seller) values(listing,me,p.seller_id)
 on conflict(product,viewer) do update set visits=interest.visits+1,last_visit=now() where interest.last_visit<now()-interval '60 seconds' returning * into v;
 if v.visits=3 and not p.auction_enabled and p.stock_quantity>0 and not exists(select from public.member_blocks where (owner_id=me and blocked_id=p.seller_id) or (owner_id=p.seller_id and blocked_id=me)) then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(p.seller_id,p.seller_id,'order_update','repeat_view',listing,'A shopper has viewed '||p.name||' three times. Send a private offer?');
 end if;
 end if;
 if op='send' then
 select * into v from private.interest where id=ticket and seller=me and visits>=3 and accepted is null for update;
 if not found or me<>p.seller_id or p.auction_enabled or p.stock_quantity<1 or price_input is null or price_input<=0 or price_input>=p.price or price_input<>round(price_input,2) or v.offered>now()-interval '7 days' or exists(select from public.member_blocks where (owner_id=me and blocked_id=v.viewer) or (owner_id=v.viewer and blocked_id=me)) then raise exception 'Check availability, price and the seven-day offer limit';end if;
 update private.interest set amount=price_input,offered=now() where id=ticket;
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(v.viewer,me,'order_update','product',listing,'New seller offer for '||p.name||' · '||p.currency||' '||price_input);
 return 'true';
 end if;
 select * into v from private.interest where product=listing and viewer=me and seller=p.seller_id and offered>now()-interval '7 days' and amount<p.price and accepted is null for update;
 if not found or p.auction_enabled or p.stock_quantity<1 then return '{}';end if;
 if op='accept' then
 if v.amount is distinct from price_input then raise exception 'Refresh this offer';end if;
 insert into public.orders(customer_id,order_number,status,subtotal,delivery_fee,total,currency,delivery_address) values(me,'FX-'||gen_random_uuid(),'pending',v.amount,0,v.amount,p.currency,'Delivery address required') returning id into ref;
 insert into public.order_items(order_id,product_id,product_name,unit_price,quantity) values(ref,p.id,p.name,v.amount,1);
 insert into public.best_offers(product,buyer,seller,amount,state,purchase) values(p.id,me,p.seller_id,v.amount,'accepted',ref);
 update private.interest set accepted=ref where id=v.id;
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(p.seller_id,me,'order_update','sale',ref,'Your offer was accepted for '||p.name||'. Awaiting payment.');
 return jsonb_build_object('order',ref);
 end if;
 return jsonb_build_object('amount',v.amount,'expires',v.offered+interval '7 days');
end $$;
revoke all on function public.product_interest from anon,public;
grant execute on function public.product_interest to authenticated;
