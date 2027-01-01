-- Run against a local database seeded with two unshipped, addressed orders.
-- Exercise both buyer-first and seller-first receipt. Avoid external push jobs.
begin;
create or replace function private.fixora_queue_push(payload jsonb) returns bigint language sql as $$select 0::bigint$$;
do $test$
declare p record; path text; n int:=0;
begin
for p in select x.*,o.customer_id buyer from private.parcels x join public.orders o on o.id=x.sale where x.stage='placed' and o.customer_id<>x.seller and o.delivery_address<>'Delivery address required' limit 2 loop
 perform set_config('request.jwt.claim.sub',p.seller::text,true);
 if public.brelap_find_rider(p.id) then raise exception 'unexpected rider';end if;
 perform public.fixora_move(p.id,'send');
 if n=0 then perform public.fixora_move(p.id,'arrive'); end if;
 begin
 perform public.fixora_move(p.id,'receive');
 raise exception 'seller completed';
 exception when others then if sqlerrm<>'Action unavailable' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',p.buyer::text,true);
 begin
 perform public.fixora_move(p.id,'receive');
 raise exception 'missing proof accepted';
 exception when others then if sqlerrm not like 'Upload a delivery photo%' then raise;end if;end;
 path:=p.buyer||'/'||p.id||'/'||gen_random_uuid();
 if not public.brelap_receipt_allowed(path) then raise exception 'wrong policy';end if;
 execute 'set local role authenticated';
 insert into storage.objects(bucket_id,name,owner_id,metadata) values('parcel-receipts',path,p.buyer::text,'{"size":500,"mimetype":"image/jpeg"}');
 perform public.fixora_move(p.id,'receive','',path);
 execute 'reset role';
 if not exists(select from private.parcels where id=p.id and stage='delivered' and receipt_path=path) then raise exception 'failed receipt';end if;
 n:=n+1;
end loop;
if n<>2 then raise exception 'insufficient cases %',n;end if;
end $test$;
rollback;
