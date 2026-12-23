import {summarize,sectionSummary} from './attendance-tools.mjs';
const assert=(ok,label)=>{if(!ok)throw Error(label);};
const rows=(days,lessons)=>[...Array.from({length:days},(_,i)=>({attendance_date:'2026-10-'+String(i+1).padStart(2,'0'),period:0,status:'absent'})),...Array.from({length:lessons},(_,i)=>({attendance_date:'2026-11-'+String(Math.floor(i/4)+1).padStart(2,'0'),period:i%4+1,status:'absent'}))];
for(const [d,l,total,remaining,grade] of [[0,3,0,3,100],[0,4,1,0,98],[0,7,1,3,98],[0,8,2,0,96],[2,5,3,1,94],[10,8,12,0,76],[25,4,26,0,48]]){
 const s=summarize(rows(d,l));assert(s.total===total&&s.remainingLessons===remaining&&s.grade===grade,'conversion '+d+'/'+l);
}
const a={attendance_date:'2026-12-20',period:2,status:'absent'};
assert(summarize([a,a]).absentLessons===1,'duplicate');
assert(summarize([a,{...a,period:0}]).absentLessons===0,'daily overlap');
assert(summarize([{...a,status:'excused'}]).grade===100,'excused lesson');
assert(summarize(rows(25,0)).failure===false&&summarize(rows(26,0)).failure===true,'failure boundary');
assert(summarize(rows(5,0)).warning===1&&summarize(rows(20,0)).warning===4,'warning boundary');
assert(sectionSummary([{id:'a',status:'active'},{id:'b',status:'active'}],[{...a,student_id:'a'}])[1].absentLessons===0,'student isolation');
console.log('13 attendance calculation checks passed');
