alter table public.notifications add column if not exists source_comment_id uuid;
alter table private.fixora_devices add column if not exists interactive boolean not null default false;
CREATE OR REPLACE FUNCTION public.fixora_register_phone(device_token text, compact boolean, preview boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set interactive=false, compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
end $function$
;
CREATE OR REPLACE FUNCTION public.fixora_register_interactive(device_token text, compact boolean, preview boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set interactive=$2 and $3, compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
end $function$
;
revoke all on function public.fixora_register_interactive(text,boolean,boolean) from public,anon;
grant execute on function public.fixora_register_interactive(text,boolean,boolean) to authenticated;
CREATE OR REPLACE FUNCTION private.notify_post_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare owner_id uuid;
begin
  if tg_table_name = 'post_likes' then
    select author_id into owner_id from public.posts where id = new.post_id;
    if owner_id is not null and owner_id <> new.user_id then
      insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id)
      values(owner_id,new.user_id,'like','post',new.post_id);
    end if;
  elsif tg_table_name = 'comments' then
    select author_id into owner_id from public.posts where id = new.post_id;
    if owner_id is not null and owner_id <> new.author_id then
      insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,source_comment_id)
      values(owner_id,new.author_id,case when new.parent_comment_id is null then 'comment' else 'reply' end,'post',new.post_id,left(new.body,180),new.id);
    end if;
  elsif tg_table_name = 'follows' then
    insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id)
    values(new.following_id,new.follower_id,'follow','profile',new.follower_id);
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.fixora_dispatch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare devices jsonb; person jsonb; description text; avatar text; label text;
begin
 if new.type='message' and exists(select from private.fixora_chat_snooze
 where owner_id=new.recipient_id and conversation_id=new.entity_id and until_at>now()) then return new;end if;
 person:=private.fixora_push_person(new.actor_id);
 avatar:=person#>>'{richContent,image}';
 label:=person->>'title';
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
 select jsonb_agg(case when d.interactive and d.preview and new.source_comment_id is not null then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',label,'commentPreview',description))
 when d.preview and new.type='message' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_strip_nulls(jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',label,'avatar',avatar)))
 else jsonb_strip_nulls(jsonb_build_object('to',d.token,'title',label,'channelId','activity','sound','default','priority','high','ttl',3600,
 'richContent',case when new.type<>'message' then nullif(jsonb_strip_nulls(jsonb_build_object('image',
 case when length(new.item_image)<700 and new.item_image ~ '^https://epnlgpakpkydkcfhjohl[.]supabase[.]co/storage/v1/object/public/(product-media|post-media|avatars)/[^?]+[.](jpg|jpeg|png|webp)$' then new.item_image
 when avatar is not null then avatar
 else (select p.avatar_url from public.profiles p where p.id=new.actor_id and p.avatar_url ~ '^https://raw[.]githubusercontent[.]com/Hellnobrodot/Fixora-App/main/assets/identities/avatar[0-9]+[.]jpg$') end)),'{}'::jsonb) end,
 'categoryId',case when new.type='message' then 'fixoraChat' end,
 'body',coalesce(description,'Check your Brelap updates'),'data',jsonb_build_object('notificationId',new.id,'avatar',avatar))) end)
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
 select jsonb_agg(case when d.interactive and d.preview then
 jsonb_build_object('to',d.token,'priority','high','ttl',40,'data',jsonb_build_object(
 'localPreview',true,'recipient',new.callee,'callId',new.id,'video',new.video,'sender',person->>'title',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))
 else jsonb_build_object('to',d.token,'channelId','incoming-calls',
 'categoryId','fixoraCall','title',person->>'title','sound','default','ttl',40,'priority','high',
 'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
 'data',jsonb_strip_nulls(jsonb_build_object('callId',new.id,'video',new.video,'avatar',person#>>'{richContent,image}',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))) end)
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days' and coalesce(s.message_notifications,true);
 end if;
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $function$
;
