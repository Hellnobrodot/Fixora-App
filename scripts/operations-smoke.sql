-- Run in an isolated migrated fixture database with a synthetic auth user.
begin;
do $$ declare id1 uuid; item text; begin
 select id into id1 from auth.users where deleted_at is null and banned_until is null and not exists(select from private.account_actions where member=id) limit 1;
 if id1 is null then raise exception 'No test identity';end if;
 insert into private.panel_owner(member) values(id1);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',id1,'aal','aal1')::text,true);
 if private.staff_scope() is not null then raise exception 'MFA check';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',id1,'aal','aal2')::text,true);
 foreach item in array array['overview','members','reports','finance','mail','verification','staff','audit'] loop perform public.operations(item);end loop;
 delete from private.panel_owner;
 insert into private.staff values(id1,'support');
 begin perform public.operations('finance'); raise exception 'Unexpected grant';exception when others then if sqlerrm<>'Access denied' then raise;end if;end;
 perform private.allocate_sale('lab',id1,10000,'staged');
 if not exists(select from private.allocations where reference='lab' and fee=750 and initial_share=6475 and completion_share=2775) then raise exception 'Wrong amounts';end if;
 end $$;
rollback;
