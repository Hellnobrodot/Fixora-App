-- Role authority is independent of user-editable profiles and JWT metadata.
create table private.panel_owner(singleton boolean primary key default true check(singleton),member uuid unique not null references auth.users);
revoke all on private.panel_owner from public,anon,authenticated;
create table private.staff(member uuid primary key references auth.users on delete cascade,
 scope text not null check(scope in ('support','finance','moderation','verification','mail','analyst')));
create table private.staff_events(id bigint generated always as identity primary key, actor uuid not null,
 action text not null, target uuid, created_at timestamptz default now());
create index on private.staff_events(created_at);
create table private.decisions(ticket uuid primary key,decided_at timestamptz default now());
create table private.badges(member uuid primary key references auth.users on delete cascade, tier text check(tier in ('gold','blue')),expires timestamptz);
create table private.store_entitlements(member uuid references auth.users on delete cascade, receipt text primary key, expires timestamptz not null);
create table private.invites(member uuid primary key references auth.users on delete cascade,code uuid unique default gen_random_uuid(), sponsor uuid references auth.users on delete set null,joined timestamptz default now());
create table private.allocations(reference text primary key, seller uuid references auth.users, gross bigint check(gross>0),fee bigint,initial_share bigint,completion_share bigint,created_at timestamptz default now(),check(gross=fee+initial_share+completion_share));
revoke all on private.staff,private.staff_events,private.decisions,private.badges,private.store_entitlements,private.invites,private.allocations from public,anon,authenticated;

create function private.staff_scope() returns text language sql stable security definer set search_path='' as $$
 select case when auth.jwt()->>'aal'='aal2' and public.account_standing() is null then
 case when exists(select from private.panel_owner where member=auth.uid())
 then 'owner' else (select scope from private.staff where member=auth.uid()) end end
$$;
revoke all on function private.staff_scope() from public,anon;
grant execute on function private.staff_scope() to authenticated;

create policy staff_review on storage.objects for select to authenticated using
(bucket_id='verification-documents' and (select private.staff_scope()) in ('verification','owner'));

create function public.brelap_badge(who uuid) returns text language sql stable security definer set search_path='' as $$
 select tier from private.badges where member=who and (tier='gold' or expires>now())
$$;
create function public.referral_info(invitation uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); referrer uuid;
begin
 if me is null or public.account_standing() is not null then raise exception 'Sign in required';end if;
 insert into private.invites(member) values(me) on conflict do nothing;
 if invitation is not null then
 select i.member into referrer from private.invites i join auth.users a on a.id=i.member join auth.users b on b.id=me
 where i.code=invitation and i.member<>me and a.created_at<b.created_at and b.created_at>now()-interval '7 days' and b.email_confirmed_at is not null;
 update private.invites set sponsor=referrer where member=me and sponsor is null and referrer is not null;
 if not found then raise exception 'Use a valid code once within seven days of signup.';end if;
 end if;
 return jsonb_build_object('code',(select code from private.invites where member=me),'count',(select count(*) from private.invites where sponsor=me),'joined',exists(select from private.invites where member=me and sponsor is not null));
end $$;

-- Minor units. Only verified back-office events may select a release plan.
create function private.allocate_sale(ref text,who uuid,minor bigint,plan text) returns void language plpgsql set search_path='' as $$
declare fee bigint:=round(minor*.075); first_part bigint;
begin
 first_part:=case plan when 'immediate' then minor-fee when 'completion' then 0 when 'staged' then round((minor-fee)*.7) end;
 if first_part is null or minor is null or minor<=0 or who is null then raise exception 'Invalid allocation';end if;
 insert into private.allocations values(ref,who,minor,fee,first_part,minor-fee-first_part,now()) on conflict do nothing;
 if not exists(select from private.allocations a where a.reference=ref and a.seller=who and a.gross=minor and a.initial_share=first_part) then raise exception 'Conflicting allocation';end if;
end $$;
revoke all on function private.allocate_sale from public,anon,authenticated;
create function private.record_sale() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.allocate_sale(new.reference,new.seller_id,(new.amount*100)::bigint,'completion');
 return new;
end $$;
create trigger sale_breakdown after insert on private.seller_settlements for each row when(new.kind='sale' and new.currency='GHS') execute function private.record_sale();

create function private.social_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare ip text:=nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip';
begin
 if auth.uid() is null then return new;end if;
 if not public.fixora_throttle('engagement:'||auth.uid(),45,60) or
 (ip is not null and not public.fixora_throttle('network:'||ip,300,60)) then raise exception 'Please wait a minute before liking or following again.';end if;
 return new;
end $$;
create trigger limit_like before insert on public.post_likes for each row execute function private.social_limit();
create trigger limit_follow before insert on public.follows for each row execute function private.social_limit();
create function private.service_rules() returns trigger language plpgsql set search_path='' as $$
begin
 if concat_ws(' ',new.title,new.details) ~* '(icloud|activation[ -]?lock|frp).{0,30}(bypass|remov|crack)|(bypass|crack).{0,30}(icloud|activation[ -]?lock|frp)' then raise exception 'Only official account recovery with proof of ownership is allowed.';end if;
 return new;
end $$;
create trigger screen_services before insert or update on public.service_offers for each row execute function private.service_rules();

create or replace view private.support_inbox as
 select id,owner_id,kind,details,created_at from public.member_requests
 union all select id,reporter,kind::text,concat(reason,' · ',target),created_at from private.purchase_reports;
revoke all on private.support_inbox from public,anon,authenticated;
create function public.operations(section text,days int default 7,term text default '') returns jsonb language plpgsql security definer set search_path='' as $$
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
 select jsonb_agg(x) into result from (select email,scope from private.staff join auth.users on member=id order by email)x;
 elsif section='audit' and role_name='owner' then
 select jsonb_agg(x) into result from (select email,action,count(*) total,max(e.created_at) latest from private.staff_events e join auth.users u on u.id=e.actor where e.created_at>=since_time group by email,action order by latest desc)x;
 else raise exception 'Access denied';end if;
 return jsonb_build_object('role',role_name,'data',result);
end $$;

create function public.staff_action(task text,target_id uuid default null,note text default '',email_address text default '') returns void
language plpgsql security definer set search_path='' as $$
declare who uuid:=target_id; actor_id uuid:=auth.uid(); scope_name text:=private.staff_scope(); body text; expiry timestamptz; ticket_kind text;
begin
 if scope_name is null or (scope_name<>'owner' and not (task='reply' and scope_name in ('moderation','support'))) then raise exception 'Access denied';end if;
 if note is null or length(trim(note)) not between 1 and 600 then raise exception 'Enter a short reason or response';end if;
 if task='role' then
 select id into who from auth.users where lower(email)=lower(trim(email_address)) and email_confirmed_at is not null and deleted_at is null;
 if who is null or who=actor_id then raise exception 'Choose a different verified Brelap account';end if;
 if note='remove' then delete from private.staff where member=who;
 else insert into private.staff values(who,note) on conflict(member) do update set scope=excluded.scope;end if;
 body:='Your Brelap team access changed. Role decision · '||note;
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
revoke all on function public.staff_action,public.operations,public.referral_info,public.brelap_badge from public,anon;
grant execute on function public.staff_action,public.operations,public.referral_info,public.brelap_badge to authenticated;

create function public.deletion_status() returns timestamptz language sql security definer stable set search_path='' as $$
 select min(created_at) from public.member_requests where owner_id=auth.uid() and kind='deletion'
$$;
revoke all on function public.deletion_status from public,anon;
grant execute on function public.deletion_status to authenticated;

create function public.cancel_deletion() returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.member_requests where owner_id=auth.uid() and kind='deletion';
end $$;
revoke all on function public.cancel_deletion from public,anon;
grant execute on function public.cancel_deletion to authenticated;

create function private.guard_requests() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not public.fixora_throttle('request:'||new.owner_id,12,600) then raise exception 'Too many requests. Try again later.';end if;
 if new.kind='deletion' then
 perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text,97));
 if exists(select from public.member_requests where owner_id=new.owner_id and kind='deletion') then return null;end if;
 end if;
 return new;
end $$;
create trigger guard_requests before insert on public.member_requests for each row execute function private.guard_requests();

create function private.guard_checkmark() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user in ('anon','authenticated') and
 ((tg_op='UPDATE' and old.is_verified is distinct from new.is_verified) or (tg_op='INSERT' and new.is_verified))
 then raise exception 'Verification requires review';end if;
 return new;
end $$;
create trigger guard_checkmark before insert or update of is_verified on public.profiles for each row execute function private.guard_checkmark();
