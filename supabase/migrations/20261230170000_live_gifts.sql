create function private.prevent_own_sale() returns trigger language plpgsql security definer set search_path='' as $$
declare buyer uuid; seller uuid;
begin
 select seller_id into seller from public.products where id=new.product_id;
 if tg_table_name='cart_items' then buyer:=new.user_id;
 elsif tg_table_name='product_bids' then buyer:=new.bidder_id;
 else select customer_id into buyer from public.orders where id=new.order_id; end if;
 if seller=buyer then raise exception 'This is your own listing';end if;
 return new;
end $$;
create trigger prevent_own_cart before insert or update on public.cart_items for each row execute function private.prevent_own_sale();
create trigger prevent_own_order before insert or update on public.order_items for each row execute function private.prevent_own_sale();
create trigger prevent_own_bid before insert or update on public.product_bids for each row execute function private.prevent_own_sale();

-- A separate closed credit balance. Only trusted settlement code can fund it.
create table private.gift_credits(member uuid primary key references auth.users on delete cascade, balance bigint not null default 0 check(balance>=0));
create table private.gift_receipts(sender uuid not null,request_id uuid not null,recipient uuid not null,room uuid not null,gift text not null,quantity int not null,credits int not null,created timestamptz default now(),primary key(sender,request_id));
revoke all on private.gift_credits,private.gift_receipts from public,anon,authenticated;
create function public.live_gifts(pass_id uuid, gift_name text default null, quantity int default 1, request_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); b private.broadcasts; amount int; bal bigint;
 prices jsonb:='{"Rose":1,"Battery":2,"Gear":3,"Wrench":5,"Hammer":8,"Screwdriver":10,"Headphone":15,"Camera":20,"Toolbox":25,"Mobile phone":35,"Laptop":50,"Motor scooter":75,"Rocket":100,"Gem stone":150,"Crown":200,"Lion":300}';
begin
 select r.* into b from private.live_pass p join private.broadcasts r on r.id=p.room
 where p.ticket=pass_id and p.active and p.member=u and p.expires>now() and p.last_seen>now()-interval '35 seconds'
 and r.owner<>u and r.started is not null and r.ended is null and r.heartbeat>now()-interval '40 seconds'
 and private.audience_allowed(r.owner,u) for update of r;
 if not found then raise exception 'Live unavailable';end if;
 if gift_name is not null then
 if request_id is null or not(prices ? gift_name) or quantity is null or quantity not between 1 and 99 then raise exception 'Invalid gift';end if;
 amount:=(prices->>gift_name)::int*quantity;
 insert into private.gift_receipts values(u,request_id,b.owner,b.id,gift_name,quantity,amount,now()) on conflict do nothing;
 if found then
 update private.gift_credits set balance=balance-amount where member=u and balance>=amount;
 if not found then raise exception 'Top up your gift balance';end if;
 insert into private.live_events(room,sender,kind,body) values(b.id,u,'gift',gift_name||'|'||quantity);
 end if;
 end if;
 select balance into bal from private.gift_credits where member=u;
 return jsonb_build_object('balance',coalesce(bal,0),'prices',prices);
end $$;
revoke all on function public.live_gifts from public,anon;
grant execute on function public.live_gifts to authenticated;
-- Preserve the current signalling implementation and add a distinct verified event type.
do $$
declare src text:=pg_get_functiondef('public.fixora_native_live(uuid,text,uuid,text,uuid,bigint,uuid[])'::regprocedure);
begin
 if strpos(src,$old$e.kind in ('comment','arrival','heart')$old$)=0 then raise exception 'Live event query changed';end if;
 execute replace(src,$old$e.kind in ('comment','arrival','heart')$old$,$new$e.kind in ('comment','arrival','heart','gift')$new$);
end $$;
