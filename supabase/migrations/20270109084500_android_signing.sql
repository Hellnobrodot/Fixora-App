-- Never expose the test keystore through a client role.
create function public.brelap_android_key(candidate text) returns text
language plpgsql security definer set search_path='' as $$
declare stored text;
begin
 perform pg_advisory_xact_lock(1512862071,8);
 select decrypted_secret into stored from vault.decrypted_secrets where name='brelap_standalone_signing_v1';
 if stored is null then
   if candidate is null or length(candidate) not between 2000 and 20000 then raise exception 'Signing unavailable';end if;
   perform vault.create_secret(candidate,'brelap_standalone_signing_v1','Standalone Android signing only. Retain for app upgrades.');
   stored:=candidate;
 end if;
 return stored;
end $$;
revoke all on function public.brelap_android_key(text) from public,anon,authenticated;
grant execute on function public.brelap_android_key(text) to service_role;
