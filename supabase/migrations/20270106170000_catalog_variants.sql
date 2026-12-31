-- Keep earlier listings editable. Only check newly supplied or changed model/capacity pairs.
create or replace function public.check_listing_capacity() returns trigger language plpgsql set search_path='' as $$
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
 when m in ('iphone 18 pro','iphone 18 pro max','iphone 18 pro max (us)','iphone duo','iphone 17 pro max','ipad pro 13-in. (m5)','ipad pro 11-in. (m5)','ipad pro 13-in. (m4)','ipad pro 11-in. (m4)','pavilion aero 13 (13-be0000)','inspiron 15 3520','thinkpad t14 gen 5 intel') then array['256GB', '512GB', '1TB', '2TB']
 when m in ('iphone 17e','iphone 17','pixel 9 pro fold','galaxy s26+','galaxy s26','galaxy s25+','galaxy s24+','galaxy s23+','galaxy z flip7','galaxy z flip6','galaxy z flip5','galaxy note20 ultra','galaxy tab s10+','poco x6','reno 12','edge 50','razr 50','note 40 5g') then array['256GB', '512GB']
 when m in ('iphone air','iphone 17 pro','iphone 16 pro max','iphone 15 pro max','pixel 11 pro fold','pixel 10 pro fold','pixel 10 pro xl','galaxy s26 ultra','galaxy s25 ultra','galaxy s24 ultra','galaxy s23 ultra','galaxy z fold7','galaxy z fold6','galaxy z fold5','galaxy z fold4','xiaomi 14','xiaomi 15','find x7','oneplus 13','oneplus 12','mate 60 pro','ideapad slim 3 15irh8') then array['256GB', '512GB', '1TB']
 when m in ('iphone 16e','iphone 16','iphone 16 plus','iphone 15','iphone 15 plus','iphone 14','iphone 14 plus','iphone 13','iphone 13 mini','iphone 12 pro','iphone 12 pro max','pixel 7 pro','pixel 6 pro','galaxy s25','galaxy s24','galaxy s23','galaxy s21 ultra 5g','galaxy s20 ultra 5g','galaxy s20+ 5g','galaxy z flip4','galaxy note20 ultra 5g','galaxy tab s11','redmi note 14 5g','redmi note 13 4g','redmi note 13','oneplus 11','nord 4','p30 pro','p50 pro','mate 50','ipad (a16)','ipad mini (a20 pro)','ipad mini (a17 pro)') then array['128GB', '256GB', '512GB']
 when m in ('iphone 16 pro','iphone 15 pro','iphone 14 pro','iphone 14 pro max','iphone 13 pro','iphone 13 pro max','pixel 10 pro','pixel 9 pro xl','pixel 9 pro','pixel 8 pro','galaxy s22 ultra','ipad air 13-in. (m4)','ipad air 11-in. (m4)','ipad pro 12.9-in. (4th generation)','ipad pro 11-in. (2nd generation)','ipad air 13-in. (m3)','ipad air 11-in. (m3)','ipad air 13-in. (m2)','ipad air 11-in. (m2)','vivobook 15 x1504') then array['128GB', '256GB', '512GB', '1TB']
 when m in ('iphone 12','iphone 12 mini','iphone 11','iphone xr','iphone 8','iphone 8 plus','iphone se (2nd generation)','iphone se (3rd generation)','galaxy a15 5g','galaxy note8','galaxy tab a9+','redmi 13c 5g','g22') then array['64GB', '128GB', '256GB']
 when m in ('iphone 11 pro','iphone 11 pro max','iphone xs','iphone xs max','ipad pro 12.9-in. (2nd generation)','ipad pro 10.5-in.') then array['64GB', '256GB', '512GB']
 when m in ('iphone x','ipad air (5th generation)','ipad air (4th generation)','ipad air (3rd generation)','ipad (10th generation)','ipad (9th generation)','ipad mini 2021','ipad mini (5th generation)') then array['64GB', '256GB']
 when m in ('iphone 7','iphone 7 plus','ipad pro 12.9-in. (1st generation)','ipad pro 9.7-in.') then array['32GB', '128GB', '256GB']
 when m in ('iphone 6','iphone 6s','iphone 6s plus','iphone se (1st generation)','ipad mini 2') then array['16GB', '32GB', '64GB', '128GB']
 when m in ('iphone 6 plus','ipad air 2','ipad mini 4','ipad mini 3') then array['16GB', '64GB', '128GB']
 when m in ('iphone 5','iphone 5s') then array['16GB', '32GB', '64GB']
 when m in ('iphone 5c','iphone 4','iphone 3gs') then array['8GB', '16GB', '32GB']
 when m in ('iphone 4s') then array['8GB', '16GB', '32GB', '64GB']
 when m in ('iphone 3g') then array['8GB', '16GB']
 when m in ('iphone 2g') then array['4GB', '8GB', '16GB']
 when m in ('pixel 10a','pixel 10','pixel 9a','pixel 9','pixel 8a','pixel 8','pixel 7','pixel 6','galaxy s22+','galaxy s22','galaxy s21 fe 5g','galaxy s21 5g','galaxy s21','galaxy s21+ 5g','galaxy s20 fe 5g','galaxy s20 fe','galaxy a56','galaxy a55','galaxy a54','galaxy a35','galaxy a34','galaxy a25','galaxy a15','galaxy note20 5g','galaxy m55','galaxy m35','galaxy m15','galaxy tab s9','redmi note 14 4g','redmi 13c','a58 4g','a78 4g','a78','reno 11','a58','g42','nord ce 3','moto g54','camon 40','spark 40','spark 30','spark 20','hot 40','hot 50 4g','a70','p55','s23','s24','p40') then array['128GB', '256GB']
 when m in ('pixel 7a','pixel 6a','pixel 5','pixel 4a 5g','pixel 4a','galaxy s20 fe 2022','galaxy s20 5g uw','galaxy s20 5g','galaxy s20','galaxy s20+','xr21','spark 10','hot 50','a80','p40 4g') then array['128GB']
 when m in ('pixel 4 xl','pixel 4','pixel 3 xl','pixel 3','galaxy a14 5g','galaxy a14','galaxy tab a9','c32','smart 9') then array['64GB', '128GB']
 when m in ('pixel 3a xl','pixel 3a') then array['64GB']
 when m in ('galaxy s20 ultra','galaxy note9') then array['128GB', '512GB']
 when m in ('galaxy note20','galaxy note10 5g','galaxy note10','moto g84','camon 40 premier','camon 30','camon 20','phantom v flip2','note 40','note 50','zero 30','zero 30 4g') then array['256GB']
 when m in ('camon 30 premier','phantom v fold2') then array['512GB']
 when m in ('ipad pro 12.9-in. (6th generation)','ipad pro 12.9-in. (5th generation)','ipad pro 11-in. (4th generation)','ipad pro 11-in. (3rd generation)') then array['128GB', '256GB', '512GB', '1TB', '2TB']
 when m in ('ipad pro 12.9-in. (3rd generation)','ipad pro 11-in. (1st generation)') then array['64GB', '256GB', '512GB', '1TB']
 when m in ('ipad air (1st generation)') then array['16GB', '32GB', '128GB']
 when m in ('ipad (8th generation)','ipad (7th generation)','ipad (6th generation)','ipad (5th generation)') then array['32GB', '128GB']
 when m in ('macbook air 13-inch (m5)','macbook air 15-inch (m5)','xps 13 9340') then array['512GB', '1TB', '2TB', '4TB']
 when m in ('macbook pro 14-inch (m6)','macbook pro 14-inch (m5 pro)','macbook pro 16-inch (m5 pro)') then array['1TB', '2TB', '4TB']
 when m in ('macbook pro 14-inch (m5 max)','macbook pro 16-inch (m5 max)') then array['2TB', '4TB', '8TB']
 when m in ('pavilion 15 (15-eg3000)') then array['256GB', '512GB', '1TB', '2TB', '4TB']
 when m in ('probook 450 g10 wolf pro (i7-1355u, 32gb ram)','rog zephyrus g14 ga403ui-xs96','rog zephyrus g14 ga403uv-g14.r94060','rog zephyrus g14 ga403ui-g14.r94070') then array['1TB']
 else null end;
 if allowed is not null and not(c=any(allowed)) then
 raise exception 'Storage does not match this model' using errcode='23514';
 end if;
 return new;
end $$;
