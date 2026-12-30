begin;
do $$
declare a uuid;b uuid;room uuid;state jsonb;
begin
select m.user_id,n.user_id,m.conversation_id into a,b,room from public.conversation_members m join public.conversation_members n using(conversation_id) join public.conversations c on c.id=m.conversation_id where m.user_id<>n.user_id and not coalesce(c.is_group,false) limit 1;
assert room is not null;
perform set_config('request.jwt.claim.sub',b::text,true);
execute 'set local role authenticated';
insert into public.inbox_controls(owner_id,show_online,show_seen,allow_chats,allow_video,allow_voice) values(b,false,false,false,false,false) on conflict(owner_id) do update set show_online=false,show_seen=false,allow_chats=false,allow_voice=false,allow_video=false;
perform public.fixora_heartbeat(true);
perform set_config('request.jwt.claim.sub',a::text,true);
assert public.chat_presence(b) is null;
assert not exists(select from public.inbox_controls where owner_id=b);
begin insert into public.messages(sender_id,conversation_id,body) values(a,room,'hello');raise exception 'message allowed' using errcode='22000';exception when raise_exception then assert sqlerrm like '%not receiving%';end;
for i in 0..1 loop
begin perform public.fixora_ring(b,i=1);raise exception 'call allowed' using errcode='22000';exception when raise_exception then assert sqlerrm like '%unavailable%';end;
end loop;
end $$;
rollback;
