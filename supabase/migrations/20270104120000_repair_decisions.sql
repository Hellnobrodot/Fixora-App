alter table public.repair_requests add column proof_paths text[];
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('repair-evidence','repair-evidence',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy repair_proof_upload on storage.objects for insert to authenticated with check(
 bucket_id='repair-evidence' and exists(select 1 from public.repair_requests r
 where r.id::text=split_part(name,'/',1) and r.repairer_id=auth.uid() and (r.status in ('requested','matching','accepted','diagnosing') or r.counter_amount is not null)));
create policy repair_proof_read on storage.objects for select to authenticated using(
 bucket_id='repair-evidence' and exists(select 1 from public.repair_requests r where r.id::text=split_part(name,'/',1)
 and (r.repairer_id=auth.uid() or (r.customer_id=auth.uid() and name=any(r.proof_paths) and r.status='rejected'))));
create policy repair_proof_cleanup on storage.objects for delete to authenticated using(
 bucket_id='repair-evidence' and owner_id=auth.uid()::text and exists(select 1 from public.repair_requests r
 where r.id::text=split_part(name,'/',1) and r.repairer_id=auth.uid() and r.proof_paths is null));
create or replace function private.start_repair() returns trigger language plpgsql set search_path='' as $$
begin
 if new.repairer_id=new.customer_id or (new.offer_id is not null and not exists(select from public.service_offers where id=new.offer_id and owner_id=new.repairer_id)) then raise exception 'Invalid provider'; end if;
 new.proof_paths:=null;new.counter_amount:=null;new.workshop:=null;new.dispatch:=null;new.status:='requested';new.reason:=null;new.quoted_amount:=null;new.currency:='GHS';new.created_at:=now();new.updated_at:=now();return new;
end $$;
create or replace function public.repair_step(job uuid, next_state text, amount numeric default null, explanation text default null) returns public.repair_requests language plpgsql security definer set search_path='' as $$
declare r public.repair_requests; actor uuid:=auth.uid(); allowed boolean:=false;
begin
 select * into r from public.repair_requests where id=job and actor in(customer_id,repairer_id) for update;
 if not found then raise exception 'Request unavailable';end if;
 if r.status='quoted' and next_state='counter' and actor=r.customer_id and r.counter_amount is null then
   if amount is null or round(amount,2)<=0 or round(amount,2)>=r.quoted_amount then raise exception 'Enter a positive offer below the quote';end if;
   update public.repair_requests set counter_amount=round(amount,2),updated_at=now() where id=job returning * into r;
   return r;
 end if;
 if actor=r.repairer_id then
 allowed:=case
 when r.status in ('requested','matching') then next_state in ('accepted','rejected')
 when r.status in ('accepted','diagnosing') then next_state in ('quoted','rejected')
 when r.status in ('handover','delivery') then next_state='received'
 when r.status='quoted' and r.counter_amount is not null then next_state in ('approved','quoted','rejected')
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
 if next_state='approved' then
   if actor=r.repairer_id then r.quoted_amount:=r.counter_amount;end if;
   if amount is not null and r.quoted_amount is distinct from amount then raise exception 'The price changed. Review the latest offer.'; end if;
   r.workshop:=coalesce((select location from private.job_address a where a.job=r.id),(select service_area from public.repairer_profiles where user_id=r.repairer_id));
 end if;
 if next_state='handover' then
   r.dispatch:=case when explanation in ('Bus','Rider') then explanation else 'In person' end;
 end if;
 if next_state in ('cancelled','rejected') and (length(trim(explanation))>500 or length(regexp_replace(coalesce(explanation,''),'[[:space:]]','','g'))<3) then raise exception 'Enter a reason with 3 to 500 characters';end if;
 if next_state='quoted' then
 if length(trim(coalesce(explanation,''))) between 5 and 250 then
 insert into private.job_address values(r.id,trim(explanation)) on conflict on constraint job_address_pkey do update set location=excluded.location;
 end if;
 if amount is null or round(amount,2)<=0 or amount>=1000000000 then raise exception 'Enter a valid price'; end if;
 r.quoted_amount:=round(amount,2);
 end if;
 if next_state='not_fixed' and length(trim(coalesce(explanation,''))) not between 3 and 1000 then raise exception 'Explain why the repair could not be completed'; end if;
 update public.repair_requests set counter_amount=null,workshop=r.workshop,dispatch=r.dispatch,status=next_state,quoted_amount=r.quoted_amount,reason=case when next_state in ('not_fixed','rejected','cancelled') then trim(explanation) end,updated_at=now() where id=job returning * into r;
 return r;
end $$;
create or replace function private.repair_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); recipient uuid; msg text;
begin
 if tg_op='UPDATE' and new.status=old.status and new.counter_amount is not distinct from old.counter_amount then return new;end if;
 recipient:=case when actor=new.repairer_id then new.customer_id else new.repairer_id end;
 msg:=case new.status when 'requested' then left(new.issue,72)||' · Are you available to repair this '||lower(new.device_category)||'?'
 when 'cancelled' then 'Request cancelled · '||left(new.reason,110) when 'rejected' then 'Repair declined · '||left(new.reason,110) when 'accepted' then 'Repair request accepted · quote pending'
 when 'quoted' then case when new.counter_amount is null then 'Review your repair quote · GH₵ '||new.quoted_amount else 'New customer offer · GH₵ '||new.counter_amount end
 when 'approved' then case when tg_op='UPDATE' and old.status='delivery' then 'Delivery cancelled · awaiting handover choice' else 'Price agreed · GH₵ '||new.quoted_amount||' · View handover details' end
 when 'handover' then case when new.dispatch in ('Bus','Rider') then 'Device on the way by '||lower(new.dispatch) else 'Customer will hand over the device in person' end when 'delivery' then 'Fixora Delivery requested'
 when 'received' then 'Device received by the repairer' when 'in_progress' then 'Fixing your device' when 'ready' then 'Device fixed · ready for collection'
 when 'not_fixed' then 'Device not fixed · see repair details' else 'Repair · '||replace(new.status,'_',' ') end;
 if recipient is not null then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(recipient,actor,'repair_update','repair',new.id,msg);
 end if;
 return new;
end $$;

create function public.decide_repair(job uuid,expected text,decision text,explanation text default null,photos text[] default '{}')
returns public.repair_requests language plpgsql security definer set search_path='' as $$
declare r public.repair_requests;
begin
 select * into r from public.repair_requests where id=job and auth.uid() in(customer_id,repairer_id) for update;
 if not found or r.status is distinct from expected or decision not in ('accepted','cancelled','rejected') then raise exception 'This request changed. Open it again.';end if;
 if cardinality(photos)>0 then
 if decision<>'rejected' or auth.uid()<>r.repairer_id or cardinality(photos)>2 or exists(
 select from unnest(photos) as f(path) where not exists(select from storage.objects o where o.bucket_id='repair-evidence'
 and o.owner_id=auth.uid()::text and o.name=f.path and split_part(o.name,'/',1)=job::text))
 then raise exception 'Upload up to two photos for this request';end if;
 update public.repair_requests set proof_paths=photos where id=job;
 end if;
 return public.repair_step(job,decision,null,explanation);
end $$;
revoke all on function public.decide_repair from public,anon;
grant execute on function public.decide_repair to authenticated;
