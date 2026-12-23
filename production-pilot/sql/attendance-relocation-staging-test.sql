begin;
do $$
declare r n80_test.nippur_attendance%rowtype; moved uuid; y uuid:='00000000-0000-4000-8000-000000000010'; c uuid:='00000000-0000-4000-8000-000000000020';
begin
 perform set_config('request.jwt.claim.sub','9a7d40e8-4161-4912-84c7-acbdd311810c',true);
 select * into strict r from n80_test.nippur_attendance where student_id='00000000-0000-4000-8000-000000000031' and attendance_date='2026-12-20' and period=0;
 moved:=n80_test.relocate_attendance_secure(r.id,to_jsonb(r),c,y,r.attendance_date,2,'اختبار نقل الحصة',false);
 if not exists(select 1 from n80_test.nippur_attendance where id=moved and period=2 and subject_snapshot='رياضيات') then raise exception 'RELOCATION_FAILED'; end if;
 if not exists(select 1 from n80_test.attendance_correction_audit where attendance_id=r.id and after_row->>'id'=moved::text) then raise exception 'AUDIT_FAILED'; end if;
 select * into strict r from n80_test.nippur_attendance where id=moved;
 perform n80_test.relocate_attendance_secure(r.id,to_jsonb(r),c,y,null,null,'اختبار إلغاء السجل',true);
 if exists(select 1 from n80_test.nippur_attendance where id=moved) then raise exception 'CANCEL_FAILED'; end if;
 if not exists(select 1 from n80_test.attendance_correction_audit where attendance_id=moved and after_row->>'cancelled'='true') then raise exception 'CANCEL_AUDIT_FAILED'; end if;
end $$;
select 'relocation, snapshot, cancellation, audit: passed' as result;
rollback;
