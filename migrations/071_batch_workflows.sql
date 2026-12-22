-- Isolated staging: atomic wrappers reuse the existing authorized write RPCs.
create or replace function public.n71_import_students(s uuid, section uuid, rows jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare r record; n integer;
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501'; end if;
 if jsonb_typeof(rows) is distinct from 'array' then raise exception 'invalid rows' using errcode='22023'; end if;
 n:=jsonb_array_length(rows);
 if n not between 1 and 100 then raise exception 'invalid count' using errcode='22023'; end if;
 if (select count(distinct x.student) from jsonb_to_recordset(rows) x(student uuid, student_name text))<>n or
    (select count(distinct btrim(x.student_name)) from jsonb_to_recordset(rows) x(student uuid, student_name text))<>n then raise exception 'duplicate input' using errcode='22023'; end if;
 for r in select * from jsonb_to_recordset(rows) x(student uuid,student_name text) order by student loop
   if exists(select 1 from public.n62_students st where st.school_id=s and st.section_id=section and btrim(st.display_name)=btrim(r.student_name)) then raise exception 'duplicate name; review individually' using errcode='23505'; end if;
   perform public.n68_add_student(s,r.student,section,r.student_name);
 end loop;
 return n;
end $$;
create or replace function public.n71_save_attendance_batch(s uuid,d date,rows jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare r record; n integer;
begin
 if auth.uid() is null or coalesce(n62_private.role_at(s) in ('manager','deputy'),false) is not true then raise exception 'not authorized' using errcode='42501'; end if;
 if d is null or jsonb_typeof(rows) is distinct from 'array' then raise exception 'invalid rows' using errcode='22023'; end if;
 n:=jsonb_array_length(rows);
 if n not between 1 and 100 then raise exception 'invalid count' using errcode='22023'; end if;
 if (select count(distinct x.student) from jsonb_to_recordset(rows) x(student uuid,state text,expected integer))<>n then raise exception 'duplicate input' using errcode='22023'; end if;
 for r in select * from jsonb_to_recordset(rows) x(student uuid,state text,expected integer) order by student loop
   if r.state is null or r.state not in ('present','absent','excused','late') then raise exception 'invalid state' using errcode='22023'; end if;
   perform public.n62_save_attendance(s,r.student,d,r.state,r.expected);
 end loop;
 return n;
end $$;
revoke all on function public.n71_import_students(uuid,uuid,jsonb),public.n71_save_attendance_batch(uuid,date,jsonb) from public,anon,authenticated;
grant execute on function public.n71_import_students(uuid,uuid,jsonb),public.n71_save_attendance_batch(uuid,date,jsonb) to authenticated;
