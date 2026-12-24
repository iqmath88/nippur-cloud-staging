// Pure, read-only adapter. No database calls or persistence.
export function toEngineInput({year,grades,sections,teachers,subjects,assignments,days,availability,teacherRules,subjectRules,advancedRules,stageDayPeriods,fixedLessons,timetable}) {
 const check=(v,m)=>{if(!v)throw Error(m)};
 const uid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 check(uid.test(year),'Invalid year');
 const index=(rows)=>{check(Array.isArray(rows),'Missing dataset');const m=new Map();for(const x of rows){check(uid.test(x.id)&&!m.has(x.id),'Invalid or duplicate ID');m.set(x.id,x)}return m};
 const g=index(grades),s=index(sections),t=index(teachers),u=index(subjects),a=index(assignments);
 for(const v of [availability,advancedRules,fixedLessons,timetable])check(Array.isArray(v),'Missing constraints or schedule');
 for(const v of [teacherRules,subjectRules,stageDayPeriods])check(v&&typeof v==='object'&&!Array.isArray(v),'Missing rules');
 check(Array.isArray(days)&&days.length===7&&new Set(days.map(d=>d.day_of_week)).size===7,'Incomplete days');
 const names=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
 const dayId=n=>{check(Number.isInteger(n)&&n>=1&&n<=7,'Invalid day');return 'd'+(n-1)};
 const ds=days.map(d=>{check(d.academic_year_id===year&&Number.isInteger(d.periods_count)&&d.periods_count>=0&&d.periods_count<=7&&typeof d.is_working_day==='boolean'&&(!d.is_working_day||d.periods_count>0),'Invalid day settings');return {id:dayId(d.day_of_week),name:names[d.day_of_week-1],order:d.day_of_week,periods:d.periods_count,active:d.is_working_day}});
 const rules=JSON.parse(JSON.stringify(teacherRules));
 for(const x of availability){check(t.has(x.teacher_id)&&['blocked','preferred'].includes(x.preference)&&Number.isInteger(x.period_number)&&x.period_number>=1&&x.period_number<=7,'Invalid availability');const d=dayId(x.day_of_week);if(x.preference==='preferred'){advancedRules= [...advancedRules,{target:'teacher',teacherId:x.teacher_id,dayId:d,mode:'allow',from:x.period_number,to:x.period_number,strict:'soft'}];}if(x.preference==='blocked'){const q=rules[x.teacher_id]??={};q.unavailable??={};q.unavailable[d]=[...new Set([...(q.unavailable[d]||[]),x.period_number])];}}
 const ss=[...s.values()].map(x=>{check(x.academic_year_id===year&&x.is_active===true&&g.has(x.grade_id),'Invalid section scope');return {id:x.id,stageId:x.grade_id,name:x.name}});
 const aa=[...a.values()].map(x=>{check(x.academic_year_id===year&&x.status==='active'&&s.has(x.section_id)&&t.has(x.teacher_id)&&u.has(x.subject_id)&&Number.isInteger(x.weekly_periods)&&x.weekly_periods>0,'Invalid assignment');return {id:x.id,sectionId:x.section_id,teacherId:x.teacher_id,subjectId:x.subject_id,weeklyPeriods:x.weekly_periods}});
 return {days:ds,stages:[...g.values()].map(x=>({id:x.id,name:x.name,order:x.level})),sections:ss,teachers:[...t.values()].map(x=>({id:x.id,name:x.full_name})),subjects:[...u.values()].map(x=>({id:x.id,name:x.name})),assignments:aa,teacherRules:rules,subjectRules,advancedRules,stageDayPeriods,fixedLessons,timetable,stageLoads:{}};
}
