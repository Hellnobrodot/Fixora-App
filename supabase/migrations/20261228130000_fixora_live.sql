create table public.story_exclusions(
 owner_id uuid default auth.uid() references auth.users on delete cascade,
 viewer_id uuid references auth.users on delete cascade,
 primary key(owner_id,viewer_id),check(owner_id<>viewer_id));
alter table public.story_exclusions enable row level security;
revoke all on public.story_exclusions from public,anon,authenticated;
grant select,insert,delete on public.story_exclusions to authenticated;
create policy owner_only on public.story_exclusions for all to authenticated using (owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create function private.audience_allowed(owner uuid,viewer uuid) returns boolean language sql stable security definer set search_path='' as $$
select owner=viewer or (viewer is not null and not exists(select from public.story_exclusions where owner_id=owner and viewer_id=viewer)
 and not exists(select from public.member_blocks where (owner_id=owner and blocked_id=viewer) or (blocked_id=owner and owner_id=viewer)))
 or (viewer is null and not exists(select from public.story_exclusions where owner_id=owner));
$$;
revoke all on function private.audience_allowed from public,anon,authenticated;
create function private.story_allowed(owner uuid) returns boolean language sql stable security definer set search_path='' as $$ select private.audience_allowed(owner,auth.uid()) $$;
create policy story_audience on public.stories as restrictive for select using(private.story_allowed(coalesce(author_id,user_id)));

create table private.broadcasts(
 id uuid primary key default gen_random_uuid(),owner uuid not null references auth.users on delete cascade,
 title text not null,starts timestamptz not null,started timestamptz,heartbeat timestamptz,ended timestamptz,
 commenting boolean not null default true,peak int default 0);
create index broadcast_host on private.broadcasts(owner,starts);
create table private.live_pass(
 ticket uuid primary key default gen_random_uuid(),room uuid references private.broadcasts on delete cascade,
 member uuid not null references auth.users on delete cascade,
 expires timestamptz default now()+interval '90 seconds',active boolean default false,last_seen timestamptz);
create index live_members on private.live_pass(room,member);
create table private.live_events(
 id bigint generated always as identity primary key,room uuid references private.broadcasts on delete cascade,
 sender uuid not null,recipient uuid,kind text not null,body text not null,created timestamptz default now());
create index live_read on private.live_events(room,id);
revoke all on private.live_pass,private.live_events,private.broadcasts from public,anon,authenticated;
create function public.fixora_rooms(profile_id uuid default null) returns table(id uuid,title text,host uuid,display_name text,starts timestamptz,live boolean) language sql stable security definer set search_path='' as $$
 select b.id,b.title,b.owner,coalesce(nullif(p.full_name,''),p.username,'Fixora member'),b.starts,b.started is not null
 from private.broadcasts b join public.profiles p on p.id=b.owner
 where auth.uid() is not null and (profile_id is null or b.owner=profile_id) and private.audience_allowed(b.owner,auth.uid()) and b.ended is null
 and ((b.started is null and (b.owner=auth.uid() or b.starts>now()) and b.starts>now()-interval '1 hour') or b.heartbeat>now()-interval '40 seconds')
 order by b.started desc nulls last,b.starts limit 50
$$;
create function public.fixora_live_ticket(room_id uuid default null,caption text default '',scheduled timestamptz default null) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result uuid; b private.broadcasts;
begin
 if u is null then raise exception 'Sign in first';end if;
 if room_id is null then
 if scheduled<=now() then raise exception 'Choose a future time';end if;
 if (select count(*) from private.broadcasts where owner=u and starts>now()-interval '1 hour' and ended is null)>12 then raise exception 'Too many broadcasts';end if;
 insert into private.broadcasts(owner,title,starts) values(u,coalesce(nullif(trim(left(caption,100)),''),'Live on Fixora'),coalesce(scheduled,now())) returning id into room_id;
 if scheduled is not null then return room_id;end if;
 end if;
 select * into b from private.broadcasts where id=room_id;
 if not found or b.ended is not null or not private.audience_allowed(b.owner,u) or (b.owner<>u and (b.started is null or b.heartbeat<now()-interval '40 seconds')) then raise exception 'Live video unavailable';end if;
 delete from private.live_pass where expires<now()-interval '1 day';
 delete from private.live_events where created<now()-interval '1 day';
 insert into private.live_pass(room,member) values(room_id,u) returning ticket into result;
 return result;
end $$;
create function public.fixora_live(pass uuid,action text,payload text default '',target uuid default null,after_id bigint default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.live_pass;b private.broadcasts;u uuid;host boolean;visitors int;events jsonb;replacement uuid;
begin
 select * into t from private.live_pass where ticket=pass and expires>now() for update;
 if not found then raise exception 'Session expired. Reopen Live in Fixora.';end if;
 select * into b from private.broadcasts where id=t.room;
 u:=t.member; host:=u=b.owner;
 if not private.audience_allowed(b.owner,u) then raise exception 'Video unavailable';end if;
 if b.ended is not null or (not host and (b.started is null or b.heartbeat<now()-interval '40 seconds')) then return '{"ended":true}'::jsonb;end if;
 if action='exchange' and not t.active then
 update private.live_pass set ticket=gen_random_uuid(),active=true,expires=now()+interval '3 hours' where ticket=pass returning ticket into replacement;
 return jsonb_build_object('pass',replacement,'host',host,'title',b.title,'room',b.id,'owner',b.owner,'member',u);
 elsif not t.active then raise exception 'Open from Fixora';end if;
 if action='start' and host then
 update private.broadcasts set started=coalesce(started,now()),heartbeat=now() where id=b.id returning * into b;
 elsif action='end' and host then
 update private.broadcasts set ended=now() where id=b.id;
 return jsonb_build_object('ended',true,'peak',b.peak,'viewers',(select count(distinct member) from private.live_pass where room=b.id and member<>u and last_seen is not null),'comments',(select count(*) from private.live_events where room=b.id and kind='comment'));
 elsif action='toggle' and host then update private.broadcasts set commenting=not commenting where id=b.id;
 elsif action='comment' and b.commenting and char_length(trim(payload)) between 1 and 280 then
 if exists(select from private.live_events where room=b.id and sender=u and kind='comment' and created>now()-interval '1 second') then raise exception 'Wait before commenting again';end if;
 insert into private.live_events(room,sender,kind,body) values(b.id,u,action,payload);
 elsif action='join' and not host then
 insert into private.live_events(room,sender,recipient,kind,body) values(b.id,u,b.owner,action,'');
 elsif ((action='offer' and host) or (action='answer' and not host and target=b.owner)) and char_length(payload)<40000 and exists(select from private.live_pass where member=target and room=b.id and active and expires>now()) then
 insert into private.live_events(room,sender,recipient,kind,body) values(b.id,u,target,action,payload);
 elsif action='poll' then
 update private.live_pass set last_seen=now() where ticket=pass;
 select count(distinct member) into visitors from private.live_pass where room=b.id and member<>b.owner and last_seen>now()-interval '15 seconds';
 if host then update private.broadcasts set heartbeat=now(),peak=greatest(peak,visitors) where id=b.id;end if;
 select jsonb_agg(x) into events from (select e.id,e.kind,e.body,e.sender,coalesce(nullif(p.full_name,''),p.username,'Member') as name from private.live_events e left join public.profiles p on p.id=e.sender where e.room=b.id and e.id>after_id and (e.recipient=u or e.kind='comment') and (e.kind='comment' or e.created>now()-interval '30 seconds') order by e.id limit 80)x;
 return jsonb_build_object('events',coalesce(events,'[]'::jsonb),'count',visitors,'commenting',b.commenting);
 else raise exception 'Action unavailable';end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.fixora_rooms,public.fixora_live_ticket,public.fixora_live from public,anon,authenticated;
grant execute on function public.fixora_rooms,public.fixora_live_ticket to authenticated;
grant execute on function public.fixora_live to anon,authenticated;
