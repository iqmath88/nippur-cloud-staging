-- Staging candidate only. Status correction, not date/period relocation.
begin;
create table if not exists n80_test.attendance_correction_audit (
 id uuid primary key default gen_random_uuid(),
 attendance_id uuid not null,
 actor_id uuid not null,
 changed_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(btrim(reason)) between 3 and 500),
 before_row jsonb not null,
 after_row jsonb not null
);
alter table n80_test.attendance_correction_audit enable row level security;
revoke all on n80_test.attendance_correction_audit from public,anon,authenticated;
create or replace function n80_test.correct_attendance_secure(p_id uuid,p_expected_status text,p_status text,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); old_row n80_test.nippur_attendance%rowtype; new_row n80_test.nippur_attendance%rowtype;
begin
 if actor is null or not exists(select 1 from n80_test.n76_access where id=actor and is_active and role in ('manager','deputy')) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
 if p_status is null or p_status not in ('absent','excused') or p_expected_status is null or p_expected_status not in ('absent','excused') or p_status=p_expected_status or p_reason is null or length(btrim(p_reason)) not between 3 and 500 then raise exception 'INVALID_CORRECTION' using errcode='22023'; end if;
 select * into old_row from n80_test.nippur_attendance where id=p_id for update;
 if not found then raise exception 'RECORD_NOT_FOUND'; end if;
 if old_row.status is distinct from p_expected_status then raise exception 'STALE_RECORD' using errcode='40001'; end if;
 if not exists(select 1 from n80_test.n76_students s join n80_test.n76_sections c on c.id=s.section_id join n80_test.n76_academic_years y on y.id=c.academic_year_id where s.id=old_row.student_id and s.status='active' and c.is_active and y.is_active and old_row.attendance_date between y.start_date and y.end_date) then raise exception 'INVALID_RECORD_SCOPE'; end if;
 update n80_test.nippur_attendance set status=p_status where id=p_id returning * into new_row;
 insert into n80_test.attendance_correction_audit(attendance_id,actor_id,reason,before_row,after_row) values(p_id,actor,btrim(p_reason),to_jsonb(old_row),to_jsonb(new_row));
 return p_id;
end $$;
create or replace function public.n80_staging_correct_attendance(p_id uuid,p_expected_status text,p_status text,p_reason text)
returns uuid language sql security invoker set search_path='' as $$
 select n80_test.correct_attendance_secure(p_id,p_expected_status,p_status,p_reason);
$$;
-- Keep disabled until reviewed and tested.
revoke all on function n80_test.correct_attendance_secure(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.n80_staging_correct_attendance(uuid,text,text,text) from public,anon,authenticated;
commit;
