-- One account-wide welcome, even with simultaneous sign-ins.
create table private.member_tips(
 member uuid references public.profiles on delete cascade,
 topic text, item uuid, sent timestamptz not null default now(),
 primary key(member,topic,item));
create index member_tips_recent on private.member_tips(member,sent);
revoke all on private.member_tips from public,anon,authenticated;
create table private.tips_launch(started timestamptz default now());
insert into private.tips_launch default values;
revoke all on private.tips_launch from public,anon,authenticated;

create function public.claim_brelap_welcome() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); nid uuid;
begin
 if u is null then return null; end if;
 insert into private.member_tips(member,topic,item)
 select u,'welcome',u from auth.users a, private.tips_launch l
 where a.id=u and a.created_at>=l.started and a.last_sign_in_at is not null
 on conflict do nothing;
 if found then
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message)
 values(u,'system','welcome',u,'Welcome to Brelap! Explore trusted shops, find a repairer nearby and learn from creators. Tap for a quick tour.') returning id into nid;
 end if;
 return nid;
end $$;
revoke all on function public.claim_brelap_welcome() from public,anon;
grant execute on function public.claim_brelap_welcome() to authenticated;

-- Expo activity notifications only. Keep the device-local chat and call channels unchanged.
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

create function private.send_member_tips() returns int language plpgsql security definer set search_path='' as $$
declare total int;
begin
 if not pg_try_advisory_xact_lock(571603214) then return 0; end if;
 with inventory as (
 select b.owner_id u,b.id i,lower(b.kind) k,b.title,b.cover,coalesce(p.created_at,t.created_at,o.created_at) born
 from private.boost_items b
 left join public.products p on b.kind='Product' and p.id=b.id
 left join public.tutorials t on b.kind in ('Tutorial','Class') and t.id=b.id
 left join public.posts o on b.kind='Post' and o.id=b.id
 where (b.kind<>'Class' or t.starts_at>now())
 union all select owner_id,id,'service',title,image,created_at from public.service_offers
 ), candidates as materialized (
 select a.* from inventory a join public.profiles p on p.id=a.u
 left join public.user_settings s on s.user_id=a.u cross join private.tips_launch l
 where born>=greatest(l.started,now()-interval '14 days') and born<=now()
 and (p.role in ('vendor','repairer') or exists(select from public.vendor_applications v where v.user_id=u and v.status='approved'))
 and s.commerce_notifications is not false and (k<>'post' or s.community_notifications is not false)
 and private.panel_visible(k,i)
 and not exists(select from private.member_tips m where m.member=u and topic<>'welcome' and sent>now()-interval '7 days')
 ), scored as (
 select c.*,(
 select count(distinct viewer) from (
 select viewer from private.interest where k='product' and product=i
 union all select viewer_id from private.all_views where k='post' and post_id=i
 union all select user_id from public.tutorial_progress where tutorial_id=i
 union all select customer_id from public.repair_requests where offer_id=i
 union all select r.viewer from private.boost_reach r join private.boosts b on b.id=r.boost where b.target=i and b.owner_id=u and b.activated is not null
 ) audience where viewer<>u) reach
 from candidates c
 ), tips as (
 select *,case when reach>=100 and public.brelap_badge(u) is null and exists(select from public.profiles where id=u and is_verified is not true)
 and not exists(select from private.member_tips where member=u and topic='growth') then 'growth'
 when born<=now()-interval '72 hours' and reach<5
 and not exists(select from private.boosts where target=i and owner_id=u and activated is not null)
 and not exists(select from public.fixora_watches where (product=i or service=i) and member<>u)
 and not exists(select from public.order_items where product_id=i)
 and not exists(select from private.interest where product=i and offered is not null)
 and not exists(select from public.repair_requests where offer_id=i)
 and not exists(select from public.post_likes where post_id=i and user_id<>u)
 and not exists(select from public.comments where post_id=i and author_id<>u)
 and not exists(select from private.course_saves where lesson=i and member<>u)
 and not exists(select from private.digital_receipts where item=i and paid_at is not null)
 and not exists(select from private.course_payments where lesson=i and paid)
 and not exists(select from public.tutorial_progress where tutorial_id=i and user_id<>u)
 and not exists(select from private.member_tips where member=u and item=i)
 then 'promote_'||k end reason
 from scored
 ), chosen as (
 select distinct on(u) * from tips where reason is not null order by u,(reason='growth') desc,reach desc,born,i
 ), logged as (
 insert into private.member_tips(member,topic,item) select u,reason,i from chosen on conflict do nothing returning *
 )
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message,item_image)
 select u,'system',reason,i,
 case when reason='growth' then format('Your %s reached %s people. A paid verification badge can help customers recognise your official profile. Enable two-step verification to protect your login.',case when k='tutorial' then 'course' else k end,reach)
 else format('“%s” · %s',left(title,55),case k
 when 'service' then 'No repair requests yet. Try sharing your service with local customers and include your starting price.'
 when 'post' then 'Your post has had a quiet start. Try a boost to reach more people.'
 when 'tutorial' then 'Give learners a preview of your course and consider boosting it.'
 when 'class' then 'Help learners discover your upcoming class. Try boosting it before it starts.'
 else 'Your product has had a quiet start. Check your cover photo and consider a boost to reach more buyers.' end) end,
 case when cover ~* '[.](jpg|jpeg|png|webp)$' and cover like 'https://epnlgpakpkydkcfhjohl.supabase.co/storage/v1/object/public/%' then cover end
 from chosen join logged on member=u and item=i;
 get diagnostics total=row_count;
 return total;
end $$;
revoke all on function private.send_member_tips() from public,anon,authenticated;
select cron.schedule('brelap-member-tips','17 * * * *','select private.send_member_tips()');
