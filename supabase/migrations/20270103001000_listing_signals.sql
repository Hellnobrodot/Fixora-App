create function public.listing_signals(ids uuid[]) returns table(id uuid,discount boolean,scarce boolean,fresh boolean,hot boolean,ending boolean,competitive boolean,last_unit boolean)
language sql stable security definer set search_path='' as $$
 select p.id,s.discount,s.scarce,s.fresh,
 (select count(distinct w.member) from public.fixora_watches w where w.product=p.id and w.member<>p.seller_id and w.created_at>=now()-interval '7 days')>=5,
 p.auction_enabled and p.auction_ends_at between now() and now()+interval '24 hours',
 p.auction_enabled and p.bid_count>=5 and p.auction_ends_at>now(),
 p.stock_quantity=1 and not p.auction_enabled
 from public.listing_stats(ids) s join public.products p on p.id=s.id
$$;
