-- Run only on nippur-staging.
begin;
grant usage on schema n80_test to authenticated;
grant execute on function n80_test.register_student_secure(text,uuid,uuid) to authenticated;
grant execute on function n80_test.issue_warning_secure(uuid,uuid,integer,text) to authenticated;
grant execute on function public.n80_staging_register_student(text,uuid,uuid) to authenticated;
grant execute on function public.n80_staging_issue_warning(uuid,uuid,integer,text) to authenticated;
do $$
begin
 if has_function_privilege('anon','public.n80_staging_register_student(text,uuid,uuid)','execute') or has_function_privilege('anon','public.n80_staging_issue_warning(uuid,uuid,integer,text)','execute') or has_function_privilege('anon','n80_test.register_student_secure(text,uuid,uuid)','execute') or has_function_privilege('anon','n80_test.issue_warning_secure(uuid,uuid,integer,text)','execute') then raise exception 'ANON_ACCESS'; end if;
 if has_table_privilege('authenticated','n80_test.n76_students','INSERT') or has_table_privilege('authenticated','n80_test.student_warnings','INSERT') or has_table_privilege('authenticated','n80_test.student_warnings','UPDATE') or has_table_privilege('authenticated','n80_test.student_warnings','DELETE') then raise exception 'DIRECT_WRITE'; end if;
end $$;
notify pgrst,'reload schema';
commit;
select 'staging student and warning RPC permissions enabled' as result;
