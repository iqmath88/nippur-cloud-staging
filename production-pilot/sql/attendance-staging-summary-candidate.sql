-- Candidate for staging jkjhsfycvbudzyniyhuu only. Never run in production.
begin;
create or replace function n80_test.section_attendance_secure(p_year uuid,p_section uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from n80_test.n76_access where id=auth.uid() and is_active and role in ('manager','deputy')) then
 raise exception 'ACCESS_DENIED' using errcode='42501';
 end if;
 if not exists(select 1 from n80_test.n76_sections s join n80_test.n76_academic_years y on y.id=s.academic_year_id where s.id=p_section and y.id=p_year and s.is_active and y.is_active) then
 raise exception 'INVALID_SECTION' using errcode='22023';
 end if;
 return jsonb_build_object(
 'roster',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'status',s.status,'section_id',s.section_id)) from n80_test.n76_students s where s.section_id=p_section),'[]'::jsonb),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'student_id',a.student_id,'attendance_date',a.attendance_date,'period',a.period,'status',a.status,'period_estimated',a.period_estimated,'subject_snapshot',a.subject_snapshot)) from n80_test.nippur_attendance a join n80_test.n76_students s on s.id=a.student_id join n80_test.n76_academic_years y on y.id=p_year where s.section_id=p_section and a.attendance_date between y.start_date and y.end_date),'[]'::jsonb),
 'warnings','[]'::jsonb);
end $$;
create or replace function public.n80_staging_section_attendance(p_year uuid,p_section uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select n80_test.section_attendance_secure(p_year,p_section);
$$;
revoke all on function n80_test.section_attendance_secure(uuid,uuid) from public,anon,authenticated;
revoke all on function public.n80_staging_section_attendance(uuid,uuid) from public,anon,authenticated;
grant execute on function n80_test.section_attendance_secure(uuid,uuid) to authenticated;
grant execute on function public.n80_staging_section_attendance(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
