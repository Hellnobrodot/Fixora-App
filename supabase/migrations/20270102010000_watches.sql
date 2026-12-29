create extension if not exists pg_cron;
create table public.fixora_watches(
 member uuid not null default auth.uid() references auth.users on delete cascade,
 product uuid references public.products on delete cascade,
 service uuid references public.service_offers on delete cascade,
 created_at timestamptz not null default now(),
 check(num_nonnulls(product,service)=1),unique(member,product),unique(member,service)
);
create index on public.fixora_watches(product) where product is not null;
create index on public.fixora_watches(service) where service is not null;
alter table public.fixora_watches enable row level security;
revoke all on public.fixora_watches from public,anon,authenticated;
grant select,delete,insert(product,service) on public.fixora_watches to authenticated;
create policy watches_own on public.fixora_watches for all to authenticated using(member=(select auth.uid()))
 with check(member=(select auth.uid()) and (exists(select from public.products p where p.id=product and p.is_active and p.seller_id<>auth.uid()) or exists(select from public.service_offers o where o.id=service and o.owner_id<>auth.uid())));
create table private.watch_reminders(member uuid references auth.users on delete cascade,product uuid references public.products on delete cascade,deadline timestamptz,primary key(member,product,deadline));
revoke all on private.watch_reminders from public,anon,authenticated;
create function private.watch_events() returns trigger language plpgsql security definer set search_path='' as $$
declare previous uuid;
begin
 if tg_table_name='product_bids' then
  select bidder_id into previous from public.product_bids where product_id=new.product_id and amount<new.amount order by amount desc limit 1;
  if previous is not null and previous<>new.bidder_id then
   insert into public.notifications(recipient_id,type,entity_type,entity_id,message,item_image)
   select previous,'order_update','product',id,'You’ve been outbid on '||name||'. The highest bid is now '||currency||' '||new.amount||'.',image_urls[1] from public.products where id=new.product_id;
  end if;
 elsif new.status='confirmed' and old.status='pending' then
  insert into public.notifications(recipient_id,type,entity_type,entity_id,message,item_image)
  select w.member,'order_update','watched',p.id,'The item you were watching has sold: '||p.name||'.',p.image_urls[1]
  from public.fixora_watches w join public.products p on p.id=w.product
  where w.member<>new.customer_id and (p.stock_quantity=0 or p.auction_enabled)
   and exists(select from public.order_items i where i.order_id=new.id and i.product_id=p.id);
 end if;
 return new;
end $$;
create trigger watch_bid after insert on public.product_bids for each row execute function private.watch_events();
create trigger watch_sold after update of status on public.orders for each row execute function private.watch_events();

create table private.monetization_waitlist(member uuid primary key references auth.users on delete cascade);
revoke all on private.monetization_waitlist from public,anon,authenticated;
create function private.earning_progress(who uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with stats as (select p.is_verified verified,
 (select count(*) from public.follows where following_id=who) followers,
 (select count(*) from public.posts t join public.post_views v on v.post_id=t.id where t.author_id=who and t.post_state='active' and v.viewed_at>=now()-interval '30 days' and v.viewer_id<>who) views,
 exists(select from public.vendor_applications where user_id=who and status='approved' and application_type in ('repairer','vendor')) business
 from public.profiles p where p.id=who)
 select to_jsonb(s)||jsonb_build_object('eligible',coalesce(verified and business and followers>=1000 and views>=100000,false),'waiting',exists(select from private.monetization_waitlist where member=who)) from stats s
$$;
create function public.monetization_progress(remind boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first';end if;
 if remind then insert into private.monetization_waitlist values(auth.uid()) on conflict do nothing;
 elsif remind=false then delete from private.monetization_waitlist where member=auth.uid();end if;
 return private.earning_progress(auth.uid());
end $$;
create function private.watch_clock() returns void language plpgsql security definer set search_path='' as $$
begin
 with due as (
 insert into private.watch_reminders(member,product,deadline)
 select w.member,p.id,p.auction_ends_at from public.fixora_watches w join public.products p on p.id=w.product
 where p.is_active and p.auction_enabled and p.auction_ends_at>now() and p.auction_ends_at<=now()+interval '30 minutes'
 and w.created_at<=p.auction_ends_at-interval '30 minutes'
 on conflict do nothing returning *)
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message,item_image)
 select d.member,'order_update','product',p.id,'The auction for '||p.name||' ends in '||ceil(extract(epoch from (d.deadline-now()))/60)::int||' minutes.',p.image_urls[1]
 from due d join public.products p on p.id=d.product;
end $$;
create function private.eligibility_clock() returns void language sql security definer set search_path='' as $$
 with qualified as (delete from private.monetization_waitlist where (private.earning_progress(member)->>'eligible')::boolean returning member)
 insert into public.notifications(recipient_id,type,entity_type,message)
 select member,'system','monetization','You meet all four Fixora monetization requirements.' from qualified
$$;
revoke all on function private.watch_clock(),private.eligibility_clock(),private.earning_progress(uuid),private.watch_events(),public.monetization_progress(boolean) from public,anon,authenticated;
grant execute on function public.monetization_progress(boolean) to authenticated;
select cron.schedule('fixora-auction-reminders','* * * * *','select private.watch_clock()');
select cron.schedule('fixora-monetization','15 * * * *','select private.eligibility_clock()');
create function public.watched_videos() returns table(post_id uuid,viewed_at timestamptz,clips text[])
language sql stable security invoker set search_path='' as $$
select v.post_id,v.viewed_at,media.urls from public.post_views v join public.posts_feed p on v.post_id=p.id
cross join lateral (select array_agg(url order by idx) urls from unnest(p.media_urls) with ordinality m(url,idx)
 where url ~* '\.(mp4|m4v|mov|webm|m3u8)([?#]|$)') media
where v.viewer_id=auth.uid() and media.urls is not null
order by v.viewed_at desc limit 100
$$;
revoke all on function public.watched_videos() from public,anon;
grant execute on function public.watched_videos() to authenticated;
