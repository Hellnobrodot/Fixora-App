-- The receipt and existing membership-checked group send commit together.
create table fixora_private.group_receipts (
 sender uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 room_id uuid not null references fixora_private.message_groups(id) on delete cascade,
 primary key(sender,request_id)
);
alter table fixora_private.group_receipts enable row level security;
revoke all on fixora_private.group_receipts from public,anon,authenticated;
create function public.brelap_group_send(request_id uuid, room_id uuid, ciphertext text, key_version integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or ciphertext is null or key_version is null then
   raise exception 'Missing message';
 end if;
 insert into fixora_private.group_receipts(sender,request_id,room_id)
 values(auth.uid(),$1,$2) on conflict do nothing;
 if found then
   perform public.fixora_groups('send',$2,$3,$4);
 elsif not exists(select 1 from fixora_private.group_receipts r where r.sender=auth.uid() and r.request_id=$1 and r.room_id=$2) then
   raise exception 'Invalid message identifier';
 end if;
 return true;
end;
$$;
revoke all on function public.brelap_group_send(uuid,uuid,text,integer) from public,anon;
grant execute on function public.brelap_group_send(uuid,uuid,text,integer) to authenticated;
