-- Isolated staging only. Preserve student identity, attendance and marks.
alter table public.n62_grades add column historical boolean not null default false;
create table public.n62_transfers (
 school_id uuid not null, student_id uuid not null, revision integer not null check (revision > 1),
 from_section uuid not null, to_section uuid not null, moved_at timestamptz not null default clock_timestamp(),
 actor uuid not null, reason text not null check(length(reason) between 1 and 240),
 primary key(school_id,student_id,revision),
 foreign key(school_id,student_id) references public.n62_students(school_id,id),
 foreign key(school_id,from_section) references public.n62_sections(school_id,id),
 foreign key(school_id,to_section) references public.n62_sections(school_id,id),
 check(from_section<>to_section)
);
alter table public.n62_transfers enable row level security;
revoke all on public.n62_transfers from public,anon,authenticated;
grant select on public.n62_transfers to authenticated;
create policy read_transfer on public.n62_transfers for select to authenticated using(n62_private.role_at(school_id)='manager');

-- Historical grades remain accessible only to the manager; new subjects remain available
-- to assigned teachers. A second grade for the same subject requires a later assessment model.
create or replace function n62_private.can_grade(s uuid, student uuid, subj text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.n62_students st where st.school_id=s and st.id=student and
 (n62_private.role_at(s)='manager' or
  (n62_private.assigned(s,st.section_id,subj) and not exists(
   select 1 from public.n62_grades g where g.school_id=s and g.student_id=student and g.subject=subj and g.historical))))
$$;
-- Lock student before checking assignment; serialize grade writes against transfer.
create or replace function n62_private.n62_save_grade(s uuid, student uuid, subj text, value numeric, expected integer)
returns integer language plpgsql security definer set search_path='' as $$
declare rev integer;
begin
 if auth.uid() is null or n62_private.can_grade(s,student,subj) is not true then raise exception 'not authorized' using errcode='42501';end if;
 perform 1 from public.n62_students st where st.school_id=s and st.id=student for update;
 if not found or n62_private.can_grade(s,student,subj) is not true then raise exception 'not authorized' using errcode='42501';end if;
 if subj is null or value is null or expected is null or expected<0 then raise exception 'invalid input' using errcode='22023';end if;
 if expected=0 then insert into public.n62_grades(school_id,student_id,subject,score,revision) values(s,student,subj,value,1) on conflict do nothing returning revision into rev;
 else update public.n62_grades set score=value,revision=revision+1 where school_id=s and student_id=student and subject=subj and revision=expected returning revision into rev;end if;
 if rev is null then raise exception 'revision conflict' using errcode='40001';end if;
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'grade.save');
 return rev;
end $$;
create function n62_private.n69_transfer_student(s uuid, student uuid, destination uuid, expected integer, note text)
returns integer language plpgsql security definer set search_path='' as $$
declare source uuid; old_rev integer; clean text:=pg_catalog.btrim(note);
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 if expected is null or expected<1 or clean is null or pg_catalog.length(clean) not between 1 and 240 then raise exception 'invalid input' using errcode='22023';end if;
 if not exists(select 1 from public.n62_sections sec where sec.school_id=s and sec.id=destination) then raise exception 'not authorized' using errcode='42501';end if;
 select st.section_id,st.revision into source,old_rev from public.n62_students st where st.school_id=s and st.id=student for update;
 if not found then raise exception 'not authorized' using errcode='42501';end if;
 if old_rev<>expected then raise exception 'revision conflict' using errcode='40001';end if;
 if source=destination then raise exception 'same section' using errcode='22023';end if;
 update public.n62_grades set historical=true,revision=revision+1 where school_id=s and student_id=student and not historical;
 update public.n62_students set section_id=destination,revision=revision+1 where school_id=s and id=student;
 insert into public.n62_transfers(school_id,student_id,revision,from_section,to_section,actor,reason) values(s,student,old_rev+1,source,destination,auth.uid(),clean);
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'student.transfer');
 return old_rev+1;
end $$;
create function public.n69_transfer_student(s uuid,student uuid,destination uuid,expected integer,note text)
returns integer language sql security invoker set search_path='' as $$ select n62_private.n69_transfer_student(s,student,destination,expected,note) $$;
revoke all on function public.n69_transfer_student(uuid,uuid,uuid,integer,text),n62_private.n69_transfer_student(uuid,uuid,uuid,integer,text) from public,anon,authenticated;
grant execute on function public.n69_transfer_student(uuid,uuid,uuid,integer,text),n62_private.n69_transfer_student(uuid,uuid,uuid,integer,text) to authenticated;
