-- Nippur isolated staging only. Additive; no changes to existing attendance/grades.
alter table public.n62_students add column revision integer not null default 1 check (revision > 0);

create function n62_private.n68_add_section(s uuid, label text)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid := pg_catalog.gen_random_uuid(); clean text := pg_catalog.btrim(label);
begin
 if n62_private.role_at(s) is distinct from 'manager' or auth.uid() is null then raise exception 'not authorized' using errcode='42501'; end if;
 if clean is null or pg_catalog.length(clean) not between 1 and 80 then raise exception 'invalid label' using errcode='22023'; end if;
 -- Serialize section creation in this school.
 perform 1 from public.n62_schools where id=s for update;
 if exists(select 1 from public.n62_sections sec where sec.school_id=s and pg_catalog.btrim(sec.label)=clean) then raise exception 'duplicate section' using errcode='23505'; end if;
 insert into public.n62_sections(school_id,id,label) values(s,new_id,clean);
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'section.create');
 return new_id;
end $$;
create function public.n68_add_section(s uuid,label text) returns uuid language sql security invoker set search_path='' as $$ select n62_private.n68_add_section(s,label) $$;

create function n62_private.n68_add_student(s uuid, student uuid, section uuid, student_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare clean text := pg_catalog.btrim(student_name); new_id uuid;
begin
 if n62_private.role_at(s) is distinct from 'manager' or auth.uid() is null then raise exception 'not authorized' using errcode='42501'; end if;
 if student is null or clean is null or pg_catalog.length(clean) not between 1 and 160 then raise exception 'invalid input' using errcode='22023'; end if;
 if not exists(select 1 from public.n62_sections sec where sec.school_id=s and sec.id=section) then raise exception 'not authorized' using errcode='42501'; end if;
 insert into public.n62_students(school_id,id,section_id,display_name) values(s,student,section,clean) on conflict do nothing returning id into new_id;
 if new_id is null then raise exception 'revision conflict' using errcode='40001'; end if;
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'student.create');
 return new_id;
end $$;
create function public.n68_add_student(s uuid,student uuid,section uuid,student_name text) returns uuid language sql security invoker set search_path='' as $$ select n62_private.n68_add_student(s,student,section,student_name) $$;

create function n62_private.n68_rename_student(s uuid,student uuid,student_name text,expected integer)
returns integer language plpgsql security definer set search_path='' as $$
declare clean text := pg_catalog.btrim(student_name); rev integer;
begin
 if n62_private.role_at(s) is distinct from 'manager' or auth.uid() is null then raise exception 'not authorized' using errcode='42501'; end if;
 if clean is null or pg_catalog.length(clean) not between 1 and 160 or expected is null or expected<1 then raise exception 'invalid input' using errcode='22023'; end if;
 update public.n62_students set display_name=clean, revision=revision+1 where school_id=s and id=student and revision=expected returning revision into rev;
 if rev is null then raise exception 'revision conflict' using errcode='40001'; end if;
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'student.rename');
 return rev;
end $$;
create function public.n68_rename_student(s uuid,student uuid,student_name text,expected integer) returns integer language sql security invoker set search_path='' as $$ select n62_private.n68_rename_student(s,student,student_name,expected) $$;

revoke all on function public.n68_add_section(uuid,text),public.n68_add_student(uuid,uuid,uuid,text),public.n68_rename_student(uuid,uuid,text,integer) from public,anon,authenticated;
revoke all on function n62_private.n68_add_section(uuid,text),n62_private.n68_add_student(uuid,uuid,uuid,text),n62_private.n68_rename_student(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.n68_add_section(uuid,text),public.n68_add_student(uuid,uuid,uuid,text),public.n68_rename_student(uuid,uuid,text,integer) to authenticated;
grant execute on function n62_private.n68_add_section(uuid,text),n62_private.n68_add_student(uuid,uuid,uuid,text),n62_private.n68_rename_student(uuid,uuid,text,integer) to authenticated;
