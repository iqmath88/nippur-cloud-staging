begin;
do $$
declare a uuid;b uuid;ma uuid;mb uuid;dep uuid;t uuid;src uuid;dst uuid;st uuid:=gen_random_uuid();who uuid; state text;rev integer:=1;
begin
 select id into strict a from public.n62_schools where name='مدرسة اختبار أ';
 select id into strict b from public.n62_schools where name='مدرسة اختبار ب';
 select user_id into strict ma from public.n62_members where school_id=a and role='manager' and active;
 select user_id into strict mb from public.n62_members where school_id=b and role='manager' and active;
 select user_id into strict dep from public.n62_members where school_id=a and role='deputy' and active;
 select user_id into strict t from public.n62_members where school_id=a and role='teacher' and active;
 if has_function_privilege('anon','public.n70_edit_student(uuid,uuid,text,text,integer,text)','execute') or has_table_privilege('authenticated','public.n62_student_history','INSERT,UPDATE,DELETE') or has_table_privilege('anon','public.n62_student_history','SELECT') then raise exception 'unsafe grants';end if;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',ma::text,true);
 src:=public.n68_add_section(a,'مؤقت 070 أ');dst:=public.n68_add_section(a,'مؤقت 070 ب');
 perform public.n68_add_student(a,st,src,'طالب وهمي دورة القيد');
 perform public.n62_set_assignment(a,t,src,'مادة وهمية',true);
 perform public.n62_save_attendance(a,st,'2026-12-22','absent',0);
 perform public.n62_save_grade(a,st,'مادة وهمية',82,0);
 foreach who in array array[dep,t,mb] loop
  perform set_config('request.jwt.claim.sub',who::text,true);
  begin perform public.n70_edit_student(a,st,'طالب وهمي','archived',1,'اختبار');raise exception 'unauthorized update';exception when insufficient_privilege then null;end;
 end loop;
 perform set_config('request.jwt.claim.sub',ma::text,true);
 foreach state in array array['archived','withdrawn','graduated','deregistered'] loop
  rev:=public.n70_edit_student(a,st,'طالب وهمي معدل',state,rev,'اختبار الحالة');
  if not exists(select 1 from public.n62_students where school_id=a and id=st and enrollment_status=state and revision=rev) then raise exception 'state failed';end if;
  if not exists(select 1 from public.n62_student_history where school_id=a and student_id=st and new_status=state and revision=rev and actor=ma) then raise exception 'audit lost';end if;
 end loop;
 begin perform public.n70_edit_student(a,st,'طالب وهمي','active',1,'اختبار');raise exception 'stale revision';exception when serialization_failure then null;end;
 begin perform public.n70_edit_student(a,st,'طالب وهمي','invalid',rev,'اختبار');raise exception 'invalid status';exception when invalid_parameter_value then null;end;
 begin perform public.n62_save_grade(a,st,'مادة وهمية',99,1);raise exception 'inactive grade';exception when insufficient_privilege then null;end;
 begin perform public.n62_save_attendance(a,st,'2026-12-22','present',1);raise exception 'inactive attendance';exception when insufficient_privilege then null;end;
 begin perform public.n69_transfer_student(a,st,dst,rev,'اختبار');raise exception 'inactive transfer';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.n62_grades where school_id=a and student_id=st and score=82) or not exists(select 1 from public.n62_attendance where school_id=a and student_id=st and status='absent') then raise exception 'history lost';end if;
 perform set_config('request.jwt.claim.sub',dep::text,true);
 if exists(select 1 from public.n62_student_history where school_id=a and student_id=st) or not exists(select 1 from public.n62_students where school_id=a and id=st) then raise exception 'deputy visibility';end if;
 begin perform public.n62_save_attendance(a,st,'2026-12-22','present',1);raise exception 'deputy inactive attendance';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',t::text,true);
 if exists(select 1 from public.n62_students where school_id=a and id=st) or exists(select 1 from public.n62_grades where school_id=a and student_id=st) then raise exception 'inactive teacher visibility';end if;
 perform set_config('request.jwt.claim.sub',mb::text,true);
 if exists(select 1 from public.n62_student_history where school_id=a and student_id=st) then raise exception 'cross school history';end if;
 perform set_config('request.jwt.claim.sub',ma::text,true);
 rev:=public.n70_edit_student(a,st,'طالب وهمي معدل','active',rev,'إعادة تفعيل');
 rev:=public.n68_rename_student(a,st,'طالب وهمي نهائي',rev);
 if not exists(select 1 from public.n62_student_history where school_id=a and student_id=st and new_name='طالب وهمي نهائي' and revision=rev) then raise exception 'rename audit lost';end if;
 perform set_config('request.jwt.claim.sub',t::text,true);
 if not exists(select 1 from public.n62_students where school_id=a and id=st) then raise exception 'reactivate visibility';end if;
 perform public.n62_save_grade(a,st,'مادة وهمية',90,1);
end $$;
rollback;
select 'PASS lifecycle, authorization, records retained, stale revision, reactivation, rename audit' as result,(select count(*) from public.n62_students) students,(select count(*) from public.n62_student_history) changes;

