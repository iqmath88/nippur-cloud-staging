import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {buildEngine,normalizeResult,DEFAULT_DAYS} from '../timetable.mjs';
const context=vm.createContext({self:{postMessage(){}}});
vm.runInContext(fs.readFileSync(new URL('../timetable-worker.js',import.meta.url),'utf8'),context);
const source=[
 {teacher_id:'a',section_id:'x',subject:'رياضيات',weekly_periods:3,teacher_name:'أ',section_name:'س'},
 {teacher_id:'b',section_id:'x',subject:'لغة',weekly_periods:2,teacher_name:'ب',section_name:'س'},
 {teacher_id:'a',section_id:'y',subject:'رياضيات',weekly_periods:2,teacher_name:'أ',section_name:'ص'}
];
const settings={days:DEFAULT_DAYS,rules:{a:{max:2,blocked:[0]}}};
const db=buildEngine(source,settings);
const result=context.generate(db,3000);
assert.equal(result.ok,true,JSON.stringify(result));
const rows=normalizeResult(result,source);
assert.equal(rows.length,7);
assert.equal(new Set(rows.map(r=>[r.teacher_id,r.day,r.period].join())).size,7);
assert.equal(new Set(rows.map(r=>[r.section_id,r.day,r.period].join())).size,7);
assert.ok(rows.filter(r=>r.teacher_id==='a').every(r=>r.day!==0));
for(const a of source)assert.equal(rows.filter(r=>r.teacher_id===a.teacher_id&&r.section_id===a.section_id&&r.subject===a.subject).length,a.weekly_periods);
assert.throws(()=>buildEngine([{...source[0],weekly_periods:null}],settings),/نصاب/);
assert.throws(()=>buildEngine([source[0],{...source[0],teacher_id:'b'}],settings),/أكثر/);
assert.equal(context.generate(buildEngine(source,{days:[1,0,0,0,0,0,0],rules:{}}),1000).ok,false);
console.log('PASS original generator: workload, teacher/section collisions, blocked day, impossible capacity');
