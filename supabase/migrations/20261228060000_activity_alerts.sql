create extension if not exists pg_net with schema extensions;
alter table public.user_settings add column if not exists commerce_notifications boolean not null default true;
create table private.fixora_devices (
 token text primary key check(token ~ '^(ExponentPushToken|ExpoPushToken)\[[a-zA-Z0-9_-]{10,180}\]$'),
 owner_id uuid not null references auth.users(id) on delete cascade,
 refreshed_at timestamptz not null default now()
);
create index fixora_device_owner on private.fixora_devices(owner_id);
alter table private.fixora_devices enable row level security;
revoke all on private.fixora_devices from public,anon,authenticated;
create or replace function public.set_fixora_push(device_token text,enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 if enabled then
 insert into private.fixora_devices(token,owner_id) values(device_token,auth.uid())
 on conflict(token) do update set owner_id=auth.uid(),refreshed_at=now();
 else delete from private.fixora_devices where token=device_token and owner_id=auth.uid();end if;
end $$;
revoke all on function public.set_fixora_push(text,boolean) from public,anon;
grant execute on function public.set_fixora_push(text,boolean) to authenticated;
create function private.fixora_dispatch() returns trigger language plpgsql security definer set search_path='' as $$
declare devices jsonb;
begin
 select jsonb_agg(jsonb_build_object('to',d.token,'channelId','activity','title','Fixora','sound','default','ttl',3600,
 'body',case when new.type='message' then 'New message' when new.type='repair_update' then 'Repair request updated'
 when new.entity_type='delivery' then 'Delivery updated' when new.type='order_update' then 'Shop update' when new.type='follow' then 'New follower' else 'New activity on Fixora' end,
 'data',jsonb_build_object('notificationId',new.id)))
 into devices from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id=new.recipient_id and d.refreshed_at>now()-interval '90 days' and
 coalesce(case when new.type='message' then s.message_notifications when new.type='repair_update' or new.entity_type='delivery' then s.repair_updates
 when new.type in ('order_update','vendor_approved','system') then s.commerce_notifications else s.community_notifications end,true);
 if devices is not null then perform net.http_post(url:='https://exp.host/--/api/v2/push/send',body:=devices,headers:='{"Content-Type":"application/json"}'::jsonb);end if;
 return new;
exception when others then raise warning 'Push enqueue failed: %',sqlstate; return new;
end $$;
create trigger fixora_push after insert on public.notifications for each row execute function private.fixora_dispatch();

create function private.fixora_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid;actor uuid:=auth.uid();kind text:='order_update';entity text;ref uuid;msg text;
begin
 case tg_table_name
 when 'repair_requests' then
  kind:='repair_update';entity:='repair';ref:=new.id;
  if tg_op='INSERT' then recipient:=new.repairer_id;actor:=new.customer_id;msg:='New repair request';
  else
   if new.status is not distinct from old.status and new.quoted_amount is not distinct from old.quoted_amount then return new;end if;
   recipient:=case when actor=new.customer_id then new.repairer_id else new.customer_id end;
   msg:=case when new.quoted_amount is distinct from old.quoted_amount then 'Repair quote updated · ' else 'Repair · ' end||replace(new.status::text,'_',' ');
  end if;
 when 'delivery_requests' then
  if new.status=old.status then return new;end if;
  recipient:=new.customer_id;entity:='delivery';ref:=new.id;msg:='Delivery · '||replace(new.status,'_',' ');
 when 'orders' then
  if new.status=old.status then return new;end if;
  recipient:=new.customer_id;entity:='order';ref:=new.id;msg:='Order · '||replace(new.status::text,'_',' ');
 when 'order_items' then
  select seller_id into recipient from public.products where id=new.product_id;
  select customer_id into actor from public.orders where id=new.order_id;
  entity:='sale';ref:=new.order_id;msg:='New order in your shop';
  if exists(select 1 from public.notifications where recipient_id=recipient and entity_type=entity and entity_id=ref) then return new;end if;
 when 'product_bids' then
  select seller_id into recipient from public.products where id=new.product_id; actor:=new.bidder_id;
  entity:='product';ref:=new.product_id;msg:='New bid on your listing';
 when 'post_reposts' then
  select author_id into recipient from public.posts where id=new.post_id;
  actor:=new.user_id;entity:='post';kind:='repost';ref:=new.post_id;msg:='Someone reposted your post';
 when 'story_likes' then
  select coalesce(author_id,user_id) into recipient from public.stories where id=new.story_id;
  actor:=new.user_id;entity:='story';kind:='like';ref:=new.story_id;msg:='Someone liked your story';
 when 'comments' then
  select c.author_id into recipient from public.comments c join public.posts p on p.id=c.post_id where c.id=new.parent_comment_id and c.post_id=new.post_id and c.author_id<>p.author_id;
  actor:=new.author_id;entity:='post';kind:='reply';ref:=new.post_id;msg:='Someone replied to your comment';
 when 'vendor_applications' then
  if new.status=old.status or new.status::text='approved' then return new;end if;
  recipient:=new.user_id;entity:='application';kind:='system';ref:=new.id;msg:='Application · '||new.status::text;
 end case;
 if recipient is not null and recipient is distinct from actor then
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message) values(recipient,actor,kind,entity,ref,msg);
 end if;
 return new;
end $$;
revoke all on function private.fixora_activity(), private.fixora_dispatch() from public,anon,authenticated;
create trigger fixora_activity after insert or update on public.repair_requests for each row execute function private.fixora_activity();
create trigger fixora_activity after update on public.orders for each row execute function private.fixora_activity();
create trigger fixora_activity after update on public.delivery_requests for each row execute function private.fixora_activity();
create trigger fixora_activity after update on public.vendor_applications for each row execute function private.fixora_activity();
create trigger fixora_activity after insert on public.order_items for each row execute function private.fixora_activity();
create trigger fixora_activity after insert on public.product_bids for each row execute function private.fixora_activity();
create trigger fixora_activity after insert on public.post_reposts for each row execute function private.fixora_activity();
create trigger fixora_activity after insert on public.story_likes for each row execute function private.fixora_activity();
create trigger fixora_activity after insert on public.comments for each row when(new.parent_comment_id is not null) execute function private.fixora_activity();
