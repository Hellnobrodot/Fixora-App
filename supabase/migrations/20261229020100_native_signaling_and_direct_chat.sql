revoke execute on function public.fixora_signal(uuid,text,jsonb,bigint) from anon;
create or replace function public.fixora_signal(room uuid,side text,payload jsonb,after_id bigint) returns table(id bigint,payload_out jsonb)
language plpgsql security definer set search_path='' as $$
begin
 if side is null or side not in ('caller','callee') or not exists(select from public.fixora_calls c where c.id=room and auth.uid()=case when side='caller' then c.caller else c.callee end and c.state in ('accepted','ended') and c.created_at>now()-interval '2 hours') then raise exception 'Call unavailable';end if;
 if payload is not null then
 if length(payload::text)>40000 or (select count(*) from fixora_private.signals s where s.call_id=room)>500 then raise exception 'Signal limit';end if;
 insert into fixora_private.signals(call_id,role_name,body) values(room,side,payload);
 if payload->>'type'='bye' then update public.fixora_calls c set state='ended' where c.id=room;end if;
 end if;
 return query select s.id,s.body from fixora_private.signals s where s.call_id=room and s.id>after_id and s.role_name<>side order by s.id limit 100;
end $$;

create function public.fixora_open_chat(peer uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare t uuid;
begin
 if peer is null or peer=auth.uid() or auth.uid() is null then raise exception 'Choose a different member';end if;
 perform pg_advisory_xact_lock(hashtext(least(peer,auth.uid())::text),hashtext(greatest(peer,auth.uid())::text));
 select x.conversation_id into t from public.conversation_members x join public.conversation_members y using(conversation_id) join public.conversations z on z.id=x.conversation_id where x.user_id=auth.uid() and y.user_id=peer and not coalesce(z.is_group,false) order by z.last_message_at desc nulls last limit 1;
 if t is null then
 insert into public.conversations(created_by) values(auth.uid()) returning id into t;
 insert into public.conversation_members(conversation_id,user_id) values(t,auth.uid()),(t,peer);
 end if;
 return t;
end $$;
revoke all on function public.fixora_open_chat(uuid) from public,anon;
grant execute on function public.fixora_open_chat(uuid) to authenticated;
