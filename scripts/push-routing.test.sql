-- Run in a transaction on a populated staging project. pg_net only sends on commit.
begin;
do $test$
declare a uuid; b uuid; c uuid; room_id uuid; d jsonb; case_row record; cid uuid;
begin
 select id into strict a from profiles order by id limit 1;
 select id into strict b from profiles where id<>a order by id limit 1;
 select id into strict c from profiles where id not in (a,b) limit 1;
 delete from public.user_settings where user_id=b;
 delete from public.member_blocks where owner_id in (a,b) and blocked_id in (a,b);
 delete from private.fixora_devices where owner_id in (a,b,c);
 insert into private.fixora_devices(token,owner_id,compact,preview) values
 ('ExpoPushToken[testdevice12345678]',b,true,true),
 ('ExpoPushToken[testdevice12345679]',b,false,false),
 ('ExpoPushToken[unrelated12345678]',c,false,false);
 for case_row in select * from (values ('like','post'),('message','conversation'),('repair_update','repair'),('order_update','watched'),('order_update','product'),('order_update','sale'),('order_update','parcel'),('order_update','service'),('order_update','course'),('system','gift'),('system','live')) as t(kind,entity) loop
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(b,a,case_row.kind,case_row.entity,gen_random_uuid(),'Test details');
 select batch into d from private.fixora_push_jobs where batch::text like '%testdevice12345678%' limit 1;
 if d is null or jsonb_array_length(d)<>2 or d::text like '%unrelated%' or d::text like '%richContent%' then raise exception 'routing error %',case_row.entity;end if;
 if case_row.kind='message' and (d::text like '%Test details%' or d::text not like '%localPreview%') then raise exception 'privacy failure';end if;
 delete from private.fixora_push_jobs where batch::text like '%testdevice12345678%';
 end loop;
 insert into public.fixora_calls(caller,callee,video) values(a,b,true) returning id into cid;
 if not exists(select from private.fixora_push_jobs where batch::text like '%testdevice12345678%' and batch::text like '%fixoraCall%' and jsonb_array_length(batch)=2) then raise exception 'call start';end if;
 update public.fixora_calls set state='cancelled' where id=cid;
 if not exists(select from private.fixora_push_jobs where batch::text like '%testdevice12345678%' and batch::text like '%endCall%' and jsonb_array_length(batch)=1) then raise exception 'call stop';end if;
 insert into fixora_private.message_groups(title,admin_id,creator,created_at) values('Test',a,a,now()) returning id into room_id;
 insert into fixora_private.group_people(room,person,invited_by) values(room_id,b,a);
 if not exists(select from private.fixora_push_jobs where batch::text like '%testdevice12345678%' and batch::text like '%Invited%' and jsonb_array_length(batch)=2) then raise exception 'invitation';end if;
end $test$;
select 'passed' as result;rollback;
