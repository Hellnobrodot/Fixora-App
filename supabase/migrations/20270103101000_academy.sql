alter table public.tutorials add column starts_at timestamptz, add column kind text default 'Tutorial';
create table private.course_videos(lesson uuid primary key references public.tutorials on delete cascade,video bytea not null);
create table private.course_payments(ref text primary key,lesson uuid references private.course_videos,member uuid references public.profiles,minor bigint,hosted_url text,paid boolean default false,unique(lesson,member));
revoke all on private.course_videos,private.course_payments from public,authenticated,anon;
create function public.academy_lesson(lesson_id uuid) returns text language sql security definer set search_path='' as $$
select replace(encode(v.video,'base64'),E'\n','') from private.course_videos v join public.tutorials t on t.id=v.lesson where t.id=lesson_id and t.is_published and (t.starts_at is null or t.starts_at<=now()) and (t.price=0 or t.author_id=auth.uid() or exists(select from private.course_payments p where p.lesson=t.id and p.member=auth.uid() and p.paid))
$$;
alter function public.paystack_session(text,uuid,boolean,uuid,int,text,text,bigint) rename to commerce_session;
create function public.paystack_session(op text,account uuid,testing boolean,order_key uuid default null,units int default null,reference_id text default null,hosted text default null,amount_minor bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p private.course_payments;amount bigint;
begin
 if op='start' and exists(select from private.course_videos where lesson=order_key) then
  if testing is not true or account is null or units is not null then raise exception 'Demo lessons are sandbox only';end if;
  select price*100 into amount from public.tutorials where id=order_key and price>0 and currency='GHS' and is_published and (starts_at is null or starts_at<=now());
  if amount is null then raise exception 'Unavailable';end if;
  insert into private.course_payments(ref,lesson,member,minor) values('FX-'||gen_random_uuid(),order_key,account,amount) on conflict(lesson,member) do update set member=excluded.member returning * into p;
 elsif testing and exists(select from private.course_payments where ref=reference_id) then
  select * into p from private.course_payments where ref=reference_id and (member=account or (account is null and op='settle')) for update;
  if not found then raise exception 'Invalid account'; end if;
  if op='link' then update private.course_payments set hosted_url=hosted where ref=p.ref returning * into p;
  elsif op='settle' and amount_minor=p.minor then update private.course_payments set paid=true where ref=p.ref returning * into p;
  elsif op<>'status' then raise exception 'Invalid payment'; end if;
 else return public.commerce_session(op,account,testing,order_key,units,reference_id,hosted,amount_minor);
 end if;
 return jsonb_build_object('ref',p.ref,'amount',p.minor,'url',p.hosted_url,'paid',p.paid,'test',true);
end $$;
revoke all on function public.paystack_session(text,uuid,boolean,uuid,int,text,text,bigint),public.commerce_session(text,uuid,boolean,uuid,int,text,text,bigint) from public,anon,authenticated;
grant execute on function public.paystack_session(text,uuid,boolean,uuid,int,text,text,bigint) to service_role;
