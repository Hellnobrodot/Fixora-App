alter table public.notifications add column source_message_id uuid;
create or replace function private.on_message_created() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message,source_message_id)
  select cm.user_id,new.sender_id,'message','conversation',new.conversation_id,left(new.body,180),new.id
  from public.conversation_members cm
  where cm.conversation_id = new.conversation_id and cm.user_id <> new.sender_id;
  return new;
end;
$$;
