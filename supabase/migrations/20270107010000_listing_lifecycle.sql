alter table public.products add column live_since timestamptz, add column dormant_at timestamptz, add column archived_at timestamptz;
update public.products set live_since=created_at;
create index listing_expiry on public.products(live_since) where is_active;
create function private.listing_clock() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   new.live_since:=now(); new.dormant_at:=null; new.archived_at:=null;
 elsif current_user not in ('postgres','supabase_admin') then
   new.live_since:=old.live_since; new.dormant_at:=old.dormant_at; new.archived_at:=old.archived_at;
   if old.archived_at is not null then raise exception 'This listing has expired';end if;
   if new.is_active and not old.is_active and old.dormant_at is not null then
     if old.dormant_at<=now()-interval '30 days' then raise exception 'Renewal period has ended';end if;
     new.live_since:=now(); new.dormant_at:=null;
   end if;
 end if;
 return new;
end $$;
create trigger listing_clock before insert or update on public.products for each row execute function private.listing_clock();
create policy visible_listings on public.products as restrictive for select to authenticated,anon using(archived_at is null);
create table private.deal_interest(
 member uuid references auth.users on delete cascade, term text, lo numeric, hi numeric, hits int not null,
 seen timestamptz not null,primary key(member,term));
create function public.market_interest(keyword text,low_price numeric,high_price numeric,viewed uuid)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); k text; v public.products;
begin
 if u is null or not exists(select from public.email_choices where member=u and promotions) then return;end if;
 if viewed is not null then
  select * into v from public.products where id=viewed and is_active and seller_id<>u and currency='GHS' and not auction_enabled;
  if not found then return;end if;
  keyword:=coalesce(nullif(v.listing_details->>'Model',''),v.name);
  low_price:=null; high_price:=v.price*1.05;
 end if;
 -- Retain only recognized device names, never arbitrary search text.
 k:=substring(lower(left(keyword,100)) from '\m((?:iphone|ipad|macbook|pixel|galaxy|tecno|infinix|redmi|samsung|airpods|playstation|xbox|oppo|huawei|oneplus)(?: [a-z]?[0-9]{1,3})?(?: pro max| pro| plus| ultra| mini| air)?)\M');
 if k is null or low_price<0 or high_price<=0 or low_price>high_price then return; end if;
 insert into private.deal_interest as d values(u,k,low_price,high_price,case when viewed is null then 1 else 2 end,now())
 on conflict(member,term) do update set
 hits=case when d.seen<now()-interval '14 days' then excluded.hits else least(10,d.hits+excluded.hits) end,
 lo=case when viewed is null then coalesce(excluded.lo,d.lo) else d.lo end,
 hi=case when viewed is null then coalesce(excluded.hi,d.hi) else coalesce(d.hi,excluded.hi) end,seen=now()
 where d.seen<now()-interval '20 seconds' or (viewed is null and (excluded.lo is not null or excluded.hi is not null));
end $$;
revoke all on function public.market_interest from public,anon;
grant execute on function public.market_interest to authenticated;
create function private.market_tick() returns void language plpgsql set search_path='' as $$
declare p record; d record;
begin
 update public.products set archived_at=now() where not is_active and archived_at is null and dormant_at<=now()-interval '30 days';
 for p in update public.products set is_active=false,dormant_at=now() where is_active and live_since<=now()-interval '30 days'
 and not (coalesce(auction_enabled,false) and auction_ends_at>now()) returning * loop
  insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
  values(p.seller_id,'system','listing_expired',p.id,left(p.name,80)||' is dormant. Renew in Your products within 30 days to keep it in your shop.');
  perform private.enqueue_brelap(p.seller_id,'listing-dormant',p.id::text||'/'||p.live_since::text,'/vendor-shop?section=products',null,left(p.name,80));
 end loop;
 delete from private.deal_interest i where seen<now()-interval '14 days' or not exists(select from public.email_choices e where e.member=i.member and e.promotions);
 for d in
  select distinct on(i.member) i.member,x.id,x.name,x.price from private.deal_interest i
  join public.products x on x.is_active and x.seller_id<>i.member and x.currency='GHS' and x.stock_quantity>0 and not coalesce(x.auction_enabled,false)
    and x.price>0 and x.price>=coalesce(i.lo,0) and (i.hi is null or x.price<=i.hi)
    and lower(x.name||' '||coalesce(x.listing_details->>'Model','')) ~ ('\m'||i.term||'\M')
    and x.updated_at>=i.seen and x.updated_at>now()-interval '24 hours'
  where i.hits>=2 and not exists(select from private.brelap_mail m where m.member=i.member and m.template='market-match'
    and (m.created_at>now()-interval '24 hours' or m.event_key=x.id::text))
  order by i.member,x.price,x.id
 loop
  insert into private.brelap_mail(member,template,event_key,route,amount,reference,marketing,critical)
  values(d.member,'market-match',d.id::text,'/product/'||d.id,'GH₵'||d.price,left(d.name,80),true,false) on conflict do nothing;
  if found then
   insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
   values(d.member,'system','product',d.id,'New match · '||left(d.name,80)||' · GH₵'||d.price);
  end if;
 end loop;
end $$;
revoke all on function private.market_tick() from public,anon,authenticated;
select cron.schedule('brelap-listings','* * * * *','select private.market_tick()');
