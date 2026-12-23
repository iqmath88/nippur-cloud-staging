begin;
alter table n80_test.n76_students add column if not exists full_name text;
create table if not exists n80_test.student_warnings (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references n80_test.n76_students(id),
 academic_year_id uuid not null references n80_test.n76_academic_years(id),
 warning_level integer not null check(warning_level between 1 and 4),
 book_number text not null check(length(btrim(book_number)) between 1 and 100),
 issued_by uuid not null,
 issued_at timestamptz not null default now(),
 unique(student_id,academic_year_id,warning_level)
);
alter table n80_test.student_warnings enable row level security;
revoke all on n80_test.student_warnings from public,anon,authenticated;
create or replace function n80_test.register_student_secure(p_name text,p_section uuid,p_year uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid:=gen_random_uuid(); nm text:=btrim(p_name);
begin
 if not exists(select 1 from n80_test.n76_access where id=actor and is_active and role in ('manager','deputy')) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
 if nm is null or length(nm) not between 3 and 160 or not exists(select 1 from n80_test.n76_sections s join n80_test.n76_academic_years y on y.id=s.academic_year_id where s.id=p_section and y.id=p_year and s.is_active and y.is_active) then raise exception 'INVALID_STUDENT'; end if;
 insert into n80_test.n76_students(id,section_id,status,full_name) values(sid,p_section,'active',nm);
 return sid;
end $$;
create or replace function n80_test.issue_warning_secure(p_student uuid,p_year uuid,p_level integer,p_book text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); wid uuid; total integer;
begin
 if not exists(select 1 from n80_test.n76_access where id=actor and is_active and role in ('manager','deputy')) then raise exception 'ACCESS_DENIED' using errcode='42501'; end if;
 if p_level is null or p_level not between 1 and 4 or p_book is null or length(btrim(p_book)) not between 1 and 100 then raise exception 'INVALID_WARNING'; end if;
 if not exists(select 1 from n80_test.n76_students s join n80_test.n76_sections c on c.id=s.section_id join n80_test.n76_academic_years y on y.id=c.academic_year_id where s.id=p_student and y.id=p_year and s.status='active' and c.is_active and y.is_active) then raise exception 'INVALID_SCOPE'; end if;
 select count(*) filter(where a.period=0 and a.status='absent') + count(*) filter(where a.period>0 and a.status='absent' and not exists(select 1 from n80_test.nippur_attendance d where d.student_id=a.student_id and d.attendance_date=a.attendance_date and d.period=0))/4 into total from n80_test.nippur_attendance a join n80_test.n76_academic_years y on y.id=p_year where a.student_id=p_student and a.attendance_date between y.start_date and y.end_date;
 if total<p_level*5 then raise exception 'WARNING_NOT_ELIGIBLE'; end if;
 insert into n80_test.student_warnings(student_id,academic_year_id,warning_level,book_number,issued_by) values(p_student,p_year,p_level,btrim(p_book),actor) returning id into wid;
 return wid;
end $$;
revoke all on function n80_test.register_student_secure(text,uuid,uuid) from public,anon,authenticated;
revoke all on function n80_test.issue_warning_secure(uuid,uuid,integer,text) from public,anon,authenticated;
commit;
