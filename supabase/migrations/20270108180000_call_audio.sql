-- Bits 1/2/4 are notification actions. Bit 8 is the Android ringtone task.
CREATE OR REPLACE FUNCTION public.brelap_register_actions(device_token text, compact boolean, preview boolean, action_mask integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set action_mask=($4 & (case when $2 and $3 then 15 else 7 end)), interactive=$2 and $3 and ($4 & 4)=4, compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
end $function$
;
create or replace function public.brelap_ringing_seconds(call_id uuid)
returns integer language sql stable security invoker set search_path = '' as $$
  select coalesce((
    select greatest(0,least(42,floor(extract(epoch from (created_at + interval '42 seconds' - now())))::int))
    from public.fixora_calls
    where id=call_id and callee=auth.uid() and state='ringing'
  ),0);
$$;
revoke all on function public.brelap_ringing_seconds(uuid) from public,anon;
grant execute on function public.brelap_ringing_seconds(uuid) to authenticated;

CREATE OR REPLACE FUNCTION private.fixora_ring_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare devices jsonb; person jsonb:=private.fixora_push_person(new.caller);
begin
 if tg_op='UPDATE' then
 select jsonb_agg(jsonb_build_object('to',token,'priority','high','ttl',40,'data',jsonb_build_object('endCall',new.id)))
 into devices from private.fixora_devices where compact and owner_id=new.callee;
 else
 select jsonb_agg(jsonb_build_object('to',d.token,'channelId','incoming-calls',
 'categoryId','fixoraCall','title',person->>'title','sound','default','ttl',40,'priority','high',
 'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
 'data',jsonb_strip_nulls(jsonb_build_object('callId',new.id,'video',new.video,'actions','fixoraCall',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days' and coalesce(s.message_notifications,true);
 end if;
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 -- Keep the visible alert independent of Android background task scheduling.
 -- Only phones reporting the bounded native player understand this silent signal.
 begin
   select jsonb_agg(jsonb_build_object('to',d.token,'priority','high',
     'ttl',case when tg_op='INSERT' then 25 else 45 end,
     'data',jsonb_build_object('localPreview',true,'recipient',new.callee,
       'ringAudioId',new.id,'ringAudioEvent',case when tg_op='INSERT' then 'start' else 'stop' end)))
   into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
   where d.owner_id=new.callee and d.compact and d.preview and (d.action_mask & 8)=8
     and d.refreshed_at>now()-interval '90 days'
     and (tg_op='UPDATE' or coalesce(s.message_notifications,true));
   if devices is not null then perform private.fixora_queue_push(devices);end if;
 exception when others then raise warning 'Call sound enqueue failed: %',sqlstate;
 end;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $function$
;
