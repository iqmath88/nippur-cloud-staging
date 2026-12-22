begin;
do $$
declare a uuid; b uuid; ma uuid; mb uuid; da uuid; ta uuid; sec uuid; st uuid:=gen_random_uuid(); st2 uuid:=gen_random_uuid(); st3 uuid:=gen_random_uuid(); who uuid; n integer; payload jsonb; d date:=date '2026-12-22';
begin
 select id into strict a from public.n62_schools where name='مدرسة اختبار أ';
 select id into strict b from public.n62_schools where name='مدرسة اختبار ب';
 select user_id into ma from public.n62_members where school_id=a and role='manager' and active limit 1;
 select user_id into da from public.n62_members where school_id=a and role='deputy' and active limit 1;
 select user_id into ta from public.n62_members where school_id=a and role='teacher' and active limit 1;
 select user_id into mb from public.n62_members where school_id=b and role='manager' and active limit 1;
 if ma is null or da is null or ta is null or mb is null then raise exception 'missing fixture';end if;
 if has_function_privilege('anon','public.n71_import_students(uuid,uuid,jsonb)','execute') or has_function_privilege('anon','public.n71_save_attendance_batch(uuid,date,jsonb)','execute') then raise exception 'anon grant';end if;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',ma::text,true);
 sec:=public.n68_add_section(a,'اختبار دفعة مؤقتة 071');
 payload:=jsonb_build_array(jsonb_build_object('student',st,'student_name','طالب دفعة أ'),jsonb_build_object('student',st2,'student_name','طالب دفعة ب'));
 n:=public.n71_import_students(a,sec,payload);if n<>2 then raise exception 'import count';end if;
 begin
  perform public.n71_import_students(a,sec,jsonb_build_array(jsonb_build_object('student',st3,'student_name','طالب دفعة أ')));
  raise exception 'duplicate accepted';
 exception when unique_violation then null;end;
 foreach who in array array[da,ta,mb] loop
  perform set_config('request.jwt.claim.sub',who::text,true);
  begin perform public.n71_import_students(a,sec,jsonb_build_array(jsonb_build_object('student',st3,'student_name','خطأ')));raise exception 'unauthorized import';exception when insufficient_privilege then null;end;
 end loop;
 perform set_config('request.jwt.claim.sub',da::text,true);
 n:=public.n71_save_attendance_batch(a,d,jsonb_build_array(jsonb_build_object('student',st,'state','absent','expected',0),jsonb_build_object('student',st2,'state','present','expected',0)));
 if n<>2 then raise exception 'batch count';end if;
 begin
  perform public.n71_save_attendance_batch(a,d,jsonb_build_array(jsonb_build_object('student',st,'state','late','expected',1),jsonb_build_object('student',st2,'state','excused','expected',0)));
  raise exception 'stale accepted';
 exception when serialization_failure then null;end;
 if not exists(select 1 from public.n62_attendance where school_id=a and student_id=st and day=d and status='absent' and revision=1) then raise exception 'atomic rollback failed';end if;
 foreach who in array array[ta,mb] loop
  perform set_config('request.jwt.claim.sub',who::text,true);
  begin perform public.n71_save_attendance_batch(a,d,jsonb_build_array(jsonb_build_object('student',st,'state','late','expected',1)));raise exception 'unauthorized attendance';exception when insufficient_privilege then null;end;
 end loop;
 execute 'reset role';
end $$;
rollback;
select 'PASS atomic import, duplicate rejection, daily attendance, stale rollback, teacher and cross-school denial, anon denial' as result;
