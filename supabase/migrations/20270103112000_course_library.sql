create or replace function public.campaign(op text, item uuid default null,segment text default 'Everyone',place text default '',duration int default 3,daily int default 5) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();b private.boosts; a private.boost_items;city text;shops boolean;studies boolean;result jsonb;
begin
 if me is null then raise exception 'Sign in first';end if;
 if op='mine' then return jsonb_build_object('items',(select jsonb_agg(i) from private.boost_items i where i.owner_id=me),'history',(select jsonb_agg(x) from (select c.id,c.target,i.title,c.activated,c.days,c.rate,c.area,c.audience,count(r.viewer) reach,count(*) filter(where r.clicked) clicks from private.boosts c join private.boost_items i on i.id=c.target left join private.boost_reach r on r.boost=c.id where c.owner_id=me group by c.id,i.title order by c.created desc limit 40)x),
 'earnings',(select coalesce(sum(minor),0)/100 from private.digital_receipts where creator=me and not sandbox and paid_at is not null));end if;
 if op='create' then
 select * into a from private.boost_items i where i.id=item and i.owner_id=me;
 if not found or segment not in ('Everyone','Shoppers','Learners') or length(place)>70 or duration not in (1,3,7,14) or daily not in (5,10,25,50) then raise exception 'Invalid promotion';end if;
 insert into private.boosts(owner_id,target,kind,audience,area,days,rate) values(me,item,a.kind,segment,trim(place),duration,daily) returning * into b;return to_jsonb(b);end if;
 if op in ('impression','click') then
 insert into private.boost_reach(boost,viewer) select id,me from private.boosts where id=item and owner_id<>me and activated+make_interval(days=>days)>now() on conflict do nothing;
 if op='impression' then return 'true';end if; end if;
 if op='click' then update private.boost_reach set clicked=true where boost=item and viewer=me;return 'true';end if;
 if op='discover' then
 select lower(location) into city from public.profiles where id=me;
 shops:=exists(select from private.interest where viewer=me and last_visit>now()-interval '30 days');
 studies:=exists(select from public.tutorial_progress where user_id=me and updated_at>now()-interval '30 days');
 -- Smoothed click-through rate with randomized exploration and daily budget weights.
 select c.* into b from private.boosts c join private.boost_items i on i.id=c.target and i.owner_id=c.owner_id
 cross join lateral(select count(*) n,count(*) filter(where clicked) hits from private.boost_reach where boost=c.id) m
 where c.owner_id<>me and c.activated+make_interval(days=>c.days)>now()
 and (c.area='' or strpos(city,lower(c.area))>0) and (c.audience='Everyone' or (shops and c.audience='Shoppers') or (studies and c.audience='Learners'))
 and not exists(select from public.member_blocks where (owner_id=me and blocked_id=c.owner_id) or (owner_id=c.owner_id and blocked_id=me))
 order by (m.hits+1.0)/(m.n+10)*sqrt(c.rate)*(0.65+random())*case when (shops and c.kind='Product') or (studies and c.kind in ('Course','Class')) then 1.5 else 1 end desc limit 1;
 if found then
 select to_jsonb(i)||jsonb_build_object('boost',b.id) into result from private.boost_items i where i.id=b.target;end if;return result;
 end if;raise exception 'Invalid action';
end $$;
create table private.course_saves(member uuid references public.profiles on delete cascade,lesson uuid references public.tutorials on delete cascade,primary key(member,lesson));
revoke all on private.course_saves from anon,public,authenticated;
create function public.course_library(toggle_id uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'Please sign in';end if;
 if toggle_id is not null then
 delete from private.course_saves where member=me and lesson=toggle_id;
 if not found then insert into private.course_saves select me,id from public.tutorials where id=toggle_id and is_published on conflict do nothing;end if;end if;
 return jsonb_build_object('saved',(select jsonb_agg(lesson) from private.course_saves where member=me),'paid',(select jsonb_agg(item) from private.digital_receipts where member=me and creator is not null and not sandbox and paid_at is not null));end $$;
