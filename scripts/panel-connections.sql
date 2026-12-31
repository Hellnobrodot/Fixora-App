-- Integration fixtures and staff-scope unit tests. Must always roll back.
begin;
do $$ declare u uuid; role_name text; s text; v jsonb;
begin
foreach role_name in array array['moderation','support','finance','verification','mail','analyst'] loop
 insert into private.operators(email,scope) values(gen_random_uuid()||'@example.invalid',role_name) returning id into u;
 perform set_config('brelap.operator',u::text,true);
 foreach s in array private.panel_sections(role_name)||array['overview'] loop
 v:=public.operations(s,7,'');assert v->>'role'=role_name;
 end loop;
 if role_name='moderation' then
 v:=public.operations('reports',7,'');end if;
end loop;
end $$;
do $$
#variable_conflict use_column
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();p uuid; ticket uuid; staff_id uuid; j jsonb; failed boolean:=false;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(a,a||'@example.invalid','{}'),(b,b||'@example.invalid','{}');
 insert into public.posts(author_id,body,visibility) values(b,'Panel integration fixture','public') returning id into p;
 perform set_config('request.jwt.claim.sub',a::text,true);
 execute 'set local role authenticated';
 insert into public.member_requests(kind,details,target_type,target_id) values('problem','Panel report fixture','post',p);
 execute 'reset role';
 select id into strict ticket from public.member_requests where owner_id=a and target_id=p;
 insert into private.operators(email,scope) values(a||'@example.invalid','support') returning id into staff_id;
 perform set_config('brelap.operator',staff_id::text,true);
 j:=public.operations('reports',7,ticket::text)->'data'->0;
 assert (j#>>'{preview,person,id}')::uuid=b and (j#>>'{reporter_profile,id}')::uuid=a;
 begin perform public.staff_action('hide_target',ticket,'denied');exception when others then failed:=sqlerrm='Access denied';end;assert failed;
 perform public.staff_action('reply',ticket,'Fixture response');
 assert exists(select from public.notifications where recipient_id=a and message like '%Fixture response');
 execute 'set local role authenticated';
assert exists(select from public.home_activity(null,0) n where n->>'message' like '%Fixture response');
execute 'reset role';
assert exists(select from private.brelap_mail where member=a and template='staff-response' and reference like '%Fixture response');
 update private.operators set scope='moderation' where id=staff_id;
 perform public.staff_action('hide_target',ticket,'hide example');
 execute 'set local role authenticated';
 assert not exists(select from public.posts where id=p);
 execute 'reset role';
 perform public.staff_action('restore_target',ticket,'restore example');
 execute 'set local role authenticated';
 assert exists(select from public.posts where id=p);
 execute 'reset role';
 perform public.staff_action('resolve_report',ticket,'reviewed');
 assert exists(select from private.decisions where ticket in(select id from public.member_requests where owner_id=a));
 assert (select count(*) from private.panel_history where actor=staff_id)=4;
end $$;
do $$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();p uuid;c uuid;s uuid;l uuid;v uuid;g uuid;f uuid; u uuid; n int; typ text; svc uuid;
begin
insert into auth.users(id,email,raw_user_meta_data) values(a,a||'@example.invalid','{}'),(b,b||'@example.invalid','{}');
insert into public.posts(author_id,body,visibility,media_urls,media_types) values(b,'Film','public',array['https://example.invalid/test.mp4'],array['video']) returning id into v;
insert into public.comments(author_id,body,post_id) values(b,'comment',v) returning id into c;
insert into public.stories(user_id,author_id,media_url,expires_at) values(b,b,'https://example.invalid/story.jpg',now()+interval '1 hour') returning id into s;
insert into public.service_offers(owner_id,title,details,low) values(b,'Controlled repair','Test only',100) returning id into svc;
insert into public.products(seller_id,name,price,is_active) values(b,'Example phone',10,true) returning id into l;
insert into public.posts(author_id,body,visibility) values(b,'Private','private') returning id into p;
perform set_config('request.jwt.claim.sub',a::text,true);
execute 'set local role authenticated';
begin
insert into public.member_requests(kind,details,target_type,target_id) values('problem','private','post',p);
raise exception 'private report accepted';exception when others then if sqlerrm<>'Report target unavailable' then raise;end if;end;
insert into public.member_requests(kind,details,target_type,target_id) values('problem','Video','video',v),('problem','Story','story',s),('problem','Comment','comment',c),('problem','Product','product',l),('problem','Profile','profile',b),('problem','Service','service',svc);
insert into public.member_requests(kind,details) values('problem','Reported item '||v||chr(10)||'Old report');
g:=(public.fixora_groups('create',null,'Fixture group')#>>'{}')::uuid;
perform public.fixora_groups('report',g,'group reason');
execute 'reset role';
select count(*) into n from private.panel_tickets t where owner_id=a and private.panel_preview(t.id) is not null;
assert n=8,format('expected eight previews, got %s',n);
insert into private.operators(email,scope) values(a||'@example.invalid','moderation') returning id into u;
perform set_config('brelap.operator',u::text,true);
select id into f from public.member_requests where owner_id=a and target_type='product';
perform public.staff_action('hide_target',f,'Fixture');
execute 'set local role authenticated';
assert not exists(select from public.products where id=l);
execute 'reset role';
perform public.staff_action('restore_target',f,'Fixture');
for f,typ in select id,target_type from public.member_requests where owner_id=a and target_type in ('story','video','comment','service') order by target_type loop
perform public.staff_action('hide_target',f,'Fixture hide');
execute 'set local role authenticated';
if typ='service' then assert not exists(select from public.service_offers where id=svc);
elsif typ='story' then assert not exists(select from public.stories where id=s);
elsif typ='comment' then assert not exists(select from public.comments where id=c);
else assert not exists(select from public.posts where id=v);end if;
execute 'reset role';
perform public.staff_action('restore_target',f,'Fixture restore');
end loop;
select id into f from public.member_requests where owner_id=a and target_type='product';
begin perform public.staff_action('remove_target',f,'Fixture remove');raise exception 'moderator removed';exception when others then if sqlerrm<>'Access denied' then raise;end if;end;
assert (select count(*) from private.panel_history where actor=u)=10;
update private.operators set scope='finance' where id=u;
assert (public.operations('monetization',7,a::text)#>>'{data,0,views_30d}')::bigint=(private.earning_progress(a)->>'views')::bigint;
end $$;
rollback;
