alter policy "Creators add conversation members" on public.conversation_members with check (exists(select 1 from public.conversations c where c.id=conversation_members.conversation_id and c.created_by=(select auth.uid())));
revoke update on public.conversation_members from public,anon,authenticated;
grant update(last_read_at,delivered_at) on public.conversation_members to authenticated;
