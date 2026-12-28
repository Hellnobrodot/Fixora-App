-- Avoid re-entering the hidden_messages insert policy through messages SELECT.
create function private.can_hide_chat_message(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.messages m
  join public.conversation_members cm on cm.conversation_id=m.conversation_id
  where m.id=target and cm.user_id=auth.uid()
 )
$$;
revoke all on function private.can_hide_chat_message(uuid) from public,anon;
grant execute on function private.can_hide_chat_message(uuid) to authenticated;
alter policy hide_visible on public.hidden_messages to authenticated
 with check(user_id=(select auth.uid()) and private.can_hide_chat_message(message_id));
