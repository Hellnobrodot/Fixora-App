alter table private.broadcasts add column flyer text, add column remind_at timestamptz;
alter table private.boosts add column verdict text not null default 'Pending', add column reviewed_content jsonb, add column decision_note text;
create table private.ad_choices(member uuid primary key references public.profiles on delete cascade,personalized boolean not null);
create table private.hidden_ads(member uuid references public.profiles on delete cascade, campaign uuid references private.boosts on delete cascade,primary key(member,campaign));
revoke all on private.ad_choices,private.hidden_ads from public,anon,authenticated;

create function public.live_list(profile_id uuid default null) returns setof jsonb language sql stable security definer set search_path='' as $$
select to_jsonb(r)||jsonb_build_object('flyer',coalesce(b.flyer,p.avatar_url),'following',exists(select from public.follows where follower_id=auth.uid() and following_id=r.host))
from public.fixora_rooms(profile_id) r join private.broadcasts b on r.id=b.id join public.profiles p on p.id=r.host
$$;
create function public.plan_live(caption text, scheduled timestamptz, flyer_url text, announce boolean,remind boolean default false) returns uuid language plpgsql security definer set search_path='' as $$
declare event uuid;
begin
if scheduled is null or scheduled>now()+interval '1 year' or (flyer_url is not null and flyer_url not like 'https://epnlgpakpkydkcfhjohl.supabase.co/storage/v1/object/public/product-media/%') then raise exception 'Invalid event';end if;
event:=public.fixora_live_ticket(null,caption,scheduled);
update private.broadcasts set flyer=flyer_url,remind_at=case when remind and not announce then scheduled-interval '30 minutes' end where id=event;
if announce then
insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
select distinct f.follower_id,b.owner,'system','live_plan',event,b.title||' · Scheduled for '||to_char(b.starts at time zone 'UTC','DD Mon HH24:MI')||' GMT',coalesce(b.flyer,p.avatar_url)
from private.broadcasts b join public.follows f on f.following_id=b.owner join public.profiles p on p.id=b.owner
left join public.user_settings s on s.user_id=f.follower_id
where b.id=event and private.audience_allowed(b.owner,f.follower_id) and s.community_notifications is not false
and not exists(select from public.notifications n where n.recipient_id=f.follower_id and n.actor_id=b.owner and n.entity_type='live_plan' and n.created_at>now()-interval '24 hours');
end if;
return event;
end $$;
revoke all on function public.live_list,public.plan_live from public,anon;
grant execute on function public.live_list,public.plan_live to authenticated;

create view private.ad_inventory as
select i.*,case when i.kind='Post' then (select jsonb_build_array(body,media_urls) from public.posts where id=i.id)
when i.kind='Product' then (select jsonb_build_array(description,image_urls,price) from public.products where id=i.id)
else (select jsonb_build_array(description,price,starts_at) from public.tutorials where id=i.id) end creative
from private.boost_items i where private.panel_visible(lower(i.kind),i.id)
union all select id,owner_id,'Service',title,image,jsonb_build_array(details,low,high) from public.service_offers where private.panel_visible('service',id)
union all select b.id,b.owner,case when started is null then 'Announcement' else 'Live' end,b.title,coalesce(b.flyer,p.avatar_url),jsonb_build_array(b.starts)
from private.broadcasts b join public.profiles p on p.id=b.owner where ended is null and ((started is null and starts>now()) or heartbeat>now()-interval '40 seconds');
revoke all on private.ad_inventory from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.campaign(op text, item uuid DEFAULT NULL::uuid, segment text DEFAULT 'Everyone'::text, place text DEFAULT ''::text, duration integer DEFAULT 3, daily integer DEFAULT 5)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid();b private.boosts; a private.ad_inventory;city text;shops boolean;studies boolean;result jsonb;
begin
 if me is null then raise exception 'Sign in first';end if;
 if op='hide' then insert into private.hidden_ads values(me,item) on conflict do nothing;return 'true'; end if;
 if op in ('personalized','general') then insert into private.ad_choices values(me,op='personalized') on conflict(member) do update set personalized=excluded.personalized;return 'true';end if;
 if op='mine' then return jsonb_build_object('personalized',coalesce((select personalized from private.ad_choices where member=me),false),'items',(select jsonb_agg(to_jsonb(i)-'creative') from private.ad_inventory i where i.owner_id=me),'history',(select jsonb_agg(x) from (select c.id,c.target,coalesce(i.title,c.reviewed_content->>'title',c.kind) title,
 case when c.verdict='Rejected' then c.verdict when i.id is null or c.reviewed_content is distinct from to_jsonb(i) then 'Expired or changed' else c.verdict end verdict,c.decision_note,c.activated,c.days,c.rate,c.area,c.audience,count(r.viewer) reach,count(*) filter(where r.clicked) clicks from private.boosts c left join private.ad_inventory i on i.id=c.target and i.owner_id=c.owner_id left join private.boost_reach r on r.boost=c.id where c.owner_id=me group by c.id,i.id,i.title,to_jsonb(i) order by c.created desc limit 40)x),
 'earnings',(select coalesce(sum(minor),0)/100 from private.digital_receipts where creator=me and not sandbox and paid_at is not null));end if;
 if op='create' then
 select * into a from private.ad_inventory i where i.id=item and i.owner_id=me;
 if (select count(*) from private.boosts where owner_id=me and created>now()-interval '24 hours')>=20 then raise exception 'Daily submission limit reached';end if;
 if exists(select from private.boosts where owner_id=me and target=item and verdict='Pending' and reviewed_content=to_jsonb(a) and created>now()-interval '1 hour') then raise exception 'Already submitted. Check your campaigns.';end if;
 if not found or segment not in ('Everyone','Shoppers','Learners') or length(place)>70 or duration not in (1,3,7,14) or daily not in (5,10,25,50) then raise exception 'Invalid promotion';end if;
 insert into private.boosts(owner_id,target,kind,audience,area,days,rate,reviewed_content) values(me,item,a.kind,segment,trim(place),duration,daily,to_jsonb(a)) returning * into b;return to_jsonb(b);end if;
 if op in ('impression','click') then
 insert into private.boost_reach(boost,viewer) select id,me from private.boosts where id=item and verdict='Approved' and activated<=now() and owner_id<>me and activated+make_interval(days=>days)>now() on conflict do nothing;
 if op='impression' then return 'true';end if; end if;
 if op='click' then update private.boost_reach set clicked=true where boost=item and viewer=me;return 'true';end if;
 if op='discover' then
 if coalesce((select personalized from private.ad_choices where member=me),false) then select lower(location) into city from public.profiles where id=me;
 shops:=exists(select from private.interest where viewer=me and last_visit>now()-interval '30 days');
 studies:=exists(select from public.tutorial_progress where user_id=me and updated_at>now()-interval '30 days');
 end if;
 -- Smoothed click-through rate with randomized exploration and daily budget weights.
 select c.* into b from private.boosts c join private.ad_inventory i on i.id=c.target and i.owner_id=c.owner_id
 cross join lateral(select count(*) n,count(*) filter(where clicked) hits from private.boost_reach where boost=c.id) m
 where c.verdict='Approved' and c.reviewed_content=to_jsonb(i) and c.activated<=now()
 and not exists(select from private.hidden_ads h where h.member=me and h.campaign=c.id)
 and (c.kind not in ('Live','Announcement') or private.audience_allowed(c.owner_id,me))
 and c.owner_id<>me and c.activated+make_interval(days=>c.days)>now()
 and (c.area='' or strpos(city,lower(c.area))>0) and (c.audience='Everyone' or (shops and c.audience='Shoppers') or (studies and c.audience='Learners'))
 and not exists(select from public.member_blocks where (owner_id=me and blocked_id=c.owner_id) or (owner_id=c.owner_id and blocked_id=me))
 order by (m.hits+1.0)/(m.n+10)*sqrt(c.rate)*(0.65+random())*case when (shops and c.kind='Product') or (studies and c.kind in ('Course','Class')) then 1.5 else 1 end desc limit 1;
 if found then
 select (to_jsonb(i)-'creative')||jsonb_build_object('boost',b.id) into result from private.ad_inventory i where i.id=b.target and i.owner_id=b.owner_id;end if;return result;
 end if;raise exception 'Invalid action';
end $function$
;

-- Preserve existing staff gates and grants. Only owners may decide on an ad.
do $migration$
declare src text;
begin
src:=pg_get_functiondef('public.operations(text,integer,text)'::regprocedure);
if strpos(src,'select id,target,kind,audience,case when activated')=0 then raise exception 'Review panel changes';end if;
execute replace(src,$old$select id,target,kind,audience,case when activated is null then 'Not activated' when activated+b.days*interval '1 day'>now() then 'Active' else 'Ended' end status,created created_at from private.boosts b$old$,
$new$select b.id,b.target,b.kind,b.audience,b.area,b.days,b.rate,b.decision_note,
case when r='owner' then b.reviewed_content end as creative,
case when b.verdict='Rejected' then 'Rejected' when b.reviewed_content is distinct from to_jsonb(i) or i.id is null then 'Unavailable'
when b.verdict='Pending' then 'Pending' when b.activated is null then 'Approved · awaiting payment' when b.activated+b.days*interval '1 day'>now() then 'Active' else 'Ended' end status,b.created created_at from private.boosts b left join private.ad_inventory i on i.id=b.target and i.owner_id=b.owner_id$new$);
src:=pg_get_functiondef('public.staff_action(text,uuid,text,text)'::regprocedure);
if strpos(src,'elsif task in (''enable_option''')=0 then raise exception 'Review staff changes';end if;
execute replace(src,'elsif task in (''enable_option''',$new$
elsif task in ('approve_ad','reject_ad') and r='owner' then
 update private.boosts b set verdict=case when task='approve_ad' then 'Approved' else 'Rejected' end,decision_note=trim(note)
 where b.id=target_id and (b.verdict='Pending' or (task='reject_ad' and b.verdict='Approved'))
 and (task='reject_ad' or exists(select from private.ad_inventory i where i.id=b.target and i.owner_id=b.owner_id and to_jsonb(i)=b.reviewed_content))
 returning b.owner_id into recipient;
 if not found then raise exception 'Review expired'; end if;
 obj:=target_id;k:='promotion';body:=case when task='approve_ad' then 'Promotion approved. Payment is still required.' else 'Promotion declined.' end||' · '||trim(note);
 elsif task in ('enable_option'$new$);
end $migration$;

create table private.plan_orders(id uuid primary key default gen_random_uuid(),member uuid references public.profiles on delete cascade,
tier text not null,period text not null,amount int not null,created timestamptz default now(),settled timestamptz,expires timestamptz);
revoke all on private.plan_orders from public,anon,authenticated;
create function public.plan_quote(plan text,cycle text) returns integer language plpgsql security definer set search_path='' as $$
declare cost int; m int:=case plan when 'Plus' then 50 when 'Premium' then 80 when 'Super' then 120 end;
begin
cost:=case cycle when 'Weekly' then m*3/10 when 'Monthly' then m when 'Yearly' then m*12*8/10 end;
if auth.uid() is null or cost is null then raise exception 'Invalid plan';end if;
if not exists(select from private.plan_orders where member=auth.uid() and tier=plan and period=cycle and created>now()-interval '1 hour') then
insert into private.plan_orders(member,tier,period,amount) values(auth.uid(),plan,cycle,cost);
end if;
return cost;
end $$;
revoke all on function public.plan_quote from public,anon;
grant execute on function public.plan_quote to authenticated;

create function private.plan_weight(who uuid) returns int stable language sql security definer set search_path='' as $$
 select coalesce(max(case tier when 'Super' then 6 when 'Premium' then 4 else 2 end),0) from private.plan_orders where member=who and settled<=now() and expires>now()
$$;
revoke all on function private.plan_weight from public,anon,authenticated;
create or replace function public.brelap_badge(who uuid) returns text language sql stable security definer set search_path='' as $$
select coalesce((select tier from private.badges where member=who and (tier='gold' or expires>now())),case when private.plan_weight(who)>0 then 'blue' end)
$$;

create function public.seller_card_metrics() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('shop',(select shop_name from public.shop_profiles where user_id=auth.uid() limit 1),
'balance',public.my_shop_statement()->'balances',
'products',(select count(*) from public.products where seller_id=auth.uid()),
'orders',(select count(distinct e->>'order_id') from jsonb_array_elements(public.fixora_parcels()) e where e->>'role'='seller'))
$$;
create function public.my_live_ad(pass_id uuid) returns uuid language sql stable security definer set search_path='' as $$
select b.id from private.live_pass p join private.broadcasts b on b.id=p.room where p.ticket=pass_id and p.member=auth.uid() and b.owner=auth.uid() and b.ended is null
$$;
create function public.member_priority(members uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_object_agg(id,private.plan_weight(id)),'{}') from public.profiles where id=any(members[1:100]) and private.plan_weight(id)>0
$$;
revoke all on function public.member_priority,public.seller_card_metrics,public.my_live_ad from public,anon;
grant execute on function public.member_priority,public.seller_card_metrics,public.my_live_ad to authenticated;
CREATE OR REPLACE FUNCTION public.feed_signals(ids uuid[])
 RETURNS TABLE(post_id uuid, points integer, excluded boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with candidates as materialized (
  select p.id,p.author_id from public.posts p
  where p.id=any(ids[1:12]) and p.visibility='public' and p.post_state='active'
    and p.created_at<=now() and not exists(
      select from public.member_blocks b where
      (b.owner_id=auth.uid() and b.blocked_id=p.author_id) or
      (b.blocked_id=auth.uid() and b.owner_id=p.author_id))
), authors as (select distinct author_id from candidates),
edges as (
  select c.id,c.author_id,l.user_id actor,1 weight from candidates c join public.post_likes l on l.post_id=c.id
  union all select c.id,c.author_id,r.user_id,2 from candidates c join public.post_reposts r on r.post_id=c.id
  union all select c.id,c.author_id,m.author_id,2 from candidates c join public.comments m on m.post_id=c.id
), growth as (
  select g.target,g.actor from authors a join private.feed_first_follow g on g.target=a.author_id
  join public.follows f on f.following_id=g.target and f.follower_id=g.actor
  where g.first_at between now()-interval '30 days' and now()-interval '1 day'
), buyers as (
  select distinct s.seller_id,o.customer_id from authors a
  join private.seller_settlements s on s.seller_id=a.author_id
  join public.orders o on o.id=s.order_id
  where s.kind='sale' and s.settled_at between now()-interval '90 days' and now()
    and o.customer_id<>s.seller_id
    and exists(select from public.order_items i join public.products p on p.id=i.product_id
      where i.order_id=o.id and p.seller_id=s.seller_id)
    and not exists(select from private.seller_settlements r where r.order_id=s.order_id
      and r.seller_id=s.seller_id and r.kind='refund')
), members as materialized (
  select u.id, (u.created_at<=now()-interval '7 days' and
    (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)) mature,
    (coalesce(u.raw_app_meta_data->>'is_test','false')='true'
     or coalesce(u.email,'') ~* '@(example\.(org|com|net)|[^@]+\.(test|invalid))$'
     or coalesce(p.username,'') ~* '^(fixora[._-]*)?(test(er|ing)?|demo|fixture|qa)([._-]*(account|user|vendor|repairer|seller|buyer|bot))?[._0-9-]*$'
     or coalesce(p.full_name,'') ~* '^(fixora )?(test(er|ing)?|demo|fixture|qa)( (account|user|vendor|repairer|seller|buyer|bot))?[ 0-9]*$'
     or u.deleted_at is not null or u.banned_until>now() is true) excluded
  from auth.users u join public.profiles p on p.id=u.id where u.id in
    (select author_id from authors union select actor from edges union select actor from growth union select customer_id from buyers)
), trusted as (
  select id from members where mature and not excluded
), interactions as (
  select e.id,e.actor,max(weight) weight from edges e join trusted t on t.id=e.actor
  where e.actor<>e.author_id group by e.id,e.actor
), affinity as (
  select p.author_id,count(distinct p.id) n from public.posts p join authors a on a.author_id=p.author_id
  where p.post_state='active' and p.visibility='public' and p.created_at between now()-interval '60 days' and now()
    and (exists(select from public.post_likes l where l.post_id=p.id and l.user_id=auth.uid())
      or exists(select from public.saved_posts s where s.post_id=p.id and s.user_id=auth.uid()))
  group by p.author_id
)
select c.id, case when m.excluded then 0 else (
  least(12,round(4*ln(1+coalesce((select sum(weight) from interactions i where i.id=c.id),0))))
  + least(6,round(2*ln(1+(select count(distinct g.actor) from growth g join trusted t on t.id=g.actor where g.target=c.author_id and g.actor<>g.target))))
  + least(7,round(3*ln(1+(select count(*) from buyers b join trusted t on t.id=b.customer_id where b.seller_id=c.author_id))))
  + least(6,2*coalesce(a.n,0)) + private.plan_weight(c.author_id)
  - case when exists(select from public.post_views v where v.post_id=c.id and v.viewer_id=auth.uid()) then 5 else 0 end
)::integer end,m.excluded
from candidates c join members m on m.id=c.author_id left join affinity a on a.author_id=c.author_id
$function$
;
create function private.send_live_plans() returns void language plpgsql security definer set search_path='' as $$
declare event uuid;
begin
for event in update private.broadcasts set remind_at=null where remind_at<=now() and ended is null and started is null and starts>now() returning id loop
insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
select distinct f.follower_id,b.owner,'system','live_plan',event,b.title||' · Scheduled for '||to_char(b.starts at time zone 'UTC','DD Mon HH24:MI')||' GMT',coalesce(b.flyer,p.avatar_url)
from private.broadcasts b join public.follows f on f.following_id=b.owner join public.profiles p on p.id=b.owner
left join public.user_settings s on s.user_id=f.follower_id
where b.id=event and private.audience_allowed(b.owner,f.follower_id) and s.community_notifications is not false
and not exists(select from public.notifications n where n.recipient_id=f.follower_id and n.actor_id=b.owner and n.entity_type='live_plan' and n.created_at>now()-interval '24 hours');
end loop;
end $$;
revoke all on function private.send_live_plans from public,anon,authenticated;
select cron.schedule('scheduled-live-announcements','* * * * *','select private.send_live_plans()');
