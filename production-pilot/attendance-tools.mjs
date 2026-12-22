// Read-only attendance calculation; mirrors established Masar rules for 2026-2027.
export const warningNames=['دون إنذار','الإنذار الأول','الإنذار الثاني','الإنذار الثالث','الإنذار الرابع'];
export function summarize(rows){
 const daily=new Map(), lessons=new Map();
 for(const r of rows){if(r.period===0&&['absent','excused'].includes(r.status)){if(!daily.has(r.attendance_date)||r.status==='absent')daily.set(r.attendance_date,r.status);}else if(r.period>0&&r.status==='absent'){const k=r.attendance_date+'|'+r.period;const old=lessons.get(k);lessons.set(k,{date:r.attendance_date,estimated:Boolean(r.period_estimated&&(!old||old.estimated))});}}
 const absentDays=[...daily.values()].filter(x=>x==='absent').length,excusedDays=[...daily.values()].filter(x=>x==='excused').length;
 const effective=[...lessons.values()].filter(x=>!daily.has(x.date)),absentLessons=effective.length,estimatedLessons=effective.filter(x=>x.estimated).length,convertedDays=Math.floor(absentLessons/4),remainingLessons=absentLessons%4,total=absentDays+convertedDays,deducted=2*total;
 return {absentDays,excusedDays,absentLessons,estimatedLessons,convertedDays,remainingLessons,total,deducted,grade:Math.max(0,100-deducted),warning:Math.min(4,Math.floor(total/5)),failure:deducted>=51,examReview:total+excusedDays>45};
}
export function sectionSummary(students,rows,warnings=[]){
 const byStudent=new Map();for(const r of rows){if(!byStudent.has(r.student_id))byStudent.set(r.student_id,[]);byStudent.get(r.student_id).push(r);}
 const byWarning=new Map();for(const w of warnings){if(!byWarning.has(w.student_id))byWarning.set(w.student_id,[]);byWarning.get(w.student_id).push(w);}
 return students.filter(s=>s.status==='active').map(s=>({...s,records:byStudent.get(s.id)||[],warnings:byWarning.get(s.id)||[],...summarize(byStudent.get(s.id)||[])}));
}
export function metrics(items){return {students:items.length,absent:items.reduce((n,s)=>n+s.total,0),excused:items.reduce((n,s)=>n+s.excusedDays,0),lessons:items.reduce((n,s)=>n+s.absentLessons,0),warnings:items.filter(s=>s.warning>0).length,levels:[0,1,2,3,4].map(l=>items.filter(s=>s.warning===l).length),failure:items.filter(s=>s.failure).length,review:items.filter(s=>s.examReview).length};}

export const warningStatus={issued:'صادر، بانتظار التبليغ',notified:'تم التبليغ',cancelled:'ملغى'};
export function warningFollowup(s){const active=(s.warnings||[]).filter(w=>w.status==='issued'||w.status==='notified');const current=active.filter(w=>Number(w.warning_level)===s.warning);return {issued:active.filter(w=>w.status==='issued').length,notified:active.filter(w=>w.status==='notified').length,needsReview:s.warning>0&&!current.length};}
export function subjectLabel(r){return r.period===0?'—':String(r.subject_snapshot||'').trim()||'غير موثقة تاريخيًا';}

// Bound the number of printed rows while preserving every record and final totals.
export function paginateRows(rows,limit=15){if(!Number.isInteger(limit)||limit<1)throw new Error('Invalid print page limit');const pages=[];for(let i=0;i<rows.length;i+=limit)pages.push(rows.slice(i,i+limit));return pages.length?pages:[[]];}
