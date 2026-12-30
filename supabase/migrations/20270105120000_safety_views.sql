create table private.login_windows(k text primary key, started timestamptz not null, hits integer not null);
revoke all on private.login_windows from public,anon,authenticated;
create function public.fixora_throttle(bucket text, ceiling integer, seconds integer) returns boolean
language sql security definer set search_path='' as $$
 insert into private.login_windows as w values(encode(sha256(convert_to(bucket,'UTF8')),'hex'),now(),1)
 on conflict(k) do update set
 hits=case when w.started<=now()-make_interval(secs=>seconds) then 1 else w.hits+1 end,
 started=case when w.started<=now()-make_interval(secs=>seconds) then now() else w.started end
 returning hits<=ceiling
$$;
revoke all on function public.fixora_throttle from public,anon,authenticated;
grant execute on function public.fixora_throttle to service_role;
select cron.schedule('fixora-remove-old-limits','20 * * * *',$job$delete from private.login_windows where started<now()-interval '25 hours'$job$);
create function public.fixora_before_signup(event jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare ip text:=event#>>'{metadata,ip_address}';
begin
 if nullif(ip,'') is not null and not public.fixora_throttle('register:'||ip,4,3600) then
 return '{"error":{"http_code":429,"message":"Too many registrations from this network. Please try again later."}}'::jsonb;
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.fixora_before_signup from public,anon,authenticated;
grant execute on function public.fixora_before_signup to supabase_auth_admin;
create table private.account_actions(
 member uuid primary key references auth.users on delete cascade,
 kind text not null check(kind in ('restricted','suspended','banned')),
 reason text not null check(length(reason) between 5 and 500),
 until_at timestamptz,issued timestamptz default now(),
 check((kind='banned')=(until_at is null)));
revoke all on private.account_actions from public,anon,authenticated;
create function public.account_standing() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('kind',kind,'reason',reason,'until',until_at) from private.account_actions
 where member=auth.uid() and (until_at is null or until_at>now())
$$;
revoke all on function public.account_standing from public,anon;
grant execute on function public.account_standing to authenticated;
create function public.moderate_account(member_id uuid,decision text,explanation text,expires timestamptz default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from auth.users where id=member_id for update;
 if not found then raise exception 'Unknown member';end if;
 if exists(select from auth.users where id=member_id and banned_until>now()) and not exists(select from private.account_actions where member=member_id and kind in ('suspended','banned')) then raise exception 'Separate Auth ban in effect';end if;
 if decision='restore' then
 delete from private.account_actions where member=member_id;
 if not found then return;end if;
 else
 if expires<=now() then raise exception 'Expiry must be in the future';end if;
 insert into private.account_actions values(member_id,decision,explanation,expires,now())
 on conflict(member) do update set kind=decision,reason=explanation,until_at=expires,issued=now();
 end if;
 update auth.users set banned_until=case when decision='banned' then '9999-01-01'::timestamptz when decision='suspended' then expires else null end where id=member_id;
end $$;
revoke all on function public.moderate_account from public,anon,authenticated;
grant execute on function public.moderate_account to service_role;
create function private.check_standing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and public.account_standing() is not null and (tg_op='INSERT' or tg_table_name not in ('orders','repair_requests','best_offers') or public.account_standing()->>'kind'<>'restricted') then raise exception 'Account restricted. Review Account safety in Settings.';end if;
 return new;
end $$;
do $$ declare t text;begin
 foreach t in array array['messages','posts','stories','comments','products','service_offers','orders','best_offers','product_bids','repair_requests'] loop
 execute format('create trigger account_permission before insert or update on public.%I for each row execute function private.check_standing()',t);
 end loop;
end $$;
create table private.post_replays(post_id uuid references public.posts on delete cascade,viewer_id uuid references auth.users on delete cascade,viewed_at timestamptz not null default now(),origin text not null);
revoke all on private.post_replays from public,anon,authenticated;
create index on private.post_replays(post_id,viewer_id,viewed_at desc);
create index on private.post_replays(viewed_at);
create view private.all_views as
 select v.post_id,v.viewer_id,v.viewed_at,v.origin from public.post_views v join public.posts p on p.id=v.post_id where p.author_id<>v.viewer_id
 union all select * from private.post_replays;
revoke all on private.all_views from public,anon,authenticated;
create function public.fixora_view(item uuid,source text) returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or public.account_standing() is not null or source is null or source not in ('feed','profile','reels') or not exists(select from public.posts p where p.id=item and p.author_id<>me and p.created_at<=now() and p.post_state='active' and (p.visibility='public' or (p.visibility='followers' and exists(select from public.follows where follower_id=me and following_id=p.author_id))) and not exists(select from public.fixora_boundaries() b where b.blocked_id=p.author_id)) then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(item::text||me::text,9));
 insert into public.post_views(post_id,viewer_id,origin) values(item,me,source) on conflict do nothing;
 if not found and not exists(select from private.all_views where post_id=item and viewer_id=me and viewed_at>now()-interval '2 seconds') then
 insert into private.post_replays(post_id,viewer_id,origin) values(item,me,source);
 end if;
end $$;
revoke all on function public.fixora_view from public,anon;
grant execute on function public.fixora_view to authenticated;
do $$ declare f regprocedure;begin
 foreach f in array array['public.fixora_studio(integer)'::regprocedure,'public.fixora_insights(uuid)'::regprocedure] loop
 execute replace(pg_get_functiondef(f),'public.post_views','private.all_views');
 end loop;
end $$;
create function public.post_view_total(item uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from private.all_views v where v.post_id=item and exists(
 select from public.posts p where p.id=item and (p.author_id=auth.uid() or (p.created_at<=now() and p.post_state='active' and
 (p.visibility='public' or (p.visibility='followers' and exists(select from public.follows where follower_id=auth.uid() and following_id=p.author_id))))))
$$;
do $$ declare def text:=pg_get_viewdef('public.posts_feed'::regclass); old text:='( SELECT (count(*))::integer AS count
                           FROM post_views pv
                          WHERE (pv.post_id = p_1.id))';
begin
 if strpos(def,old)=0 then raise exception 'Unexpected feed projection';end if;
 execute 'create or replace view public.posts_feed with (security_invoker=true) as '||replace(def,old,'public.post_view_total(p_1.id)');
end $$;
