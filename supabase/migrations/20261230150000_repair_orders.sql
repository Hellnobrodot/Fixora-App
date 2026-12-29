create table public.service_offers(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
 title text not null check(length(trim(title)) between 3 and 90), details text not null check(length(details)<=1200),
 image text, low numeric(12,2), high numeric(12,2), created_at timestamptz default now(),
 check((low is not null and low>0 and low<1000000000 and (high is null or high between low and 1000000000))
 or (low is null and high is null and title in ('All phone repairs','Samsung repairs','Apple repairs','Laptop repairs','Tablet repairs','Accessories & setup'))));
alter table public.service_offers enable row level security;
grant select,delete,insert(title,details,image,low,high) on public.service_offers to authenticated;
create policy browse on public.service_offers for select to authenticated using(not exists(select from public.member_blocks b where b.blocked_id=service_offers.owner_id));
create policy publish on public.service_offers for insert to authenticated with check(owner_id=auth.uid() and exists(select from public.vendor_applications where user_id=auth.uid() and status='approved' and application_type in ('vendor','repairer')));
create policy remove on public.service_offers for delete to authenticated using(owner_id=auth.uid());

alter table public.repair_requests drop constraint repair_requests_status_check,
 add check(status in ('requested','matching','accepted','diagnosing','quoted','approved','handover','delivery','received','in_progress','ready','not_fixed','completed','cancelled','rejected')),
 add column reason text, add column offer_id uuid references public.service_offers on delete set null;
drop policy "Participants update repair requests" on public.repair_requests;
grant insert(offer_id) on public.repair_requests to authenticated;
create function private.start_repair() returns trigger language plpgsql set search_path='' as $$
begin
 if new.repairer_id=new.customer_id or (new.offer_id is not null and not exists(select from public.service_offers where id=new.offer_id and owner_id=new.repairer_id)) then raise exception 'Invalid provider'; end if;
 new.status:='requested';new.reason:=null;new.quoted_amount:=null;new.currency:='GHS';new.created_at:=now();new.updated_at:=now();return new;
end $$;
create trigger start_repair before insert on public.repair_requests for each row execute function private.start_repair();

create function public.repair_step(job uuid, next_state text, amount numeric default null, explanation text default null) returns public.repair_requests language plpgsql security definer set search_path='' as $$
declare r public.repair_requests; actor uuid:=auth.uid(); allowed boolean:=false;
begin
 select * into r from public.repair_requests where id=job and actor in(customer_id,repairer_id) for update;
 if not found then raise exception 'Request unavailable';end if;
 if actor=r.repairer_id then
 allowed:=case
 when r.status in ('requested','matching') then next_state in ('accepted','rejected')
 when r.status in ('accepted','diagnosing') then next_state in ('quoted','rejected')
 when r.status in ('handover','delivery') then next_state='received'
 when r.status='received' then next_state='in_progress'
 when r.status='in_progress' then next_state in ('ready','not_fixed')
 else false end;
 else
 allowed:=case
 when r.status in ('requested','matching','accepted','approved','diagnosing') then next_state='cancelled' or (r.status='approved' and next_state='handover')
 when r.status='quoted' then next_state='cancelled' or (next_state='approved' and r.quoted_amount>0)
 when r.status='ready' then next_state='completed'
 else false end;
 end if;
 if allowed is not true then raise exception 'Refresh this request before continuing';end if;
 if next_state='quoted' then
 if amount is null or round(amount,2)<=0 or amount>=1000000000 then raise exception 'Enter a valid price'; end if;
 r.quoted_amount:=round(amount,2);
 end if;
 if next_state='not_fixed' and length(trim(coalesce(explanation,''))) not between 3 and 1000 then raise exception 'Explain why the repair could not be completed'; end if;
 update public.repair_requests set status=next_state,quoted_amount=r.quoted_amount,reason=case when next_state='not_fixed' then trim(explanation) end,updated_at=now() where id=job returning * into r;
 return r;
end $$;
revoke all on function public.repair_step from public,anon;
grant execute on function public.repair_step to authenticated;
alter table public.delivery_requests add column repair_id uuid references public.repair_requests on delete cascade;
grant insert(repair_id) on public.delivery_requests to authenticated;
create function private.link_delivery() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.repair_id is null then return new;end if;
 if tg_op='INSERT' then
 update public.repair_requests set status='delivery',updated_at=now() where id=new.repair_id and status='approved' and customer_id=new.customer_id and customer_id=auth.uid() and new.service='Delivery';
 elsif new.status='cancelled' and old.status<>'cancelled' then
 update public.repair_requests set status='approved',updated_at=now() where id=new.repair_id and status='delivery';
 else return new;end if;
 if not found then raise exception 'Check repair status';end if;
 return new;
end $$;
create trigger link_delivery after insert or update of status on public.delivery_requests for each row execute function private.link_delivery();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('order-evidence','order-evidence',false,31457280,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']);
create policy evidence_upload on storage.objects for insert to authenticated with check(bucket_id='order-evidence' and (storage.foldername(name))[1]=auth.uid()::text);
create table public.order_cases(
 id uuid primary key default gen_random_uuid(), reporter uuid default auth.uid() not null references public.profiles on delete cascade,
 ref uuid not null, kind text not null, issue text not null, details text not null check(length(trim(details)) between 5 and 2000), solution text not null,
 evidence text check(evidence like reporter::text||'/%'), created_at timestamptz default now(), status text default 'Submitted');
alter table public.order_cases enable row level security;
grant select,insert(ref,kind,issue,details,solution,evidence) on public.order_cases to authenticated;
create policy own on public.order_cases for select to authenticated using(reporter=auth.uid());
create function private.case_access(k text,r uuid) returns boolean language sql stable security definer set search_path='' as $$
select case k when 'repair' then exists(select from public.repair_requests where id=r and auth.uid() in(customer_id,repairer_id))
 when 'order' then exists(select from public.orders where id=r and customer_id=auth.uid()) or exists(select from private.parcels where sale=r and seller=auth.uid())
 when 'delivery' then exists(select from public.delivery_requests where id=r and customer_id=auth.uid()) else false end $$;
create policy report on public.order_cases for insert to authenticated with check(reporter=auth.uid() and private.case_access(kind,ref));
create function public.business_metrics() returns jsonb language sql stable security definer set search_path='' as $$
with business as (
 select o.id, o.customer_id,o.created_at,p.id product,i.quantity qty,i.unit_price*i.quantity value,o.currency,
 (o.status in ('delivered','completed') or x.stage='delivered') fulfilled, 'Shop' channel
 from public.order_items i join public.orders o on o.id=i.order_id join public.products p on p.id=i.product_id
 left join private.parcels x on x.sale=o.id and x.seller=p.seller_id
 where p.seller_id=auth.uid() and x.demo is null and o.status not in ('cancelled','refunded')
 union all
 select id,customer_id,created_at,offer_id,1,quoted_amount,currency,status in ('ready','completed'),'Repairs'
 from public.repair_requests where repairer_id=auth.uid() and status not in ('rejected','cancelled')
), facts as (
 select b.*,case when upper(u.raw_user_meta_data->>'country') ~ '^[A-Z]{2}$' then upper(u.raw_user_meta_data->>'country') else 'XX' end country
 from business b left join auth.users u on b.customer_id=u.id where b.created_at>=date_trunc('month',now())-interval '11 months'
)
select jsonb_build_object('sales',(select jsonb_agg(t) from (
 select channel,currency,product,to_char(created_at,'YYYY-MM-DD') as day,sum(qty) units,sum(value) amount from facts where fulfilled group by 1,2,3,4)t),
 'regions',(select jsonb_agg(t) from (select channel,currency,country,to_char(created_at,'YYYY-MM-DD') as day,count(distinct id) orders from facts group by 1,2,3,4)t))
$$;
create function public.trending_sellers() returns table(id uuid,username text,avatar_url text) language sql stable security definer set search_path='' as $$
select p.id,p.username::text,p.avatar_url from private.parcels x join public.profiles p on p.id=x.seller join public.orders o on o.id=x.sale
where not exists(select from public.member_blocks b where b.owner_id=auth.uid() and b.blocked_id=p.id) and x.demo is null and o.created_at>now()-interval '30 days' and o.status not in ('cancelled','refunded') and o.customer_id<>p.id
group by p.id order by count(distinct o.customer_id) desc,count(*) desc limit 10
$$;
revoke all on function public.business_metrics,public.trending_sellers from public,anon;
grant execute on function public.business_metrics,public.trending_sellers to authenticated;
-- Only the signed-in role can use these tables, and the server owns timestamps and case status.
revoke all on public.service_offers,public.order_cases from public,anon,authenticated;
grant select,delete,insert(title,details,image,low,high) on public.service_offers to authenticated;
grant select,insert(ref,kind,issue,details,solution,evidence) on public.order_cases to authenticated;
revoke update,delete,truncate on public.repair_requests from public,anon,authenticated;
create function private.repair_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); recipient uuid; msg text;
begin
 if tg_op='UPDATE' and new.status=old.status then return new;end if;
 recipient:=case when actor=new.repairer_id then new.customer_id else new.repairer_id end;
 msg:=case new.status when 'requested' then 'New repair request' when 'accepted' then 'Repair request accepted · quote pending'
 when 'quoted' then 'Review your repair quote · '||new.currency||' '||new.quoted_amount
 when 'approved' then case when tg_op='UPDATE' and old.status='delivery' then 'Delivery cancelled · awaiting handover choice' else 'Quote approved' end
 when 'handover' then 'Customer will hand over the device in person' when 'delivery' then 'Fixora Delivery requested'
 when 'received' then 'Device received by the repairer' when 'in_progress' then 'Fixing your device' when 'ready' then 'Device fixed · ready for collection'
 when 'not_fixed' then 'Device not fixed · see repair details' else 'Repair · '||replace(new.status,'_',' ') end;
 if recipient is not null then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(recipient,actor,'repair_update','repair',new.id,msg);
 end if;
 return new;
end $$;
drop trigger fixora_activity on public.repair_requests;
create trigger fixora_activity after insert or update on public.repair_requests for each row execute function private.repair_notice();
create function private.case_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or old.status is distinct from new.status then
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
 values(new.reporter,case when new.kind='repair' then 'repair_update' else 'order_update' end,'support_'||new.kind,new.ref,'Support case · '||new.status);
 end if;
 return new;
end $$;
create trigger case_alert after insert or update of status on public.order_cases for each row execute function private.case_notice();
create index repair_assigned_time on public.repair_requests(repairer_id,created_at desc);
create index offer_owner_time on public.service_offers(owner_id,created_at desc);
create index cases_owner_ref on public.order_cases(reporter,ref);
create index delivery_repair on public.delivery_requests(repair_id) where repair_id is not null;
