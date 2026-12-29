begin;
do $$
declare viewer uuid; creator uuid; t uuid; r uuid; k uuid:=gen_random_uuid(); res jsonb; denied boolean:=false; item uuid;
begin
 select seller_id,id into creator,item from public.products where seller_id is not null limit 1;
 select id into viewer from public.profiles where id<>creator and private.audience_allowed(creator,id) limit 1;
 assert viewer is not null;
 begin insert into public.cart_items(user_id,product_id,quantity) values(creator,item,1);
 exception when raise_exception then denied:=true;end;
 assert denied; denied:=false;
 insert into private.broadcasts(owner,title,starts,started,heartbeat) values(creator,'Gift test',now(),now(),now()) returning id into r;
 insert into private.live_pass(room,member,active,last_seen,connection_id) values(r,viewer,true,now(),gen_random_uuid()) returning ticket into t;
 perform set_config('request.jwt.claim.sub',viewer::text,true);
 insert into private.gift_credits(member,balance) values(viewer,20) on conflict(member) do update set balance=20;
 execute 'set local role authenticated';
 begin perform public.live_gifts(t,'Lion',1,gen_random_uuid());exception when raise_exception then denied:=true;end;
 assert denied;
 res:=public.live_gifts(t,'Wrench',4,k);
 assert res->>'balance'='0';
 res:=public.live_gifts(t,'Wrench',4,k);
 assert res->>'balance'='0';
 res:=public.fixora_native_live(t,'poll');
 assert jsonb_array_length(res->'events')=1;
 assert res->'events'->0->>'kind'='gift';
 assert res->'events'->0->>'body'='Wrench|4';
end $$;
rollback;
