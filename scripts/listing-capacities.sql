-- psql: supply the mobile catalog as a JSON variable named catalog.
-- Run against the matching schema without creating or editing public listings.
begin;
create temporary table cap_test(listing_details jsonb check(public.valid_listing_details(listing_details)));
create trigger guard before insert or update on cap_test for each row execute function public.check_listing_capacity();
create temporary table catalog_input as select :'catalog'::jsonb as entries;
do $$ declare r record; c text;begin
for r in select m.* from catalog_input i, lateral jsonb_each(i.entries) b, lateral jsonb_each(b.value) m loop
for c in select jsonb_array_elements_text(r.value) loop
insert into cap_test values(jsonb_build_object('Model',r.key,'Storage',c));
end loop;
begin insert into cap_test values(jsonb_build_object('Model',r.key,'Storage','99TB'));raise exception 'invalid accepted %',r.key;exception when check_violation then null;end;
end loop;end $$;
select count(*) as capacities,count(distinct listing_details->>'Model') as models from cap_test;
rollback;
