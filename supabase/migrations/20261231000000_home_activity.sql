-- Direct messages use the inbox unread counters, never the activity bell or phone alerts.
drop trigger fixora_push on public.notifications;
create trigger fixora_push after insert on public.notifications for each row
 when (new.type is distinct from 'message' and new.entity_type is distinct from 'conversation' and new.entity_type is distinct from 'live')
 execute function private.fixora_dispatch();

create function public.activity_key(kind text,entity text,ref uuid,row_id uuid)
returns text language sql immutable set search_path='' as $$
select case when kind='follow' then 'followers'
 when kind in ('like','comment','reply','repost') and ref is not null then concat(kind,':',entity,':',ref)
 when entity in ('sale','order','parcel','delivery','repair') and ref is not null then concat(entity,':',ref)
 else row_id::text end
$$;

create function public.home_activity(bucket text default null, skip_rows int default 0)
returns setof jsonb language sql stable security invoker set search_path='' as $$
with mine as (
 select n.*,public.activity_key(n.type,n.entity_type,n.entity_id,n.id) as k from public.notifications n
 where recipient_id=auth.uid() and type<>'message' and entity_type is distinct from 'conversation'
), ranked as (
 select m.*,row_number() over(partition by k,case when type in ('like','follow','repost') then actor_id else id end order by created_at desc,id desc) as actor_rank,
 bool_or(not is_read) over(partition by k) as unread
 from mine m where bucket is null or k=bucket
), groups as (
 select r.*,row_number() over(partition by k order by created_at desc,id desc) as pos,count(*) over(partition by k) as size
 from ranked r where actor_rank=1
), page as (
 select * from groups where bucket is not null or pos=1 order by created_at desc,id desc limit 40 offset greatest(skip_rows,0)
)
select to_jsonb(g)||jsonb_build_object('person',coalesce(nullif(p.full_name,''),p.username),'photo',p.avatar_url,'handle',p.username)
from page g left join public.profiles p on p.id=g.actor_id order by g.created_at desc,g.id desc
$$;

create function public.read_activity(bucket text, through_time timestamptz)
returns void language sql security invoker set search_path='' as $$
update public.notifications set is_read=true
where recipient_id=auth.uid() and not is_read and type<>'message' and entity_type is distinct from 'conversation'
 and created_at<=through_time and (bucket is null or public.activity_key(type,entity_type,entity_id,id)=bucket)
$$;
revoke all on function public.home_activity(text,int),public.read_activity(text,timestamptz) from public,anon;
grant execute on function public.home_activity(text,int),public.read_activity(text,timestamptz) to authenticated;
create index if not exists activity_owner_time on public.notifications(recipient_id,created_at desc,id desc);
