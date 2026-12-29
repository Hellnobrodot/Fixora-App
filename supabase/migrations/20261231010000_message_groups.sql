-- Separate from direct conversations, receipts, media and key distribution.
create table fixora_private.message_groups (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(title) between 1 and 80),
 epoch integer not null default 1,
 activity timestamptz not null default now()
);
create table fixora_private.group_people (
 room uuid references fixora_private.message_groups on delete cascade,
 person uuid references public.profiles(id) on delete cascade,
 invited_by uuid references public.profiles(id) on delete cascade,
 since_epoch integer,
 seen_through bigint not null default 0,
 primary key(room,person),
 check ((since_epoch is null) <> (invited_by is null))
);
create index group_inbox on fixora_private.group_people(person);
create index group_inviter on fixora_private.group_people(invited_by);
create table fixora_private.group_keys (
 room uuid references fixora_private.message_groups on delete cascade,
 epoch integer,
 secret bytea not null default extensions.gen_random_bytes(32),
 primary key(room,epoch)
);
create table fixora_private.group_posts (
 seq bigint generated always as identity primary key,
 room uuid not null,
 epoch integer not null,
 author uuid not null,
 cipher text not null check(length(cipher) between 56 and 20000),
 sent timestamptz not null default clock_timestamp(),
 foreign key(room,epoch) references fixora_private.group_keys on delete cascade
);
create index group_history on fixora_private.group_posts(room,seq desc);
alter table fixora_private.message_groups enable row level security;
alter table fixora_private.group_people enable row level security;
alter table fixora_private.group_keys enable row level security;
alter table fixora_private.group_posts enable row level security;
revoke all on fixora_private.message_groups, fixora_private.group_people,
 fixora_private.group_keys, fixora_private.group_posts from public,anon,authenticated;

create function public.fixora_groups(action text, gid uuid default null, val text default null,
 version integer default null, before_seq bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid := auth.uid();
 g fixora_private.message_groups;
 self_row fixora_private.group_people;
 target uuid;
 page jsonb;
begin
 if me is null then raise exception 'Sign in required'; end if;
 if action='badge' then
  return to_jsonb((select count(*) from fixora_private.group_people m where m.person=me and
   (m.since_epoch is null or exists(select from fixora_private.group_posts a where a.room=m.room and a.seq>m.seen_through and a.epoch>=m.since_epoch and a.author<>me))));
 elsif action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object(
   'id',r.id,'title',r.title,'inviter',p.username,'pending',m.since_epoch is null,
   'unread',exists(select from fixora_private.group_posts a where a.room=m.room and a.seq>m.seen_through and a.epoch>=m.since_epoch and a.author<>me),
   'size',(select count(*) from fixora_private.group_people a where a.room=r.id and a.since_epoch is not null))
   order by (m.since_epoch is null) desc,r.activity desc)
   from fixora_private.group_people m join fixora_private.message_groups r on r.id=m.room
   left join public.profiles p on p.id=m.invited_by where m.person=me),'[]');
 elsif action='create' then
  insert into fixora_private.message_groups(title) values(btrim(val)) returning * into g;
  insert into fixora_private.group_people(room,person,since_epoch) values(g.id,me,1);
  insert into fixora_private.group_keys(room,epoch) values(g.id,1);
  return to_jsonb(g.id);
 end if;

 -- Serialize membership changes and sends before checking capacity or key version.
 if action in ('read','members') then
  select * into g from fixora_private.message_groups where id=gid for share;
 else
  select * into g from fixora_private.message_groups where id=gid for update;
 end if;
 select * into self_row from fixora_private.group_people where room=gid and person=me;
 if not found then raise exception 'Group unavailable'; end if;
 if action='reject' and self_row.since_epoch is null then
  delete from fixora_private.group_people where room=gid and person=me;
  return 'true';
 elsif action='join' and self_row.since_epoch is null then
  target:=me;
 elsif self_row.since_epoch is null then
  raise exception 'Join first';
 elsif action='seen' then
  update fixora_private.group_people set seen_through=greatest(seen_through,before_seq)
  where room=gid and person=me and exists(select from fixora_private.group_posts where room=gid and seq=before_seq);
  return 'true';
 elsif action in ('invite','add') then
  select id into target from public.profiles where lower(username)=lower(btrim(val)) and id<>me;
  if target is null then raise exception 'Username unavailable'; end if;
 elsif action='leave' then
  delete from fixora_private.group_people where room=gid and (person=me or invited_by=me);
  if not exists(select from fixora_private.group_people where room=gid and since_epoch is not null) then
   delete from fixora_private.message_groups where id=gid;
   return 'true';
  end if;
 elsif action='members' then
  return (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.username) order by p.username)
   from fixora_private.group_people m join public.profiles p on p.id=m.person
   where m.room=gid and m.since_epoch is not null);
 elsif action='send' then
  if version is distinct from g.epoch then raise exception 'Membership changed. Refresh and resend.'; end if;
  if val !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid ciphertext'; end if;
  insert into fixora_private.group_posts(room,epoch,author,cipher) values(gid,g.epoch,me,val);
  update fixora_private.message_groups set activity=clock_timestamp() where id=gid;
  return 'true';
 elsif action='read' then
  select coalesce(jsonb_agg(to_jsonb(t) order by t.seq desc),'[]') into page from (
   select s.seq,s.author,s.sent,s.cipher,p.username as name,s.epoch
   from fixora_private.group_posts s left join public.profiles p on p.id=s.author
   where s.room=gid and s.epoch>=self_row.since_epoch and (before_seq is null or s.seq<before_seq)
   order by s.seq desc limit 50
  ) t;
  return jsonb_build_object('posts',page,'version',g.epoch,'keys',
   (select jsonb_object_agg(k.epoch,encode(k.secret,'base64')) from fixora_private.group_keys k
    where k.room=gid and k.epoch>=self_row.since_epoch and
    (k.epoch=g.epoch or k.epoch in (select (x->>'epoch')::integer from jsonb_array_elements(page) x))));
 else raise exception 'Invalid group action';
 end if;

 if action in ('invite','join','add') then
  if exists(select from fixora_private.group_people m join public.member_blocks b
    on (b.owner_id=target and b.blocked_id=m.person) or (b.blocked_id=target and b.owner_id=m.person)
    where m.room=gid and m.since_epoch is not null)
  then raise exception 'Member unavailable'; end if;
  if (select count(*) from fixora_private.group_people where room=gid and since_epoch is not null)>=1000
  then raise exception 'Group full (1,000 members)'; end if;
  if action='invite' then
   insert into fixora_private.group_people(room,person,invited_by) values(gid,target,me) on conflict do nothing;
   if not found then raise exception 'Already invited or a member'; end if;
   return 'true';
  end if;
  if action='add' then
   if not exists(select from public.follows where follower_id=target and following_id=me)
     or not exists(select from public.follows where follower_id=me and following_id=target)
     then raise exception 'Direct adds require mutual following. Send an invitation instead.'; end if;
   insert into fixora_private.group_people(room,person,since_epoch) values(gid,target,g.epoch+1) on conflict do nothing;
   if not found then raise exception 'Already invited or a member'; end if;
  else
   update fixora_private.group_people set since_epoch=g.epoch+1,invited_by=null where room=gid and person=me;
  end if;
 end if;
 update fixora_private.message_groups set epoch=epoch+1,activity=clock_timestamp() where id=gid;
 insert into fixora_private.group_keys(room,epoch) values(gid,g.epoch+1);
 return 'true';
end $$;
revoke all on function public.fixora_groups(text,uuid,text,integer,bigint) from public,anon;
grant execute on function public.fixora_groups(text,uuid,text,integer,bigint) to authenticated;
