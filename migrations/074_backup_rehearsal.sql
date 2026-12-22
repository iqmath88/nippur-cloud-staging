-- STAGING ONLY. Accept counts, never source rows or names.
create table n62_private.rehearsal_receipts(
 school_id uuid primary key references public.n62_schools(id),
 counts jsonb not null, imported_at timestamptz not null default now()
);
create table n62_private.rehearsal_lesson_attendance(
 school_id uuid not null, student_id uuid not null, day date not null, period int not null check(period between 1 and 8),
 primary key(school_id,student_id,day,period),
 foreign key(school_id,student_id) references public.n62_students(school_id,id)
);
alter table n62_private.rehearsal_receipts enable row level security;
alter table n62_private.rehearsal_lesson_attendance enable row level security;
revoke all on n62_private.rehearsal_receipts,n62_private.rehearsal_lesson_attendance from public,anon,authenticated;
create function n62_private.n74_rehearse(s uuid,sections int,students int,subjects int,daily int,lessons int) returns jsonb
language plpgsql security definer set search_path='' as $$
declare counts jsonb; prior jsonb;
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 if sections is null or students is null or subjects is null or daily is null or lessons is null or sections not between 0 and 100 or students not between 0 and 2000 or subjects not between 0 and 100 or daily not between 0 and 20000 or lessons not between 0 and 20000 or (students>0 and sections=0) or (daily+lessons>0 and students=0) or (daily>students*366) or (lessons>students*366*8) or sections+students+subjects+daily+lessons=0 then raise exception 'invalid counts' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(s::text,74));
 lock table public.n62_members in share mode;
 if n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 counts:=jsonb_build_object('sections',sections,'students',students,'subjects',subjects,'daily',daily,'lessons',lessons);
 select r.counts into prior from n62_private.rehearsal_receipts r where r.school_id=s;
 if prior=counts then return jsonb_build_object('already_imported',true,'counts',prior);end if;
 if prior is not null then raise exception 'rehearsal already exists' using errcode='23505';end if;
 -- All rows created by this function are independently generated; no source identifiers or personal data.
 insert into public.n62_sections(school_id,id,label)
 select s,md5(s::text||':n74:section:'||i)::uuid,'شعبة نقل وهمية '||i from generate_series(1,sections) i;
 insert into public.n62_students(school_id,id,section_id,display_name,revision,enrollment_status)
 select s,md5(s::text||':n74:student:'||i)::uuid,md5(s::text||':n74:section:'||((i-1)%greatest(sections,1)+1))::uuid,'طالب نقل وهمي '||i,1,'active' from generate_series(1,students) i;
 insert into public.n62_subjects(school_id,label)
 select s,'مادة نقل وهمية '||i from generate_series(1,subjects) i;
 insert into public.n62_attendance(school_id,student_id,day,status,revision)
 select s,md5(s::text||':n74:student:'||((i-1)%greatest(students,1)+1))::uuid,date '2026-09-01'+((i-1)/greatest(students,1)),'absent',1 from generate_series(1,daily) i;
 insert into n62_private.rehearsal_lesson_attendance(school_id,student_id,day,period)
 select s,md5(s::text||':n74:student:'||((i-1)%greatest(students,1)+1))::uuid,date '2026-09-01'+((i-1)/greatest(students,1)/8),((i-1)/greatest(students,1))%8+1 from generate_series(1,lessons) i;
 insert into n62_private.rehearsal_receipts(school_id,counts) values(s,counts);
 insert into public.n62_audit(school_id,actor,action) values(s,auth.uid(),'synthetic migration rehearsal');
 return jsonb_build_object('already_imported',false,'counts',counts);
end $$;
create function public.n74_rehearse_backup(s uuid,sections int,students int,subjects int,daily int,lessons int) returns jsonb
language sql security invoker set search_path='' as $$select n62_private.n74_rehearse(s,sections,students,subjects,daily,lessons)$$;
revoke all on function n62_private.n74_rehearse(uuid,int,int,int,int,int),public.n74_rehearse_backup(uuid,int,int,int,int,int) from public,anon,authenticated;
grant execute on function n62_private.n74_rehearse(uuid,int,int,int,int,int),public.n74_rehearse_backup(uuid,int,int,int,int,int) to authenticated;
