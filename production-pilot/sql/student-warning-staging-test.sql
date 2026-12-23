begin;
do $$
declare sid uuid; wid uuid; y uuid:='00000000-0000-4000-8000-000000000010'; c uuid:='00000000-0000-4000-8000-000000000020'; d date;
begin
 perform set_config('request.jwt.claim.sub','9a7d40e8-4161-4912-84c7-acbdd311810c',true);
 sid:=n80_test.register_student_secure('طالب اختبار مؤقت',c,y);
 if not exists(select 1 from n80_test.n76_students where id=sid and section_id=c and status='active') then raise exception 'REGISTER_FAILED'; end if;
 begin
 perform n80_test.issue_warning_secure(sid,y,1,'TEST');
 raise exception 'INELIGIBLE_CHECK_FAILED';
 exception when raise_exception then if sqlerrm<>'WARNING_NOT_ELIGIBLE' then raise; end if;
 end;
 foreach d in array array[date '2026-12-06',date '2026-12-07',date '2026-12-08',date '2026-12-10',date '2026-12-13'] loop
 perform n80_test.record_attendance('9a7d40e8-4161-4912-84c7-acbdd311810c',sid,c,y,d,0,'absent');
 end loop;
 wid:=n80_test.issue_warning_secure(sid,y,1,'TEST-001');
 if not exists(select 1 from n80_test.student_warnings where id=wid and student_id=sid and warning_level=1) then raise exception 'ISSUE_FAILED'; end if;
 begin
 perform n80_test.issue_warning_secure(sid,y,1,'TEST-002');
 raise exception 'DUPLICATE_CHECK_FAILED';
 exception when unique_violation then null;
 end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 begin
 perform n80_test.register_student_secure('طالب ممنوع',c,y);
 raise exception 'AUTH_CHECK_FAILED';
 exception when insufficient_privilege then null;
 end;
end $$;
select 'registration, eligibility, issuance, duplicate denial, teacher denial: passed' as result;
rollback;
