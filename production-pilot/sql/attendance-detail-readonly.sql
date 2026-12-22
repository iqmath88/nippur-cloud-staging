-- Additive, narrowly scoped read-only views. Do not change legacy grants or policies.
create view public.n76_attendance_detail with (security_invoker=true, security_barrier=true) as
select id,student_id,attendance_date,period,status,period_estimated,subject_snapshot
from public.nippur_attendance
where exists (select 1 from public.n76_access);
create view public.n76_warnings with (security_invoker=true, security_barrier=true) as
select id,student_id,academic_year,warning_level,document_number,issued_date,notified_date,status
from public.nippur_student_warnings
where exists (select 1 from public.n76_access);
revoke all on public.n76_attendance_detail,public.n76_warnings from public,anon,authenticated;
grant select on public.n76_attendance_detail,public.n76_warnings to authenticated;
