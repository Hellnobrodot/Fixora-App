alter table private.boosts add column objective text not null default 'Open' check(objective in ('Open','Chat','Profile'));
create function public.submit_promotion(item uuid,goal text,segment text,place text,duration integer,daily integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare draft jsonb;
begin
if auth.uid() is null or goal is null or goal not in ('Open','Chat','Profile') then raise exception 'Select a goal';end if;
perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,554));
draft:=public.campaign('create',item,segment,place,duration,daily);
update private.boosts set objective=goal where id=(draft->>'id')::uuid and owner_id=auth.uid() and verdict='Pending';
return (draft-'reviewed_content')||jsonb_build_object('objective',goal);
end $$;
revoke all on function public.submit_promotion from public,anon;
grant execute on function public.submit_promotion to authenticated;
revoke execute on function public.campaign from public,anon;
grant execute on function public.campaign to authenticated;
do $$
declare src text;
begin
src:=pg_get_functiondef('public.campaign(text,uuid,text,text,integer,integer)'::regprocedure);
if strpos(src,'c.id,c.target,coalesce')=0 or strpos(src,'''boost'',b.id)')=0 then raise exception 'Unexpected campaign definition';end if;
execute replace(replace(src,'c.id,c.target,coalesce','c.id,c.target,c.objective,coalesce'),'''boost'',b.id)','''boost'',b.id,''objective'',b.objective)');
src:=pg_get_functiondef('public.operations(text,integer,text)'::regprocedure);
if strpos(src,'b.kind,b.audience,b.area')=0 then raise exception 'Unexpected panel definition';end if;
execute replace(src,'b.kind,b.audience,b.area','b.kind,b.objective,b.audience,b.area');
end $$;
