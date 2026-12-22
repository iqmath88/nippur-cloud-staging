-- Append after role-access.sql inside BEGIN; rollback after this block.
do $test$
declare mgr uuid; dep uuid; unmapped uuid; teacher uuid; nstudents bigint; natt bigint; nstaff bigint;
begin
select id into mgr from public.profiles where role='admin' and is_active order by id limit 1;
select id into dep from public.profiles where role='admin' and is_active and id<>mgr order by id limit 1;
select id into unmapped from public.profiles where role='admin' and is_active and id not in(mgr,dep) order by id limit 1;
select id into teacher from public.profiles where role='teacher' and is_active order by id limit 1;
select count(*) into nstudents from public.students; select count(*) into natt from public.nippur_attendance; select count(*) into nstaff from public.teachers;
if mgr is null or dep is null or unmapped is null or teacher is null then raise exception 'missing test identities'; end if;
insert into public.n76_members(user_id,role,enabled) values(mgr,'manager',true),(dep,'deputy',true);
perform set_config('request.jwt.claim.sub',mgr::text,true);
execute 'set local role authenticated';
if (select role from public.n76_access)<>'manager' or (select count(*) from public.n76_students)<>nstudents or (select count(*) from public.n76_nippur_attendance)<>natt or (select count(*) from public.n76_staff)<>nstaff then raise exception 'manager mismatch'; end if;
if has_table_privilege('authenticated','public.n76_members','INSERT') or has_table_privilege('authenticated','public.n76_members','UPDATE') or has_table_privilege('authenticated','public.n76_students','UPDATE') then raise exception 'client write grant'; end if;
execute 'reset role';
perform set_config('request.jwt.claim.sub',dep::text,true);
execute 'set local role authenticated';
if (select role from public.n76_access)<>'deputy' or (select count(*) from public.n76_students)<>nstudents or exists(select 1 from public.n76_staff) or (select count(user_id) from public.n76_members)<>1 then raise exception 'deputy mismatch'; end if;
execute 'reset role';
perform set_config('request.jwt.claim.sub',unmapped::text,true);
execute 'set local role authenticated';
if exists(select 1 from public.n76_access) or exists(select 1 from public.n76_students) or exists(select 1 from public.n76_nippur_attendance) then raise exception 'unmapped admin leaked'; end if;
execute 'reset role';
perform set_config('request.jwt.claim.sub',teacher::text,true);
execute 'set local role authenticated';
if exists(select 1 from public.n76_access) or exists(select 1 from public.n76_students) then raise exception 'teacher leaked'; end if;
execute 'reset role';
if has_table_privilege('anon','public.n76_students','SELECT') or has_table_privilege('anon','public.n76_access','SELECT') then raise exception 'anonymous grant'; end if;
end
$test$;
