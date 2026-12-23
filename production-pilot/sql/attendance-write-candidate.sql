-- Candidate only: do not apply to production before authorization tests.
begin;
create function public.n80_record_attendance(p_student uuid,p_section uuid,p_year uuid,p_date date,p_period integer,p_status text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result_id uuid; slot record; section_label text; dow integer;
begin
 if actor is null or not exists(select 1 from public.n76_access a where a.id=actor and a.is_active and a.role in ('manager','deputy')) then raise exception 'access denied' using errcode='42501'; end if;
 if p_student is null or p_section is null or p_year is null or p_date is null or p_period is null or p_status is null or p_period not between 0 and 7 or p_status not in ('absent','excused') then raise exception 'invalid input'; end if;
 select s.name into strict section_label from public.n76_students st join public.n76_sections s on s.id=st.section_id join public.n76_academic_years y on y.id=s.academic_year_id where st.id=p_student and st.status='active' and s.id=p_section and s.is_active and y.id=p_year and y.is_active and p_date between y.start_date and y.end_date;
 dow:=extract(dow from p_date)::integer+1;
 if not exists(select 1 from public.timetable_day_settings d where d.academic_year_id=p_year and d.day_of_week=dow and d.is_working_day) then raise exception 'not a working day'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text||':'||p_date::text,0));
 if exists(select 1 from public.nippur_attendance a where a.student_id=p_student and a.attendance_date=p_date and (a.period=p_period or a.period=0 or p_period=0)) then raise exception 'duplicate or conflicting attendance'; end if;
 if p_period=0 then
 insert into public.nippur_attendance(student_id,attendance_date,period,status,created_by,period_estimated) values(p_student,p_date,0,p_status,actor,false) returning id into result_id;
 else
 select t.id,t.subject_name,t.teacher_name into strict slot from public.n76_timetable t where t.academic_year_id=p_year and t.section_id=p_section and t.day_of_week=dow and t.period_number=p_period;
 insert into public.nippur_attendance(student_id,attendance_date,period,status,created_by,period_estimated,subject_snapshot,teacher_snapshot,section_snapshot,timetable_reference,snapshot_recorded_at) values(p_student,p_date,p_period,p_status,actor,false,slot.subject_name,slot.teacher_name,section_label,slot.id::text,now()) returning id into result_id;
 end if;
 return result_id;
end $$;
revoke all on function public.n80_record_attendance(uuid,uuid,uuid,date,integer,text) from public,anon,authenticated;
-- Explicit grant intentionally deferred until isolated authorization and concurrency tests.
commit;
