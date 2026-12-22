-- Staging only: administrative lifecycle with preserved records.
alter table public.n62_students add column enrollment_status text not null default 'active' check(enrollment_status in ('active','archived','withdrawn','graduated','deregistered'));
create table public.n62_student_history (
 school_id uuid not null, student_id uuid not null, revision integer not null,
 old_name text not null, new_name text not null, old_status text not null, new_status text not null,
 reason text not null check(length(reason) between 1 and 240), actor uuid not null,
 occurred_at timestamptz not null default clock_timestamp(),
 primary key(school_id,student_id,revision),
 foreign key(school_id,student_id) references public.n62_students(school_id,id)
);
alter table public.n62_student_history enable row level security;
revoke all on public.n62_student_history from public,anon,authenticated;
grant select on public.n62_student_history to authenticated;
create policy manager_history on public.n62_student_history for select to authenticated using(n62_private.role_at(school_id)='manager');
alter policy read_student on public.n62_students using (n62_private.role_at(school_id) in ('manager','deputy') or (enrollment_status='active' and n62_private.assigned(school_id,section_id,null)));
create function n62_private.n70_edit_student(s uuid, student uuid, student_name text, new_status text, expected integer, note text)
returns integer language plpgsql security definer set search_path='' as $$
declare old_row public.n62_students%rowtype; clean text:=pg_catalog.btrim(student_name); why text:=pg_catalog.btrim(note);
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501'; end if;
 if clean is null or length(clean) not between 1 and 160 or new_status is null or new_status not in ('active','archived','withdrawn','graduated','deregistered') or expected is null or expected<1 or why is null or length(why) not between 1 and 240 then raise exception 'invalid input' using errcode='22023';end if;
 select * into old_row from public.n62_students st where st.school_id=s and st.id=student for update;
 if not found then raise exception 'not authorized' using errcode='42501';end if;
 if old_row.revision<>expected then raise exception 'revision conflict' using errcode='40001';end if;
 if old_row.display_name=clean and old_row.enrollment_status=new_status then raise exception 'no change' using errcode='22023';end if;
 update public.n62_students set display_name=clean,enrollment_status=new_status,revision=revision+1 where school_id=s and id=student;
 insert into public.n62_student_history(school_id,student_id,revision,old_name,new_name,old_status,new_status,reason,actor) values(s,student,expected+1,old_row.display_name,clean,old_row.enrollment_status,new_status,why,auth.uid());
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'student.edit');
 return expected+1;
end $$;
create function public.n70_edit_student(s uuid,student uuid,student_name text,new_status text,expected integer,note text)
returns integer language sql security invoker set search_path='' as $$ select n62_private.n70_edit_student(s,student,student_name,new_status,expected,note) $$;
revoke all on function public.n70_edit_student(uuid,uuid,text,text,integer,text),n62_private.n70_edit_student(uuid,uuid,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.n70_edit_student(uuid,uuid,text,text,integer,text),n62_private.n70_edit_student(uuid,uuid,text,text,integer,text) to authenticated;
-- Keep older clients compatible; every rename is audited.
create or replace function n62_private.n68_rename_student(s uuid,student uuid,student_name text,expected integer)
returns integer language plpgsql security definer set search_path='' as $$
declare current_status text;
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 select enrollment_status into current_status from public.n62_students st where st.school_id=s and st.id=student for update;
 if not found then raise exception 'not authorized' using errcode='42501';end if;
 return n62_private.n70_edit_student(s,student,student_name,current_status,expected,'تعديل الاسم من الإصدار السابق');
end $$;
CREATE OR REPLACE FUNCTION n62_private.can_grade(s uuid, student uuid, subj text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.n62_students st where st.school_id=s and st.id=student and
 (n62_private.role_at(s)='manager' or
  (st.enrollment_status='active' and n62_private.assigned(s,st.section_id,subj) and not exists(
   select 1 from public.n62_grades g where g.school_id=s and g.student_id=student and g.subject=subj and g.historical))))
$function$
;
CREATE OR REPLACE FUNCTION n62_private.n62_save_grade(s uuid, student uuid, subj text, value numeric, expected integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rev integer;
begin
 if auth.uid() is null or n62_private.can_grade(s,student,subj) is not true then raise exception 'not authorized' using errcode='42501';end if;
 perform 1 from public.n62_students st where st.school_id=s and st.id=student and st.enrollment_status='active' for update;
 if not found or n62_private.can_grade(s,student,subj) is not true then raise exception 'not authorized' using errcode='42501';end if;
 if subj is null or value is null or expected is null or expected<0 then raise exception 'invalid input' using errcode='22023';end if;
 if expected=0 then insert into public.n62_grades(school_id,student_id,subject,score,revision) values(s,student,subj,value,1) on conflict do nothing returning revision into rev;
 else update public.n62_grades set score=value,revision=revision+1 where school_id=s and student_id=student and subject=subj and revision=expected returning revision into rev;end if;
 if rev is null then raise exception 'revision conflict' using errcode='40001';end if;
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'grade.save');
 return rev;
end $function$
;
CREATE OR REPLACE FUNCTION n62_private.n62_save_attendance(s uuid, student uuid, d date, state text, expected integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rev integer;
begin
 if coalesce(n62_private.role_at(s) in ('manager','deputy'),false) is not true then raise exception 'not authorized' using errcode='42501'; end if;
 perform 1 from public.n62_students st where st.school_id=s and st.id=student and st.enrollment_status='active' for update;
 if not found or coalesce(n62_private.role_at(s) in ('manager','deputy'),false) is not true then raise exception 'not authorized' using errcode='42501';end if;
 if d is null or state is null or expected is null or expected<0 then raise exception 'invalid input' using errcode='22023'; end if;
 if expected=0 then insert into public.n62_attendance values(s,student,d,state,1) on conflict do nothing returning revision into rev;
 else update public.n62_attendance set status=state,revision=revision+1 where school_id=s and student_id=student and day=d and revision=expected returning revision into rev; end if;
 if rev is null then raise exception 'revision conflict' using errcode='40001'; end if;
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'attendance.save');
 return rev;
end $function$
;
CREATE OR REPLACE FUNCTION n62_private.n69_transfer_student(s uuid, student uuid, destination uuid, expected integer, note text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare source uuid; old_rev integer; clean text:=pg_catalog.btrim(note);
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 if expected is null or expected<1 or clean is null or pg_catalog.length(clean) not between 1 and 240 then raise exception 'invalid input' using errcode='22023';end if;
 if not exists(select 1 from public.n62_sections sec where sec.school_id=s and sec.id=destination) then raise exception 'not authorized' using errcode='42501';end if;
 select st.section_id,st.revision into source,old_rev from public.n62_students st where st.school_id=s and st.id=student and st.enrollment_status='active' for update;
 if not found then raise exception 'not authorized' using errcode='42501';end if;
 if old_rev<>expected then raise exception 'revision conflict' using errcode='40001';end if;
 if source=destination then raise exception 'same section' using errcode='22023';end if;
 update public.n62_grades set historical=true,revision=revision+1 where school_id=s and student_id=student and not historical;
 update public.n62_students set section_id=destination,revision=revision+1 where school_id=s and id=student;
 insert into public.n62_transfers(school_id,student_id,revision,from_section,to_section,actor,reason) values(s,student,old_rev+1,source,destination,auth.uid(),clean);
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'student.transfer');
 return old_rev+1;
end $function$
;

