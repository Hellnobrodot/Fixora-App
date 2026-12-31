-- Isolated development databases only. All fixture changes are rolled back.
begin;
do $$
declare u uuid:=gen_random_uuid(); i uuid:=gen_random_uuid();
begin
insert into auth.users(id,created_at,last_sign_in_at) values(u,now(),now());
insert into public.profiles(id,role) values(u,'vendor') on conflict(id) do update set role='vendor';
perform set_config('request.jwt.claim.sub',u::text,true);
if public.claim_brelap_welcome() is null or public.claim_brelap_welcome() is not null then raise exception 'welcome';end if;
update private.tips_launch set started=now()-interval '6 days';
insert into public.service_offers(id,owner_id,title,details,low,high,created_at) values(i,u,'Repair','Battery',10,20,now()-interval '71 hours');
perform private.send_member_tips();
if exists(select from private.member_tips where member=u and item=i) then raise exception 'early'; end if;
update public.service_offers set created_at=now()-interval '73 hours' where id=i;
perform private.send_member_tips();perform private.send_member_tips();
if (select count(*) from public.notifications where recipient_id=u and entity_type='promote_service')<>1 then raise exception 'service';end if;
insert into public.products(seller_id,name,price,stock_quantity,is_active,created_at) values(u,'Device',100,2,true,now()-interval '74 hours') returning id into i;
insert into private.boosts(owner_id,target,kind,audience,area,days,rate,activated) values(u,i,'Product','Everyone','',3,5,now());
insert into private.boost_reach(boost,viewer) select b.id,gen_random_uuid() from private.boosts b cross join generate_series(1,100) where b.target=i;
perform private.send_member_tips();
if exists(select from private.member_tips where member=u and topic='growth') then raise exception 'cooldown'; end if;
update private.member_tips set sent=now()-interval '8 days' where member=u;
perform private.send_member_tips();
if not exists(select from public.notifications where recipient_id=u and entity_type='growth' and message like '%100 people%') then raise exception 'growth'; end if;
end $$;
rollback;
