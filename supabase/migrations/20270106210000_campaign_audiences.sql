alter table private.boosts add column filters jsonb not null default '{}', add column intent text;
create table private.ad_preferences(member uuid primary key references public.profiles on delete cascade, prefs jsonb not null);
revoke all on private.ad_preferences from public,anon,authenticated;

create function private.ad_match(filters jsonb, prefs jsonb, city text, consent boolean) returns boolean language sql immutable set search_path='' as $$
select filters='{}' or (consent and
 (coalesce(filters->>'gender','All')='All' or filters->>'gender'=prefs->>'gender')
 and (coalesce(jsonb_array_length(filters->'ages'),0)=0 or (filters->'ages') ? (prefs->>'age'))
 and (coalesce(jsonb_array_length(filters->'topics'),0)=0 or (filters->'topics') ?| array(select jsonb_array_elements_text(prefs->'topics')))
 and (coalesce(jsonb_array_length(filters->'places'),0)=0 or exists(select from jsonb_array_elements_text(filters->'places') t where strpos(lower(city),lower(t))>0)))
$$;
revoke all on function private.ad_match from public,anon,authenticated;
create function public.ad_preferences(details jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
if u is null then raise exception 'Sign in first';end if;
if details is not null then
 if details='{}' then delete from private.ad_preferences where member=u;
 elsif length(details::text)>1500 or jsonb_typeof(details->'topics') is distinct from 'array' or coalesce(details->>'age','') not in ('All','18-24','25-34','35-44','45-54','55+') or coalesce(details->>'gender','') not in ('All','Female','Male') then raise exception 'Invalid preferences';
 else insert into private.ad_preferences values(u,details) on conflict(member) do update set prefs=excluded.prefs;end if;
end if;
return coalesce((select prefs from private.ad_preferences where member=u),'{}');
end $$;

create function public.promote_selection(items uuid[],goal text,action_name text,filters jsonb,duration int,daily int) returns int language plpgsql security definer set search_path='' as $$
declare i uuid;draft jsonb;rules jsonb;
begin
if auth.uid() is null or coalesce(cardinality(items),0) not between 1 and 10 or goal is null or action_name is null or length(action_name) not between 1 and 60 or length(filters::text)>3000 or jsonb_typeof(filters->'places') is distinct from 'array' or jsonb_array_length(filters->'places')>20 or jsonb_typeof(filters->'ages') is distinct from 'array' or jsonb_typeof(filters->'topics') is distinct from 'array' or exists(select from jsonb_array_elements_text(filters->'ages') a where a not in ('18-24','25-34','35-44','45-54','55+')) or coalesce(filters->>'gender','') not in ('All','Male','Female') then raise exception 'Invalid audience or selection';end if;
rules:=case when filters->>'gender'='All' and filters->'ages'='[]' and filters->'topics'='[]' and filters->'places'='[]' then '{}'::jsonb else filters end;
foreach i in array items loop
 draft:=public.submit_promotion(i,goal,'Everyone','',duration,daily);
 update private.boosts set filters=rules,intent=action_name where id=(draft->>'id')::uuid and owner_id=auth.uid();
end loop;
return cardinality(items);
end $$;
revoke all on function public.promote_selection,public.ad_preferences from public,anon;
grant execute on function public.promote_selection,public.ad_preferences to authenticated;
do $$
declare src text;
begin
src:=pg_get_functiondef('public.campaign(text,uuid,text,text,integer,integer)'::regprocedure);
if strpos(src,'where c.verdict=''Approved''')=0 then raise exception 'Unexpected discovery query';end if;
execute replace(replace(src,'where c.verdict=''Approved''','where private.ad_match(c.filters,(select prefs from private.ad_preferences where member=me),city,coalesce((select personalized from private.ad_choices where member=me),false)) and c.verdict=''Approved'''),'c.target,c.objective,','c.target,c.objective,c.intent,c.filters,');
src:=pg_get_functiondef('public.operations(text,integer,text)'::regprocedure);
if strpos(src,'b.kind,b.objective,b.audience,b.area')=0 then raise exception 'Unexpected review query';end if;
execute replace(src,'b.kind,b.objective,b.audience,b.area','b.kind,b.objective,coalesce(b.intent,b.audience) audience,coalesce(nullif(b.filters->>''name'',''''),b.area) area');
end $$;
-- Suppress small audiences and expose only broad size bands.
create function public.promotion_size(filters jsonb) returns text language plpgsql stable security definer set search_path='' as $$
declare n bigint; rules jsonb;
begin
 if auth.uid() is null or filters is null or length(filters::text)>3000 or jsonb_array_length(filters->'places')>20 then return null; end if;
 rules:=case when filters->>'gender'='All' and filters->'ages'='[]' and filters->'topics'='[]' and filters->'places'='[]' then '{}'::jsonb else filters end;
 select count(*) into n from public.profiles p left join private.ad_choices c on c.member=p.id left join private.ad_preferences a on a.member=p.id
 where p.id<>auth.uid() and private.ad_match(rules,a.prefs,lower(p.location),coalesce(c.personalized,false))
 and not exists(select from public.member_blocks where (owner_id=p.id and blocked_id=auth.uid()) or (owner_id=auth.uid() and blocked_id=p.id));
 return case when n>=100000 then '100,000+' when n>=10000 then '10,000–99,999' when n>=1000 then '1,000–9,999' when n>=100 then '100–999' end;
end $$;
revoke all on function public.promotion_size from public,anon;
grant execute on function public.promotion_size to authenticated;
