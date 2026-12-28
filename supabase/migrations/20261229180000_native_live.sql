-- Runtime 5. Keep the ticket issuer and scheduled broadcast directory unchanged.
alter table private.live_pass add column connection_id uuid unique,
 add column stage text not null default 'watching'
 check(stage in ('watching','requested','approved','publishing'));
-- One outgoing stream per publisher/subscriber pair. Never expose bearer tickets.
create table private.live_links (
 source_id uuid references private.live_pass(connection_id) on delete cascade,
 sink_id uuid references private.live_pass(connection_id) on delete cascade,
 revision uuid not null, offer text not null, answer text,
 primary key(source_id,sink_id), check(source_id<>sink_id)
);
create index live_sink on private.live_links(sink_id);
revoke all on private.live_links from public,anon,authenticated;

create function public.fixora_native_live(pass uuid, action text, target uuid default null,
 payload text default '', version_id uuid default null, after_id bigint default 0, known uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); b private.broadcasts; t private.live_pass; peer private.live_pass;
 host boolean; roster jsonb; events jsonb; links jsonb; viewers int; cursor_id bigint;
begin
 -- Serialize stage admissions and event IDs within this room.
 select r.* into b from private.broadcasts r join private.live_pass l on l.room=r.id
 where l.ticket=pass and l.member=u for update of r;
 if not found or b.ended is not null or not private.audience_allowed(b.owner,u) then
   return '{"ended":true}'::jsonb;
 end if;
 host:=u=b.owner;
 if not host and (b.started is null or b.heartbeat is null or b.heartbeat<now()-interval '40 seconds') then
   return '{"ended":true}'::jsonb;
 end if;
 select * into t from private.live_pass where ticket=pass and member=u and expires>now() for update;
 if not found then return '{"ended":true}'::jsonb; end if;
 if action='enter' and not t.active then
   delete from private.live_pass where room=b.id and member=u and connection_id is not null;
   update private.live_pass set active=true,connection_id=gen_random_uuid(),last_seen=now(),
     stage=case when host then 'publishing' else 'watching' end,expires=now()+interval '3 hours'
     where ticket=pass returning * into t;
   if host then
     update private.broadcasts set started=coalesce(started,now()),heartbeat=now() where id=b.id;
   else
     insert into private.live_events(room,sender,kind,body) values(b.id,u,'arrival','');
   end if;
   select coalesce(max(id),0) into cursor_id from private.live_events where room=b.id;
   return jsonb_build_object('connection',t.connection_id,'cursor',cursor_id);
 end if;
 if t.connection_id is null or not t.active then return '{"ended":true}'::jsonb; end if;
 if action='leave' then
   if host then
     update private.broadcasts set ended=now() where id=b.id;
     delete from private.live_pass where room=b.id;
   else
     delete from private.live_pass where ticket=pass;
   end if;
   return '{"ended":true}'::jsonb;
 end if;
 delete from private.live_pass where room=b.id and connection_id is not null and
   (expires<=now() or last_seen<now()-interval '35 seconds' or not private.audience_allowed(b.owner,member));
 if not exists(select from private.live_pass where ticket=pass) then return '{"ended":true}'::jsonb; end if;

 if target is not null then
   select * into peer from private.live_pass where room=b.id and connection_id=target and member<>u;
   if not found then raise exception 'Member has left'; end if;
 end if;
 if action='poll' then
   update private.live_pass set last_seen=now() where ticket=pass;
   select count(*) into viewers from private.live_pass where room=b.id and connection_id is not null
     and member<>b.owner and last_seen>now()-interval '15 seconds';
   if host then update private.broadcasts set heartbeat=now(),peak=greatest(peak,viewers) where id=b.id; end if;
   select jsonb_agg(jsonb_build_object('id',l.connection_id,'host',l.member=b.owner,
     'name',coalesce(nullif(p.full_name,''),p.username,'Member'),'avatar',p.avatar_url,
     'stage',l.stage) order by (l.member=b.owner) desc,l.connection_id)
   into roster from private.live_pass l left join public.profiles p on p.id=l.member
   where l.room=b.id and l.connection_id is not null and
     (host or l.member=u or l.stage='publishing' or t.stage='publishing');
   select jsonb_agg(x) into events from (
     select e.id,e.kind,e.body,coalesce(nullif(p.full_name,''),p.username,'Member') as name,p.avatar_url as avatar
     from private.live_events e left join public.profiles p on p.id=e.sender
     where e.room=b.id and e.id>after_id and e.kind in ('comment','arrival','heart')
     order by e.id limit 80
   ) x;
   select jsonb_agg(jsonb_build_object('source',source_id,'sink',sink_id,'version',revision,
     'sdp',case when source_id=t.connection_id then answer else offer end)) into links
     from private.live_links where (source_id=t.connection_id or sink_id=t.connection_id) and not (revision=any(known));
   return jsonb_build_object('people',roster,'count',viewers,'events',coalesce(events,'[]'),
     'links',coalesce(links,'[]'),'commenting',b.commenting);
 elsif action='request' and not host and t.stage='watching' then
   update private.live_pass set stage='requested' where ticket=pass;
 elsif action='approve' and host and peer.stage='requested' then
   if (select count(*) from private.live_pass where room=b.id and member<>u and stage in ('approved','publishing'))>=3
     then raise exception 'Three guests already on stage'; end if;
   update private.live_pass set stage='approved' where ticket=peer.ticket;
 elsif action='publish' and not host and t.stage='approved' then
   update private.live_pass set stage='publishing' where ticket=pass;
 elsif (action='remove' and host and peer.member<>u) or (action='stepdown' and not host) then
   if not host then peer:=t; end if;
   update private.live_pass set stage='watching' where ticket=peer.ticket;
   delete from private.live_links where source_id=peer.connection_id;
 elsif action='offer' and t.stage='publishing' and peer.ticket is not null and length(payload) between 1 and 50000 then
   insert into private.live_links(source_id,sink_id,revision,offer)
     values(t.connection_id,target,gen_random_uuid(),payload)
     on conflict(source_id,sink_id) do update set revision=excluded.revision,offer=excluded.offer,answer=null
     returning revision into version_id;
   return jsonb_build_object('version',version_id);
 elsif action='answer' and peer.stage='publishing' and length(payload) between 1 and 50000 then
   update private.live_links set answer=payload where source_id=target and sink_id=t.connection_id
     and revision=version_id and answer is null;
 elsif action='toggle' and host then
   update private.broadcasts set commenting=not commenting where id=b.id;
 elsif action='heart' or (action='comment' and b.commenting and length(trim(payload)) between 1 and 280) then
   if exists(select from private.live_events where room=b.id and sender=u and kind=action
      and created>now()-case when action='heart' then interval '250 milliseconds' else interval '1 second' end)
     then raise exception 'Please slow down'; end if;
   insert into private.live_events(room,sender,kind,body) values(b.id,u,action,case when action='heart' then '' else trim(payload) end);
 else raise exception 'Live action unavailable'; end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.fixora_native_live from public,anon,authenticated;
grant execute on function public.fixora_native_live to authenticated;
