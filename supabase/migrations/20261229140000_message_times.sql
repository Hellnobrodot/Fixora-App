-- Keep the existing cursor for older clients. Record server time only when
-- a recipient crosses a message for the first time.
create table private.message_times (
 message_id uuid references public.messages on delete cascade,
 recipient uuid references auth.users on delete cascade,
 delivered timestamptz, opened timestamptz,
 primary key(message_id,recipient)
);
alter table private.message_times enable row level security;
revoke all on private.message_times from public,anon,authenticated;
create function private.capture_message_times() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.user_id is distinct from auth.uid() then return new; end if;
 insert into private.message_times as t(message_id,recipient,delivered,opened)
 select m.id,new.user_id,
 case when m.created_at>coalesce(old.delivered_at,'-infinity') and m.created_at<=new.delivered_at then now() end,
 case when m.created_at>coalesce(old.last_read_at,'-infinity') and m.created_at<=new.last_read_at then now() end
 from public.messages m where m.conversation_id=new.conversation_id and m.sender_id<>new.user_id
 and m.created_at<=now() and m.deleted_at is null and
 ((m.created_at>coalesce(old.delivered_at,'-infinity') and m.created_at<=new.delivered_at)
 or (m.created_at>coalesce(old.last_read_at,'-infinity') and m.created_at<=new.last_read_at))
 on conflict (message_id,recipient) do update set delivered=coalesce(t.delivered,excluded.delivered),opened=coalesce(t.opened,excluded.opened);
 return new;
end $$;
create trigger fixora_message_times after update of delivered_at,last_read_at on public.conversation_members for each row execute function private.capture_message_times();
create function public.fixora_message_info(target uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('sent',m.created_at,'delivered',t.delivered,'opened',t.opened,
 'received',coalesce(cm.delivered_at>=m.created_at,false) or t.delivered is not null,
 'read',coalesce(cm.last_read_at>=m.created_at,false) or t.opened is not null)
 from public.messages m join public.conversation_members cm on cm.conversation_id=m.conversation_id and cm.user_id<>m.sender_id
 left join private.message_times t on t.message_id=m.id and t.recipient=cm.user_id
 where m.id=target and m.deleted_at is null and auth.uid() in (m.sender_id,cm.user_id)
 and exists(select from public.conversation_members me where me.conversation_id=m.conversation_id and me.user_id=auth.uid())
 limit 1
$$;
revoke all on function public.fixora_message_info(uuid) from public,anon;
grant execute on function public.fixora_message_info(uuid) to authenticated;
