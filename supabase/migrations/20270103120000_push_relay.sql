-- Send only a one-use capability through pg_net. Device and access tokens stay private.
create table private.fixora_push_jobs (
 id uuid primary key default gen_random_uuid(),
 batch jsonb not null,
 expires timestamptz not null
);
alter table private.fixora_push_jobs enable row level security;
revoke all on private.fixora_push_jobs from public,anon,authenticated;
create index fixora_jobs_expire on private.fixora_push_jobs(expires);
create function private.fixora_queue_push(payload jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare job uuid;
begin
 if jsonb_array_length(payload)=0 then return null; end if;
 insert into private.fixora_push_jobs(batch,expires) values(payload,now()+
 case when payload->0->>'channelId'='incoming-calls' then interval '30 seconds' else interval '5 minutes' end)
 returning id into job;
 return net.http_post(url:='https://epnlgpakpkydkcfhjohl.supabase.co/functions/v1/fixora-push',
 body:=jsonb_build_object('job',job),timeout_milliseconds:=15000);
end $$;
revoke all on function private.fixora_queue_push(jsonb) from public,anon,authenticated;

create function public.fixora_claim_push(job uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare payload jsonb;
begin
 delete from private.fixora_push_jobs where id=job and expires>now() returning batch into payload;
 if not found then return null; end if;
 return jsonb_build_object('batch',payload,'access',(
 select nullif(trim(decrypted_secret),'') from vault.decrypted_secrets where name='FIXORA_EXPO_PUSH_TOKEN'));
end $$;
revoke all on function public.fixora_claim_push(uuid) from public,anon,authenticated;
grant execute on function public.fixora_claim_push(uuid) to service_role;
select cron.schedule('fixora-push-cleanup','*/10 * * * *','delete from private.fixora_push_jobs where expires<=now()');

create or replace function private.fixora_dispatch() returns trigger language plpgsql security definer set search_path='' as $$
declare devices jsonb;
begin
 select jsonb_agg(jsonb_build_object('to',d.token,'channelId','activity','title','Fixora','sound','default','priority','high','ttl',3600,
 'body',case when new.type='message' then 'New message' when new.type='repair_update' then 'Repair request updated'
 when new.entity_type='delivery' then 'Delivery updated' when new.type='order_update' then 'Shop update' when new.type='follow' then 'New follower' else 'New activity on Fixora' end,
 'data',jsonb_build_object('notificationId',new.id)))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.recipient_id and d.refreshed_at>now()-interval '90 days' and
 coalesce(case when new.type='message' then s.message_notifications when new.type='repair_update' or new.entity_type='delivery' then s.repair_updates
 when new.type in ('order_update','vendor_approved','system') then s.commerce_notifications else s.community_notifications end,true);
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 return new;
exception when others then raise warning 'Push enqueue failed: %',sqlstate; return new;
end $$;

create or replace function private.fixora_ring_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare devices jsonb;
begin
 select jsonb_agg(jsonb_build_object('to',d.token,'channelId','incoming-calls',
   'title','Fixora','sound','default','ttl',40,'priority','high',
   'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
   'data',jsonb_build_object('callId',new.id)))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days'
   and coalesce(s.message_notifications,true);
 if devices is not null then
   perform private.fixora_queue_push(devices);
 end if;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $$;
