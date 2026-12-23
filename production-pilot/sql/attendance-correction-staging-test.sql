-- Run only in nippur-staging after installing correction candidate.
begin;
do $$
declare rid uuid; original text; target text; audit_count bigint; actor uuid:='9a7d40e8-4161-4912-84c7-acbdd311810c';
begin
 select id,status into strict rid,original from n80_test.nippur_attendance where student_id='00000000-0000-4000-8000-000000000031' and attendance_date='2026-12-20' and period=0;
 target:=case when original='absent' then 'excused' else 'absent' end;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform n80_test.correct_attendance_secure(rid,original,target,'اختبار تصحيح مؤقت');
 if not exists(select 1 from n80_test.nippur_attendance where id=rid and status=target) then raise exception 'CORRECTION_FAILED'; end if;
 select count(*) into audit_count from n80_test.attendance_correction_audit where attendance_id=rid and actor_id=actor and before_row->>'status'=original and after_row->>'status'=target;
 if audit_count<1 then raise exception 'AUDIT_FAILED'; end if;
 begin
 perform n80_test.correct_attendance_secure(rid,original,target,'اختبار تعارض');
 raise exception 'STALE_CHECK_FAILED';
 exception when serialization_failure then null;
 end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 begin
 perform n80_test.correct_attendance_secure(rid,target,original,'اختبار صلاحيات');
 raise exception 'AUTH_CHECK_FAILED';
 exception when insufficient_privilege then null;
 end;
 if has_function_privilege('authenticated','public.n80_staging_correct_attendance(uuid,text,text,text)','EXECUTE') or has_function_privilege('anon','public.n80_staging_correct_attendance(uuid,text,text,text)','EXECUTE') then raise exception 'ENDPOINT_NOT_CLOSED'; end if;
end $$;
select 'correction, audit, stale state, teacher denial, closed endpoint: passed' as result;
rollback;
