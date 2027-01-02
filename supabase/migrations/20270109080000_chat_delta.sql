-- RLS selects the current window before we compare client cache entries.
create function public.brelap_thread_delta(thread_id uuid, known jsonb, page_size int)
returns jsonb language sql stable security invoker set search_path='' as $$
 with page as (select * from public.messages where conversation_id=thread_id
 and (deleted_at is null or message_type='system') order by created_at desc,id desc limit least(500,greatest(40,page_size)))
 select coalesce(jsonb_agg(case when known ? id::text and known->>id::text=coalesce(to_jsonb(edited_at)#>>'{}','')
 and deleted_at is null then jsonb_build_object('id',id) else to_jsonb(page) end order by created_at,id),'[]') from page
$$;
create function public.brelap_call_delta(peer uuid,known jsonb,page_size int)
returns jsonb language sql stable security invoker set search_path='' as $$
 with page as (select * from public.chat_call_history where auth.uid() in(caller,callee)
 and (peer is null or peer in(caller,callee)) order by created_at desc,id desc limit least(1000,greatest(1,page_size)))
 select coalesce(jsonb_agg(case when known->id::text=jsonb_build_array(state,answered_at,ended_at)
 then jsonb_build_object('id',id) else to_jsonb(page) end order by created_at desc,id desc),'[]') from page
$$;
create function public.brelap_group_delta(room_id uuid, cached_seqs bigint[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare page jsonb;
begin
 page:=public.fixora_groups('read',room_id);
 return jsonb_set(page,'{posts}',coalesce((select jsonb_agg(case when (p->>'seq')::bigint=any(cached_seqs) then jsonb_build_object('seq',p->'seq') else p end order by (p->>'seq')::bigint desc) from jsonb_array_elements(page->'posts') p),'[]'));
end $$;
revoke all on function public.brelap_thread_delta(uuid,jsonb,int),public.brelap_call_delta(uuid,jsonb,int),public.brelap_group_delta(uuid,bigint[]) from public,anon;
grant execute on function public.brelap_thread_delta(uuid,jsonb,int),public.brelap_call_delta(uuid,jsonb,int),public.brelap_group_delta(uuid,bigint[]) to authenticated;
-- Publish membership-scoped invalidations only. No message content or keys.
create table public.brelap_group_updates(member_id uuid primary key references public.profiles on delete cascade, changed_at timestamptz not null);
alter table public.brelap_group_updates enable row level security;
revoke all on public.brelap_group_updates from public,anon,authenticated;
grant select on public.brelap_group_updates to authenticated;
create policy own_group_update on public.brelap_group_updates for select to authenticated using(member_id=(select auth.uid()));
alter publication supabase_realtime add table public.brelap_group_updates;
create function private.brelap_group_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.brelap_group_updates(member_id,changed_at)
 select person,clock_timestamp() from fixora_private.group_people where room=new.room order by person
 on conflict(member_id) do update set changed_at=excluded.changed_at;
 return new;
end $$;
revoke all on function private.brelap_group_changed() from public,anon,authenticated;
create trigger brelap_post_changed after insert on fixora_private.group_posts for each row execute function private.brelap_group_changed();
create trigger brelap_member_changed after insert or update of since_epoch on fixora_private.group_people for each row execute function private.brelap_group_changed();
CREATE OR REPLACE FUNCTION public.brelap_register_actions(device_token text, compact boolean, preview boolean, action_mask integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform public.set_fixora_push(device_token,true);
 update private.fixora_devices set visible_chat_fallback=case when ($4 & 16)=16 then false else visible_chat_fallback end,action_mask=($4 & (case when $2 and $3 then 31 else 7 end)), interactive=$2 and $3 and ($4 & 4)=4, compact=$2, preview=$2 and $3 where token=$1 and owner_id=auth.uid();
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
 jsonb_build_object('to',d.token,'priority','high','channelId','activity','ttl',3600,'data',jsonb_strip_nulls(jsonb_build_object(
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
