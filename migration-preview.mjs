// All original data stays in this browser. Only a generated synthetic fixture may be submitted to staging.
const MAX=50000;
function arr(x,k,required=true){const a=x[k];if(a===undefined&&!required)return [];if(!Array.isArray(a)||a.length>MAX)throw Error('بنية غير صالحة: '+k);return a;}
function key(x){if(typeof x!=='string'||!x.trim()||x.length>200)throw Error('معرف غير صالح');return x;}
function index(a,field='id'){const m=new Map();for(const x of a){if(!x||typeof x!=='object')throw Error('سجل غير صالح');const id=key(x[field]);if(m.has(id))throw Error('معرف مكرر');m.set(id,x);}return m;}
function ref(m,id){if(!m.has(id))throw Error('مرجع غير موجود؛ راجع النسخة الأصلية');return m.get(id);}
function name(x){if(typeof x!=='string'||!x.trim()||x.length>200)throw Error('اسم غير صالح');return x.trim();}
export function parseBackup(text){
 let root;try{root=JSON.parse(text)}catch{throw Error('الملف ليس JSON صالحًا');}
 if(Array.isArray(root)&&root.length===1&&root[0]?.backup)root=root[0].backup;
 if(!root||typeof root!=='object'||Array.isArray(root))throw Error('صيغة نسخة غير معروفة');
 if(root.data?.school&&Array.isArray(root.data?.sections))root=root.data;
 if(root.format==='nippur-masar-export-v1'){
  const sections=index(arr(root,'sections')),students=index(arr(root,'students')),
   attendance=arr(root,'attendance'),teachers=index(arr(root,'teachers')),subjects=index(arr(root,'subjects')),
   assignments=index(arr(root,'assignments')),timetable=arr(root,'timetable'),scores=arr(root,'scores',false),warnings=arr(root,'warnings',false);
  for(const s of sections.values())name(s.label);
  for(const s of students.values()){name(s.display_name);ref(sections,s.section_id);}
  const seen=new Set();
  for(const a of attendance){ref(students,a.student_id);if(!Number.isInteger(a.period)||a.period<0||a.period>12||!/^\d{4}-\d{2}-\d{2}$/.test(a.day)||!['present','absent','excused','late'].includes(a.status))throw Error('سجل دوام غير مدعوم؛ لم يحدث استيراد');const d=new Date(a.day+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==a.day)throw Error('تاريخ غير صالح');const k=JSON.stringify([a.student_id,a.day,a.period]);if(seen.has(k))throw Error('دوام مكرر');seen.add(k);}
  for(const t of teachers.values())name(t.display_name);
  for(const s of subjects.values())name(s.name);
  for(const a of assignments.values()){ref(teachers,a.teacher_id);ref(sections,a.section_id);ref(subjects,a.subject_id);}
  for(const t of timetable)ref(assignments,t.assignment_id);
  for(const a of [...scores,...warnings])ref(students,a.student_id);
  return {kind:'masar',sections:[...sections.values()],students:[...students.values()],attendance,teachers:[...teachers.values()],subjects:[...subjects.values()],assignments:[...assignments.values()],timetable,scores,warnings};
 }
 if(!root.school||!Array.isArray(root.stages))throw Error('هذا الملف ليس نسخة نيبور للجدول أو تصدير Masar المعتمد');
 const stages=index(arr(root,'stages')),sections=index(arr(root,'sections')),teachers=index(arr(root,'teachers')),subjects=index(arr(root,'subjects')),assignments=index(arr(root,'assignments')),timetable=arr(root,'timetable');
 for(const s of sections.values()){name(s.name);name(ref(stages,s.stageId).name);}
 for(const t of teachers.values())name(t.name);
 for(const s of subjects.values())name(s.name);
 for(const a of assignments.values()){ref(teachers,a.teacherId);ref(sections,a.sectionId);ref(subjects,a.subjectId);if(!Number.isInteger(a.weeklyPeriods)||a.weeklyPeriods<1||a.weeklyPeriods>35)throw Error('نصاب غير صالح');}
 for(const t of timetable)if(t.assignmentId)ref(assignments,t.assignmentId);
 return {kind:'local',sections:[...sections.values()],students:[],attendance:[],teachers:[...teachers.values()],subjects:[...subjects.values()],assignments:[...assignments.values()],timetable,scores:[],warnings:[]};
}
export function backupCounts(b){return {sections:b.sections.length,students:b.students.length,daily:b.attendance.filter(a=>a.period===0).length,lessons:b.attendance.filter(a=>a.period>0).length,teachers:b.teachers.length,subjects:b.subjects.length,assignments:b.assignments.length,timetable:b.timetable.length,scores:b.scores.length,warnings:b.warnings.length};}
// No source identifier, label, date, individual record or status is carried into this fixture.
export function syntheticFixture(b){const c=backupCounts(b);if(c.sections>100||c.students>2000||c.subjects>100||c.daily>20000||c.lessons>20000)throw Error('النسخة أكبر من حد الاختبار؛ اكتفِ بالمعاينة');if(c.students&&!c.sections)throw Error('لا توجد شعب');if(c.daily&&!c.students)throw Error('لا يوجد طلبة');return {sections:c.sections,students:c.students,subjects:c.subjects,daily:c.daily,lessons:c.lessons};}
