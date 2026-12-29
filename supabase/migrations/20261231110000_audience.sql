create index if not exists gift_receipts_room_sender on private.gift_receipts(room,sender);

-- Extend the authenticated command after its ticket, heartbeat, audience and
-- stale connection checks. Keep signalling and guest request visibility unchanged.
do $migration$
declare
 src text := pg_get_functiondef('public.fixora_native_live(uuid,text,uuid,text,uuid,bigint,uuid[])'::regprocedure);
 anchor text := $match$if action='poll' then$match$;
begin
 if strpos(src,anchor)=0 then raise exception 'Live poll changed'; end if;
 execute replace(src,anchor,$actions$
 if action='history' then
   select jsonb_agg(x order by x.id) into events from (
     select e.id,e.kind,e.body,coalesce(nullif(p.full_name,''),p.username,'Member') as name,p.avatar_url as avatar
     from private.live_events e left join public.profiles p on p.id=e.sender
     where e.room=b.id and e.id<=after_id and e.kind in ('comment','gift')
       and e.recipient is null and private.audience_allowed(e.sender,u)
     order by e.id desc limit 60
   ) x;
   return jsonb_build_object('events',coalesce(events,'[]'));
 elsif action='audience' then
   select jsonb_agg(x order by x.credits desc,x.name,x.id) into roster from (
     select l.member as id,coalesce(nullif(p.full_name,''),p.username,'Member') as name,
       p.avatar_url as avatar,p.username,to_jsonb(p)->>'bio' as bio,coalesce(g.total,0) as total,
       coalesce(g.credits,0) as credits,g.gifts
     from private.live_pass l left join public.profiles p on p.id=l.member
     left join (
       select sender,sum(qty) as total,sum(cost) as credits,jsonb_object_agg(gift,qty) as gifts
       from (select sender,gift,sum(quantity) as qty,sum(credits) as cost
         from private.gift_receipts where room=b.id group by sender,gift) items
       group by sender
     ) g on g.sender=l.member
     where l.room=b.id and l.active and l.connection_id is not null and l.member<>b.owner
       and l.last_seen>now()-interval '15 seconds' and private.audience_allowed(l.member,u)
   ) x;
   return jsonb_build_object('viewers',coalesce(roster,'[]'));
 elsif action='poll' then
 $actions$);
end $migration$;
