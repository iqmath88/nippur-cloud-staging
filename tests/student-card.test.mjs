import assert from 'node:assert/strict';
import {studentCard} from '../student-card.mjs';
const students=[{id:'a',display_name:'طالب وهمي أ'}],attendance=[{student_id:'a',day:'2026-12-20',status:'absent'},{student_id:'a',day:'2026-12-22',status:'excused'},{student_id:'b',day:'2026-12-22',status:'absent'}],grades=[{student_id:'a',subject:'الرياضيات',score:90},{student_id:'b',subject:'الرياضيات',score:60}];
for(const role of ['manager','deputy','teacher']){
 const input={role,students,attendance,grades};
 const card=studentCard(input,'a');assert.equal(card.name,'طالب وهمي أ');
 assert.equal(studentCard(input,'b'),null);
 if(role==='teacher'){assert.equal(card.attendance,null);assert.equal(card.counts,null);}else{assert.equal(card.counts.absent,1);assert.equal(card.counts.excused,1);assert.equal(card.attendance[0].day,'2026-12-22');}
 if(role==='deputy')assert.equal(card.grades,null);else{assert.equal(card.grades.length,1);assert.equal(card.grades[0].score,90);}
}
assert.equal(studentCard({role:'unknown',students,attendance,grades},'a'),null);
console.log('PASS student card: authorized identity, per-role fields, cross-student exclusion, attendance counts, sorting');
