// Read-only draft output validation; never persists or activates a timetable.
export function indexDraft(db,entries){
 if(!Array.isArray(entries))throw Error('Missing entries');
 const assignments=new Map(db.assignments.map(a=>[a.id,a])),sections=new Map(db.sections.map(s=>[s.id,s])),days=new Map(db.days.map(d=>[d.id,d]));
 const bySection=new Map(),byTeacher=new Map(),counts=new Map();
 for(const e of entries){
  const a=assignments.get(e.assignmentId),d=days.get(e.dayId),s=sections.get(e.sectionId);
  if(!a||!d?.active||!s||a.sectionId!==e.sectionId||a.teacherId!==e.teacherId||a.subjectId!==e.subjectId||!Number.isInteger(e.period)||e.period<1||e.period>Math.min(d.periods,db.stageDayPeriods?.[s.stageId]?.[d.id]??d.periods))throw Error('Invalid draft lesson');
  if((db.teacherRules?.[e.teacherId]?.unavailable?.[e.dayId]||[]).includes(e.period))throw Error('Blocked teacher');
  const sk=[e.sectionId,e.dayId,e.period].join('|'),tk=[e.teacherId,e.dayId,e.period].join('|');
  if(bySection.has(sk)||byTeacher.has(tk))throw Error('Conflicting lesson');
  const row=Object.freeze({...e,day_of_week:d.order,period_number:e.period});
  bySection.set(sk,row);byTeacher.set(tk,row);counts.set(a.id,(counts.get(a.id)||0)+1);
 }
 for(const a of assignments.values())if(counts.get(a.id)!==a.weeklyPeriods)throw Error('Incomplete assignment');
 return Object.freeze({lessonForSection:(sectionId,dayOfWeek,period)=>bySection.get([sectionId,'d'+(dayOfWeek-1),period].join('|'))||null,lessonForTeacher:(teacherId,dayOfWeek,period)=>byTeacher.get([teacherId,'d'+(dayOfWeek-1),period].join('|'))||null});
}
// Draft lookup is for preview only. Attendance must use the authoritative active timetable and existing server snapshot triggers.
