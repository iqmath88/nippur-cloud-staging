begin;
do $$
declare a uuid;b uuid;m uuid;t uuid;result jsonb;
begin
 select id into strict a from public.n62_schools where name='مدرسة اختبار أ';
 select id into strict b from public.n62_schools where name='مدرسة اختبار ب';
 select user_id into m from public.n62_members where school_id=a and role='manager' and active limit 1;
 select user_id into t from public.n62_members where school_id=a and role='teacher' and active limit 1;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',m::text,true);
 result:=public.n74_rehearse_backup(a,22,776,12,816,81);
 if (result->>'already_imported')::bool then raise exception 'unexpected receipt';end if;
 if (select count(*) from public.n62_students where school_id=a and display_name like 'طالب نقل وهمي %')<>776 then raise exception 'students missing';end if;
 if (select count(*) from public.n62_attendance where school_id=a and student_id in(select id from public.n62_students where school_id=a and display_name like 'طالب نقل وهمي %'))<>816 then raise exception 'daily missing';end if;
 if (public.n74_rehearse_backup(a,22,776,12,816,81)->>'already_imported')::bool is not true then raise exception 'duplicate';end if;
 begin perform public.n74_rehearse_backup(a,1,1,1,1,1);raise exception 'different import accepted';exception when unique_violation then null;end;
 begin perform public.n74_rehearse_backup(b,1,1,1,1,1);raise exception 'cross-school allowed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',t::text,true);
 begin perform public.n74_rehearse_backup(a,1,1,1,1,1);raise exception 'teacher allowed';exception when insufficient_privilege then null;end;
 execute 'reset role';
 if (select count(*) from n62_private.rehearsal_lesson_attendance where school_id=a)<>81 then raise exception 'lesson counts lost';end if;
end $$;
rollback;
select 'PASS rehearsal 776 students, 816 daily, 81 lesson, idempotence, roles, cross-school, rollback' as result;
