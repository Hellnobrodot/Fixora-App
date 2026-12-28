-- Two original members plus four guests. Count pending invitations under the root lock.
-- Allow the initial call and four invitations in the same minute.
create or replace function public.fixora_invite(room uuid, peer uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare root public.fixora_calls; invitation uuid;
begin
 select * into root from public.fixora_calls where id=room and parent_id is null
 and caller=auth.uid() and state='accepted' and created_at>now()-interval '2 hours' for update;
 if not found or peer is null or peer in (root.caller,root.callee) then raise exception 'Only the host can invite a new guest'; end if;
 perform pg_advisory_xact_lock(hashtext(peer::text));
 if not exists(select from public.conversation_members x join public.conversation_members y using(conversation_id)
 join public.conversations z on z.id=x.conversation_id where x.user_id=auth.uid() and y.user_id=peer and not coalesce(z.is_group,false))
 or exists(select from public.member_blocks b where (case when b.owner_id=peer then b.blocked_id when b.blocked_id=peer then b.owner_id end)
 in (select root.caller union all select root.callee union all select callee from public.fixora_calls where parent_id=room and state in ('accepted','ringing')))
 then raise exception 'Guest unavailable'; end if;
 if (select count(*) from public.fixora_calls where parent_id=room and not mesh and
 (state='accepted' or (state='ringing' and created_at>now()-interval '45 seconds')))>=4
 or exists(select from public.fixora_calls where peer in (caller,callee) and ((state in ('accepted','ringing') and created_at>now()-interval '45 seconds') or (parent_id=room and state='accepted')))
 or (select count(*) from public.fixora_calls where caller=auth.uid() and created_at>now()-interval '1 minute')>=5
 then raise exception 'Room full or line busy. Try again shortly.';end if;
 insert into public.fixora_calls(caller,callee,video,parent_id) values(root.caller,peer,root.video,room) returning id into invitation;
 return invitation;
end $$;
