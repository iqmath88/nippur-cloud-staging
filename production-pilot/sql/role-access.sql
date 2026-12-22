-- Additive production candidate; no legacy table or policy changes.
-- Run as database owner, in a transaction. No accounts are enabled by default.
create table public.n76_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('manager','deputy')),
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.n76_members enable row level security;
revoke all on public.n76_members from public,anon,authenticated;
grant select (user_id,role,enabled) on public.n76_members to authenticated;
create policy n76_member_self on public.n76_members for select to authenticated
using (user_id=(select auth.uid()));
create view public.n76_access with (security_invoker=true,security_barrier=true) as
select m.user_id as id,m.role,m.enabled as is_active
from public.n76_members m join public.profiles p on p.id=m.user_id
where m.user_id=(select auth.uid()) and m.enabled and p.is_active and p.role='admin';
create view public.n76_academic_years with (security_invoker=true,security_barrier=true) as
select y.id,y.name,y.start_date,y.end_date,y.is_active from public.academic_years y
where exists(select 1 from public.n76_access a);
create view public.n76_grades with (security_invoker=true,security_barrier=true) as
select g.id,g.name,g.level from public.grades g where exists(select 1 from public.n76_access a);
create view public.n76_sections with (security_invoker=true,security_barrier=true) as
select s.id,s.grade_id,s.name,s.is_active,s.academic_year_id from public.sections s
where exists(select 1 from public.n76_access a);
create view public.n76_students with (security_invoker=true,security_barrier=true) as
select s.id,s.student_code,s.full_name,s.section_id,s.status from public.students s
where exists(select 1 from public.n76_access a);
create view public.n76_nippur_attendance with (security_invoker=true,security_barrier=true) as
select n.id,n.student_id,n.attendance_date,n.period,n.status,n.period_estimated from public.nippur_attendance n
where exists(select 1 from public.n76_access a);
create view public.n76_staff with (security_invoker=true,security_barrier=true) as
select t.id,t.full_name,t.specialization from public.teachers t
where exists(select 1 from public.n76_access a where a.role='manager');
revoke all on public.n76_access,public.n76_academic_years,public.n76_grades,public.n76_sections,public.n76_students,public.n76_nippur_attendance,public.n76_staff from public,anon,authenticated;
grant select on public.n76_access,public.n76_academic_years,public.n76_grades,public.n76_sections,public.n76_students,public.n76_nippur_attendance,public.n76_staff to authenticated;
-- No client writes or account-management RPC; assign named admins only as database owner after approval.
