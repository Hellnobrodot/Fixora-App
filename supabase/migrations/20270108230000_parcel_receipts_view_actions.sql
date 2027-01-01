alter table private.parcels add column receipt_path text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('parcel-receipts','parcel-receipts',false,10485760,array['image/jpeg','image/png','image/webp','image/heic','image/heif']);
create function public.brelap_receipt_allowed(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from private.parcels x join public.orders o on o.id=x.sale
 where o.customer_id=auth.uid() and x.stage in ('transit','arrived') and o.status not in ('cancelled','refunded','delivered')
 and path like auth.uid()::text||'/'||x.id::text||'/%')
$$;
revoke all on function public.brelap_receipt_allowed(text) from public,anon;
grant execute on function public.brelap_receipt_allowed(text) to authenticated;
create policy receipt_upload on storage.objects for insert to authenticated
 with check(bucket_id='parcel-receipts' and public.brelap_receipt_allowed(name));

-- Only a confirmed assignment counts. No directory of ordinary user accounts.
create function public.brelap_find_rider(parcel_key uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare assigned boolean;
begin
 select rider is not null into assigned from private.parcels where id=parcel_key and seller=auth.uid();
 if not found then raise exception 'Parcel unavailable';end if;
 return assigned;
end $$;
revoke all on function public.brelap_find_rider(uuid) from public,anon;
grant execute on function public.brelap_find_rider(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.fixora_move(parcel_key uuid, action text, place text DEFAULT ''::text, handle text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x private.parcels; o public.orders; u uuid:=auth.uid(); msg text; photo text; dest uuid;
begin
 select * into x from private.parcels where id=parcel_key for update;
 select * into o from public.orders where id=x.sale for update;
 if u is null or o.id is null or o.status in ('cancelled','delivered','refunded') then raise exception 'Order unavailable';end if;
 place:=trim(coalesce(place,''));
 if length(place)>220 then raise exception 'Shorten the location';end if;
 if u=x.seller and action='send' and x.stage='placed' and x.rider is null then
   if length(trim(coalesce(o.delivery_address,'')))<5 or o.delivery_address='Delivery address required' then raise exception 'The buyer must save a delivery address first';end if;
   x.stage:='transit';place:='Manual dispatch';msg:='Your package is on its way';
 elsif u=x.seller and x.rider is null and action='arrive' and x.stage='transit' then
   x.stage:='arrived';place:='';msg:='Your seller reports delivery. Confirm with a photo once you receive the package';
 elsif u=x.rider and x.stage='assigned' and action='pickup' then
   x.stage:='transit';place:=x.pickup;msg:='Your package is on the way from '||x.pickup;
 elsif u=x.rider and x.stage='transit' and action='checkpoint' and length(place)>=2 then
   if x.events->-1->>'place'=place or jsonb_array_length(x.events)>200 or (x.events->-1->>'created_at')::timestamptz>now()-interval '15 seconds' then raise exception 'Wait before adding another checkpoint';end if;
   msg:='Package reached '||place;
 elsif u=x.rider and x.stage='transit' and action='arrive' then
   x.stage:='arrived';msg:='Rider reports arrival · Awaiting buyer confirmation';place:='';
 elsif u=o.customer_id and x.stage in ('transit','arrived') and action='receive' then
   if not exists(select from storage.objects f where bucket_id='parcel-receipts' and name=handle
      and owner_id=u::text and name like u::text||'/'||x.id::text||'/%'
      and (metadata->>'size')::bigint between 1 and 10485760
      and metadata->>'mimetype' in ('image/jpeg','image/png','image/webp','image/heic','image/heif'))
   then raise exception 'Upload a delivery photo before confirming receipt';end if;
   update private.parcels set receipt_path=handle where id=x.id;
   x.stage:='delivered';msg:='Delivery confirmed by buyer';place:='';
 else raise exception 'Action unavailable';end if;
 update private.parcels set rider=x.rider,pickup=x.pickup,stage=x.stage,events=events||jsonb_build_array(jsonb_build_object('status',x.stage,'place',place,'created_at',now())) where id=x.id;
 select p.image_urls[1] into photo from public.order_items i join public.products p on p.id=i.product_id where i.order_id=o.id and p.seller_id=x.seller limit 1;
 foreach dest in array array[x.seller,o.customer_id,x.rider] loop
 if dest<>u then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
 values(dest,u,'order_update','parcel',x.sale,concat(msg,' · ',x.code),photo);
 end if;
 end loop;
 if x.stage='delivered' and not exists(select from private.parcels where sale=x.sale and stage<>'delivered') then update public.orders set status='delivered',updated_at=now() where id=x.sale;
 elsif action in ('send','pickup') and o.status<>'shipped' and not exists(select from private.parcels where sale=x.sale and stage in ('placed','assigned')) then update public.orders set status='shipped',updated_at=now() where id=x.sale; end if;
end $function$
;
CREATE OR REPLACE FUNCTION private.pack_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rec record;
begin
 for rec in select distinct on (i.order_id,p.seller_id) i.order_id,p.seller_id,p.name,p.image_urls[1] photo,o.customer_id,o.order_number,b.username
 from purchased i join public.products p on p.id=i.product_id join public.orders o on o.id=i.order_id
 join public.profiles b on b.id=o.customer_id where p.seller_id is not null loop
 insert into private.parcels(sale,seller) values(rec.order_id,rec.seller_id) on conflict do nothing;
 if found then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
 values(rec.seller_id,rec.customer_id,'order_update','sale',rec.order_id,
 concat('@',rec.username,' placed order ',rec.order_number,' · ',rec.name,'. Open to review and arrange shipping.'),rec.photo);
 elsif exists(select from private.parcels where sale=rec.order_id and seller=rec.seller_id and (stage<>'placed' or demo is not null)) then
 raise exception 'Order already packed';
 end if;
 end loop;
 return null;
end $function$
;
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
 select jsonb_agg(case when d.preview and not d.visible_chat_fallback and new.type='message' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_strip_nulls(jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',label,'avatar',avatar)))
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
