create or replace function public.fixora_post_activity(post_ids uuid[])
returns table(post_id uuid,likes bigint,comments bigint,reposts bigint,liked boolean,reposted boolean,saved boolean,preview jsonb)
language sql stable security invoker set search_path='' as $$
 select p.id,
 (select count(*) from public.post_likes l where l.post_id=p.id),
 (select count(*) from public.comments c where c.post_id=p.id),
 (select count(*) from public.post_reposts r where r.post_id=p.id),
 exists(select from public.post_likes l where l.post_id=p.id and l.user_id=(select auth.uid())),
 exists(select from public.post_reposts r where r.post_id=p.id and r.user_id=(select auth.uid())),
 exists(select from public.saved_posts s where s.post_id=p.id and s.user_id=(select auth.uid())),
 (select jsonb_build_object('id',c.id,'body',c.body,'author',jsonb_build_object('full_name',a.full_name,'username',a.username,'avatar_url',a.avatar_url))
 from public.comments c left join public.profiles a on a.id=c.author_id where c.post_id=p.id order by c.created_at desc limit 1)
 from public.posts p where p.id=any(post_ids[1:100]);
$$;
revoke all on function public.fixora_post_activity(uuid[]) from public,anon;
grant execute on function public.fixora_post_activity(uuid[]) to authenticated;
create index if not exists fixora_recent_post_comments on public.comments(post_id,created_at desc);
