import assert from 'node:assert/strict';
import {parseNames,attendanceChanges} from '../batch.mjs';
assert.deepEqual(parseNames('\uFEFFاسم الطالب\r\n"طالب وهمي أ"\r\nطالب وهمي ب'),['طالب وهمي أ','طالب وهمي ب']);
for(const x of ['', 'اسم الطالب','a\na','a,b','"a','a\tB',Array.from({length:101},(_,i)=>'student '+i).join('\n')])assert.throws(()=>parseNames(x));
const students=[{id:'a'},{id:'b'},{id:'c'}],records=[{student_id:'a',day:'2026-12-22',status:'present',revision:2},{student_id:'b',day:'2026-12-22',status:'absent',revision:3}];
assert.deepEqual(attendanceChanges(students,records,'2026-12-22',new Map([['a','present'],['b','excused'],['c','present']])),[{student:'b',state:'excused',expected:3},{student:'c',state:'present',expected:0}]);
assert.deepEqual(attendanceChanges(students,records,'2026-12-22',new Map()),[]);
console.log('PASS CSV validation and revision-checked attendance selection');
