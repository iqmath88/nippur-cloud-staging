-- Nippur 0.9.78.0: additive, read-only view. Do not apply to production before approval.
begin;
create view public.n76_timetable with (security_invoker=true, security_barrier=true) as
select t.id, a.academic_year_id, a.section_id, t.day_of_week, t.period_number,
       su.name as subject_name, te.full_name as teacher_name
from public.timetable t
join public.teacher_assignments a on a.id=t.assignment_id
join public.sections s on s.id=a.section_id and s.academic_year_id=a.academic_year_id
join public.subjects su on su.id=a.subject_id
join public.teachers te on te.id=a.teacher_id
where t.is_active and a.status='active'
  and exists (select 1 from public.n76_access);
revoke all on public.n76_timetable from public, anon, authenticated;
grant select on public.n76_timetable to authenticated;
commit;
-- No table, legacy policies, membership, or schedule data altered.
