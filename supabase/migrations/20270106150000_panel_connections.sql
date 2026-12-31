-- Additive report references. Legacy bodies stay intact. The submitter must
-- be able to SELECT the exact target under existing mobile policies.
alter table public.member_requests add column target_type text, add column target_id uuid,
 add constraint report_pair check ((target_id is null and target_type is null) or
 (kind='problem' and target_id is not null and target_type is not null and target_type in ('post','video','comment','product','story','profile','service')));
grant insert(target_type,target_id) on public.member_requests to authenticated;
create function private.check_target() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
 if (new.target_id,new.target_type,new.owner_id) is distinct from (old.target_id,old.target_type,old.owner_id) then raise exception 'Report target is fixed';end if;
 return new;end if;
 if new.target_id is null then return new; end if;
 if auth.uid() is null or new.owner_id is distinct from auth.uid() or new.kind<>'problem' or not(case new.target_type
 when 'post' then exists(select from public.posts where id=new.target_id and post_state='active' and created_at<=now())
 when 'video' then exists(select from public.posts where id=new.target_id and post_state='active' and created_at<=now() and
 (array_to_string(media_types,',') ilike '%video%' or array_to_string(media_urls,',')~* '\.(mp4|mov|webm|m4v)([?,]|$)'))
 when 'story' then exists(select from public.stories where id=new.target_id and expires_at>now())
 when 'comment' then exists(select from public.comments where id=new.target_id)
 when 'profile' then exists(select from public.profiles where id=new.target_id)
 when 'product' then exists(select from public.products where id=new.target_id and is_active)
 when 'service' then exists(select from public.service_offers where id=new.target_id)
 else false end) then raise exception 'Report target unavailable';end if;
 return new;
end $$;
create trigger validate_report before insert or update on public.member_requests for each row execute function private.check_target();

-- Moderation is an overlay. Never publish archived, expired or seller-disabled rows on restore.
create table private.panel_visibility(kind text, item uuid, state text not null check(state in ('hidden','removed')),primary key(kind,item));
create table private.panel_history(id bigint generated always as identity primary key,actor uuid not null,task text not null,
 ticket uuid,kind text,item uuid,reason text not null,created_at timestamptz not null default now());
revoke all on private.panel_visibility,private.panel_history from public,anon,authenticated;
create function private.panel_visible(k text,i uuid) returns boolean language sql security definer stable set search_path='' as $$
 select not exists(select from private.panel_visibility where kind=k and item=i)
$$;
revoke all on function private.panel_visible from public;
grant execute on function private.panel_visible to anon,authenticated;
create policy panel_filter on public.posts as restrictive for select using(private.panel_visible('post',id));
create policy panel_filter on public.products as restrictive for select using(private.panel_visible('product',id));
create policy panel_filter on public.comments as restrictive for select using(private.panel_visible('comment',id));
create policy panel_filter on public.stories as restrictive for select using(private.panel_visible('story',id));
create policy panel_filter on public.service_offers as restrictive for select using(private.panel_visible('service',id));

create view private.panel_tickets as
 with m as (select r.*,regexp_match(r.details,'^Reported item (?:(Profile|Product|Listing|Post|Video) )?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[[:space:]]|$)','i') oldref
 from public.member_requests r)
 select id,owner_id,kind,details,created_at,coalesce(target_type,case when oldref is not null then
 case lower(oldref[1]) when 'profile' then 'profile' when 'product' then 'product' when 'listing' then 'product' when 'video' then 'video'
 else case when oldref[1] is null and exists(select from public.products where id=oldref[2]::uuid and is_active) then 'product' else 'post' end end end) target_type,
 coalesce(target_id,oldref[2]::uuid) target_id, target_id is not null typed from m
 union all select id,reporter,'group',reason,created_at,'group',room,true from fixora_private.group_reports
 union all select id,reporter,kind,reason,created_at,kind,case when kind='order' then target end,false from private.purchase_reports;
revoke all on private.panel_tickets from public,anon,authenticated;

create function private.panel_person(i uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',id,'username',username,'full_name',full_name,'avatar_url',avatar_url) from public.profiles where id=i
$$;
create function private.panel_preview(ticket_id uuid) returns jsonb language plpgsql stable set search_path='' as $$
declare t private.panel_tickets; a uuid; title text; body text; urls text[]; types text[]; price numeric; currency text;
begin
 select * into t from private.panel_tickets where id=ticket_id;
 if t.target_id is null then return null;end if;
 case
 when t.target_type in ('post','video') then select p.author_id,p.body,p.media_urls,p.media_types into a,body,urls,types from public.posts p where p.id=t.target_id and p.post_state='active' and p.created_at<=now() and (t.typed or p.visibility='public');
 when t.target_type='product' then select p.seller_id,p.name,p.description,p.image_urls,p.price,p.currency into a,title,body,urls,price,currency from public.products p where p.id=t.target_id and (t.typed or p.is_active);
 when t.target_type='profile' then select p.id,p.full_name,p.bio into a,title,body from public.profiles p where p.id=t.target_id;
 when t.target_type='comment' then select p.author_id,p.body into a,body from public.comments p where p.id=t.target_id;
 when t.target_type='story' then select coalesce(p.author_id,p.user_id),p.caption,array[p.media_url],array[p.media_type] into a,body,urls,types from public.stories p where p.id=t.target_id and p.expires_at>now();
 when t.target_type='service' then select p.owner_id,p.title,p.details,array[p.image] into a,title,body,urls from public.service_offers p where p.id=t.target_id;
 when t.target_type='group' then select p.admin_id,p.title,p.description,array[p.photo] into a,title,body,urls from fixora_private.message_groups p where p.id=t.target_id;
 else return null;
 end case;
 if a is null then return null;end if;
 return jsonb_build_object('id',t.target_id,'kind',t.target_type,'title',coalesce(title,initcap(t.target_type)),'body',body,'price',price,'currency',currency,'person',private.panel_person(a),'urls',urls,'types',types);
end $$;
revoke all on function private.panel_preview,private.panel_person from public,anon,authenticated;
create table private.panel_options(id uuid primary key default gen_random_uuid(),setting text unique not null check(setting in ('Background refresh','Preload covers')),value boolean not null default true,updated_at timestamptz default now());
insert into private.panel_options(setting) values('Background refresh'),('Preload covers');
revoke all on private.panel_options from public,anon,authenticated;
create function public.brelap_cache_options() returns jsonb language sql security definer stable set search_path='' as $$
 select jsonb_object_agg(setting,value) from private.panel_options
$$;
revoke all on function public.brelap_cache_options from public,anon;
grant execute on function public.brelap_cache_options to authenticated;

-- Keep the original implementation, including role changes, badges and restrictions, private.
alter function public.operations(text,integer,text) set schema private;
alter function public.staff_action(text,uuid,text,text) set schema private;
create function private.panel_sections(r text) returns text[] language sql immutable set search_path='' as $$
select coalesce(array_agg(k),array[]::text[]) from (values
 ('applications','verification'),('orders','support finance'),('repairs','support moderation'),('delivery','support'),('services','support moderation'),
 ('cases','support moderation'),('groups','moderation'),('live','moderation'),('growth','analyst'),('promotions','analyst'),('referrals','analyst'),
 ('wallets','finance'),('monetization','finance analyst'),('newsletters','mail'),('notifications','support mail'),('settings','owner')) s(k,roles)
 where r='owner' or r=any(string_to_array(roles,' '))
$$;
revoke all on function private.panel_sections from public,anon,authenticated;

create function public.operations(section text,days int default 7,term text default '') returns jsonb language plpgsql security definer set search_path='' as $$
declare r text:=private.staff_scope(); result jsonb; start_day date:=current_date-(days-1);needle text:=lower(left(coalesce(term,''),80));
begin
 if r is null or section is null or days is null or days not in (1,7,30) then raise exception 'Access denied';end if;
 if section='overview' then
 result:=private.operations(section,days,term);
 return jsonb_set(result,'{data}',(result->'data')||jsonb_build_object('enabled_sections',private.panel_sections(r),
 'reports',case when r in ('moderation','support','owner') then (select count(*) from private.panel_tickets t where not exists(select from private.decisions where ticket=t.id)) end,
 'products',(select count(*) from public.products where is_active and private.panel_visible('product',id)),
 'summary',jsonb_build_object('new_members',(select count(*) from auth.users where created_at>=start_day),
 'services',(select count(*) from public.service_offers where private.panel_visible('service',id)),
 'public_posts',(select count(*) from public.posts where visibility='public' and post_state='active' and created_at<=now() and private.panel_visible('post',id)),
 'courses',(select count(*) from public.tutorials where is_published),
 'orders',case when r in ('owner','support','finance','analyst') then (select count(*) from public.orders where created_at>=start_day) end,
 'repairs',case when r in ('owner','support','moderation','analyst','finance') then (select count(*) from public.repair_requests where created_at>=start_day) end,
 'deliveries',case when r in ('owner','support','analyst','finance') then (select count(*) from public.delivery_requests where created_at>=start_day) end,
 'pending_applications',case when r in ('owner','verification') then (select count(*) from public.vendor_applications where status='pending') end,
 'subscribers',case when r in ('owner','mail') then (select count(*) from public.email_choices where promotions) end)));
 elsif section='reports' and r in ('owner','moderation','support') then
 select jsonb_agg(x) into result from (
 select t.id,t.owner_id,t.kind,t.details,t.created_at,private.panel_person(t.owner_id) reporter_profile,
 coalesce(t.target_type,t.kind) target_type,t.target_id target_reference,private.panel_preview(t.id) preview,
 case when t.target_type in ('product','post','video','comment','service','story') then coalesce(v.state,'visible') end moderation_state,case when d.ticket is null then 'Open' else 'Resolved' end status,
 (select h.reason from private.panel_history h where h.ticket=t.id order by h.id desc limit 1) last_note
 from private.panel_tickets t left join private.decisions d on d.ticket=t.id
 left join private.panel_visibility v on v.kind=case when t.target_type='video' then 'post' else t.target_type end and v.item=t.target_id
 where position(needle in lower(concat_ws(' ',t.id,t.kind,t.details,t.target_type,t.target_id,t.owner_id,private.panel_person(t.owner_id),v.state,case when d.ticket is null then 'Open' else 'Resolved' end)))>0
 order by (d.ticket is null) desc,t.created_at desc limit 100)x;
 elsif section='audit' and r='owner' and needle<>'' then
 select jsonb_agg(x) into result from (select o.email,h.task action,h.item target,h.ticket,h.reason,h.created_at latest,1 total from private.panel_history h join private.operators o on o.id=h.actor where h.created_at>=start_day and position(needle in lower(concat_ws(' ',o.email,h.task,h.ticket,h.item,h.reason)))>0 order by h.id desc limit 100)x;
 elsif not(section=any(private.panel_sections(r))) then
 return private.operations(section,days,term);
 elsif section='monetization' then
 select jsonb_agg(x) into result from (
 select p.*, (e->>'followers')::bigint followers,(e->>'views')::bigint views_30d,(e->>'business')::boolean approved_business,
 (e->>'eligible')::boolean eligibility,(e->>'waiting')::boolean waitlist,
 (select string_agg(distinct application_type,', ') from public.vendor_applications where user_id=p.id and status='approved') approvals,
 case when r in ('owner','finance') then (select sum(minor)/100.0 from private.digital_receipts where creator=p.id and paid_at is not null and not sandbox) end teaching_ghs,
 case when r in ('owner','finance') then (select string_agg(event_name||' '||currency||' '||(minor/100.0)::numeric(18,2)::text,', ') from
 (select * from private.brelap_finance_events where member=p.id and event_name in ('creator-payout','royalties','live-credit','payout-returned','payment-review') order by recorded_at desc limit 10) b) end recent_ledger
 from (select id,full_name,username,avatar_url,is_verified from public.profiles where position(needle in lower(concat_ws(' ',id,username,full_name)))>0 order by created_at desc limit 100)p
 cross join lateral (select private.earning_progress(p.id) e offset 0) calc)x;
 elsif section='applications' then
 select jsonb_agg(x) into result from (select * from (select id,user_id,business_name,application_type,status,created_at,ghana_card_path,selfie_path from public.vendor_applications) z
 where position(needle in lower((to_jsonb(z)-'ghana_card_path'-'selfie_path')::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='orders' then
 select jsonb_agg(x) into result from (select * from (select o.id,order_number,customer_id customer,(select sum(quantity) from public.order_items where order_id=o.id) items,total,currency,status,created_at from public.orders o) z
 where position(needle in lower(to_jsonb(z)::text))>0 and created_at>=start_day
 order by created_at desc nulls last limit 100)x;
 elsif section='repairs' then
 select jsonb_agg(x) into result from (select * from (select id,device_brand,device_model,issue,customer_id customer,repairer_id repairer,status,quoted_amount,currency,created_at from public.repair_requests) z
 where position(needle in lower(to_jsonb(z)::text))>0 and created_at>=start_day
 order by created_at desc nulls last limit 100)x;
 elsif section='delivery' then
 select jsonb_agg(x) into result from (select * from (select id,service,customer_id customer,status,repair_id,created_at from public.delivery_requests union all select p.id,'Order parcel',null::uuid,stage,null::uuid,o.created_at from private.parcels p join public.orders o on o.id=p.sale where p.demo is null) z
 where position(needle in lower(to_jsonb(z)::text))>0 and created_at>=start_day
 order by created_at desc nulls last limit 100)x;
 elsif section='services' then
 select jsonb_agg(x) into result from (select * from (select id,title,owner_id provider,low,high,not private.panel_visible('service',id) admin_hidden,created_at from public.service_offers) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='cases' then
 select jsonb_agg(x) into result from (select * from (select id,kind,issue,reporter,status,solution,details,created_at from public.order_cases) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='groups' then
 select jsonb_agg(x) into result from (select * from (select g.id,g.title,g.admin_id owner,(select count(*) from fixora_private.group_people where room=g.id and since_epoch is not null) members,(select count(*) from fixora_private.group_reports gr where gr.room=g.id and not exists(select from private.decisions where ticket=gr.id)) open_reports,g.created_at from fixora_private.message_groups g) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='live' then
 select jsonb_agg(x) into result from (select * from (select id,title,owner host,starts,case when ended is not null then 'Ended' when started is null then 'Scheduled' when heartbeat>now()-interval '90 seconds' then 'Live' else 'Inactive' end status,peak,coalesce(started,starts) created_at from private.broadcasts) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='growth' then
 select jsonb_agg(x) into result from (select * from (select d::date as day,(select count(*) from private.invites where sponsor is not null and joined::date=d::date) referrals,(select count(*) from private.boosts where created::date=d::date) boosts,(select count(*) from public.follows where created_at::date=d::date) follows,d created_at from generate_series(start_day::timestamp,current_date::timestamp,interval '1 day') d) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='promotions' then
 select jsonb_agg(x) into result from (select * from (select id,target,kind,audience,case when activated is null then 'Not activated' when activated+b.days*interval '1 day'>now() then 'Active' else 'Ended' end status,created created_at from private.boosts b) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='referrals' then
 select jsonb_agg(x) into result from (select * from (select member,sponsor,joined,joined created_at from private.invites where sponsor is not null) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='newsletters' then
 select jsonb_agg(x) into result from (select * from (select id,template,case when sent is not null then 'SMTP accepted' when stopped then 'Stopped' when not coalesce((select promotions from public.email_choices where member=m.member),false) then 'Opted out' else 'Queued' end status,due scheduled_at,created_at from private.brelap_mail m where template like 'newsletter-%') z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='notifications' then
 select jsonb_agg(x) into result from (select * from (select type,entity_type,created_at::date created_at,count(*) records,count(*) filter(where is_read) opened from public.notifications where created_at>=start_day group by 1,2,3) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='settings' then
 select jsonb_agg(x) into result from (select * from (select id,setting,value,updated_at,updated_at created_at from private.panel_options) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 elsif section='wallets' then
 select jsonb_agg(x) into result from (select * from (select ref reference,member,event_name kind,minor/100.0 amount,currency,recorded_at created_at from private.brelap_finance_events
union all select reference,seller_id,kind,amount,currency,settled_at from private.seller_settlements
union all select ref,creator,'Paid teaching receipt',minor/100.0,'GHS',paid_at from private.digital_receipts where not sandbox and paid_at is not null
union all select null,member,'Gift balance',balance,'credits',null from private.gift_credits) z
 where position(needle in lower(to_jsonb(z)::text))>0 
 order by created_at desc nulls last limit 100)x;
 else raise exception 'Access denied';end if;
 return jsonb_build_object('role',r,'data',coalesce(result,'[]'::jsonb));
end $$;
revoke all on function public.operations from public,anon,authenticated,service_role;
create function public.staff_action(task text,target_id uuid default null,note text default '',email_address text default '') returns void
language plpgsql security definer set search_path='' as $$
declare r text:=private.staff_scope(); actor_id uuid:=current_setting('brelap.operator',true)::uuid;
 t private.panel_tickets; recipient uuid; body text; k text; obj uuid; ticket_id uuid; prev text;
begin
 if r is null or task is null or note is null or length(trim(note)) not between 1 and 600 then raise exception 'Access denied';end if;
 if task in ('role','suspended','restricted','restore','banned','gold','blue','revoke') then
 perform private.staff_action(task,target_id,note,email_address);
 insert into private.panel_history(actor,task,item,reason) values(actor_id,task,target_id,trim(note));
 return;
 end if;
 if target_id is null then raise exception 'Access denied';end if;
 perform pg_advisory_xact_lock(hashtextextended(target_id::text,154));
 if task in ('reply','resolve_report','hide_target','restore_target','remove_target') and r in ('support','owner','moderation') then
 select * into t from private.panel_tickets where id=staff_action.target_id;
 if not found then raise exception 'Missing report';end if;
 ticket_id:=target_id;obj:=t.target_id;k:=case when t.target_type='video' then 'post' else t.target_type end;
 if task in ('reply','resolve_report') then
 if exists(select from private.decisions where ticket=t.id) then raise exception 'Report already resolved';end if;
 if task='resolve_report' then
 if t.kind='deletion' then raise exception 'Access denied';end if;
 insert into private.decisions(ticket) values(t.id);
 end if;
 recipient:=t.owner_id;body:=case when task='reply' then 'Brelap support · ' else 'Report resolved · ' end||trim(note);
 else
 if r not in ('moderation','owner') or k is null or k not in ('post','comment','story','product','service') or obj is null or
 (task='remove_target' and r<>'owner') then raise exception 'Access denied';end if;
 perform pg_advisory_xact_lock(hashtextextended(k||obj::text,155));
 select state into prev from private.panel_visibility where kind=k and item=obj;
 if task='restore_target' then
 if prev is null or (prev='removed' and r<>'owner') then raise exception 'Access denied';end if;
 delete from private.panel_visibility where kind=k and item=obj;
 else
 if private.panel_preview(t.id) is null or prev='removed' or (prev='hidden' and task='hide_target') then raise exception 'Access denied';end if;
 insert into private.panel_visibility values(k,obj,case when task='hide_target' then 'hidden' else 'removed' end)
 on conflict(kind,item) do update set state=excluded.state;
 end if;
 end if;
 elsif task in ('case_review','case_resolve') and r in ('owner','support','moderation') then
 update public.order_cases set status=case task when 'case_review' then 'Under review' else 'Resolved' end
 where id=target_id and (status='Submitted' or (task='case_resolve' and status='Under review')) returning reporter into recipient;
 if not found then raise exception 'Access denied';end if;
 body:='Brelap case update · '||trim(note);obj:=target_id;k:='case';
 elsif task in ('approve_application','reject_application') and r='owner' then
 update public.vendor_applications set status=case task when 'approve_application' then 'approved' else 'rejected' end
 where id=target_id and status='pending' and (task='reject_application' or
 (ghana_card_path like user_id::text||'/%' and selfie_path like user_id::text||'/%' and ghana_card_path<>selfie_path and
 (select count(*) from storage.objects where bucket_id='verification-documents' and name in (ghana_card_path,selfie_path))=2))
 returning user_id into recipient;
 if not found then raise exception 'Identity evidence required';end if;
 obj:=target_id;k:='application';body:='Application '||case task when 'approve_application' then 'approved' else 'rejected' end||' · '||trim(note);
 elsif task in ('enable_option','disable_option') and r='owner' then
 update private.panel_options set value=(task='enable_option'),updated_at=now() where id=target_id and value<>(task='enable_option');
 if not found then raise exception 'Access denied';end if;
 obj:=target_id;k:='option';
 else raise exception 'Access denied';end if;
 insert into private.staff_events(actor,action,target) values(actor_id,task,target_id);
 insert into private.panel_history(actor,task,ticket,kind,item,reason) values(actor_id,task,ticket_id,k,obj,trim(note));
 if recipient is not null then
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message) values(recipient,'system','account',recipient,body);
 insert into private.brelap_mail(member,template,event_key,route,reference,marketing,critical)
 values(recipient,'staff-response',gen_random_uuid()::text,'/profile/help',body,false,true);
 end if;
end $$;
revoke all on function public.staff_action from public,anon,authenticated,service_role;
revoke all on function private.staff_action,private.operations from public,anon,authenticated,service_role;

