-- Development fixture only
begin;
do $$
declare u uuid:=gen_random_uuid();i uuid:=gen_random_uuid(); b uuid; event uuid;
begin
insert into auth.users(id,created_at,last_sign_in_at) values(u,now(),now());
insert into public.profiles(id,role) values(u,'vendor') on conflict(id) do update set role='vendor';
perform set_config('request.jwt.claim.sub',u::text,true);
perform public.seller_card_metrics();
insert into public.service_offers(id,owner_id,title,details,low,high) values(i,u,'Repair','Battery',10,20);
begin
 perform public.promote_selection(array[i,gen_random_uuid()],'Open','More product visits','{"ages":[],"gender":"All","topics":[],"places":[]}'::jsonb,1,5);
 raise exception 'Allowed invalid item';
 exception when others then if sqlerrm<>'Invalid promotion' then raise; end if;end;
 if exists(select from private.boosts where owner_id=u) then raise exception 'Partial batch';end if;
perform public.promote_selection(array[i],'Chat','More Brelap messages','{"name":"Group","ages":["25-34"],"gender":"All","topics":["Education"],"places":["Accra"]}'::jsonb,3,5);
select id into b from private.boosts where owner_id=u and target=i;
perform public.campaign('mine');
if public.campaign('discover') is not null or public.plan_quote('Plus','Yearly')<>480 or private.plan_weight(u)<>0 then raise exception 'unexpected';end if;
event:=public.plan_live('Test',now()+interval '2 days',null,false);
perform public.live_list();
perform public.campaign('create',event);
insert into private.operators(id,email,scope) values(u,u::text||'@example.invalid','analyst');
perform set_config('brelap.operator',u::text,true);
begin
perform public.staff_action('approve_ad',b,'Test');
raise exception 'analyst accepted';
exception when others then if sqlerrm<>'Access denied' then raise; end if;end;
perform set_config('brelap.operator',(select id::text from private.operators where scope='owner'),true);
if not (public.operations('promotions')->'data' @> jsonb_build_array(jsonb_build_object('id',b,'status','Pending'))) then raise exception 'Not listed';end if;
perform public.staff_action('approve_ad',b,'Test approved');
if exists(select from private.boosts where id=b and activated is not null) then raise exception 'activated';end if;
if not exists(select from private.panel_history where item=b and task='approve_ad') then raise exception 'missing review';end if;
-- Simulate a future settlement only in this rolled-back transaction.
update private.boosts set activated=now() where id=b;
insert into auth.users(id,created_at,last_sign_in_at) values(i,now(),now());
insert into public.profiles(id) values(i) on conflict do nothing;
perform set_config('request.jwt.claim.sub',i::text,true);
update public.profiles set location='Accra' where id=i;
perform public.ad_preferences('{"age":"25-34","gender":"All","topics":["Education"]}');
if public.campaign('discover') is not null then raise exception 'Consent missing';end if;
perform public.campaign('personalized');
if (public.campaign('discover')->>'objective') is distinct from 'Chat' or (public.campaign('discover')->>'boost')::uuid is distinct from b then raise exception 'Missing sponsored';end if;
update public.service_offers set details='changed' where id=i;
if public.campaign('discover') is not null then raise exception 'edited ad escaped review';end if;
perform set_config('request.jwt.claim.sub',u::text,true);
insert into public.follows(follower_id,following_id) values(i,u);
event:=public.plan_live('Notice',now()+interval '22 minutes',null,false,true);
perform private.send_live_plans();perform private.send_live_plans();
if (select count(*) from public.notifications where recipient_id=i and entity_id=event)<>1 then raise exception 'schedule failed';end if;
perform public.staff_action('reject_ad',b,'Changed claim');
end $$;

rollback;
