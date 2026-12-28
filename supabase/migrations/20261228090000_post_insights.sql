-- A view is one member's first recorded impression. Existing views have no attribution.
alter table public.post_views add column origin text not null default 'unknown'
 check (origin in ('unknown','feed','profile','reels'));
drop policy "Post views are publicly readable" on public.post_views;
create policy visible_post_impressions on public.post_views as restrictive for insert
 to authenticated with check(exists(select 1 from public.posts p where p.id=post_id and p.post_state='active' and p.created_at<=now()));

create function public.fixora_insights(target uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.posts%rowtype;
begin
 if actor is null then raise exception 'Sign in required';end if;
 select * into item from public.posts where id=target and author_id=actor and post_state='active' and created_at<=now();
 if not found then
  return jsonb_build_object('access',case when exists(
   select 1 from public.vendor_applications v where v.user_id=actor and v.application_type in ('vendor','repairer') and v.status='approved'
  ) then 'create' else 'join' end);
 end if;
 return jsonb_build_object(
 'access','owner','body',item.body,'created',item.created_at,'visibility',item.visibility,
 'media',item.media_urls[1],
 'likes',(select count(*) from public.post_likes where post_id=target),
 'comments',(select count(*) from public.comments where post_id=target),
 'reposts',(select count(*) from public.post_reposts where post_id=target),
 'saves',(select count(*) from public.saved_posts where post_id=target),
 'views',(select count(*) from public.post_views where post_id=target),
 'followers',(select count(*) from public.post_views v join public.follows f on f.follower_id=v.viewer_id and f.following_id=actor where v.post_id=target),
 'traffic',(select coalesce(jsonb_object_agg(origin,n),'{}'::jsonb) from (select origin,count(*) n from public.post_views where post_id=target group by origin) t),
 'history',(select coalesce(jsonb_agg(jsonb_build_array(d,n) order by d),'[]'::jsonb) from
 (select (viewed_at at time zone 'UTC')::date d,count(*) n from public.post_views where post_id=target group by 1) t)
 );
end $$;
revoke all on function public.fixora_insights(uuid) from public,anon;
grant execute on function public.fixora_insights(uuid) to authenticated;
