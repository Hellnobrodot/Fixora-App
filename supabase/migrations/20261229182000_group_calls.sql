-- A direct call anchors the room. Only ringing guest rows need push.
-- Accepted mesh rows are private pairwise transports, never invitations.
alter table public.fixora_calls
 add column parent_id uuid references public.fixora_calls(id) on delete cascade,
 add column mesh boolean not null default false;
create index fixora_calls_parent on public.fixora_calls(parent_id) where parent_id is not null;

create function public.fixora_invite(room uuid, peer uuid)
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
 (state='accepted' or (state='ringing' and created_at>now()-interval '45 seconds')))>=2
 or exists(select from public.fixora_calls where peer in (caller,callee) and state in ('accepted','ringing') and created_at>now()-interval '45 seconds')
 or (select count(*) from public.fixora_calls where caller=auth.uid() and created_at>now()-interval '1 minute')>=4
 then raise exception 'Room full or line busy. Try again shortly.';end if;
 insert into public.fixora_calls(caller,callee,video,parent_id) values(root.caller,peer,root.video,room) returning id into invitation;
 return invitation;
end $$;

create function fixora_private.sync_group() returns trigger language plpgsql security definer set search_path='' as $$
declare root public.fixora_calls;
begin
 if new.mesh or old.state=new.state then return new; end if;
 if new.parent_id is null then
   if new.state='ended' then
     update public.fixora_calls set state=case when state='ringing' then 'cancelled' else 'ended' end
       where parent_id=new.id and state in ('accepted','ringing');
   end if;
 elsif new.state='accepted' then
   select * into root from public.fixora_calls where id=new.parent_id and state='accepted' for update;
   if not found then raise exception 'Room closed'; end if;
   insert into public.fixora_calls(caller,callee,video,parent_id,mesh,state)
    select member,new.callee,root.video,root.id,true,'accepted'
    from (select root.callee as member union select callee from public.fixora_calls
          where parent_id=root.id and not mesh and state='accepted' and id<>new.id) members;
 elsif new.state='ended' then
   update public.fixora_calls set state='ended' where parent_id=new.parent_id and mesh and state='accepted' and new.callee in (caller,callee);
 end if;
 return new;
end $$;
create trigger sync_group after update of state on public.fixora_calls for each row execute function fixora_private.sync_group();

-- Only return peers directly connected to the requesting participant.
create function public.fixora_links(room uuid)
returns table(link uuid,initiator boolean,person jsonb,ringing boolean)
language sql stable security invoker set search_path='' as $$
 select c.id,c.caller=auth.uid(),jsonb_build_object('id',p.id,'full_name',p.full_name,'username',p.username,'avatar_url',p.avatar_url),c.state='ringing'
 from public.fixora_calls c join public.profiles p on p.id=case when c.caller=auth.uid() then c.callee else c.caller end
 where (c.id=room or c.parent_id=room) and auth.uid() in(c.caller,c.callee)
 and (c.state='accepted' or (c.state='ringing' and c.created_at>now()-interval '45 seconds'))
 order by c.created_at,c.id
$$;

create function public.fixora_contacts()
returns table(id uuid,full_name text,username text,avatar_url text)
language sql stable security invoker set search_path='' as $$
 select distinct p.id,p.full_name::text,p.username::text,p.avatar_url::text
 from public.conversation_members x join public.conversation_members y using(conversation_id)
 join public.conversations z on z.id=x.conversation_id join public.profiles p on p.id=y.user_id
 where x.user_id=auth.uid() and p.id<>auth.uid() and not coalesce(z.is_group,false)
 order by 2
$$;
revoke all on function public.fixora_invite(uuid,uuid),public.fixora_links(uuid),public.fixora_contacts() from public,anon;
grant execute on function public.fixora_invite(uuid,uuid),public.fixora_links(uuid),public.fixora_contacts() to authenticated;
