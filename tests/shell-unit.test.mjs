import assert from 'node:assert/strict';
import {pagesFor,safePage,summary} from '../shell.mjs';
assert.deepEqual(pagesFor('manager'),['home','registry','attendance','grades','members','transfer','staff','timetable','migration']);
assert.deepEqual(pagesFor('deputy'),['home','registry','attendance','timetable']);
assert.deepEqual(pagesFor('teacher'),['home','registry','grades','staff','timetable']);
for(const role of [undefined,null,'admin','__proto__','constructor','unknown']) assert.deepEqual(pagesFor(role),[]);
for(const role of ['manager','deputy','teacher']){
 for(const page of ['home','registry','grades','attendance','members','transfer','other']){
  assert.equal(safePage(role,page),pagesFor(role).includes(page)?page:'home');
 }
 const stats=summary({role,students:[1,2],attendance:[1],grades:[1,2,3]});
 assert.equal(stats.length,role==='manager'?3:2);
 assert.equal(stats[0].value,2);
 assert.equal(stats.some(s=>s.label.includes('الدرجات')),role!=='deputy');
 assert.equal(stats.some(s=>s.label.includes('الدوام')),role!=='teacher');
}
console.log('PASS role navigation and role-scoped dashboard counts');


