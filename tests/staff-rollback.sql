begin;
do $$
declare a uuid;b uuid;ma uuid;da uuid;ta uuid;mb uuid;sec uuid;who uuid;n integer;
begin
 select id into strict a from public.n62_schools where name='مدرسة اختبار أ';
 select id into strict b from public.n62_schools where name='مدرسة اختبار ب';
 select user_id into ma from public.n62_members where school_id=a and role='manager' and active limit 1;
 select user_id into da from public.n62_members where school_id=a and role='deputy' and active limit 1;
 select user_id into ta from public.n62_members where school_id=a and role='teacher' and active limit 1;
 select user_id into mb from public.n62_members where school_id=b and role='manager' and active limit 1;
 if ma is null or ta is null or da is null or mb is null then raise exception 'fixture missing';end if;
 if has_table_privilege('anon','public.n62_staff_profiles','select') or has_function_privilege('anon','public.n72_save_workload(uuid,uuid,uuid,text,integer,integer)','execute') then raise exception 'anon access';end if;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',ma::text,true);
 sec:=public.n68_add_section(a,'اختبار نصاب مؤقت 072');
 n:=public.n72_save_profile(a,ta,'مدرس وهمي مؤقت','رياضيات',0);if n<>1 then raise exception 'profile';end if;
 perform public.n72_add_subject(a,'مادة اختبار مؤقتة 072');
 n:=public.n72_save_workload(a,ta,sec,'مادة اختبار مؤقتة 072',5,0);if n<>1 then raise exception 'workload';end if;
 n:=public.n72_save_workload(a,ta,sec,'مادة اختبار مؤقتة 072',6,1);if n<>2 then raise exception 'update';end if;
 begin perform public.n72_save_workload(a,ta,sec,'مادة اختبار مؤقتة 072',7,1);raise exception 'accepted stale';exception when serialization_failure then null;end;
 if not exists(select 1 from public.n62_workloads where school_id=a and user_id=ta and section_id=sec and weekly_periods=6) then raise exception 'bad workload';end if;
 foreach who in array array[ta,da,mb] loop
 perform set_config('request.jwt.claim.sub',who::text,true);
 begin perform public.n72_save_workload(a,ta,sec,'مادة اختبار مؤقتة 072',8,2);raise exception 'unauthorized save';exception when insufficient_privilege then null;end;
 begin perform public.n72_save_profile(a,ta,'غير مصرح','رياضيات',1);raise exception 'unauthorized profile';exception when insufficient_privilege then null;end;
 if who=ta then
 if not exists(select 1 from public.n62_workloads where school_id=a and user_id=ta and section_id=sec) then raise exception 'own workload hidden';end if;
 else
 if exists(select 1 from public.n62_workloads where school_id=a and section_id=sec) then raise exception 'unauthorized read';end if;
 end if;
 end loop;
 perform set_config('request.jwt.claim.sub',ma::text,true);
 perform public.n62_set_assignment(a,ta,sec,'مادة اختبار مؤقتة 072',false);
 if exists(select 1 from public.n62_workloads where school_id=a and section_id=sec) then raise exception 'revocation cascade failed';end if;
 execute 'reset role';
end $$;
rollback;
select 'PASS profiles, subjects, workload, revision, teacher view, deputy and cross-school denial, revocation and anon denial' as result;
