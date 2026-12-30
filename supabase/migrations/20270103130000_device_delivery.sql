alter table private.fixora_devices add column compact boolean not null default false, add column preview boolean not null default false;
create function public.fixora_register_phone(device_token text, compact boolean, preview boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
end $$;
revoke all on function public.fixora_register_phone(text,boolean,boolean) from public,anon;
grant execute on function public.fixora_register_phone(text,boolean,boolean) to authenticated;

-- Send only a reference for private messages. Never include ciphertext or a cleartext preview.
create or replace function private.fixora_dispatch() returns trigger
language plpgsql security definer set search_path='' as $$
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
 when new.type='comment' then 'Commented on your post'
 when new.type='reply' then 'Replied to your comment'
 when new.type='repost' then 'Shared your post'
 when new.entity_type='sale' and new.message like 'Payment received%' then 'Payment received. Prepare the order for pickup.'
 when new.entity_type='sale' and new.message like '@%' then 'Placed an order in your shop'
 when new.entity_type='repeat_view' then 'Viewed your listing again'
 when new.type='vendor_approved' then 'Your application was approved'
 when new.entity_type='live' then 'Started a live stream'
 when new.type in ('system','order_update','repair_update') then
   nullif(left(trim(regexp_replace(regexp_replace(new.message,'[[:cntrl:]]+',' ','g'),'[[:xdigit:]]{8}-[[:xdigit:]-]{27,}','','g')),170),'')
 end;
 select jsonb_agg(case when d.preview and new.type='message' then
 jsonb_build_object('to',d.token,'priority','high','ttl',3600,'data',jsonb_strip_nulls(jsonb_build_object(
 'localPreview',true,'recipient',new.recipient_id,'notificationId',new.id,'sender',label,'avatar',avatar)))
 else jsonb_strip_nulls(jsonb_build_object('to',d.token,'title',label,'channelId','activity','sound','default','priority','high','ttl',3600,
 'categoryId',case when new.type='message' then 'fixoraChat' end,
 'body',coalesce(description,'Check your Fixora updates'),'data',jsonb_build_object('notificationId',new.id,'avatar',avatar))) end)
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.recipient_id and d.refreshed_at>now()-interval '90 days' and
 coalesce(case when new.type='message' then s.message_notifications when new.type='repair_update' or new.entity_type='delivery' then s.repair_updates
 when new.type in ('order_update','vendor_approved','system') and new.entity_type is distinct from 'live' then s.commerce_notifications else s.community_notifications end,true);
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 return new;
exception when others then raise warning 'Push enqueue failed: %',sqlstate; return new;
end $$;

create or replace function private.fixora_ring_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare devices jsonb; person jsonb:=private.fixora_push_person(new.caller);
begin
 if tg_op='UPDATE' then
 select jsonb_agg(jsonb_build_object('to',token,'priority','high','ttl',40,'data',jsonb_build_object('endCall',new.id)))
 into devices from private.fixora_devices where compact and owner_id=new.callee;
 else
 select jsonb_agg(jsonb_build_object('to',d.token,'channelId','incoming-calls',
 'categoryId','fixoraCall','title',person->>'title','sound','default','ttl',40,'priority','high',
 'body',case when new.video then 'Incoming video call' else 'Incoming voice call' end,
 'data',jsonb_strip_nulls(jsonb_build_object('callId',new.id,'video',new.video,'avatar',person#>>'{richContent,image}',
 'expiresAt',floor(extract(epoch from new.created_at)*1000)+42000))))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.callee and d.refreshed_at>now()-interval '90 days' and coalesce(s.message_notifications,true);
 end if;
 if devices is not null then perform private.fixora_queue_push(devices);end if;
 return new;
exception when others then raise warning 'Call alert failed: %',sqlstate; return new;
end $$;
create trigger stop_incoming after update of state on public.fixora_calls for each row
 when(old.state='ringing' and new.state<>'ringing') execute function private.fixora_ring_alert();
create trigger push_live_notice after insert on public.notifications for each row
 when(new.entity_type='live' and new.type<>'message') execute function private.fixora_dispatch();

-- Supplement existing seller order, buyer status, bid, sold and deadline notices.
create function private.fixora_market_alert() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='products' then
  insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,item_image)
  select w.member,new.seller_id,'order_update','product',new.id,
  case when old.stock_quantity<=0 and new.stock_quantity>0 then new.name||' is back in stock'
  else 'Price dropped on '||new.name||' to '||new.currency||' '||new.price end,new.image_urls[1]
  from public.fixora_watches w where w.product=new.id and w.member<>new.seller_id;
 elsif tg_table_name='service_offers' then
  insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
  select w.member,new.owner_id,'order_update','service',new.id,'Updated pricing for '||new.title
  from public.fixora_watches w where w.service=new.id and w.member<>new.owner_id;
 elsif tg_table_name='orders' then
  insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
  select distinct p.seller_id,'order_update','sale',new.id,
   'Order '||new.order_number||' · '||replace(new.status::text,'_',' ')
   from public.order_items i join public.products p on p.id=i.product_id where i.order_id=new.id
   and p.seller_id is not null and p.seller_id is distinct from auth.uid();
 elsif tg_table_name='digital_receipts' then
  if new.paid_at is null or new.sandbox or (tg_op='UPDATE' and old.paid_at is not null) then return new;end if;
  insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
  select new.member,'order_update','course',new.item,'You can now start '||title from public.tutorials where id=new.item;
  if new.creator is not null and new.member<>new.creator then
    insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
    select new.creator,new.member,'order_update','course',new.item,'Enrolled in '||title from public.tutorials where id=new.item;
  end if;
 elsif tg_table_name='gift_receipts' then
  insert into public.notifications(recipient_id,actor_id,type,entity_type,message)
  values(new.recipient,new.sender,'system','gift','Sent you a live gift worth '||new.credits||' coins');
 end if;
 return new;
end $$;
revoke all on function private.fixora_market_alert() from public,anon,authenticated;
create trigger watch_price_stock after update of price,stock_quantity on public.products for each row
 when(new.is_active and not new.auction_enabled and new.stock_quantity>0 and (new.price<old.price or old.stock_quantity<=0))
 execute function private.fixora_market_alert();
create trigger watch_service_prices after update on public.service_offers for each row
 when(new.low is distinct from old.low or new.high is distinct from old.high or new.starting is distinct from old.starting)
 execute function private.fixora_market_alert();
create trigger seller_order_change after update of status on public.orders for each row
 when(new.status is distinct from old.status and new.status::text in ('cancelled','refunded','returned','completed'))
 execute function private.fixora_market_alert();
create trigger course_access_alert after insert or update of paid_at on private.digital_receipts for each row execute function private.fixora_market_alert();
create trigger live_gift_alert after insert on private.gift_receipts for each row execute function private.fixora_market_alert();
