CREATE OR REPLACE FUNCTION private.fixora_dispatch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare devices jsonb; person jsonb; description text; avatar text; label text;
begin
 if new.source_comment_id is not null and new.entity_type='post' and exists(
 select from private.brelap_comment_snooze where owner_id=new.recipient_id
 and post_id=new.entity_id and until_at>now()) then return new;end if;
 if new.type='message' and exists(select from private.fixora_chat_snooze
 where owner_id=new.recipient_id and conversation_id=new.entity_id and until_at>now()) then return new;end if;
 person:=private.fixora_push_person(new.actor_id);
 avatar:=person#>>'{richContent,image}';
 label:=coalesce(nullif(trim(person->>'title'),''),'Brelap');
 description:=case
 when new.type='message' then 'Sent you a message'
 when new.type='like' then case when new.entity_type='story' then 'Liked your story' else 'Liked your post' end
 when new.type='follow' then 'Started following you'
 when new.type='comment' then coalesce(nullif(trim(new.message),''),'Commented on your post')
 when new.type='reply' then coalesce(nullif(trim(new.message),''),'Replied to your comment')
 when new.type='repost' then 'Shared your post'
 when new.entity_type='sale' and new.message like 'Payment received%' then 'Payment received. Prepare the order for pickup.'
 when new.entity_type='sale' and new.message like '@%' then 'Placed an order in your shop'
 when new.entity_type='repeat_view' then 'Viewed your listing again'
 when new.type='vendor_approved' then 'Your application was approved'
 when new.entity_type='live' then 'Started a live stream'
 when new.type in ('system','order_update','repair_update') then
   nullif(left(trim(regexp_replace(regexp_replace(new.message,'[[:cntrl:]]+',' ','g'),'[[:xdigit:]]{8}-[[:xdigit:]-]{27,}','','g')),170),'')
 end;
 -- Display fields (including channelId) make FCM take over rendering.
 -- Only devices with the registered background task handle previews locally.
 select jsonb_agg(case
 when d.compact and d.preview and (d.action_mask & 2)=2 and new.type in ('comment','reply')
      and new.source_comment_id is not null and new.entity_type='post' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',left(label,100),
 'actions','brelapComment','commentPreview',left(coalesce(description,'New comment'),240)))
 when d.compact and d.preview and not d.visible_chat_fallback and new.type='message' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_strip_nulls(jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',left(label,100),'actions','fixoraChat')))
 else jsonb_strip_nulls(jsonb_build_object('to',d.token,'title',label,'channelId','activity','sound','default','priority','high','ttl',3600,
 'richContent',case when new.type not in ('comment','reply','message') then nullif(jsonb_strip_nulls(jsonb_build_object('image',
 case when length(new.item_image)<700 and new.item_image ~ '^https://epnlgpakpkydkcfhjohl[.]supabase[.]co/storage/v1/object/public/(product-media|post-media|avatars)/[^?]+[.](jpg|jpeg|png|webp)$' then new.item_image
 when avatar is not null then avatar
 else (select p.avatar_url from public.profiles p where p.id=new.actor_id and p.avatar_url ~ '^https://raw[.]githubusercontent[.]com/Hellnobrodot/Fixora-App/main/assets/identities/avatar[0-9]+[.]jpg$') end)),'{}'::jsonb) end,
 'categoryId',case when new.type='message' then 'fixoraChat' when new.source_comment_id is not null then 'brelapComment' else 'brelapView' end,
 'body',coalesce(description,'Check your Brelap updates'),'data',jsonb_build_object('notificationId',new.id,'actions',case when new.source_comment_id is not null then 'brelapComment' when new.type='message' then 'fixoraChat' else 'brelapView' end,'avatar',case when new.source_comment_id is null and new.type<>'message' then avatar end))) end)
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.recipient_id and d.refreshed_at>now()-interval '90 days' and
 coalesce(case when new.type='message' then s.message_notifications when new.type='repair_update' or new.entity_type='delivery' then s.repair_updates
 when new.type in ('order_update','vendor_approved','system') and new.entity_type is distinct from 'live' then s.commerce_notifications else s.community_notifications end,true);
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 return new;
exception when others then raise warning 'Push enqueue failed: %',sqlstate; return new;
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
 'data',jsonb_build_object('nativeIncomingCall',true,'sender',coalesce(nullif(trim(person->>'title'),''),'Brelap'),
 'callId',new.id,'video',new.video,'actions','fixoraCall',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))
 else jsonb_build_object('to',d.token,'channelId','incoming-calls',
 'categoryId','fixoraCall','title',coalesce(nullif(trim(person->>'title'),''),'Brelap'),'sound','default','ttl',40,'priority','high',
 'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
 'data',jsonb_strip_nulls(jsonb_build_object('callId',new.id,'video',new.video,'actions','fixoraCall',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))) end)
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days' and coalesce(s.message_notifications,true);
 end if;
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 -- Keep the visible alert independent of Android background task scheduling.
 -- Notification sound alone may play for only one cycle on some Android phones.
 begin
   select jsonb_agg(jsonb_build_object('to',d.token,'priority','high',
     'ttl',case when tg_op='INSERT' then 25 else 45 end,
     'data',jsonb_build_object('localPreview',true,'recipient',new.callee,
       'ringAudioId',new.id,'video',new.video,
       'sender',left(coalesce(nullif(trim(person->>'title'),''),'Brelap'),100),
       'nativeCard',(d.action_mask & 32)=32,
       'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000,
       'ringAudioEvent',case when tg_op='INSERT' then 'start' else 'stop' end)))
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
