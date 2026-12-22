-- READ ONLY: run only in the original Masar School 1 project.
-- Download the JSON result privately to your device. Do NOT upload original records to staging.
-- Export contains names and attendance. It deliberately excludes contacts, auth users and secret keys.
with yr as (select id from public.academic_years where name='2026-2027'),
 sec as (select s.id,g.name||' — '||s.name as label from public.sections s join public.grades g on g.id=s.grade_id where s.academic_year_id in(select id from yr)),
 stu as (select id,full_name as display_name,section_id,student_code,status from public.students where section_id in(select id from sec)),
 ass as (select a.id,a.teacher_id,a.section_id,a.subject_id,r.weekly_periods,a.status from public.teacher_assignments a left join public.assignment_timetable_rules r on r.assignment_id=a.id where a.academic_year_id in(select id from yr))
select jsonb_build_object('format','nippur-masar-export-v1','year','2026-2027',
 'sections',(select coalesce(jsonb_agg(to_jsonb(sec)),'[]') from sec),
 'students',(select coalesce(jsonb_agg(to_jsonb(stu)),'[]') from stu),
 'attendance',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'student_id',a.student_id,'day',a.attendance_date,'period',a.period,'status',a.status,'subject',a.subject_snapshot,'teacher',a.teacher_snapshot,'section',a.section_snapshot,'period_estimated',a.period_estimated,'note',a.note)),'[]') from public.nippur_attendance a where a.student_id in(select id from stu) and a.attendance_date between (select min(start_date) from public.academic_years where id in(select id from yr)) and (select max(end_date) from public.academic_years where id in(select id from yr))),
 'teachers',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'display_name',t.full_name,'spec',t.specialization)),'[]') from public.teachers t),
 'subjects',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name)),'[]') from public.subjects s),
 'assignments',(select coalesce(jsonb_agg(to_jsonb(ass)),'[]') from ass),
 'timetable',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'assignment_id',t.assignment_id,'day_of_week',t.day_of_week,'period_number',t.period_number,'is_locked',t.is_locked)),'[]') from public.timetable t where t.assignment_id in(select id from ass) and t.is_active),
 'scores',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select sc.id,sc.student_id,sc.score,sc.note,sc.exam_id from public.scores sc where sc.student_id in(select id from stu)) x),
 'warnings',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select w.id,w.student_id,w.warning_level,w.status,w.document_number,w.issued_date,w.notified_date from public.nippur_student_warnings w where w.student_id in(select id from stu) and w.academic_year='2026-2027') x)
) as backup;
