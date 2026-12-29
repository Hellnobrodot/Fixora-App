-- Keep creator videos private. Only the cover is public.
create function public.can_teach() returns boolean language sql stable security definer set search_path='' as $$
select exists(select from public.vendor_applications where user_id=auth.uid() and status='approved' and application_type in ('vendor','repairer'))
$$;
create table private.lesson_files(lesson uuid primary key references public.tutorials, object_name text unique not null);
create table private.boosts(id uuid primary key default gen_random_uuid(),owner_id uuid not null,target uuid not null,kind text not null,audience text not null,area text not null,days int not null,rate int not null,created timestamptz default now(),activated timestamptz);
create table private.digital_receipts(ref text primary key default 'FX-'||gen_random_uuid(),member uuid not null,item uuid not null,creator uuid,minor bigint not null check(minor>0),sandbox boolean not null,paid_at timestamptz,checkout text,unique(member,item,sandbox));
create table private.boost_reach(boost uuid references private.boosts,viewer uuid not null,clicked boolean default false,primary key(boost,viewer));
revoke all on private.boosts,private.digital_receipts,private.lesson_files,private.boost_reach from public,anon,authenticated;
revoke insert,update,delete on public.tutorials from authenticated,anon;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('academy-media','academy-media',false,50000000,array['video/mp4']);
create function public.course_access(course uuid) returns text language sql stable security definer set search_path='' as $$
 select f.object_name from private.lesson_files f join public.tutorials t on t.id=f.lesson where f.lesson=course and t.is_published and
 (t.author_id=auth.uid() or (coalesce(t.starts_at,now())<=now() and (t.price=0 or exists(select from private.digital_receipts r where r.item=t.id and r.member=auth.uid() and not r.sandbox and r.paid_at is not null))))
$$;
create function public.course_readable(object_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from private.lesson_files where object_name=object_path and public.course_access(lesson)=object_name)
$$;
create policy academy_insert on storage.objects for insert to authenticated with check(bucket_id='academy-media' and (storage.foldername(name))[1]=auth.uid()::text and public.can_teach());
create policy academy_read on storage.objects for select to authenticated using(bucket_id='academy-media' and public.course_readable(name));
create function public.publish_course(headline text,details text,cover text,video_path text,fee numeric,minutes int,starts timestamptz default null) returns uuid language plpgsql security definer set search_path='' as $$
declare k uuid:=gen_random_uuid();
begin
 if not public.can_teach() or not exists(select from storage.objects where bucket_id='academy-media' and name=video_path and owner_id=auth.uid()::text) or
 coalesce(length(trim(headline)),0) not between 3 and 100 or coalesce(length(trim(details)),0) not between 10 and 3000 or
 fee is null or fee<0 or fee>100000 or round(fee,2)<>fee or minutes is null or minutes not between 1 and 600 or starts<=now()
 or coalesce(cover,'') not like 'https://epnlgpakpkydkcfhjohl.supabase.co/storage/v1/object/public/product-media/'||auth.uid()::text||'/%'
 then raise exception 'Check your approval, cover, video, class date and price';end if;
 insert into public.tutorials(id,author_id,slug,title,description,cover_url,content,price,currency,duration_minutes,is_published,kind,starts_at,category,difficulty)
 values(k,auth.uid(),'course-'||k,trim(headline),trim(details),cover,'',fee,'GHS',minutes,true,case when starts is null then 'Course' else 'Class' end,starts,'Tech','All levels');
 insert into private.lesson_files values(k,video_path);return k;
end $$;
create view private.boost_items as
select id,seller_id owner_id,'Product' kind,name title,image_urls[1] cover from public.products where is_active and stock_quantity>0 and (not auction_enabled or auction_ends_at>now())
union all select t.id,t.author_id,t.kind,t.title,t.cover_url from public.tutorials t join private.lesson_files f on f.lesson=t.id where t.is_published
union all select id,author_id,'Post',coalesce(nullif(left(body,100),''),'Community post'),media_urls[1] from public.posts where visibility='public' and post_state='active' and created_at<=now();
revoke all on private.boost_items from public,anon,authenticated;
create function public.campaign(op text, item uuid default null,segment text default 'Everyone',place text default '',duration int default 3,daily int default 5) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();b private.boosts; a private.boost_items;city text;shops boolean;studies boolean;result jsonb;
begin
 if me is null then raise exception 'Sign in first';end if;
 if op='mine' then return jsonb_build_object('items',(select jsonb_agg(i) from private.boost_items i where i.owner_id=me),'history',(select jsonb_agg(x) from (select c.id,i.title,c.activated,c.days,c.rate,c.area,c.audience,count(r.viewer) reach,count(*) filter(where r.clicked) clicks from private.boosts c join private.boost_items i on i.id=c.target left join private.boost_reach r on r.boost=c.id where c.owner_id=me group by c.id,i.title order by c.created desc limit 40)x),
 'earnings',(select coalesce(sum(minor),0)/100 from private.digital_receipts where creator=me and not sandbox and paid_at is not null));end if;
 if op='create' then
 select * into a from private.boost_items i where i.id=item and i.owner_id=me;
 if not found or segment not in ('Everyone','Shoppers','Learners') or length(place)>70 or duration not in (1,3,7,14) or daily not in (5,10,25,50) then raise exception 'Invalid promotion';end if;
 insert into private.boosts(owner_id,target,kind,audience,area,days,rate) values(me,item,a.kind,segment,trim(place),duration,daily) returning * into b;return to_jsonb(b);end if;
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
 if found then insert into private.boost_reach(boost,viewer) values(b.id,me) on conflict do nothing;
 select to_jsonb(i)||jsonb_build_object('boost',b.id) into result from private.boost_items i where i.id=b.target;end if;return result;
 end if;raise exception 'Invalid action';
end $$;
alter function public.paystack_session(text,uuid,boolean,uuid,int,text,text,bigint) rename to legacy_checkout;
create function public.paystack_session(op text,account uuid,testing boolean,order_key uuid default null,units int default null,reference_id text default null,hosted text default null,amount_minor bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p private.digital_receipts; amount bigint; seller uuid;
begin
 if op='start' and (exists(select from private.boosts where id=order_key) or exists(select from private.lesson_files where lesson=order_key)) then
 if account is null or units is not null then raise exception 'Invalid checkout';end if;
 select price*100,author_id into amount,seller from public.tutorials where id=order_key and author_id<>account and is_published and price>0 and currency='GHS';
 if not found then select b.days*b.rate*100 into amount from private.boosts b join private.boost_items i on i.id=b.target and i.owner_id=account where b.id=order_key and b.owner_id=account;end if;
 if amount is null then raise exception 'Unavailable';end if;
 insert into private.digital_receipts(member,item,minor,creator,sandbox) values(account,order_key,amount,seller,testing) on conflict(member,item,sandbox) do update set member=excluded.member returning * into p;
 elsif exists(select from private.digital_receipts where ref=reference_id) then
 select * into p from private.digital_receipts where ref=reference_id and sandbox=testing and (member=account or (account is null and op='settle')) for update;
 if not found then raise exception 'Invalid payment'; end if;
 if op='link' then update private.digital_receipts set checkout=hosted where ref=p.ref returning * into p;
 elsif op='settle' and amount_minor=p.minor then
 if p.paid_at is null then
 update private.digital_receipts set paid_at=now() where ref=p.ref returning * into p;
 if not testing and p.creator is null then update private.boosts set activated=now() where id=p.item and activated is null;end if;
 end if;
 elsif op<>'status' then raise exception 'Invalid transaction'; end if;
 else return public.legacy_checkout(op,account,testing,order_key,units,reference_id,hosted,amount_minor);end if;
 return jsonb_build_object('ref',p.ref,'amount',p.minor,'url',p.checkout,'paid',p.paid_at is not null,'test',p.sandbox);
end $$;
revoke all on function public.paystack_session(text,uuid,boolean,uuid,int,text,text,bigint),public.legacy_checkout(text,uuid,boolean,uuid,int,text,text,bigint) from public,anon,authenticated;
grant execute on function public.paystack_session(text,uuid,boolean,uuid,int,text,text,bigint) to service_role;
