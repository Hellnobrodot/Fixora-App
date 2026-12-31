begin;
do $$
declare u uuid:=gen_random_uuid(); a uuid; s uuid; p uuid; viewer uuid:=gen_random_uuid();
begin
insert into auth.users(id,email,raw_user_meta_data) values(u,u||'@example.invalid','{}');
insert into auth.users(id,email,raw_user_meta_data) values(viewer,viewer||'@example.invalid','{}');
insert into public.vendor_applications(user_id,business_name,application_type,status,location) values(u,'Shop fixture','vendor','approved','Tema') returning id into a;
perform set_config('request.jwt.claim.sub',u::text,true);
execute 'set local role authenticated';
insert into public.shop_profiles(user_id,application_id,shop_name,operating_area,shop_avatar_url,banner_url,description,updated_at)
values(u,a,'Fixture shop','Tema','https://example.invalid/logo.jpg','https://example.invalid/cover.jpg','Fixture',now())
on conflict(user_id) do update set operating_area=excluded.operating_area,shop_avatar_url=excluded.shop_avatar_url,banner_url=excluded.banner_url returning id into s;
update public.shop_profiles set banner_url='https://example.invalid/cover2.jpg' where user_id=u;
assert exists(select from public.shop_profiles where user_id=u and id=s and banner_url='https://example.invalid/cover2.jpg');
insert into public.products(seller_id,shop_id,name,description,brand,category,listing_details,image_urls,price,currency,stock_quantity,is_active)
values(u,s,'Apple iPhone 15','Fixture','Apple','phones','{"Condition":"Used","Model":"iPhone 15","Storage":"128GB"}',array['a','b','c','d'],1500,'GHS',1,true) returning id into p;
assert exists(select from public.products where id=p and seller_id=u and shop_id=s);
perform set_config('request.jwt.claim.sub',viewer::text,true);
insert into public.fixora_watches(product) values(p);
assert exists(select from public.fixora_watches where member=viewer and product=p);
delete from public.fixora_watches where member=viewer and product=p;
assert not exists(select from public.fixora_watches where member=viewer and product=p);
execute 'reset role';
end $$;
rollback;
