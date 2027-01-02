CREATE OR REPLACE FUNCTION public.brelap_register_actions(device_token text, compact boolean, preview boolean, action_mask integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set visible_chat_fallback=case when ($4 & 16)=16 then false else visible_chat_fallback end,action_mask=(($4 & (case when $2 and $3 then 223 else 7 end)) | (case when $2 then ($4 & 32) else 0 end)), interactive=$2 and $3 and ($4 & 4)=4, compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
end $function$
;
CREATE OR REPLACE FUNCTION private.fixora_dispatch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare devices jsonb; person jsonb; description text; avatar text; label text; packet jsonb;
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
 -- Never put plaintext or chat keys into push payloads. A recipient must
 -- still be a member. Oversize or legacy messages use the authenticated RPC.
 if new.type='message' and new.source_message_id is not null then
   select jsonb_build_object('thread',m.conversation_id,'sender',m.sender_id,'box',m.body,
      'id',m.id,'created',m.created_at,'kind',m.message_type,'story',m.story_id)
   into packet from public.messages m
   where m.id=new.source_message_id and m.conversation_id=new.entity_id
     and m.sender_id=new.actor_id and m.deleted_at is null
     and m.body like 'fx1:%' and octet_length(m.body)<=2000
     and exists(select from public.conversation_members c
       where c.user_id=new.recipient_id and c.conversation_id=m.conversation_id);
 end if;
 -- Display fields (including channelId) make FCM take over rendering.
 -- Only devices with the registered background task handle previews locally.
 select jsonb_agg(case
 when d.compact and d.preview and (d.action_mask & 2)=2 and new.type in ('comment','reply')
      and new.source_comment_id is not null and new.entity_type='post' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',left(label,100),
 'actions','brelapComment','commentPreview',left(coalesce(description,'New comment'),240)))
 when d.compact and d.preview and not d.visible_chat_fallback and new.type='message'
      and (d.action_mask & 128)=128 and packet is not null then
 jsonb_build_object('to',d.token,'priority','high','ttl',300,'data',jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'previewId',new.id,'sender',left(label,100),
 'actions','fixoraChat','packet',packet))
 when d.compact and d.preview and not d.visible_chat_fallback and new.type='message' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_strip_nulls(jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',left(label,100),'actions','fixoraChat')))
 when d.compact and d.preview and (d.action_mask & 64)=64 and new.type<>'message'
      and new.source_comment_id is null then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'viewId',new.id,'sender',left(label,100),
 'actions','brelapView','viewText',left(coalesce(description,'Check your Brelap updates'),240)))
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
