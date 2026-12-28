alter table public.conversation_members add column if not exists delivered_at timestamptz;
create schema if not exists fixora_private;
revoke all on schema fixora_private from public, anon, authenticated;
create table fixora_private.chat_keys (
 conversation_id uuid primary key references public.conversations(id) on delete cascade,
 secret bytea not null default extensions.gen_random_bytes(32)
);
alter table fixora_private.chat_keys enable row level security;
create function public.fixora_chat_key(thread uuid) returns text language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.conversation_members where user_id=auth.uid() and conversation_id=thread) then raise exception 'Membership required'; end if;
 insert into fixora_private.chat_keys(conversation_id) values(thread) on conflict do nothing;
 return (select encode(secret,'base64') from fixora_private.chat_keys where conversation_id=thread);
end $$;
revoke all on function public.fixora_chat_key(uuid) from public,anon;
grant execute on function public.fixora_chat_key(uuid) to authenticated;
create index if not exists fixora_chat_recent on public.messages(conversation_id,created_at desc) where deleted_at is null;
create function public.fixora_inbox() returns table(id uuid,other_user jsonb,last_message jsonb,unread_count bigint)
language sql stable security invoker set search_path='' as $$
 select m.conversation_id,
 (select jsonb_build_object('id',p.id,'username',p.username,'full_name',p.full_name,'avatar_url',p.avatar_url)
 from public.conversation_members peer join public.profiles p on p.id=peer.user_id where peer.conversation_id=m.conversation_id and peer.user_id<>m.user_id limit 1),
 jsonb_build_object('body',latest.body,'created_at',latest.created_at,'sender_id',latest.sender_id),
 (select count(*) from public.messages x where x.conversation_id=m.conversation_id and x.sender_id<>m.user_id and x.deleted_at is null and (m.last_read_at is null or x.created_at>m.last_read_at))
 from public.conversation_members m left join lateral (select body,created_at,sender_id from public.messages x where x.conversation_id=m.conversation_id and deleted_at is null order by created_at desc limit 1) latest on true
 where m.user_id=auth.uid() order by latest.created_at desc nulls last
$$;
revoke all on function public.fixora_inbox() from public,anon;
grant execute on function public.fixora_inbox() to authenticated;
create function public.fixora_receipt(thread uuid,stamp timestamptz,seen boolean) returns void language sql security invoker set search_path='' as $$
 update public.conversation_members set delivered_at=greatest(delivered_at,stamp),
 last_read_at=case when seen then greatest(last_read_at,stamp) else last_read_at end
 where conversation_id=thread and user_id=auth.uid() and stamp<=now()
 and (delivered_at is null or delivered_at<stamp or (seen and (last_read_at is null or last_read_at<stamp)))
$$;
revoke all on function public.fixora_receipt(uuid,timestamptz,boolean) from public,anon;
grant execute on function public.fixora_receipt(uuid,timestamptz,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values ('fixora-chat','fixora-chat',false,8388608);
create policy "Chat members download encrypted media" on storage.objects for select to authenticated using (bucket_id='fixora-chat' and exists(select 1 from public.conversation_members where user_id=auth.uid() and conversation_id::text=split_part(name,'/',1)));
create policy "Chat members upload encrypted media" on storage.objects for insert to authenticated with check (bucket_id='fixora-chat' and exists(select 1 from public.conversation_members where user_id=auth.uid() and conversation_id::text=split_part(name,'/',1)));
