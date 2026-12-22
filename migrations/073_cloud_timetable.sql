-- Staging only: atomic versioned publication; old timetable is unchanged until validation passes.
create table n62_private.timetable_state(
 school_id uuid primary key references public.n62_schools(id), revision integer not null check(revision>0),
 source_hash text not null, settings jsonb not null, entries jsonb not null
);
alter table n62_private.timetable_state enable row level security;
revoke all on n62_private.timetable_state from public,anon,authenticated;
create function n62_private.n73_source(s uuid) returns table(teacher_id uuid,section_id uuid,subject text,weekly_periods integer,revision integer,teacher_name text,section_name text)
language sql stable set search_path='' as $$
 select a.user_id,a.section_id,a.subject,w.weekly_periods,w.revision,coalesce(p.display_name,'مدرس — '||left(a.user_id::text,8)),se.label
 from public.n62_assignments a join public.n62_members m on m.school_id=a.school_id and m.user_id=a.user_id and m.active and m.role='teacher'
 join public.n62_sections se on se.school_id=a.school_id and se.id=a.section_id
 left join public.n62_workloads w on (w.school_id,w.user_id,w.section_id,w.subject)=(a.school_id,a.user_id,a.section_id,a.subject)
 left join public.n62_staff_profiles p on p.school_id=a.school_id and p.user_id=a.user_id
 where a.school_id=s
$$;
create function n62_private.n73_hash(s uuid) returns text language sql stable set search_path='' as $$
 select md5(coalesce(jsonb_agg(to_jsonb(x) order by teacher_id,section_id,subject),'[]'::jsonb)::text) from n62_private.n73_source(s) x
$$;
create function n62_private.n73_read(s uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r text; v n62_private.timetable_state%rowtype; h text; rows jsonb; src jsonb;
begin
 r:=n62_private.role_at(s);
 if auth.uid() is null or r is null or r not in ('manager','deputy','teacher') then raise exception 'not authorized' using errcode='42501'; end if;
 select * into v from n62_private.timetable_state where school_id=s;
 h:=n62_private.n73_hash(s);
 select coalesce(jsonb_agg(e order by (e->>'day')::int,(e->>'period')::int,e->>'section_id'),'[]') into rows
 from jsonb_array_elements(coalesce(v.entries,'[]')) e where r<>'teacher' or (e->>'teacher_id'=auth.uid()::text and exists(select 1 from n62_private.n73_source(s) a where a.teacher_id=auth.uid() and a.section_id::text=e->>'section_id' and a.subject=e->>'subject'));
 if r='manager' then select coalesce(jsonb_agg(to_jsonb(x) order by teacher_id,section_id,subject),'[]') into src from n62_private.n73_source(s) x; else src:='[]';end if;
 return jsonb_build_object('revision',coalesce(v.revision,0),'source_hash',case when r='manager' then h else null end,'source',src,'outdated',coalesce(v.source_hash<>h,false),'entries',rows,'settings',case when r='manager' then v.settings else jsonb_build_object('days',v.settings->'days') end);
end $$;
create function n62_private.n73_publish(s uuid,expected integer,source_hash text,settings jsonb,entries jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare rev integer; h text; e record; d integer; n integer; k text; rule jsonb; days jsonb; cleaned jsonb;
begin
 if auth.uid() is null or n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 -- Serialize with concurrent source mutations and competing publications.
 lock table public.n62_members,public.n62_assignments,public.n62_workloads,public.n62_sections,public.n62_staff_profiles in share mode;
 if n62_private.role_at(s) is distinct from 'manager' then raise exception 'not authorized' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(s::text,73));
 select revision into rev from n62_private.timetable_state where school_id=s;
 h:=n62_private.n73_hash(s);
 if expected is distinct from coalesce(rev,0) or source_hash is distinct from h then raise exception 'stale timetable' using errcode='40001';end if;
 if jsonb_typeof(settings) is distinct from 'object' or jsonb_typeof(settings->'days') is distinct from 'array' or jsonb_typeof(settings->'rules') is distinct from 'object' or jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries)>2000 then raise exception 'invalid shape' using errcode='22023';end if;
 days:=settings->'days';
 if jsonb_array_length(days)<>7 or exists(select 1 from jsonb_array_elements(days) x where jsonb_typeof(x)<>'number' or x::text!~'^[0-8]$') then raise exception 'invalid days' using errcode='22023';end if;
 for k,rule in select key,value from jsonb_each(settings->'rules') loop
  if not exists(select 1 from n62_private.n73_source(s) x where x.teacher_id::text=k) or jsonb_typeof(rule->'blocked') is distinct from 'array' or coalesce(rule->>'max','')!~'^[1-8]$' or exists(select 1 from jsonb_array_elements(rule->'blocked') b where b::text!~'^[0-6]$') then raise exception 'invalid teacher rule' using errcode='22023';end if;
 end loop;
 if exists(select 1 from n62_private.n73_source(s) x where x.weekly_periods is null) or exists(select 1 from n62_private.n73_source(s) x group by section_id,subject having count(*)>1) then raise exception 'incomplete or duplicate workloads' using errcode='22023';end if;
 select coalesce(sum(weekly_periods),0) into n from n62_private.n73_source(s);
 if n=0 or n<>jsonb_array_length(entries) then raise exception 'incomplete timetable' using errcode='22023';end if;
 for e in select * from jsonb_to_recordset(entries) as x(teacher_id uuid,section_id uuid,subject text,day integer,period integer) loop
  if e.day is null or e.day not between 0 and 6 or e.period is null or e.period not between 1 and (days->>e.day)::int or not exists(select 1 from n62_private.n73_source(s) a where a.teacher_id=e.teacher_id and a.section_id=e.section_id and a.subject=e.subject) then raise exception 'invalid cell' using errcode='22023';end if;
  rule:=settings->'rules'->(e.teacher_id::text);
  if coalesce(rule->'blocked','[]') @> jsonb_build_array(e.day) then raise exception 'teacher unavailable' using errcode='22023';end if;
 end loop;
 if exists(select 1 from jsonb_to_recordset(entries) x(teacher_id uuid,section_id uuid,day int,period int) group by teacher_id,day,period having count(*)>1)
 or exists(select 1 from jsonb_to_recordset(entries) x(section_id uuid,day int,period int) group by section_id,day,period having count(*)>1)
 or exists(select 1 from jsonb_to_recordset(entries) x(section_id uuid,day int,period int) group by section_id,day having min(period)<>1 or max(period)<>count(*))
 or exists(select 1 from jsonb_to_recordset(entries) x(teacher_id uuid,day int) group by teacher_id,day having count(*)>coalesce((settings->'rules'->(teacher_id::text)->>'max')::int,8))
 or exists(select 1 from n62_private.n73_source(s) a where a.weekly_periods<>(select count(*) from jsonb_to_recordset(entries) x(teacher_id uuid,section_id uuid,subject text) where (x.teacher_id,x.section_id,x.subject)=(a.teacher_id,a.section_id,a.subject)))
 then raise exception 'conflict or incomplete workload' using errcode='22023';end if;
 -- Enforce repetition only when the number of required sessions exceeds available days.
 if exists(select 1 from n62_private.n73_source(s) a where
 (select count(*)-count(distinct day) from jsonb_to_recordset(entries) x(teacher_id uuid,section_id uuid,subject text,day int) where (x.teacher_id,x.section_id,x.subject)=(a.teacher_id,a.section_id,a.subject))
 > greatest(0,a.weekly_periods-(select count(*) from generate_series(0,6) g where (days->>g)::int>0 and not (coalesce(settings->'rules'->(a.teacher_id::text)->'blocked','[]') @> jsonb_build_array(g)))))
 then raise exception 'unnecessary repetition' using errcode='22023';end if;
 select jsonb_agg(jsonb_build_object('teacher_id',x.teacher_id,'section_id',x.section_id,'subject',x.subject,'day',x.day,'period',x.period,'teacher_name',a.teacher_name,'section_name',a.section_name)) into cleaned
 from jsonb_to_recordset(entries) x(teacher_id uuid,section_id uuid,subject text,day int,period int) join n62_private.n73_source(s) a using(teacher_id,section_id,subject);
 insert into n62_private.timetable_state values(s,coalesce(rev,0)+1,h,settings,cleaned)
 on conflict(school_id) do update set revision=excluded.revision,source_hash=excluded.source_hash,settings=excluded.settings,entries=excluded.entries;
 return coalesce(rev,0)+1;
end $$;
create function public.n73_read_timetable(s uuid) returns jsonb language sql security invoker set search_path='' as $$select n62_private.n73_read(s)$$;
create function public.n73_publish_timetable(s uuid,expected integer,source_hash text,settings jsonb,entries jsonb) returns integer language sql security invoker set search_path='' as $$select n62_private.n73_publish(s,expected,source_hash,settings,entries)$$;
revoke all on function n62_private.n73_source(uuid),n62_private.n73_hash(uuid),n62_private.n73_read(uuid),n62_private.n73_publish(uuid,integer,text,jsonb,jsonb),public.n73_read_timetable(uuid),public.n73_publish_timetable(uuid,integer,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function n62_private.n73_read(uuid),n62_private.n73_publish(uuid,integer,text,jsonb,jsonb),public.n73_read_timetable(uuid),public.n73_publish_timetable(uuid,integer,text,jsonb,jsonb) to authenticated;
