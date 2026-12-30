-- Reuse the same one-to-one thread as New message. The request stays in
-- repair_requests so cancellations and quotes never leave stale chat copies.
create function private.ensure_repair_thread() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.customer_id = auth.uid() and new.repairer_id is not null
    and not exists(select from public.member_blocks where
      (owner_id,blocked_id) in ((new.customer_id,new.repairer_id),(new.repairer_id,new.customer_id)))
    and not exists(select from public.inbox_controls where owner_id=new.repairer_id and not allow_chats)
 then
   perform public.fixora_open_chat(new.repairer_id);
 end if;
 return new;
end $$;
revoke all on function private.ensure_repair_thread() from public,anon,authenticated;
create trigger ensure_repair_thread after insert on public.repair_requests
 for each row execute function private.ensure_repair_thread();
