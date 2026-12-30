begin;
do $$
declare a uuid:='50e26b2b-b052-4c6b-aba3-f96a90bad228'; b uuid:='b606a4f6-c9df-4e10-b1d6-b3c415c77875'; j uuid; r public.repair_requests; p text;
begin
perform set_config('request.jwt.claim.sub',a::text,true);
execute 'set local role authenticated';
insert into public.repair_requests(customer_id,repairer_id,issue,device_category) values(a,b,'Battery','Phone') returning id into j;
begin perform public.decide_repair(j,'requested','cancelled','  ');raise exception 'allowed blank' using errcode='22000';exception when raise_exception then null;end;
r:=public.decide_repair(j,'requested','cancelled','Found another repairer');
assert r.reason='Found another repairer' and r.status='cancelled';
perform set_config('request.jwt.claim.sub',b::text,true);
assert exists(select 1 from public.notifications where entity_id=j and message like '%Found another%');
begin perform public.decide_repair(j,'requested','accepted');raise exception 'stale acceptance' using errcode='22000';exception when raise_exception then null;end;
perform set_config('request.jwt.claim.sub',a::text,true);
insert into public.repair_requests(customer_id,repairer_id,issue,device_category) values(a,b,'Audio','Tablet') returning id into j;
p:=j::text||'/proof.jpg';
perform set_config('request.jwt.claim.sub',b::text,true);
insert into storage.objects(bucket_id,name,owner_id) values('repair-evidence',p,b::text);
perform set_config('request.jwt.claim.sub',a::text,true);
assert not exists(select 1 from storage.objects where name=p);
perform set_config('request.jwt.claim.sub',b::text,true);
r:=public.decide_repair(j,'requested','rejected','Parts unavailable',array[p]);
assert r.status='rejected' and r.proof_paths[1]=p;
perform set_config('request.jwt.claim.sub',a::text,true);
assert exists(select 1 from storage.objects where name=p);
assert exists(select 1 from public.notifications where entity_id=j and message like '%Parts unavailable%');
end $$;
rollback;
