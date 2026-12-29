alter table fixora_private.message_groups
 add column admin_id uuid, add column created_at timestamptz, add column creator uuid,
 add column photo text,add column description text,add column token uuid default gen_random_uuid(),
 add column add_all boolean not null default true,add column share_all boolean not null default false,
 add column approval boolean not null default false,add column send_all boolean not null default true,
 add column edit_all boolean not null default true,add column days int not null default 0 check(days in(0,1,7,90));
update fixora_private.message_groups g set admin_id=(select person from fixora_private.group_people where room=g.id and since_epoch is not null order by since_epoch,person limit 1);
create unique index group_token on fixora_private.message_groups(token);
alter table fixora_private.group_people add column tag text,add column cleared bigint default 0;
alter table fixora_private.group_posts add column expires timestamptz;
create table fixora_private.group_events(room uuid references fixora_private.message_groups on delete cascade,epoch int,person uuid,kind text,stamp timestamptz default clock_timestamp());
create index group_event_index on fixora_private.group_events(room,epoch);
alter table fixora_private.group_events enable row level security;
revoke all on fixora_private.group_events from public,anon,authenticated;
create table fixora_private.join_requests(room uuid references fixora_private.message_groups on delete cascade,person uuid references public.profiles on delete cascade,primary key(room,person));
create table fixora_private.group_reports(id uuid primary key default gen_random_uuid(),room uuid,reporter uuid,reason text,created_at timestamptz default now());
alter table fixora_private.join_requests enable row level security;
alter table fixora_private.group_reports enable row level security;
revoke all on fixora_private.join_requests,fixora_private.group_reports from public,anon,authenticated;
select cron.schedule('expire-group-posts','*/10 * * * *','delete from fixora_private.group_posts where expires<=now()');
create or replace function public.fixora_groups(action text, gid uuid default null, val text default null,
 version integer default null, before_seq bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid := auth.uid();
 g fixora_private.message_groups;
 self_row fixora_private.group_people;
 target uuid;
 page jsonb; opts jsonb; who text;
begin
 if me is null then raise exception 'Sign in required'; end if;
 if action='badge' then
  return to_jsonb((select count(*) from fixora_private.group_people m where m.person=me and
   (m.since_epoch is null or exists(select from fixora_private.group_posts a where a.room=m.room and a.seq>greatest(m.seen_through,m.cleared) and (a.expires is null or a.expires>now()) and a.epoch>=m.since_epoch and a.author<>me))));
 elsif action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object(
   'photo',r.photo,'id',r.id,'title',r.title,'inviter',p.username,'pending',m.since_epoch is null,
   'unread',exists(select from fixora_private.group_posts a where a.room=m.room and a.seq>greatest(m.seen_through,m.cleared) and (a.expires is null or a.expires>now()) and a.epoch>=m.since_epoch and a.author<>me),
   'size',(select count(*) from fixora_private.group_people a where a.room=r.id and a.since_epoch is not null))
   order by (m.since_epoch is null) desc,r.activity desc)
   from fixora_private.group_people m join fixora_private.message_groups r on r.id=m.room
   left join public.profiles p on p.id=m.invited_by where m.person=me),'[]');
 elsif action='setup' then
  opts:=val::jsonb;
  gid:=(public.fixora_groups('create',null,coalesce(nullif(trim(opts->>'name'),''),'Group 1'))#>>'{}')::uuid;
  perform public.fixora_groups('settings',gid,val);
  for who in select jsonb_array_elements_text(opts->'people') loop
   perform public.fixora_groups('select_member',gid,who);
  end loop;
  return to_jsonb(gid);
 elsif action='link_join' then
  select * into g from fixora_private.message_groups where token=val::uuid for update;
  if not found or g.admin_id is null then raise exception 'Invite unavailable'; end if;
  gid:=g.id;
  if exists(select from fixora_private.group_people where room=gid and person=me and since_epoch is not null) then return '"Joined"';end if;
  if g.approval then
   insert into fixora_private.join_requests values(gid,me) on conflict do nothing;
   return '"Request sent"';
  end if;
  insert into fixora_private.group_people(room,person,invited_by) values(gid,me,g.admin_id) on conflict do nothing;
  perform public.fixora_groups('join',gid);
  return '"Joined"';
 elsif action='create' then
  insert into fixora_private.message_groups(title,admin_id,creator,created_at) values(btrim(val),me,me,now()) returning * into g;
  insert into fixora_private.group_people(room,person,since_epoch) values(g.id,me,1);
  insert into fixora_private.group_keys(room,epoch) values(g.id,1);
  insert into fixora_private.group_events(room,epoch,person,kind) values(g.id,1,me,'Created');
  return to_jsonb(g.id);
 end if;

 -- Serialize membership changes and sends before checking capacity or key version.
 if action in ('read','members','events','details','media_key') then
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
 elsif action='events' then
  return coalesce((select jsonb_agg(to_jsonb(x)) from (
    select e.kind,e.stamp,coalesce(p.full_name,'Member') as name from fixora_private.group_events e
    left join public.profiles p on p.id=e.person where e.room=gid and e.epoch>=self_row.since_epoch order by e.stamp desc limit 100) x),'[]');
 elsif action='media_key' then
  if version is null or version<self_row.since_epoch or version>g.epoch then raise exception 'Unavailable';end if;
  return (select to_jsonb(encode(secret,'base64')) from fixora_private.group_keys where room=gid and epoch=version);
 elsif action='details' then
  return (to_jsonb(g)-'token')||jsonb_build_object('people',public.fixora_groups('members',gid),
   'requests',case when g.admin_id=me then (select jsonb_agg(jsonb_build_object('id',p.id,'name',p.username)) from fixora_private.join_requests r join public.profiles p on p.id=r.person where r.room=gid) end);
 elsif action='settings' then
  opts:=val::jsonb;
  if me is distinct from g.admin_id and (not g.edit_all or opts ?| array['add_all','share_all','approval','send_all','edit_all']) then raise exception 'Admins only';end if;
  if opts ? 'photo' and (opts->>'photo' not like 'https://epnlgpakpkydkcfhjohl.supabase.co/storage/v1/object/public/avatars/%' or length(opts->>'photo')>900) then raise exception 'Invalid group photo';end if;
  update fixora_private.message_groups set photo=coalesce(opts->>'photo',photo),description=coalesce(left(opts->>'description',512),description),
   days=coalesce((opts->>'days')::int,days),add_all=coalesce((opts->>'add_all')::boolean,add_all),
   edit_all=coalesce((opts->>'edit_all')::boolean,edit_all),send_all=coalesce((opts->>'send_all')::boolean,send_all),
   share_all=coalesce((opts->>'share_all')::boolean,share_all),approval=coalesce((opts->>'approval')::boolean,approval)
   where id=gid;
  return 'true';
 elsif action='link' then
  if not g.share_all and me is distinct from g.admin_id then raise exception 'Admins only';end if;
  return to_jsonb(g.token);
 elsif action='tag' then
  update fixora_private.group_people set tag=left(val,30) where room=gid and person=me;return 'true';
 elsif action='clear' then
  update fixora_private.group_people set cleared=coalesce((select max(seq) from fixora_private.group_posts where room=gid),0) where room=gid and person=me;return 'true';
 elsif action='report' then
  insert into fixora_private.group_reports(room,reporter,reason) values(gid,me,left(val,1000));return 'true';
 elsif action in ('approve','deny') then
  if me is distinct from g.admin_id then raise exception 'Admins only';end if;
  delete from fixora_private.join_requests where room=gid and person=val::uuid returning person into target;
  if not found then raise exception 'Request unavailable'; end if;
  if action='deny' then return 'true';end if;
  insert into fixora_private.group_people(room,person,invited_by) values(gid,target,me) on conflict do nothing;
 elsif action='seen' then
  update fixora_private.group_people set seen_through=greatest(seen_through,before_seq)
  where room=gid and person=me and exists(select from fixora_private.group_posts where room=gid and seq=before_seq);
  return 'true';
 elsif action in ('invite','add','select_member') then
  if me is distinct from g.admin_id and not g.add_all then raise exception 'Admins only';end if;
  if action='select_member' then
   select id into target from public.profiles where id=val::uuid and id<>me;
   action:=case when (not g.approval or me=g.admin_id) and exists(select from public.follows where follower_id=target and following_id=me) and exists(select from public.follows where follower_id=me and following_id=target) then 'add' else 'invite' end;
  else
  select id into target from public.profiles where lower(username)=lower(btrim(val)) and id<>me;end if;
  if target is null then raise exception 'Username unavailable'; end if;
 elsif action='leave' then
  if me=g.admin_id then
   update fixora_private.message_groups set admin_id=(select person from fixora_private.group_people where room=gid and person<>me and since_epoch is not null order by since_epoch limit 1),token=gen_random_uuid() where id=gid;
  end if;
  delete from fixora_private.group_people where room=gid and (person=me or invited_by=me);
  if not exists(select from fixora_private.group_people where room=gid and since_epoch is not null) then
   delete from fixora_private.message_groups where id=gid;
   return 'true';
  end if;
 elsif action='members' then
  return (select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.full_name,p.username),'username',p.username,'avatar_url',p.avatar_url,'tag',m.tag,'joined',m.since_epoch) order by m.since_epoch,p.username)
   from fixora_private.group_people m join public.profiles p on p.id=m.person
   where m.room=gid and m.since_epoch is not null);
 elsif action='send' then
  if not g.send_all and me is distinct from g.admin_id then raise exception 'Admins only';end if;
  if version is distinct from g.epoch then raise exception 'Membership changed. Refresh and resend.'; end if;
  if val !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid ciphertext'; end if;
  insert into fixora_private.group_posts(room,epoch,author,cipher,expires) values(gid,g.epoch,me,val,now()+make_interval(days=>nullif(g.days,0)));
  update fixora_private.message_groups set activity=clock_timestamp() where id=gid;
  return 'true';
 elsif action='read' then
  select coalesce(jsonb_agg(to_jsonb(t) order by t.seq desc),'[]') into page from (
   select s.expires,s.seq,s.author,s.sent,s.cipher,p.username as name,s.epoch
   from fixora_private.group_posts s left join public.profiles p on p.id=s.author
   where s.room=gid and s.seq>self_row.cleared and (s.expires is null or s.expires>now()) and s.epoch>=self_row.since_epoch and (before_seq is null or s.seq<before_seq)
   order by s.seq desc limit 50
  ) t;
  return jsonb_build_object('posts',page,'version',g.epoch,'keys',
   (select jsonb_object_agg(k.epoch,encode(k.secret,'base64')) from fixora_private.group_keys k
    where k.room=gid and k.epoch>=self_row.since_epoch and
    (k.epoch=g.epoch or k.epoch in (select (x->>'epoch')::integer from jsonb_array_elements(page) x))));
 else raise exception 'Invalid group action';
 end if;

 if action in ('invite','join','add','approve') then
  if action in ('invite','add') and g.approval and me is distinct from g.admin_id then
   if action='add' then raise exception 'Admin approval required';end if;
  end if;
  if action='join' and g.approval and self_row.invited_by is distinct from g.admin_id then
   insert into fixora_private.join_requests values(gid,me) on conflict do nothing;
   delete from fixora_private.group_people where room=gid and person=me;
   return '"requested"';
  end if;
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
  delete from fixora_private.join_requests where room=gid and person=target;
  if action='add' then
   if not exists(select from public.follows where follower_id=target and following_id=me)
     or not exists(select from public.follows where follower_id=me and following_id=target)
     then raise exception 'Direct adds require mutual following. Send an invitation instead.'; end if;
   insert into fixora_private.group_people(room,person,since_epoch) values(gid,target,g.epoch+1) on conflict do nothing;
   if not found then raise exception 'Already invited or a member'; end if;
  else
   update fixora_private.group_people set since_epoch=g.epoch+1,invited_by=null where room=gid and person=target and since_epoch is null; if not found then raise exception 'Already joined';end if;
  end if;
 end if;
 insert into fixora_private.group_events(room,epoch,person,kind) values(gid,g.epoch+1,coalesce(target,me),case when action='leave' then 'Left' else 'Joined' end);
 update fixora_private.message_groups set epoch=epoch+1,activity=clock_timestamp() where id=gid;
 insert into fixora_private.group_keys(room,epoch) values(gid,g.epoch+1);
 return 'true';
end $$;
revoke all on function public.fixora_groups(text,uuid,text,integer,bigint) from public,anon;
grant execute on function public.fixora_groups(text,uuid,text,integer,bigint) to authenticated;

-- Group attachment paths are scoped to membership epochs.
insert into storage.buckets(id,name,public,file_size_limit) values('group-files','group-files',false,8100000);
create function public.group_file_access(path text,writing boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from fixora_private.group_people p join fixora_private.message_groups g on g.id=p.room
 join fixora_private.group_keys k on k.room=g.id and k.epoch>=p.since_epoch
 where p.person=auth.uid() and split_part(path,'/',1)='g_'||p.room||'_'||k.epoch
 and (not writing or (k.epoch=g.epoch and (g.send_all or g.admin_id=p.person))))
$$;
revoke all on function public.group_file_access(text,boolean) from public,anon;
grant execute on function public.group_file_access(text,boolean) to authenticated;
create policy group_files_read on storage.objects for select to authenticated using(bucket_id='group-files' and public.group_file_access(name,false));
create policy group_files_upload on storage.objects for insert to authenticated with check(bucket_id='group-files' and public.group_file_access(name,true));
