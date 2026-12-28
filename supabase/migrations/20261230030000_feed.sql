-- Keep first-follow time across unfollows. Existing edges have unknown provenance
-- and cannot be recycled for growth credit.
create table private.feed_first_follow (
  target uuid references auth.users on delete cascade,
  actor uuid references auth.users on delete cascade,
  first_at timestamptz not null default now(),
  primary key(target,actor)
);
revoke all on private.feed_first_follow from public,anon,authenticated;
create index feed_growth on private.feed_first_follow(target,first_at);
create function private.feed_follow_clock() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  insert into private.feed_first_follow(target,actor)
  values(new.following_id,new.follower_id) on conflict do nothing;
  return new;
end $$;
revoke all on function private.feed_follow_clock() from public,anon,authenticated;
create trigger feed_follow_clock after insert on public.follows
for each row execute function private.feed_follow_clock();
insert into private.feed_first_follow
select following_id,follower_id,'-infinity'::timestamptz from public.follows on conflict do nothing;

-- Only a composite score leaves the server. Never return identities of
-- customers, settlement amounts, follower lists or other users' saves.
create function public.feed_signals(ids uuid[])
returns table(post_id uuid, points integer, excluded boolean)
language sql stable security definer set search_path='' as $$
with candidates as materialized (
  select p.id,p.author_id from public.posts p
  where p.id=any(ids[1:12]) and p.visibility='public' and p.post_state='active'
    and p.created_at<=now() and not exists(
      select from public.member_blocks b where
      (b.owner_id=auth.uid() and b.blocked_id=p.author_id) or
      (b.blocked_id=auth.uid() and b.owner_id=p.author_id))
), authors as (select distinct author_id from candidates),
edges as (
  select c.id,c.author_id,l.user_id actor,1 weight from candidates c join public.post_likes l on l.post_id=c.id
  union all select c.id,c.author_id,r.user_id,2 from candidates c join public.post_reposts r on r.post_id=c.id
  union all select c.id,c.author_id,m.author_id,2 from candidates c join public.comments m on m.post_id=c.id
), growth as (
  select g.target,g.actor from authors a join private.feed_first_follow g on g.target=a.author_id
  join public.follows f on f.following_id=g.target and f.follower_id=g.actor
  where g.first_at between now()-interval '30 days' and now()-interval '1 day'
), buyers as (
  select distinct s.seller_id,o.customer_id from authors a
  join private.seller_settlements s on s.seller_id=a.author_id
  join public.orders o on o.id=s.order_id
  where s.kind='sale' and s.settled_at between now()-interval '90 days' and now()
    and o.customer_id<>s.seller_id
    and exists(select from public.order_items i join public.products p on p.id=i.product_id
      where i.order_id=o.id and p.seller_id=s.seller_id)
    and not exists(select from private.seller_settlements r where r.order_id=s.order_id
      and r.seller_id=s.seller_id and r.kind='refund')
), members as materialized (
  select u.id, (u.created_at<=now()-interval '7 days' and
    (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)) mature,
    (coalesce(u.raw_app_meta_data->>'is_test','false')='true'
     or coalesce(u.email,'') ~* '@(example\.(org|com|net)|[^@]+\.(test|invalid))$'
     or coalesce(p.username,'') ~* '^(fixora[._-]*)?(test(er|ing)?|demo|fixture|qa)([._-]*(account|user|vendor|repairer|seller|buyer|bot))?[._0-9-]*$'
     or coalesce(p.full_name,'') ~* '^(fixora )?(test(er|ing)?|demo|fixture|qa)( (account|user|vendor|repairer|seller|buyer|bot))?[ 0-9]*$'
     or u.deleted_at is not null or u.banned_until>now() is true) excluded
  from auth.users u join public.profiles p on p.id=u.id where u.id in
    (select author_id from authors union select actor from edges union select actor from growth union select customer_id from buyers)
), trusted as (
  select id from members where mature and not excluded
), interactions as (
  select e.id,e.actor,max(weight) weight from edges e join trusted t on t.id=e.actor
  where e.actor<>e.author_id group by e.id,e.actor
), affinity as (
  select p.author_id,count(distinct p.id) n from public.posts p join authors a on a.author_id=p.author_id
  where p.post_state='active' and p.visibility='public' and p.created_at between now()-interval '60 days' and now()
    and (exists(select from public.post_likes l where l.post_id=p.id and l.user_id=auth.uid())
      or exists(select from public.saved_posts s where s.post_id=p.id and s.user_id=auth.uid()))
  group by p.author_id
)
select c.id, case when m.excluded then 0 else (
  least(12,round(4*ln(1+coalesce((select sum(weight) from interactions i where i.id=c.id),0))))
  + least(6,round(2*ln(1+(select count(distinct g.actor) from growth g join trusted t on t.id=g.actor where g.target=c.author_id and g.actor<>g.target))))
  + least(7,round(3*ln(1+(select count(*) from buyers b join trusted t on t.id=b.customer_id where b.seller_id=c.author_id))))
  + least(6,2*coalesce(a.n,0))
  - case when exists(select from public.post_views v where v.post_id=c.id and v.viewer_id=auth.uid()) then 5 else 0 end
)::integer end,m.excluded
from candidates c join members m on m.id=c.author_id left join affinity a on a.author_id=c.author_id
$$;
revoke all on function public.feed_signals(uuid[]) from public;
grant execute on function public.feed_signals(uuid[]) to anon,authenticated;
