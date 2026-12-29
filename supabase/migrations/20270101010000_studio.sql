create function public.fixora_boundaries() returns table(blocked_id uuid, mine boolean)
language sql stable security definer set search_path='' as $$
 select blocked_id,true from public.member_blocks where owner_id=auth.uid()
 union all select owner_id,false from public.member_blocks where blocked_id=auth.uid()
$$;
create table private.signin_models(session_id uuid primary key references auth.sessions on delete cascade, model text not null);
revoke all on private.signin_models from public,anon,authenticated;
create function public.fixora_device(model_name text) returns void language sql security definer set search_path='' as $$
 insert into private.signin_models select id,left(model_name,90) from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id' on conflict do nothing
$$;
create function public.fixora_sessions() returns table(device text,ip_address text,last_seen timestamptz,current_device boolean)
language sql stable security definer set search_path='' as $$
 select coalesce(d.model,left(s.user_agent,100)),host(s.ip),coalesce(s.refreshed_at::timestamptz,s.updated_at,s.created_at),s.id::text=auth.jwt()->>'session_id'
 from auth.sessions s left join private.signin_models d on d.session_id=s.id where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()) order by 4 desc,3 desc
$$;
create function public.fixora_studio(days int) returns jsonb language sql stable security definer set search_path='' as $$
with me as (select auth.uid() u,now()-make_interval(days=>least(greatest(days,1),365)) since),
 mine as (select id,body,media_urls from public.posts,me where author_id=u),
 hits as (select v.* from public.post_views v join mine on mine.id=v.post_id,me where viewed_at>=since)
select jsonb_build_object(
'role',coalesce((select application_type::text from public.vendor_applications where user_id=u and status='approved' order by created_at desc limit 1),role::text),'verified',exists(select from public.vendor_applications where user_id=u and status='approved'),'name',coalesce(full_name,username),
'followers',(select count(*) from public.follows where following_id=u),
'newFollowers',(select count(*) from public.follows where following_id=u and created_at>=since),
'views',(select count(*) from hits),'people',(select count(distinct viewer_id) from hits),
'likes',(select count(*) from public.post_likes join mine on mine.id=post_id where created_at>=since),
'comments',(select count(*) from public.comments c join mine on mine.id=c.post_id where created_at>=since),
'sources',(select jsonb_object_agg(k,n) from (select coalesce(origin::text,'Other') k,count(*) n from hits group by 1)t),
'hours',(select jsonb_object_agg(k,n) from (select extract(hour from viewed_at at time zone 'UTC') k,count(*) n from hits group by 1)t),
'top',(select jsonb_agg(t) from (select id,left(body,85) title,count(h.post_id) n from mine m left join hits h on h.post_id=m.id group by m.id,m.body order by n desc limit 15)t),
'live',(select jsonb_agg(t) from (select title,peak,started from private.broadcasts where owner=u and started>=since order by started desc limit 30)t)
) from public.profiles,me where id=u
$$;
revoke all on function public.fixora_boundaries,public.fixora_device,public.fixora_sessions,public.fixora_studio from public,anon;
grant execute on function public.fixora_boundaries,public.fixora_device,public.fixora_sessions,public.fixora_studio to authenticated;
