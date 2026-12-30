-- Keep the inbox separate from home_activity. Use the shared phone relay
-- for chat inserts, honoring message_notifications and sending no message body.
create trigger fixora_message_push after insert on public.notifications
for each row when (new.type = 'message' and new.entity_type = 'conversation')
execute function private.fixora_dispatch();
