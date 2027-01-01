create function public.retire_invalid_push_tokens(invalid_tokens text[],sent_before timestamptz)
returns void language sql security definer set search_path='' as $$
 delete from private.fixora_devices where token=any(invalid_tokens) and refreshed_at<least(sent_before,now()) and sent_before is not null;
$$;
revoke all on function public.retire_invalid_push_tokens from public,anon,authenticated;
grant execute on function public.retire_invalid_push_tokens to service_role;
