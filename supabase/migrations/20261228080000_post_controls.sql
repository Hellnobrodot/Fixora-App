alter table public.posts
 add column comment_scope text not null default 'everyone' check(comment_scope in ('everyone','followers','off')),
 add column post_state text not null default 'active' check(post_state in ('active','archive','trash')),
 add column alerts_enabled boolean not null default true;
create policy post_publication on public.posts as restrictive for select using
 (author_id=(select auth.uid()) or (post_state='active' and created_at<=now()));
create policy post_comment_access on public.comments as restrictive for insert with check (
 exists(select from public.posts p where p.id=post_id and p.post_state='active' and p.created_at<=now() and
 (p.author_id=(select auth.uid()) or p.comment_scope='everyone' or (p.comment_scope='followers' and exists(
 select from public.follows f where f.following_id=p.author_id and f.follower_id=(select auth.uid()))))));
create policy visible_post_comments on public.comments as restrictive for select using (exists(select from public.posts p where p.id=post_id));
create function private.skip_muted_post() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.entity_type='post' and exists(select from public.posts where id=new.entity_id and author_id=new.recipient_id and not alerts_enabled) then return null; end if;
 return new;
end $$;
revoke all on function private.skip_muted_post() from public,anon,authenticated;
create trigger skip_muted_post before insert on public.notifications for each row execute function private.skip_muted_post();
do $$declare definition text; begin
 definition:=rtrim(pg_get_viewdef('public.posts_feed'::regclass), E'; \n');
 execute 'create or replace view public.posts_feed with (security_invoker=true) as select * from ('||definition||') feed where created_at<=now() and exists(select from public.posts live where live.id=feed.id and live.post_state=''active'')';
end$$;
