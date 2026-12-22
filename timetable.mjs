export const DAY_NAMES=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
export const DEFAULT_DAYS=[7,7,6,0,5,0,0];
export function buildEngine(source,settings){
 if(!source?.length)throw Error('أضف تكليفات ونصابًا أسبوعيًا أولًا');
 if(source.some(x=>!Number.isInteger(x.weekly_periods)||x.weekly_periods<1))throw Error('هناك تكليفات بلا نصاب أسبوعي؛ أكملها في التدريسيين');
 if(new Set(source.map(x=>JSON.stringify([x.section_id,x.subject]))).size!==source.length)throw Error('يوجد أكثر من مدرس للمادة نفسها في شعبة؛ راجع التكليفات');
 const days=settings.days.map((p,i)=>({id:String(i),name:DAY_NAMES[i],periods:p,active:p>0,order:i}));
 if(days.some(d=>!Number.isInteger(d.periods)||d.periods<0||d.periods>8)||!days.some(d=>d.active))throw Error('حدد أيام دوام صحيحة');
 const teachers=[...new Map(source.map(x=>[x.teacher_id,{id:x.teacher_id,name:x.teacher_name}])).values()];
 const sections=[...new Map(source.map(x=>[x.section_id,{id:x.section_id,name:x.section_name,stageId:x.section_id}])).values()];
 const teacherRules=Object.fromEntries(teachers.map(t=>{const r=settings.rules[t.id]||{max:8,blocked:[]};return [t.id,{maxDaily:r.max,unavailable:Object.fromEntries(r.blocked.map(d=>[String(d),Array.from({length:days[d].periods},(_,i)=>i+1)]))}]}));
 const assignments=source.map((x,i)=>({id:String(i),teacherId:x.teacher_id,sectionId:x.section_id,subjectId:x.subject,weeklyPeriods:x.weekly_periods}));
 return {days,teachers,sections,assignments,teacherRules,subjectRules:{},advancedRules:[],fixedLessons:[],stageDayPeriods:{},timetable:[]};
}
export function normalizeResult(result,source){
 if(!result?.ok)throw Error(result?.message||'لم يعثر المحرك على حل؛ راجع النصاب والقيود');
 return result.entries.map(e=>{const x=source[Number(e.assignmentId)];return {teacher_id:e.teacherId,section_id:e.sectionId,subject:e.subjectId,day:Number(e.dayId),period:Number(e.period),teacher_name:x.teacher_name,section_name:x.section_name};});
}
export function generateInWorker(db){
 return new Promise((resolve,reject)=>{const w=new Worker('./timetable-worker.js?v=0.9.73.0');const done=(fn,x)=>{clearTimeout(timer);w.terminate();fn(x)};const timer=setTimeout(()=>done(reject,Error('انتهت مهلة البحث؛ لم يتغير الجدول المحفوظ')),18000);w.onmessage=e=>{if(e.data.type==='result')done(resolve,e.data.result)};w.onerror=()=>done(reject,Error('تعذر تشغيل محرك الجدولة'));w.postMessage({type:'start',db,deadlineMs:12000})});
}
