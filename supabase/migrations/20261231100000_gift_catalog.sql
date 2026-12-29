-- Virtual gifts only. Existing receipts and settlement-funded balances stay intact.
create or replace function public.live_gifts(pass_id uuid, gift_name text default null, quantity int default 1, request_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); b private.broadcasts; amount int; bal bigint;
 prices jsonb:='{"Rose":1,"Battery":2,"Gear":3,"Wrench":5,"Hammer":8,"Screwdriver":10,"Headphone":15,"Camera":20,"Toolbox":25,"Motor scooter":75,"Rocket":100,"Gem stone":150,"Crown":200,"iPhone":12500,"MacBook Pro":25000,"Lion":300}';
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
