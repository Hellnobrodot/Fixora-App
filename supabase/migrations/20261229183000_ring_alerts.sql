create function private.fixora_ring_alert() returns trigger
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
   perform net.http_post(url:='https://exp.host/--/api/v2/push/send',body:=devices,
    headers:='{"Content-Type":"application/json"}'::jsonb);
 end if;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $$;
revoke all on function private.fixora_ring_alert() from public,anon,authenticated;
create trigger fixora_ring_alert after insert on public.fixora_calls
 for each row when (new.state='ringing') execute function private.fixora_ring_alert();
