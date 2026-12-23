begin;
create or replace function public.n80_staging_register_student(p_name text,p_section uuid,p_year uuid)
returns uuid language sql security invoker set search_path='' as $$
 select n80_test.register_student_secure(p_name,p_section,p_year);
$$;
create or replace function public.n80_staging_issue_warning(p_student uuid,p_year uuid,p_level integer,p_book text)
returns uuid language sql security invoker set search_path='' as $$
 select n80_test.issue_warning_secure(p_student,p_year,p_level,p_book);
$$;
revoke all on function public.n80_staging_register_student(text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.n80_staging_issue_warning(uuid,uuid,integer,text) from public,anon,authenticated;
commit;
