-- Group events belong in Messages. Send no ciphertext, invitation tokens or keys.
create function private.group_phone_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare author_id uuid; dest uuid; group_name text; label text; batch jsonb; actor jsonb;
begin
 select title into group_name from fixora_private.message_groups where id=new.room;
 if tg_table_name='group_posts' then
   author_id:=new.author;
   label:='New group message';
 elsif tg_table_name='join_requests' then
   author_id:=new.person;
   select admin_id into dest from fixora_private.message_groups where id=new.room;
   label:='Requested to join';
 else
   dest:=new.person;
   author_id:=coalesce(new.invited_by,auth.uid());
   if dest=author_id or author_id is null then return new;end if;
   label:=case when new.since_epoch is null then 'Invited you to join' else 'Added you to' end;
 end if;
 actor:=private.fixora_push_person(author_id);
 select jsonb_agg(jsonb_build_object('to',d.token,'channelId','activity','title',actor->>'title',
  'body',label||' · '||left(group_name,60),'sound','default','priority','high','ttl',1800,
  'data',jsonb_strip_nulls(jsonb_build_object('room',new.room,'recipient',d.owner_id,'avatar',actor#>>'{richContent,image}'))))
 into batch from private.fixora_devices d left join public.user_settings s on s.user_id=d.owner_id
 where d.owner_id<>author_id and d.refreshed_at>now()-interval '90 days' and coalesce(s.message_notifications,true)
 and (case when tg_table_name='group_posts' then exists(select from fixora_private.group_people m
   where m.room=new.room and m.person=d.owner_id and m.since_epoch is not null)
   else d.owner_id=dest end)
 and not exists(select from public.member_blocks where (owner_id,blocked_id) in ((author_id,d.owner_id),(d.owner_id,author_id)));
 if batch is not null then perform private.fixora_queue_push(batch);end if;
 return new;
exception when others then raise warning 'Group push failed: %',sqlstate; return new;
end $$;
revoke all on function private.group_phone_notice() from public,anon,authenticated;
create trigger group_phone after insert on fixora_private.group_posts for each row execute function private.group_phone_notice();
create trigger group_invitation_phone after insert on fixora_private.group_people for each row execute function private.group_phone_notice();
create trigger group_join_phone after insert on fixora_private.join_requests for each row execute function private.group_phone_notice();
