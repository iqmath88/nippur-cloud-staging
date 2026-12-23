-- Isolated staging only. Requires correction audit candidate.
begin;
create or replace function n80_test.relocate_attendance_secure(p_id uuid,p_expected jsonb,p_section uuid,p_year uuid,p_date date,p_period integer,p_reason text,p_cancel boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); old_row n80_test.nippur_attendance%rowtype; new_row n80_test.nippur_attendance%rowtype; new_id uuid;
begin
 if actor is null or not exists(select 1 from n80_test.n76_access where id=actor and is_active and role in ('manager','deputy')) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
 if p_cancel is null or p_reason is null or length(btrim(p_reason)) not between 3 and 500 then raise exception 'INVALID_REASON'; end if;
 select * into old_row from n80_test.nippur_attendance where id=p_id for update;
 if not found then raise exception 'RECORD_NOT_FOUND'; end if;
 if p_expected is distinct from to_jsonb(old_row) then raise exception 'STALE_RECORD' using errcode='40001'; end if;
 if old_row.status not in ('absent','excused') or not exists(select 1 from n80_test.n76_students s join n80_test.n76_sections c on c.id=s.section_id join n80_test.n76_academic_years y on y.id=c.academic_year_id where s.id=old_row.student_id and c.id=p_section and y.id=p_year and s.status='active' and c.is_active and y.is_active and old_row.attendance_date between y.start_date and y.end_date) then raise exception 'INVALID_SCOPE'; end if;
 -- Serialize against the existing attendance insertion path.
 perform pg_advisory_xact_lock(hashtextextended(old_row.student_id::text||':'||old_row.attendance_date::text,0));
 delete from n80_test.nippur_attendance where id=p_id;
 if not p_cancel then
 new_id:=n80_test.record_attendance(actor,old_row.student_id,p_section,p_year,p_date,p_period,old_row.status);
 select * into strict new_row from n80_test.nippur_attendance where id=new_id;
 end if;
 insert into n80_test.attendance_correction_audit(attendance_id,actor_id,reason,before_row,after_row) values(p_id,actor,btrim(p_reason),to_jsonb(old_row),case when p_cancel then jsonb_build_object('cancelled',true) else to_jsonb(new_row) end);
 return coalesce(new_id,p_id);
end $$;
revoke all on function n80_test.relocate_attendance_secure(uuid,jsonb,uuid,uuid,date,integer,text,boolean) from public,anon,authenticated;
commit;
