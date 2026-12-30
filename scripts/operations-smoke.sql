-- Use only in an isolated migrated fixture database with no owner.
begin;
do $$ declare code uuid;p jsonb; proof jsonb; tok jsonb; item text; begin
 if has_function_privilege('authenticated','public.operations(text,integer,text)','EXECUTE') or has_function_privilege('authenticated','public.panel_gate(text,jsonb)','EXECUTE') then raise exception 'App auth has panel access'; end if;
 insert into private.operators(email,scope) values('lab@example.invalid','owner') returning activation into code;
 p:=jsonb_build_object('email','lab@example.invalid','invite',code,'password',gen_random_uuid(),'secret','test');
 perform public.panel_gate('prepare',p);
 proof:=public.panel_gate('password',p);
 p:=p||jsonb_build_object('factor',proof->'factor','step',floor(extract(epoch from now())/30));
 tok:=public.panel_gate('finish',p);
 if tok is null or public.panel_gate('finish',p) is not null then raise exception 'Session error';end if;
 foreach item in array array['overview','members','reports','finance','mail','verification','staff','audit'] loop
 perform public.panel_gate('operations',jsonb_build_object('section',item,'token',tok,'days',7));end loop;
 perform public.panel_gate('staff_action',jsonb_build_object('task','role','token',tok,'email_address','team@example.invalid','note','support'));
 update private.operators set scope='support' where email='lab@example.invalid';
 begin perform public.panel_gate('operations',jsonb_build_object('section','finance','days',7,'token',tok)); raise exception 'Unexpected grant';exception when others then if sqlerrm<>'Access denied' then raise;end if;end;
 perform public.panel_gate('logout',jsonb_build_object('token',tok));
 if public.panel_gate('operations',jsonb_build_object('section','overview','token',tok,'days',7)) is not null then raise exception 'Logout failed';end if;
end $$;
rollback;
