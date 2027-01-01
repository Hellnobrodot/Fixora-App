create table private.phone_test_times (
  member uuid primary key references auth.users on delete cascade,
  last_test timestamptz not null
);
revoke all on private.phone_test_times from public, anon, authenticated;
create function public.test_phone_alert(device_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare member_id uuid:=auth.uid();
begin
  if not exists(select 1 from private.fixora_devices d where d.owner_id=member_id and d.token=device_token and d.refreshed_at>now()-interval '1 hour') then
    raise exception 'Register this device first';
  end if;
  insert into private.phone_test_times as t values(member_id,now())
  on conflict(member) do update set last_test=now() where t.last_test<now()-interval '1 minute';
  if not found then return false; end if;
  perform private.fixora_queue_push(jsonb_build_array(jsonb_build_object(
    'to',device_token,'title','Brelap','body','Test successful. This phone can receive alerts.',
    'channelId','activity','sound','default','priority','high','ttl',120,
    'data',jsonb_build_object('phoneTest',true))));
  return true;
end $$;
revoke all on function public.test_phone_alert(text) from public,anon;
grant execute on function public.test_phone_alert(text) to authenticated;
