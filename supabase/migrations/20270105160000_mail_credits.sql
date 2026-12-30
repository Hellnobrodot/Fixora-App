-- Brelap's teaching balance counts verified non-sandbox receipts at minor / 100.
create function private.mail_course_credit() returns trigger language plpgsql security definer set search_path='' as $$
declare category text;
begin
 if new.sandbox or new.paid_at is null or new.minor<=0 or (tg_op='UPDATE' and old.paid_at is not null) then return new; end if;
 select kind into category from public.tutorials where id=new.item;
 if category='Class' then
 perform private.mail_ledger(new.creator,'class-credit',new.ref,new.minor,'GHS');
 elsif not exists(select from private.digital_receipts d join public.tutorials t on t.id=d.item where d.creator=new.creator and d.paid_at is not null and not d.sandbox and d.ref<>new.ref and t.kind<>'Class') then
 perform private.mail_ledger(new.creator,'teaching-credit',new.ref,new.minor,'GHS');
 end if;
 return new;
end $$;
create trigger mail_course_credit after insert or update of paid_at on private.digital_receipts for each row execute function private.mail_course_credit();
-- Only a trusted settlement importer can insert an externally confirmed event.
create table private.brelap_finance_events (
 event_name text not null check(event_name in ('first-payment','client-payment','creator-payout','payment-review','payout-returned','royalties','live-credit')),
 member uuid not null references public.profiles on delete cascade,
 ref text not null check(length(trim(ref)) between 1 and 120),
 minor bigint not null check(minor>0),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 recorded_at timestamptz not null default now(),
 primary key(member,ref,event_name)
);
revoke all on private.brelap_finance_events from public,anon,authenticated;
create function private.mail_finance_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.mail_ledger(new.member,new.event_name,new.ref,new.minor,new.currency);
 return new;
end $$;
create trigger mail_finance_event after insert on private.brelap_finance_events for each row execute function private.mail_finance_event();
