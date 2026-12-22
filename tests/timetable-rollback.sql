begin;
do $$
declare a uuid;b uuid;ma uuid;da uuid;ta uuid;mb uuid;sec uuid;subj text;st jsonb;cells jsonb;cfg jsonb:='{"days":[7,7,6,0,5,0,0],"rules":{}}';h text;rev int;who uuid;
begin
 select id into strict a from public.n62_schools where name='مدرسة اختبار أ';
 select id into strict b from public.n62_schools where name='مدرسة اختبار ب';
 select user_id into ma from public.n62_members where school_id=a and role='manager' and active limit 1;
 select user_id into da from public.n62_members where school_id=a and role='deputy' and active limit 1;
 select user_id,section_id,subject into strict ta,sec,subj from public.n62_assignments where school_id=a;
 select user_id into mb from public.n62_members where school_id=b and role='manager' and active limit 1;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',ma::text,true);
 perform public.n72_save_workload(a,ta,sec,subj,1,0);
 st:=public.n73_read_timetable(a);h:=st->>'source_hash';rev:=(st->>'revision')::int;
 cells:=jsonb_build_array(jsonb_build_object('teacher_id',ta,'section_id',sec,'subject',subj,'day',0,'period',1));
 if public.n73_publish_timetable(a,rev,h,cfg,cells)<>rev+1 then raise exception 'publish failed';end if;
 begin perform public.n73_publish_timetable(a,rev,h,cfg,cells);raise exception 'stale accepted';exception when serialization_failure then null;end;
 begin perform public.n73_publish_timetable(a,rev+1,h,cfg,jsonb_set(cells,'{0,period}','9'));raise exception 'invalid period accepted';exception when invalid_parameter_value then null;end;
 foreach who in array array[ta,da] loop
  perform set_config('request.jwt.claim.sub',who::text,true);
  st:=public.n73_read_timetable(a);
  if jsonb_array_length(st->'entries')<>1 or jsonb_array_length(st->'source')<>0 then raise exception 'role scope';end if;
  begin perform public.n73_publish_timetable(a,rev+1,h,cfg,cells);raise exception 'unauthorized publication';exception when insufficient_privilege then null;end;
 end loop;
 perform set_config('request.jwt.claim.sub',mb::text,true);
 begin perform public.n73_read_timetable(a);raise exception 'cross school read';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',ma::text,true);
 perform public.n72_save_workload(a,ta,sec,subj,2,1);
 if (public.n73_read_timetable(a)->>'outdated')::boolean is not true then raise exception 'staleness not detected';end if;
 begin perform public.n73_publish_timetable(a,rev+1,h,cfg,cells);raise exception 'stale source accepted';exception when serialization_failure then null;end;
 execute 'reset role';
end $$;
rollback;
select 'PASS publication, revision, validation, teacher/deputy read, cross-school denial, source staleness' as result;
