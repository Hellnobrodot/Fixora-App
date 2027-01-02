-- Devices advertise bit 32 only when the Firebase receiver builds CallStyle itself.
-- Native handling does not depend on task-manager or preview permission.
CREATE OR REPLACE FUNCTION public.brelap_register_actions(device_token text, compact boolean, preview boolean, action_mask integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set visible_chat_fallback=case when ($4 & 16)=16 then false else visible_chat_fallback end,action_mask=(($4 & (case when $2 and $3 then 31 else 7 end)) | (case when $2 then ($4 & 32) else 0 end)), interactive=$2 and $3 and ($4 & 4)=4, compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
end $function$
;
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
 select jsonb_agg(case when d.compact and (d.action_mask & 32)=32 then
 jsonb_build_object('to',d.token,'priority','high','ttl',40,
 'data',jsonb_build_object('nativeIncomingCall',true,'sender',person->>'title',
 'callId',new.id,'video',new.video,'actions','fixoraCall',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))
 else jsonb_build_object('to',d.token,'channelId','incoming-calls',
 'categoryId','fixoraCall','title',person->>'title','sound','default','ttl',40,'priority','high',
 'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
 'data',jsonb_strip_nulls(jsonb_build_object('callId',new.id,'video',new.video,'actions','fixoraCall',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))) end)
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days' and coalesce(s.message_notifications,true);
 end if;
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 -- Keep the visible alert independent of Android background task scheduling.
 -- Allow registered call handlers to receive the silent signal during update rollout.
 begin
   select jsonb_agg(jsonb_build_object('to',d.token,'priority','high',
     'ttl',case when tg_op='INSERT' then 25 else 45 end,
     'data',jsonb_build_object('localPreview',true,'recipient',new.callee,
       'ringAudioId',new.id,'ringAudioEvent',case when tg_op='INSERT' then 'start' else 'stop' end)))
   into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
   where d.owner_id=new.callee and d.compact and d.preview and (d.action_mask & 12)<>0 and (d.action_mask & 32)=0
     and d.refreshed_at>now()-interval '90 days'
     and (tg_op='UPDATE' or coalesce(s.message_notifications,true));
   if devices is not null then perform private.fixora_queue_push(devices);end if;
 exception when others then raise warning 'Call sound enqueue failed: %',sqlstate;
 end;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $function$
;
