begin;
do $$
declare a uuid; b uuid; manager_a uuid; deputy_a uuid; teacher_a uuid; manager_b uuid; sec uuid; bsec uuid; st uuid:=gen_random_uuid(); rev integer; who uuid;
begin
 select id into strict a from public.n62_schools where name='مدرسة اختبار أ';
 select id into strict b from public.n62_schools where name='مدرسة اختبار ب';
 select user_id into strict manager_a from public.n62_members where school_id=a and role='manager' and active;
 select user_id into strict deputy_a from public.n62_members where school_id=a and role='deputy' and active;
 select user_id into strict teacher_a from public.n62_members where school_id=a and role='teacher' and active;
 select user_id into strict manager_b from public.n62_members where school_id=b and role='manager' and active;
 select id into bsec from public.n62_sections where school_id=b limit 1;
 if bsec is null then raise exception 'missing fixture'; end if;
 if has_function_privilege('anon','public.n68_add_student(uuid,uuid,uuid,text)','execute') or has_table_privilege('authenticated','public.n62_students','INSERT,UPDATE,DELETE') then raise exception 'unexpected direct privilege';end if;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',manager_a::text,true);
 perform set_config('request.jwt.claim.sub',manager_b::text,true);
 bsec:=public.n68_add_section(b,'اختبار مؤقت 068 ب');
 perform set_config('request.jwt.claim.sub',manager_a::text,true);
 sec:=public.n68_add_section(a,'اختبار مؤقت 068');
 if public.n68_add_student(a,st,sec,'طالب وهمي مؤقت')<>st then raise exception 'create failed'; end if;
 rev:=public.n68_rename_student(a,st,'طالب وهمي معدل',1);
 if rev<>2 or not exists(select 1 from public.n62_students where school_id=a and id=st and display_name='طالب وهمي معدل' and revision=2) then raise exception 'rename failed';end if;
 begin perform public.n68_rename_student(a,st,'خطأ',1);raise exception 'stale allowed';exception when serialization_failure then null;end;
 begin perform public.n68_add_student(a,st,sec,'تكرار');raise exception 'duplicate allowed';exception when serialization_failure then null;end;
 begin perform public.n68_add_section(a,'اختبار مؤقت 068');raise exception 'duplicate section allowed';exception when unique_violation then null;end;
 begin perform public.n68_add_student(a,gen_random_uuid(),bsec,'خطأ');raise exception 'cross school section allowed';exception when insufficient_privilege then null;end;
 foreach who in array array[deputy_a,teacher_a,manager_b] loop
  perform set_config('request.jwt.claim.sub',who::text,true);
  begin perform public.n68_add_section(a,'خطأ');raise exception 'section permission failed';exception when insufficient_privilege then null;end;
  begin perform public.n68_add_student(a,gen_random_uuid(),sec,'خطأ');raise exception 'student permission failed';exception when insufficient_privilege then null;end;
  begin perform public.n68_rename_student(a,st,'خطأ',2);raise exception 'rename permission failed';exception when insufficient_privilege then null;end;
 end loop;
 execute 'reset role';
 if (select count(*) from public.n62_audit where school_id=a and actor=manager_a and action in ('student.create','student.rename','section.create'))<3 then raise exception 'audit missing';end if;
end $$;
rollback;
select 'PASS: manager add/rename/section; stale and duplicates rejected; deputy, teacher, other school rejected; anon and direct write denied; rolled back' as result, (select count(*) from public.n62_students) as students,(select count(*) from public.n62_attendance) as attendance;
