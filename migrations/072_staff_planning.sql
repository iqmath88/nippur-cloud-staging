-- Isolated staging only. Existing membership and assignment permissions remain authoritative.
create table public.n62_staff_profiles (
 school_id uuid not null, user_id uuid not null,
 display_name text not null check (length(btrim(display_name)) between 1 and 160),
 specialization text not null check (length(btrim(specialization)) between 1 and 80),
 revision integer not null default 1 check(revision>0),
 primary key(school_id,user_id), foreign key(school_id,user_id) references public.n62_members(school_id,user_id)
);
create table public.n62_subjects (
 school_id uuid not null references public.n62_schools(id),
 label text not null check(length(btrim(label)) between 1 and 80 and label=btrim(label)),
 primary key(school_id,label)
);
create table public.n62_workloads (
 school_id uuid not null,user_id uuid not null,section_id uuid not null,subject text not null,
 weekly_periods integer not null check(weekly_periods between 1 and 35),
 revision integer not null default 1 check(revision>0),
 primary key(school_id,user_id,section_id,subject),
 foreign key(school_id,user_id,section_id,subject) references public.n62_assignments(school_id,user_id,section_id,subject) on delete cascade
);
alter table public.n62_staff_profiles enable row level security;
alter table public.n62_subjects enable row level security;
alter table public.n62_workloads enable row level security;
revoke all on public.n62_staff_profiles,public.n62_subjects,public.n62_workloads from public,anon,authenticated;
grant select,insert on public.n62_staff_profiles,public.n62_workloads to authenticated;
grant update(display_name,specialization,revision) on public.n62_staff_profiles to authenticated;
grant update(weekly_periods,revision) on public.n62_workloads to authenticated;
grant select,insert on public.n62_subjects to authenticated;
create policy staff_read on public.n62_staff_profiles for select to authenticated using(n62_private.role_at(school_id)='manager' or (user_id=auth.uid() and n62_private.role_at(school_id)='teacher'));
create policy staff_insert on public.n62_staff_profiles for insert to authenticated with check(n62_private.role_at(school_id)='manager' and exists(select 1 from public.n62_members m where m.school_id=n62_staff_profiles.school_id and m.user_id=n62_staff_profiles.user_id and m.role='teacher' and m.active));
create policy staff_update on public.n62_staff_profiles for update to authenticated using(n62_private.role_at(school_id)='manager') with check(n62_private.role_at(school_id)='manager' and exists(select 1 from public.n62_members m where m.school_id=n62_staff_profiles.school_id and m.user_id=n62_staff_profiles.user_id and m.role='teacher' and m.active));
create policy subject_read on public.n62_subjects for select to authenticated using(n62_private.role_at(school_id)='manager');
create policy subject_insert on public.n62_subjects for insert to authenticated with check(n62_private.role_at(school_id)='manager');
create policy workload_read on public.n62_workloads for select to authenticated using(n62_private.role_at(school_id)='manager' or (user_id=auth.uid() and n62_private.role_at(school_id)='teacher'));
create policy workload_insert on public.n62_workloads for insert to authenticated with check(n62_private.role_at(school_id)='manager' and exists(select 1 from public.n62_members m where m.school_id=n62_workloads.school_id and m.user_id=n62_workloads.user_id and m.role='teacher' and m.active));
create policy workload_update on public.n62_workloads for update to authenticated using(n62_private.role_at(school_id)='manager') with check(n62_private.role_at(school_id)='manager' and exists(select 1 from public.n62_members m where m.school_id=n62_workloads.school_id and m.user_id=n62_workloads.user_id and m.role='teacher' and m.active));
insert into public.n62_subjects(school_id,label) select distinct school_id,btrim(subject) from public.n62_assignments where length(btrim(subject)) between 1 and 80 on conflict do nothing;
create function public.n72_save_profile(s uuid,target uuid,teacher_name text,spec text,expected integer) returns integer language plpgsql security invoker set search_path='' as $$
declare rev integer;
begin
 if n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501'; end if;
 if expected=0 then insert into public.n62_staff_profiles values(s,target,btrim(teacher_name),btrim(spec),1) on conflict do nothing returning revision into rev;
 else update public.n62_staff_profiles set display_name=btrim(teacher_name),specialization=btrim(spec),revision=revision+1 where school_id=s and user_id=target and revision=expected returning revision into rev; end if;
 if rev is null then raise exception 'stale' using errcode='40001'; end if;
 return rev;
end $$;
create function public.n72_add_subject(s uuid,label text) returns text language plpgsql security invoker set search_path='' as $$
begin
 if n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501'; end if;
 insert into public.n62_subjects values(s,btrim(label)); return btrim(label);
end $$;
create function public.n72_save_workload(s uuid,target uuid,section uuid,subj text,periods integer,expected integer) returns integer language plpgsql security invoker set search_path='' as $$
declare rev integer;
begin
 if n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501'; end if;
 if periods is null or periods not between 1 and 35 or expected is null or expected<0 or not (exists(select 1 from public.n62_subjects x where x.school_id=s and x.label=subj) or exists(select 1 from public.n62_assignments a where a.school_id=s and a.user_id=target and a.section_id=section and a.subject=subj)) then raise exception 'invalid workload' using errcode='22023'; end if;
 perform public.n62_set_assignment(s,target,section,subj,true);
 if expected=0 then insert into public.n62_workloads values(s,target,section,subj,periods,1) on conflict do nothing returning revision into rev;
 else update public.n62_workloads set weekly_periods=periods,revision=revision+1 where school_id=s and user_id=target and section_id=section and subject=subj and revision=expected returning revision into rev; end if;
 if rev is null then raise exception 'stale' using errcode='40001'; end if;
 return rev;
end $$;
revoke all on function public.n72_save_profile(uuid,uuid,text,text,integer),public.n72_add_subject(uuid,text),public.n72_save_workload(uuid,uuid,uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.n72_save_profile(uuid,uuid,text,text,integer),public.n72_add_subject(uuid,text),public.n72_save_workload(uuid,uuid,uuid,text,integer,integer) to authenticated;
