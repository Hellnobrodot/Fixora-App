-- Alert the assigned technician without putting the review text on the lock screen.
create function private.fixora_review_alert() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id,message)
 select r.repairer_id,r.customer_id,'repair_update','repair',r.id,
        'Rated your repair '||new.rating||' out of 5'
 from public.repair_requests r where r.id=new.repair_request_id
 and r.repairer_id=new.repairer_id and r.customer_id=new.customer_id
 and r.customer_id<>r.repairer_id;
 return new;
end $$;
revoke all on function private.fixora_review_alert() from public,anon,authenticated;
create trigger review_repair_phone after insert on public.repair_reviews for each row execute function private.fixora_review_alert();

-- Only a recorded settlement can cause a payout notification.
create function private.fixora_payout_alert() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.notifications(recipient_id,type,entity_type,message)
 values(new.seller_id,'order_update','sale','Your shop payout was processed. Check your balance.');
 return new;
end $$;
revoke all on function private.fixora_payout_alert() from public,anon,authenticated;
create trigger payout_phone after insert on private.seller_settlements
 for each row when(new.kind='payout') execute function private.fixora_payout_alert();

-- Order refunds already have a dedicated alert, and parcel pickup has tracking.
drop trigger fixora_activity on public.orders;
create trigger fixora_activity after update on public.orders for each row
 when(new.status::text not in ('shipped','refunded') and new.status is distinct from old.status)
 execute function private.fixora_activity();
