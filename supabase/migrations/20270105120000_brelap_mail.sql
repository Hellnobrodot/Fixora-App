create table public.email_choices (
 member uuid primary key default auth.uid() references public.profiles on delete cascade,
 updates boolean not null default true,
 promotions boolean not null default false,
 opted_at timestamptz
);
alter table public.email_choices enable row level security;
revoke all on public.email_choices from public,anon,authenticated;
grant select,insert(member,updates,promotions),update(updates,promotions,member) on public.email_choices to authenticated;
create policy own_email on public.email_choices for all to authenticated using(auth.uid()=member) with check(auth.uid()=member);
create function private.mail_consent() returns trigger language plpgsql set search_path='' as $$
begin
 if new.promotions and (tg_op='INSERT' or not old.promotions) then new.opted_at:=now();
 elsif not new.promotions then new.opted_at:=null;end if;
 return new;
end $$;
create trigger mail_consent before insert or update on public.email_choices for each row execute function private.mail_consent();

create table private.brelap_mail(
 id uuid primary key default gen_random_uuid(), member uuid not null references auth.users(id) on delete cascade,
 template text not null,event_key text not null,route text not null check(route ~ '^/[a-zA-Z0-9/?=_&-]+$' and route not like '//%'),
 amount text,reference text,marketing boolean not null,critical boolean not null,
 created_at timestamptz not null default now(), due timestamptz not null default now(),
 attempts int not null default 0, lease uuid, sent timestamptz, stopped boolean not null default false,
 unique(member,template,event_key)
);
revoke all on private.brelap_mail from public,anon,authenticated;
create index mail_pending on private.brelap_mail(due) where sent is null and not stopped;
create function private.enqueue_brelap(who uuid,t text,k text,path text,amt text default null,ref text default null)
returns void language plpgsql security definer set search_path='' as $$
declare promo boolean:=t in ('welcome','approved','repairer','first-post','live','saved','followers','newsletter-workshop','newsletter-market','newsletter-academy');
essential boolean:=t in ('security','first-payment','client-payment','creator-payout','shop-credit','teaching-credit','class-credit','payout-sent','refund','payment-review','payout-returned','royalties','live-credit');
begin
 if who is null or k is null or path is null or (essential and t<>'security' and (amt is null or ref is null)) then return;end if;
 if promo and not exists(select from public.email_choices where member=who and promotions) then return; end if;
 if not essential and not promo and exists(select from public.email_choices where member=who and not updates) then return;end if;
 insert into private.brelap_mail(member,template,event_key,route,amount,reference,marketing,critical)
 values(who,t,k,path,amt,ref,promo,essential) on conflict do nothing;
end $$;
revoke all on function private.enqueue_brelap from public,anon,authenticated;
create function private.mail_events() returns trigger language plpgsql security definer set search_path='' as $$
declare k text; path text; m uuid; t text; amount_text text;
begin
 case tg_table_name
 when 'email_choices' then
 if new.promotions and (tg_op='INSERT' or not old.promotions) then
 perform private.enqueue_brelap(new.member,'welcome','once','/profile');
 end if;
 if not new.promotions or not new.updates then update private.brelap_mail set stopped=true where member=new.member and sent is null and not critical and ((marketing and not new.promotions) or (not marketing and not new.updates));end if;
 when 'signin_history' then
 perform private.enqueue_brelap(new.owner,'security',new.session_key::text,'/profile/controls');
 when 'vendor_applications' then
 if new.status='approved' then perform private.enqueue_brelap(new.user_id,case when new.application_type='vendor' then 'approved' else 'repairer' end,new.id::text,'/profile');end if;
 when 'repair_requests' then
 if tg_op='UPDATE' and new.status=old.status and new.quoted_amount is not distinct from old.quoted_amount then return new;end if;
 k:=new.id::text;path:='/repair-orders?id='||k;
 if new.status='requested' then perform private.enqueue_brelap(new.repairer_id,'request',k,path);
 elsif new.status='accepted' and not exists(select from public.repair_requests where repairer_id=new.repairer_id and id<>new.id and status not in ('requested','matching','rejected','cancelled')) then perform private.enqueue_brelap(new.repairer_id,'first-job','once',path);
 elsif new.status='ready' then
 perform private.enqueue_brelap(new.customer_id,'fixed',k,path);
 if not exists(select from public.repair_requests where repairer_id=new.repairer_id and id<>new.id and status in ('ready','completed')) then perform private.enqueue_brelap(new.repairer_id,'first-fix','once',path);end if;
 elsif new.status in ('quoted','received','not_fixed') then
 perform private.enqueue_brelap(new.customer_id,case new.status when 'quoted' then 'quote' when 'received' then 'received' else 'not-fixed' end,k||case when new.status='quoted' then ':'||new.updated_at::text else '' end,path);
 end if;
 when 'best_offers' then perform private.enqueue_brelap(new.seller,'offer',new.id::text,'/offers');
 when 'parcels' then
 if new.stage='transit' and old.stage<>'transit' and exists(select from private.checkout_refs where purchase=new.sale and paid_at is not null and not sandbox) then
 perform private.enqueue_brelap((select customer_id from public.orders where id=new.sale),'handoff',new.id::text,'/parcel?parcel='||new.id); end if;
 when 'posts' then
 if new.post_state='active' and new.visibility='public' and not exists(select from public.posts where author_id=new.author_id and id<>new.id and visibility='public') then perform private.enqueue_brelap(new.author_id,'first-post','once','/profile/manage-posts');end if;
 when 'follows' then
 if (select count(*) from public.follows where following_id=new.following_id)=1000 then perform private.enqueue_brelap(new.following_id,'followers','once','/studio');end if;
 when 'broadcasts' then
 if old.ended is null and new.ended is not null and not exists(select from private.broadcasts where owner=new.owner and id<>new.id and ended is not null) then perform private.enqueue_brelap(new.owner,'live','once','/studio');end if;
 when 'tutorials' then
 if new.is_published and (tg_op='INSERT' or not old.is_published) then perform private.enqueue_brelap(new.author_id,'publish',new.id::text,'/lesson?id='||new.id);end if;
 when 'products' then
 if new.price<old.price and new.stock_quantity>0 and new.is_active then
 for m in select member from public.fixora_watches where product=new.id loop
 perform private.enqueue_brelap(m,'saved',new.id::text||current_date,'/product/'||new.id);end loop;end if;
 when 'service_offers' then
 if new.low<old.low then for m in select member from public.fixora_watches where service=new.id loop
 perform private.enqueue_brelap(m,'saved',new.id::text||current_date,'/services-manage?id='||new.id);end loop;end if;
 when 'checkout_refs' then
 if new.paid_at is not null and not new.sandbox and new.purchase is not null and not exists(select from private.checkout_refs where member=new.member and purchase is not null and not sandbox and paid_at is not null and ref<>new.ref) then
 perform private.enqueue_brelap(new.member,'first-purchase','once','/profile/orders?purchase='||new.purchase);end if;
 when 'seller_settlements' then
 amount_text:=new.currency||' '||round(new.amount,2);
 if new.kind='sale' and not exists(select from private.seller_settlements where seller_id=new.seller_id and kind='sale' and reference<>new.reference) then
 perform private.enqueue_brelap(new.seller_id,'first-sale','once','/vendor-orders');
 perform private.enqueue_brelap(new.seller_id,'shop-credit','once','/profile/payments',amount_text,new.reference);
 elsif new.kind='refund' then perform private.enqueue_brelap((select customer_id from public.orders where id=new.order_id),'refund',new.reference,'/profile/orders?purchase='||new.order_id,amount_text,new.reference);
 elsif new.kind='payout' then perform private.enqueue_brelap(new.seller_id,'payout-sent',new.reference,'/profile/payments',amount_text,new.reference);end if;
 when 'digital_receipts' then
 if new.paid_at is not null and not new.sandbox then
 path:='/lesson?id='||new.item;
 perform private.enqueue_brelap(new.member,'course',new.ref,path);
 if not exists(select from private.digital_receipts where creator=new.creator and paid_at is not null and not sandbox and ref<>new.ref) then perform private.enqueue_brelap(new.creator,'teaching','once',path);end if;
 end if;
 end case;
 return new;
end $$;
do $$
declare item text;
begin
 foreach item in array array['public.email_choices','private.signin_history','public.vendor_applications','public.repair_requests','public.best_offers','private.parcels','public.posts','public.follows','private.broadcasts','public.tutorials','public.products','public.service_offers','private.checkout_refs','private.seller_settlements','private.digital_receipts'] loop
 execute format('create trigger brelap_email after %s on %s for each row execute function private.mail_events()',case when item in ('private.signin_history','public.best_offers','public.follows','private.seller_settlements') then 'insert' when item in ('private.parcels','private.broadcasts','public.products','public.service_offers') then 'update' else 'insert or update' end,item);
 end loop;
end $$;

-- Server-only ledger bridge for confirmed credits and processor status changes.
create function private.mail_ledger(who uuid, event_name text, ref text, minor bigint,currency text)
returns void language plpgsql set search_path='' as $$
declare k text;
begin
 if event_name not in ('first-payment','client-payment','creator-payout','teaching-credit','class-credit','live-credit','payment-review','payout-returned','royalties') or minor<=0 or currency !~ '^[A-Z]{3}$' or length(trim(ref)) not between 1 and 120 then raise exception 'Invalid ledger event';end if;
 k:=case when event_name in ('first-payment','client-payment','creator-payout','teaching-credit','live-credit') then 'once' else ref end;
 if event_name='first-payment' and exists(select from private.brelap_mail where member=who and template in ('client-payment','teaching-credit','shop-credit','live-credit','class-credit')) then return;end if;
 perform private.enqueue_brelap(who,event_name,k,'/profile/payments',currency||' '||round(minor/100.0,2),ref);
end $$;
revoke all on function private.mail_ledger from public,anon,authenticated;
create function private.mail_due() returns void language plpgsql set search_path='' as $$
declare r record;
begin
 for r in select d.member,d.item,t.starts_at from private.digital_receipts d join public.tutorials t on d.item=t.id
 where d.paid_at is not null and not d.sandbox and t.kind='Class' and t.is_published and t.starts_at>now() and t.starts_at<=now()+interval '30 minutes' loop
 perform private.enqueue_brelap(r.member,'class',r.item::text||r.starts_at::text,'/lesson?id='||r.item);
 end loop;
 for r in select w.member from private.monetization_waitlist w where (private.earning_progress(w.member)->>'eligible')::boolean loop
 perform private.enqueue_brelap(r.member,'monetization','once','/studio');
 end loop;
 for r in select member,opted_at from public.email_choices where promotions loop
 if now()>=r.opted_at+interval '7 days' then perform private.enqueue_brelap(r.member,'newsletter-workshop','once','/repair');end if;
 if now()>=r.opted_at+interval '14 days' then perform private.enqueue_brelap(r.member,'newsletter-market','once','/shop');end if;
 if now()>=r.opted_at+interval '21 days' then perform private.enqueue_brelap(r.member,'newsletter-academy','once','/learn');end if;
 end loop;
 update private.brelap_mail set stopped=true where sent is null and not stopped and (created_at<now()-interval '7 days' or (template='class' and created_at<now()-interval '30 minutes'));
end $$;
revoke all on function private.mail_due from public,anon,authenticated;
create function private.claim_mail(with_promos boolean)
returns table(ticket uuid,lock_id uuid,recipient text,template text,amount text,reference text)
language sql set search_path='' as $$
 with batch as (
 select j.id,u.email from private.brelap_mail j join auth.users u on u.id=j.member left join public.email_choices p on p.member=u.id
 where j.sent is null and not j.stopped and j.due<=now() and j.attempts<5 and u.email_confirmed_at is not null and u.deleted_at is null and u.email is not null
 and (j.critical or (not j.marketing and coalesce(p.updates,true)) or (j.marketing and with_promos and p.promotions and p.opted_at<=j.created_at))
 order by j.critical desc,j.due limit 25 for update of j skip locked
 )
 update private.brelap_mail j set lease=gen_random_uuid(),due=now()+interval '20 minutes',attempts=attempts+1 from batch b where b.id=j.id
 returning j.id,j.lease,b.email::text,j.template,j.amount,j.reference;
$$;
revoke all on function private.claim_mail from public,anon,authenticated;
create function public.brelap_email_link(ticket uuid,action text) returns text language plpgsql security definer set search_path='' as $$
declare r private.brelap_mail;
begin
 select * into r from private.brelap_mail where id=ticket and (sent is not null or lease is not null);
 if not found then return null; end if;
 if action='unsubscribe' and r.marketing then update public.email_choices set promotions=false where member=r.member;return 'unsubscribed';end if;
 if action='settings' then return '/profile/settings';end if;
 if action='open' then return r.route;end if;
 return null;
end $$;
revoke all on function public.brelap_email_link from public,anon,authenticated;
grant execute on function public.brelap_email_link to service_role;
