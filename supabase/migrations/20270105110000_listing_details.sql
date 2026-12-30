create function public.valid_listing_details(d jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(d)='object' and not exists(select from jsonb_each(d) as t(k,v)
 where k not in ('Network','Condition','Location','Storage','Delivery','Category','Model','Brand')
 or jsonb_typeof(v)<>'string' or length(v#>>'{}')>160) and
 (coalesce(d->>'Model','') !~* '^ *(apple +)?iphone +18( |$)' or upper(replace(coalesce(d->>'Storage',''),' ','')) in ('','256GB','512GB'))
$$;
alter table public.products add column listing_details jsonb not null default '{}' check(public.valid_listing_details(listing_details));
alter table public.service_offers add column listing_details jsonb not null default '{}' check(public.valid_listing_details(listing_details));
grant insert(listing_details),update(listing_details) on public.products to authenticated;
grant insert(listing_details) on public.service_offers to authenticated;
