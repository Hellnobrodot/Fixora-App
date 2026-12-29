create function public.enrolled(course uuid) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from private.digital_receipts where member=auth.uid() and item=course and paid_at is not null and not sandbox)
$$;
