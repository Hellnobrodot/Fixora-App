-- Panel-only identities. No staff row, grant or password in the consumer Auth project.
revoke all on function public.operations,public.staff_action from public,anon,authenticated,service_role;
drop policy if exists staff_review on storage.objects;
create table private.operators(
 id uuid primary key default gen_random_uuid(),email text unique not null check(email=lower(trim(email))),
 scope text not null check(scope in ('owner','analyst','finance','mail','verification','moderation','support','removed')),
 activation uuid default gen_random_uuid(), expires timestamptz default now()+interval '24 hours',
 sent_at timestamptz,next_attempt timestamptz default now(), password_hash text, factor uuid,
 last_step bigint default 0, created_at timestamptz default now()
);
create unique index one_owner on private.operators(scope) where scope='owner';
create table private.panel_sessions(digest bytea primary key,operator_id uuid references private.operators on delete cascade,expires timestamptz not null);
revoke all on private.operators,private.panel_sessions from anon,authenticated,public;
create or replace function private.staff_scope() returns text language sql stable security definer set search_path='' as $$
 select scope from private.operators where id=nullif(current_setting('brelap.operator',true),'')::uuid and scope<>'removed'
$$;
revoke all on function private.staff_scope from public,anon,authenticated;
create or replace function public.operations(section text,days int default 7,term text default '') returns jsonb language plpgsql security definer set search_path='' as $$
declare role_name text:=private.staff_scope(); result jsonb; since_time timestamptz:=current_date-(days-1); needle text:='%'||left(term,80)||'%';
begin
 if role_name is null or days is null or days not in (1,7,30) then raise exception 'Staff access and two-step verification required';end if;
 if section='overview' then
 select jsonb_build_object('members',(select count(*) from auth.users),'vendors',(select count(*) from public.shop_profiles),'repairers',(select count(*) from public.repairer_profiles),'products',(select count(*) from public.products where is_active),
 'reports',case when role_name in ('owner','support','moderation') then (select count(*) from private.support_inbox r where not exists(select from private.decisions where ticket=r.id)) end,
 'trend',(select jsonb_agg(jsonb_build_object('day',to_char(d,'DD Mon'),'signups',(select count(*) from auth.users where created_at>=d and created_at<d+interval '1 day'),'orders',(select count(*) from public.orders where created_at>=d and created_at<d+interval '1 day')) order by d) from generate_series(since_time,current_date,interval '1 day') d),
 'money',case when role_name in ('owner','finance') then jsonb_build_object('sales',(select coalesce(sum(amount),0) from private.seller_settlements where kind='sale' and currency='GHS' and settled_at>=since_time),'fees',(select coalesce(sum(fee),0)/100.0 from private.allocations where created_at>=since_time),'payouts',(select coalesce(sum(amount),0) from private.seller_settlements where kind='payout' and currency='GHS' and settled_at>=since_time),'refunds',(select coalesce(sum(amount),0) from private.seller_settlements where kind='refund' and currency='GHS' and settled_at>=since_time)) end) into result;
 elsif section='members' and role_name in ('owner','moderation','support') then
 select jsonb_agg(x) into result from (select p.id,p.full_name,p.username,p.role,a.kind as restriction,public.brelap_badge(p.id) badge from public.profiles p left join private.account_actions a on a.member=p.id where concat_ws(' ',p.full_name,p.username,p.id) ilike needle order by p.created_at desc limit 80)x;
 elsif section='reports' and role_name in ('owner','support','moderation') then
 select jsonb_agg(x) into result from (select r.* from private.support_inbox r where not exists(select from private.decisions where ticket=r.id) and concat_ws(' ',r.kind,r.details,r.owner_id) ilike needle order by created_at limit 100)x;
 elsif section='verification' and role_name in ('owner','verification') then
 select jsonb_agg(x) into result from (select user_id,business_name,status,ghana_card_path,selfie_path from public.vendor_applications where concat_ws(' ',business_name,user_id) ilike needle order by created_at desc limit 60)x;
 elsif section='finance' and role_name in ('owner','finance') then
 select jsonb_agg(x) into result from (select reference,kind,amount,currency,settled_at from private.seller_settlements where settled_at>=since_time and reference ilike needle order by settled_at desc limit 100)x;
 elsif section='mail' and role_name in ('owner','mail') then
 select jsonb_agg(x) into result from (select template,created_at,sent,attempts,stopped from private.brelap_mail where created_at>=since_time and template ilike needle order by created_at desc limit 100)x;
 elsif section='staff' and role_name='owner' then
 select jsonb_agg(x) into result from (select email,scope,case when scope='removed' then 'Removed' when activation is null then 'Active' when expires<now() then 'Expired' when sent_at is null then 'Queued' else 'Invited' end as status from private.operators order by email)x;
 elsif section='audit' and role_name='owner' then
 select jsonb_agg(x) into result from (select email,action,count(*) total,max(e.created_at) latest from private.staff_events e join private.operators u on u.id=e.actor where e.created_at>=since_time group by email,action order by latest desc)x;
 else raise exception 'Access denied';end if;
 return jsonb_build_object('role',role_name,'data',result);
end $$;

create or replace function public.staff_action(task text,target_id uuid default null,note text default '',email_address text default '') returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=target_id; actor_id uuid:=current_setting('brelap.operator')::uuid; scope_name text:=private.staff_scope(); body text; expiry timestamptz; ticket_kind text;
begin
 if scope_name is null or (scope_name<>'owner' and not (task='reply' and scope_name in ('moderation','support'))) then raise exception 'Access denied';end if;
 if note is null or length(trim(note)) not between 1 and 600 then raise exception 'Enter a short reason or response';end if;
 if task='role' then
 email_address:=lower(trim(email_address));
 if email_address is null or length(email_address)>254 or email_address !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][a-z]+$' or note not in ('analyst','finance','mail','verification','moderation','support','remove') then raise exception 'Invalid staff invitation';end if;
 if not public.fixora_throttle('team:'||actor_id,25,3600) then raise exception 'Invitation limit reached';end if;
 select id into who from private.operators where email=email_address for update;
 if who=actor_id then raise exception 'Owner cannot be reassigned';end if;
 if note='remove' then
  if who is null then raise exception 'Unknown staff';end if;
  update private.operators set scope='removed',activation=null,password_hash=null where id=who;
 else
  insert into private.operators as op(email,scope) values(email_address,note)
  on conflict(email) do update set scope=excluded.scope,
    activation=case when op.password_hash is null then gen_random_uuid() else null end,
    expires=now()+interval '24 hours',sent_at=null,next_attempt=now()
  returning id into who;
 end if;
 delete from private.panel_sessions where operator_id=who;
 insert into private.staff_events(actor,action,target) values(actor_id,'role '||note,who);
 return;
 elsif task='reply' then
 select owner_id,kind into who,ticket_kind from private.support_inbox where id=target_id;
 if who is null then raise exception 'Missing report';end if;
 if ticket_kind<>'deletion' then insert into private.decisions(ticket) values(target_id);end if;
 body:='Brelap support · '||trim(note);
 elsif task in ('suspended','restricted','restore','banned') and who<>actor_id then
 perform public.moderate_account(who,task,note,case when task in ('suspended','restricted') then now()+interval '7 days' end);
 body:=case task when 'restore' then 'Account restored' when 'banned' then 'Account banned' else 'Account '||task||' for 7 days' end||' · '||note||'. You may appeal through Brelap support.';
 elsif task in ('gold','blue','revoke') and who<>actor_id then
 if task='blue' then
 select max(expires) into expiry from private.store_entitlements where member=who and expires>now();
 if expiry is null then raise exception 'Active verified store receipt required';end if;
 end if;
 delete from private.badges where member=who;
 if task<>'revoke' then
 if not exists(select from public.vendor_applications where user_id=who and ghana_card_path is not null and selfie_path is not null) then raise exception 'Identity evidence required';end if;
 insert into private.badges values(who,task,expiry);
 end if;
 update public.profiles set is_verified=(task<>'revoke') where id=who;
 body:=case when task='revoke' then 'Verification removed' else 'Your account has been verified · '||task end||'. '||note;
 else raise exception 'Unsupported decision';end if;
 insert into private.staff_events(actor,action,target) values(actor_id,task,coalesce(target_id,who));
 insert into public.notifications(recipient_id,type,entity_type,entity_id,message) values(who,'system','account',who,body);
 insert into private.brelap_mail(member,template,event_key,route,reference,marketing,critical)
 values(who,'staff-response',gen_random_uuid()::text,'/profile/help',body,false,true);
end $$;
-- Called only by the server-side authenticator. Wrong credentials return null so rate limits commit.
create function public.panel_gate(op text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u private.operators; addr text:=lower(trim(p->>'email')); token text; digest_key bytea; secret_key text; path text;
begin
 if op in ('prepare','password','finish') then
  if addr is null or length(addr)>254 then return null;end if;
  if op<>'finish' and not public.fixora_throttle('panel-login:'||addr,10,600) then return null;end if;
  select * into u from private.operators where email=addr and scope<>'removed' for update;
  if not found then return null;end if;
  if u.activation is not null then
   if u.expires<=now() or u.activation::text is distinct from p->>'invite' then return null;end if;
   if op='prepare' then
    if u.factor is not null then delete from vault.secrets where id=u.factor;end if;
    update private.operators set factor=vault.create_secret(p->>'secret') where id=u.id;
    return 'true';
   end if;
   if coalesce(octet_length(p->>'password'),0) not between 14 and 72 then return null;end if;
  elsif op='prepare' or u.password_hash is null or extensions.crypt(p->>'password',u.password_hash) is distinct from u.password_hash then return null;
  end if;
  if u.factor is null then return null;end if;
  if op='password' then
   select decrypted_secret into secret_key from vault.decrypted_secrets where id=u.factor;
   return jsonb_build_object('secret',secret_key,'factor',u.factor);
  end if;
  if (p->>'factor') is distinct from u.factor::text or coalesce((p->>'step')::bigint,0)<=u.last_step or abs(floor(extract(epoch from now())/30)-(p->>'step')::bigint)>1 then return null;end if;
  update private.operators set password_hash=coalesce(password_hash,extensions.crypt(p->>'password',extensions.gen_salt('bf',11))),activation=null,last_step=(p->>'step')::bigint where id=u.id;
  token:=encode(extensions.gen_random_bytes(32),'hex');
  delete from private.panel_sessions where expires<=now() or operator_id=u.id;
  insert into private.panel_sessions values(sha256(convert_to(token,'UTF8')),u.id,now()+interval '2 hours');
  insert into private.staff_events(actor,action) values(u.id,'sign in');
  return to_jsonb(token);
 end if;
 digest_key:=sha256(convert_to(p->>'token','UTF8'));
 select o.* into u from private.panel_sessions s join private.operators o on o.id=s.operator_id where s.digest=digest_key and s.expires>now() and o.scope<>'removed' and o.activation is null;
 if not found then return null;end if;
 perform set_config('brelap.operator',u.id::text,true);
 if op='logout' then delete from private.panel_sessions where digest=digest_key;return 'true';
 elsif op='operations' then return public.operations(p->>'section',(p->>'days')::int,coalesce(p->>'term',''));
 elsif op='staff_action' then
  perform public.staff_action(p->>'task',(p->>'target_id')::uuid,p->>'note',p->>'email_address');
  return 'true';
 elsif op='document' and u.scope in ('owner','verification') then
  path:=p->>'path';
  if exists(select from public.vendor_applications where path in (ghana_card_path,selfie_path) and path like user_id::text||'/%') then
   insert into private.staff_events(actor,action) values(u.id,'document review');
   return 'true';
  end if;
 end if;
 return null;
end $$;
revoke all on function public.panel_gate from public,anon,authenticated;
grant execute on function public.panel_gate to service_role;
