-- Execute in a rolled-back Supabase transaction with two fixture accounts.
begin;
do $$
declare a uuid; b uuid; j uuid; d uuid; state text; failed boolean; x integer;
begin
 select id into a from public.profiles limit 1;
 select id into b from public.profiles where id<>a limit 1;
 assert b is not null;
 perform set_config('request.jwt.claim.sub',a::text,true);
 execute 'set local role authenticated';
 for x in 1..2 loop
 insert into public.repair_requests(customer_id,repairer_id,device_category,issue,status)
 values(a,b,'Phone','test','accepted') returning id,status into j,state;
 assert state='requested';
 failed:=false;
 begin perform public.repair_step(j,'accepted');exception when raise_exception then failed:=true;end;
 assert failed;
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert exists(select from public.notifications where recipient_id=b and entity_id=j);
 perform public.repair_step(j,'accepted');
 perform public.repair_step(j,'quoted',120);
 failed:=false;
 begin perform public.repair_step(j,'received');exception when raise_exception then failed:=true;end;
 assert failed;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.repair_step(j,'approved');
 insert into public.delivery_requests(service,pickup,destination,pickup_lat,pickup_lon,destination_lat,destination_lon,repair_id)
 values('Delivery','Origin','Destination',5,0,6,0,j) returning id into d;
 assert exists(select from public.repair_requests where id=j and status='delivery');
 if x=1 then
 update public.delivery_requests set status='cancelled' where id=d;
 perform public.repair_step(j,'handover');
 end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.repair_step(j,'received');
 perform public.repair_step(j,'in_progress');
 if x=1 then
 perform public.repair_step(j,'ready');
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert exists(select from public.notifications where recipient_id=a and entity_id=j and message like 'Device fixed%');
 perform public.repair_step(j,'completed');
 else
 failed:=false;
 begin perform public.repair_step(j,'not_fixed');exception when raise_exception then failed:=true;end;
 assert failed;
 perform public.repair_step(j,'not_fixed',null,'Part unavailable');
 perform public.business_metrics();
 perform public.trending_sellers();
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.order_cases(ref,kind,issue,details,solution) values(j,'repair','Part','Cannot obtain','Contact me');
 end if;
 end loop;
end $$;
rollback;
