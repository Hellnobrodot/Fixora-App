-- Keep the last 30 app sign-ins per account. Never expose session IDs or tokens.
create table private.signin_history(
 owner uuid not null references auth.users on delete cascade,
 session_key uuid primary key,
 device text not null, signed_in timestamptz not null, origin inet
);
create index on private.signin_history(owner,signed_in desc);
revoke all on private.signin_history from public,authenticated,anon;
alter table private.signin_history enable row level security;
create or replace function public.fixora_device(model_name text) returns void language plpgsql security definer set search_path='' as $$
declare who uuid:=auth.uid(); model text:=left(regexp_replace(model_name,'[[:cntrl:]]','','g'),90);
begin
 if who is null or nullif(trim(model),'') is null then return;end if;
 insert into private.signin_models select id,model from auth.sessions where user_id=who and id::text=auth.jwt()->>'session_id' on conflict do nothing;
 insert into private.signin_history
 select who,s.id,m.model,s.created_at,s.ip from auth.sessions s join private.signin_models m on m.session_id=s.id
 where s.user_id=who and s.id::text=auth.jwt()->>'session_id' on conflict do nothing;
 if found then
 delete from private.signin_history where owner=who and session_key in (select session_key from private.signin_history where owner=who order by signed_in desc offset 30);
 end if;
end $$;
create function public.signin_activity() returns table(device text,signed_in timestamptz,ip_address text,active boolean,current_device boolean)
language sql stable security definer set search_path='' as $$
 select h.device,h.signed_in,host(h.origin),s.id is not null and (s.not_after is null or s.not_after>now()),h.session_key::text=auth.jwt()->>'session_id'
 from private.signin_history h left join auth.sessions s on s.id=h.session_key and s.user_id=h.owner
 where h.owner=auth.uid() and (auth.jwt()->>'aal'='aal2' or not exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified'))
 order by h.signed_in desc limit 30
$$;
revoke all on function public.signin_activity from public,anon;
grant execute on function public.signin_activity to authenticated;
create or replace function public.fixora_studio(days int) returns jsonb language sql stable security definer set search_path='' as $$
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
'daily',(select jsonb_object_agg(k,n) from (select (viewed_at at time zone 'UTC')::date k,count(*) n from hits group by 1)t),
'trending',(select jsonb_agg(t) from (select p.id,left(p.body,90) title,count(v.viewer_id) n from public.posts p join public.post_views v on v.post_id=p.id where p.visibility='public' and p.post_state='active' and p.created_at<=now() and v.viewed_at>=since and not exists(select from public.fixora_boundaries() b where b.blocked_id=p.author_id) group by p.id order by n desc limit 10)t),
'sources',(select jsonb_object_agg(k,n) from (select coalesce(origin::text,'Other') k,count(*) n from hits group by 1)t),
'hours',(select jsonb_object_agg(k,n) from (select extract(hour from viewed_at at time zone 'UTC') k,count(*) n from hits group by 1)t),
'top',(select jsonb_agg(t) from (select id,left(body,85) title,count(h.post_id) n from mine m left join hits h on h.post_id=m.id group by m.id,m.body order by n desc limit 15)t),
'live',(select jsonb_agg(t) from (select title,peak,started from private.broadcasts where owner=u and started>=since order by started desc limit 30)t)
) from public.profiles,me where id=u
$$;
create or replace function public.fixora_sessions() returns table(device text,ip_address text,last_seen timestamptz,current_device boolean)
language sql stable security definer set search_path='' as $$
 select coalesce(d.model,left(s.user_agent,100)),host(s.ip),coalesce(s.refreshed_at::timestamptz,s.updated_at,s.created_at),s.id::text=auth.jwt()->>'session_id'
 from auth.sessions s left join private.signin_models d on d.session_id=s.id where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()) and (auth.jwt()->>'aal'='aal2' or not exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified')) order by 4 desc,3 desc
$$;
