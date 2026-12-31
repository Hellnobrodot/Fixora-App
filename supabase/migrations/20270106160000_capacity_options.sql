create or replace function public.valid_listing_details(d jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(d)='object' and not exists(select from jsonb_each(d) as t(k,v)
 where k not in ('Network','Condition','Location','Storage','Delivery','Category','Model','Brand')
 or jsonb_typeof(v)<>'string' or length(v#>>'{}')>160) and
 (coalesce(d->>'Model','') !~* '^ *(apple +)?iphone +18( |$)' or upper(replace(coalesce(d->>'Storage',''),' ','')) in ('','256GB','512GB')
 or (lower(trim(d->>'Model')) ~ '^(apple )?iphone 18 (pro( max)?|duo)( [(]us[)])?$'
 and upper(replace(d->>'Storage',' ','')) in ('1TB','2TB')))
$$;

-- Keep earlier listings editable. Only check newly supplied or changed model/capacity pairs.
create function public.check_listing_capacity() returns trigger language plpgsql set search_path='' as $$
declare
 m text := regexp_replace(lower(trim(new.listing_details->>'Model')), '[[:space:]]+', ' ', 'g');
 c text := upper(replace(new.listing_details->>'Storage',' ',''));
 allowed text[];
begin
 if coalesce(c,'')='' then return new; end if;
 if tg_op='UPDATE' and (old.listing_details->>'Model',old.listing_details->>'Storage')
 is not distinct from (new.listing_details->>'Model',new.listing_details->>'Storage') then return new; end if;
 m:=regexp_replace(regexp_replace(m,'^(apple|google|samsung) ',''),' [(]us[)]$','');
 if m='iphone 18 duo' then m:='iphone duo'; end if;
 if m like 'galaxy %' then m:=regexp_replace(m,' plus$','+'); end if;
 if m ~ '^(.* · )?ipad mini (2021|6|6th generation)( starlight| pink| purple| space gray)?$' then m:='ipad mini 2021'; end if;
 allowed:=case
 when m in ('iphone duo','iphone 18 pro max','iphone 18 pro','iphone 17 pro max') then array['256GB', '512GB', '1TB', '2TB']
 when m in ('iphone 17e','iphone 17','pixel 9 pro fold','galaxy s23+','galaxy s24+','galaxy s25+') then array['256GB', '512GB']
 when m in ('iphone 17 pro','iphone air','iphone 16 pro max','iphone 15 pro max','pixel 11 pro fold','pixel 10 pro fold','pixel 10 pro xl','galaxy s23 ultra','galaxy s24 ultra','galaxy s25 ultra') then array['256GB', '512GB', '1TB']
 when m in ('iphone 16e','iphone 16 plus','iphone 16','iphone 15 plus','iphone 15','iphone 14 plus','iphone 14','iphone 13','iphone 13 mini','iphone 12 pro max','iphone 12 pro','pixel 7 pro','pixel 6 pro','galaxy s25') then array['128GB', '256GB', '512GB']
 when m in ('iphone 16 pro','iphone 15 pro','iphone 14 pro max','iphone 14 pro','iphone 13 pro max','iphone 13 pro','pixel 10 pro','pixel 9 pro xl','pixel 9 pro','pixel 8 pro','galaxy s22 ultra') then array['128GB', '256GB', '512GB', '1TB']
 when m in ('iphone se (3rd generation)','iphone 12','iphone 12 mini','iphone se (2nd generation)','iphone 11','iphone xr','iphone 8','iphone 8 plus') then array['64GB', '128GB', '256GB']
 when m in ('iphone 11 pro','iphone 11 pro max','iphone xs','iphone xs max') then array['64GB', '256GB', '512GB']
 when m in ('iphone x','ipad mini 2021') then array['64GB', '256GB']
 when m in ('iphone 7','iphone 7 plus') then array['32GB', '128GB', '256GB']
 when m in ('iphone se (1st generation)','iphone 6s','iphone 6s plus','iphone 6') then array['16GB', '32GB', '64GB', '128GB']
 when m in ('iphone 6 plus') then array['16GB', '64GB', '128GB']
 when m in ('iphone 5s','iphone 5') then array['16GB', '32GB', '64GB']
 when m in ('iphone 5c','iphone 4','iphone 3gs') then array['8GB', '16GB', '32GB']
 when m in ('iphone 4s') then array['8GB', '16GB', '32GB', '64GB']
 when m in ('iphone 3g') then array['8GB', '16GB']
 when m in ('iphone 2g') then array['4GB', '8GB', '16GB']
 when m in ('pixel 10a','pixel 10','pixel 9a','pixel 9','pixel 8a','pixel 8','pixel 7','pixel 6','galaxy s21','galaxy s21+','galaxy s22','galaxy s22+','galaxy s23','galaxy s24') then array['128GB', '256GB']
 when m in ('pixel 7a','pixel 6a') then array['128GB']
 else null end;
 if allowed is not null and not(c=any(allowed)) then
 raise exception 'Storage does not match this model' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function public.check_listing_capacity() from public,anon,authenticated;
create trigger check_listing_capacity before insert or update of listing_details on public.products for each row execute function public.check_listing_capacity();
create trigger check_listing_capacity before insert or update of listing_details on public.service_offers for each row execute function public.check_listing_capacity();
