create table fixora_private.momo(
 owner uuid references auth.users on delete cascade, country text, provider text, phone text not null,
 primary key(owner,country,provider)
);
alter table fixora_private.momo enable row level security;
create function public.fixora_save_momo(market text,network text,number_text text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or market !~ '^[A-Z]{2}$' or length(network) not between 1 and 50 then raise exception 'Invalid method';end if;
 if number_text is null then
 delete from fixora_private.momo where owner=auth.uid() and country=market and provider=network;
 else
 if number_text !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Invalid phone';end if;
 insert into fixora_private.momo values(auth.uid(),market,network,number_text) on conflict(owner,country,provider) do update set phone=excluded.phone;
 end if;
end $$;
revoke all on function public.fixora_save_momo(text,text,text) from public,anon;
grant execute on function public.fixora_save_momo(text,text,text) to authenticated;

create table public.fixora_calls(
 id uuid primary key default gen_random_uuid(),caller uuid not null references public.profiles on delete cascade,
 callee uuid not null references public.profiles on delete cascade, video boolean not null, created_at timestamptz not null default now(),
 state text not null default 'ringing' check(state in ('ringing','accepted','declined','cancelled','ended'))
);
alter table public.fixora_calls enable row level security;
revoke all on public.fixora_calls from public,anon,authenticated;
grant select on public.fixora_calls to authenticated;
create policy call_participants on public.fixora_calls for select to authenticated using ((select auth.uid()) in (caller,callee));
alter publication supabase_realtime add table public.fixora_calls;

create function public.fixora_ring(peer uuid,is_video boolean) returns public.fixora_calls language plpgsql security definer set search_path='' as $$
declare c public.fixora_calls;
begin
 if peer=auth.uid() or not exists(select 1 from public.conversation_members x join public.conversation_members y using(conversation_id)
 join public.conversations z on z.id=x.conversation_id where x.user_id=auth.uid() and y.user_id=peer and not coalesce(z.is_group,false))
 or exists(select from public.member_blocks where (owner_id,blocked_id) in ((auth.uid(),peer),(peer,auth.uid()))) then raise exception 'Call unavailable';end if;
 perform pg_advisory_xact_lock(hashtext(least(peer,auth.uid())::text));
 perform pg_advisory_xact_lock(hashtext(greatest(peer,auth.uid())::text));
 if exists(select from public.fixora_calls where (caller in (auth.uid(),peer) or callee in (auth.uid(),peer)) and created_at>now()-interval '45 seconds' and state in ('ringing','accepted')) or
 (select count(*) from public.fixora_calls where caller=auth.uid() and created_at>now()-interval '1 minute')>=4 then raise exception 'Line busy. Try again shortly.';end if;
 delete from public.fixora_calls where created_at<now()-interval '2 hours';
 insert into public.fixora_calls(caller,callee,video) values(auth.uid(),peer,is_video) returning * into c;
 return c;
end $$;
create function public.fixora_answer(call_id uuid,decision text) returns public.fixora_calls language plpgsql security definer set search_path='' as $$
declare c public.fixora_calls;
begin
 update public.fixora_calls set state=decision where id=call_id and state='ringing' and created_at>now()-interval '45 seconds'
 and ((callee=auth.uid() and decision in ('accepted','declined')) or (caller=auth.uid() and decision='cancelled')) returning * into c;
 if not found then raise exception 'Call expired';end if;
 return c;
end $$;
revoke all on function public.fixora_ring(uuid,boolean),public.fixora_answer(uuid,text) from public,anon;
grant execute on function public.fixora_ring(uuid,boolean),public.fixora_answer(uuid,text) to authenticated;
create table fixora_private.signals(
 id bigint generated always as identity primary key,call_id uuid references public.fixora_calls on delete cascade,role_name text,body jsonb
);
alter table fixora_private.signals enable row level security;
create index on fixora_private.signals(call_id,id);
create function public.fixora_signal(room uuid,side text,payload jsonb,after_id bigint) returns table(id bigint,payload_out jsonb)
language plpgsql security definer set search_path='' as $$
begin
 if side is null or side not in ('caller','callee') or not exists(select from public.fixora_calls c where c.id=room and c.state in ('accepted','ended') and c.created_at>now()-interval '2 hours') then raise exception 'Call unavailable';end if;
 if payload is not null then
 if length(payload::text)>40000 or (select count(*) from fixora_private.signals s where s.call_id=room)>500 then raise exception 'Signal limit';end if;
 insert into fixora_private.signals(call_id,role_name,body) values(room,side,payload);
 if payload->>'type'='bye' then update public.fixora_calls c set state='ended' where c.id=room;end if;
 end if;
 return query select s.id,s.body from fixora_private.signals s where s.call_id=room and s.id>after_id and s.role_name<>side order by s.id limit 100;
end $$;
revoke all on function public.fixora_signal(uuid,text,jsonb,bigint) from public;
grant execute on function public.fixora_signal(uuid,text,jsonb,bigint) to anon,authenticated;
