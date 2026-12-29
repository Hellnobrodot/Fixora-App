-- Preserve legacy requests and permit unrelated updates to those rows.
-- Also cover assignments made after the initial request.
create function private.check_repair_contacts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.customer_id = new.repairer_id then
    if tg_op = 'UPDATE' then
      if old.customer_id = new.customer_id and old.repairer_id = new.repairer_id then
        return new;
      end if;
    end if;
    raise exception 'Choose a repairer other than yourself' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_repair_contacts
before insert or update of customer_id, repairer_id on public.repair_requests
for each row execute function private.check_repair_contacts();
