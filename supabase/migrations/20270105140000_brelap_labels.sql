do $$
declare f record;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.proname in ('fixora_rooms','fixora_live','fixora_live_ticket','eligibility_clock','fixora_dispatch','fixora_push_person','live_boost','repair_notice') and p.prosrc like '%Fixora%'
 loop
 execute replace(pg_get_functiondef(f.oid),'Fixora','Brelap');
 end loop;
end $$;
