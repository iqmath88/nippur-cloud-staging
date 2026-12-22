import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
class Element{
 constructor(){this.value='';this.checked=false;this.hidden=false;this.children=[];this.dataset={};this.attrs={};this.listeners={};this.textContent='';}
 replaceChildren(...x){this.children=x;if(x.length&&x[0] instanceof Option)this.value=x[0].value;}
 append(...x){this.children.push(...x);}
 querySelectorAll(){return this.children;}
 addEventListener(n,f){this.listeners[n]=f;}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 closest(){return null;}
}
globalThis.Option=class{constructor(label,value){this.label=label;this.value=value;}};
const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
let printing=false,printed=false;globalThis.document={body:{classList:{add(){printing=true},remove(){printing=false}}},getElementById:id=>elements[id],createElement:()=>new Element(),querySelectorAll:()=>[],addEventListener(){},visibilityState:'visible'};
globalThis.window={addEventListener(){},print(){assert.equal(printing,true);printed=true}};
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
globalThis.setInterval=()=>0;
globalThis.confirm=()=>true;
let role='manager',records=[],scores=[],calls=[],transfers=[],history=[],roster=[{id:'a',section_id:'sec',display_name:'طالب وهمي أ',revision:1},{id:'b',section_id:'sec',display_name:'طالب وهمي ب',revision:1}],sections=[{id:'sec',label:'الخامس / أ'}];
globalThis.crypto??={randomUUID:()=> 'new-student'};
globalThis.fetch=async(url,opts)=>{
 const p=new URL(url).pathname;calls.push(p);
 const data=p.endsWith('/token')?{access_token:'fake',expires_in:3600}:p.endsWith('/user')?{id:'u'}:p.endsWith('/n62_schools')?[{id:'s',name:'مدرسة اختبار أ'}]:p.endsWith('/n62_members')?[{user_id:'u',active:true,role}]:p.endsWith('/n62_students')?roster:p.endsWith('/n62_sections')?sections:p.endsWith('/n68_add_section')?(sections=[...sections,{id:'new-sec',label:JSON.parse(opts.body).label}],'new-sec'):p.endsWith('/n68_add_student')?((body=>roster=[...roster,{id:body.student,section_id:body.section,display_name:body.student_name,revision:1}])(JSON.parse(opts.body)),JSON.parse(opts.body).student):p.endsWith('/n68_rename_student')?((body=>roster=roster.map(x=>x.id===body.student?{...x,display_name:body.student_name,revision:x.revision+1}:x))(JSON.parse(opts.body)),2):p.endsWith('/n62_student_history')?history:p.endsWith('/n70_edit_student')?((b=>{const r=roster.find(x=>x.id===b.student);assert.equal(b.expected,r.revision);history.unshift({student_id:r.id,old_name:r.display_name,new_name:b.student_name,old_status:r.enrollment_status||'active',new_status:b.new_status,reason:b.note,actor:'u',occurred_at:'2026-12-22T10:00:00Z'});roster=roster.map(x=>x.id===b.student?{...x,display_name:b.student_name,enrollment_status:b.new_status,revision:x.revision+1}:x)})(JSON.parse(opts.body)),4):p.endsWith('/n62_transfers')?transfers:p.endsWith('/n69_transfer_student')?((b=>{const r=roster.find(x=>x.id===b.student);assert.equal(b.expected,r.revision);transfers.unshift({student_id:r.id,from_section:r.section_id,to_section:b.destination,reason:b.note,moved_at:'2026-12-22T09:00:00Z'});roster=roster.map(x=>x.id===b.student?{...x,section_id:b.destination,revision:x.revision+1}:x)})(JSON.parse(opts.body)),3):p.endsWith('/n62_grades')?scores:p.endsWith('/n62_save_grade')?(scores=[{student_id:'a',subject:'الرياضيات',score:91,revision:1}],1):p.endsWith('/n62_attendance')?records:p.endsWith('/n62_save_attendance')?(records=[{student_id:'a',day:'2026-12-22',status:'absent',revision:1}],1):[];
 return {ok:true,status:200,json:async()=>data};
};
await import('../ui.mjs');
const $=id=>elements[id],wait=async()=>{for(let i=0;i<25;i++)await new Promise(r=>setTimeout(r,0));};
const submit=async id=>{$(id).onsubmit({preventDefault(){}});await wait();};
const nav=id=>$('navigation').children.find(b=>b.dataset.page===id);
for(role of ['manager','deputy','teacher']){
 $('email').value='test@example.com';$('password').value='fake';await submit('loginForm');
 assert.equal($('workspace').hidden,false);assert.equal($('home').hidden,false);
 assert.equal(!!nav('members'),role==='manager');assert.equal(!!nav('grades'),role!=='deputy');assert.equal(!!nav('attendance'),role!=='teacher');
 nav('registry').onclick();$('studentSearch').value='وهمي ب';$('studentSearch').listeners.input();assert.equal($('students').children.length,1);
 $('students').children[0].children[0].onclick();
 assert.equal($('studentCard').hidden,false);assert.equal($('cardName').textContent,'طالب وهمي ب');
 assert.equal($('renameForm').hidden,role!=='manager');assert.equal($('lifecyclePanel').hidden,role!=='manager');assert.equal($('registryAdmin').hidden,role!=='manager');
 assert.equal($('cardAttendance').hidden,role==='teacher');assert.equal($('cardGrades').hidden,role==='deputy');
 $('refresh').onclick();await wait();assert.equal($('studentCard').hidden,false);assert.equal($('cardName').textContent,'طالب وهمي ب');assert.equal($('studentSearch').value,'وهمي ب');
 $('closeCard').onclick();assert.equal($('studentCard').hidden,true);assert.equal($('cardName').textContent,'');
 
 if(role==='manager'){
  $('sectionLabel').value='شعبة وهمية';$('sectionForm').listeners.input();await submit('sectionForm');assert.ok(sections.some(x=>x.label==='شعبة وهمية'));
  $('studentSection').value='new-sec';$('studentName').value='طالب اختبار جديد';$('studentForm').listeners.input();await submit('studentForm');assert.ok(roster.some(x=>x.display_name==='طالب اختبار جديد'));
  $('studentSearch').value='طالب اختبار جديد';$('studentSearch').listeners.input();$('students').children[0].children[0].onclick();
  $('renameName').value='طالب اختبار معدل';$('renameForm').listeners.input();await submit('renameForm');assert.equal($('cardName').textContent,'طالب اختبار معدل');
  assert.equal($('cardSection').textContent,'الشعبة: شعبة وهمية');$('printCard').onclick();assert.equal(printed,true);
  $('openTransfer').onclick();assert.equal($('transfer').hidden,false);assert.equal($('registry').hidden,true);
  $('transferStudent').value=roster.find(x=>x.display_name==='طالب اختبار معدل').id;$('transferStudent').onchange();
  assert.match($('transferCurrent').textContent,/شعبة وهمية/);
  assert.equal($('transferDestination').children.some(x=>x.value==='new-sec'),false);
  $('transferDestination').value='sec';$('transferReason').value='اختبار نقل';$('transferForm').listeners.input();
  await submit('transferForm');
  assert.equal($('transfer').hidden,false);assert.match($('transferCurrent').textContent,/الخامس/);
  assert.match($('transferHistory').children[0].textContent,/اختبار نقل/);
  assert.equal($('transferResult').textContent,'تم النقل وتحديث الشعبة والسجل');
  $('backRegistry').onclick();assert.equal($('registry').hidden,false);
  $('studentSearch').value='طالب اختبار معدل';$('studentSearch').listeners.input();
  $('students').children[0].children[0].onclick();
  $('enrollmentState').value='archived';$('enrollmentReason').value='اختبار أرشفة';$('lifecycleForm').listeners.input();await submit('lifecycleForm');
  assert.match($('cardEnrollment').textContent,/مؤرشف/);assert.equal($('students').children.length,0);
  assert.equal($('gradeStudent').children.some(x=>x.value===roster.find(x=>x.display_name==='طالب اختبار معدل').id),false);
  assert.equal($('attendanceStudent').children.some(x=>x.value===roster.find(x=>x.display_name==='طالب اختبار معدل').id),false);
  assert.match($('studentHistory').children[0].textContent,/اختبار أرشفة/);
  $('statusFilter').value='archived';$('statusFilter').listeners.change();assert.equal($('students').children.length,1);
  $('sectionFilter').value='new-sec';$('sectionFilter').listeners.change();assert.equal($('students').children.length,0);
  $('sectionFilter').value='sec';$('sectionFilter').listeners.change();assert.equal($('students').children.length,1);
  $('enrollmentState').value='active';$('enrollmentReason').value='اختبار إعادة تفعيل';$('lifecycleForm').listeners.input();await submit('lifecycleForm');
  assert.match($('cardEnrollment').textContent,/مستمر/);
  $('statusFilter').value='active';$('statusFilter').listeners.change();assert.equal($('students').children.length,1);
  assert.match($('studentHistory').children[0].textContent,/اختبار إعادة تفعيل/);


 }else{
  $('openTransfer').onclick();assert.equal($('transfer').hidden,true);const beforeTransfer=calls.filter(p=>p.includes('/n69_')).length;await submit('transferForm');assert.equal(calls.filter(p=>p.includes('/n69_')).length,beforeTransfer);const before=calls.filter(p=>p.includes('/n68_')).length;await submit('sectionForm');await submit('studentForm');await submit('renameForm');await submit('lifecycleForm');assert.equal(calls.filter(p=>p.includes('/n68_')).length,before);
  // Unauthorized simulated submissions deliberately invalidate the snapshot.
  $('refresh').onclick();await wait();
 }
 if(role!=='teacher'){
  nav('attendance').onclick();$('attendanceStudent').value='a';$('day').value='2026-12-22';$('state').value='absent';$('attendanceForm').listeners.input();
  nav('home').onclick();nav('attendance').onclick();assert.equal($('day').value,'2026-12-22');await submit('attendanceForm');assert.equal($('attendance').hidden,false);assert.match($('attendanceList').children[0].textContent,/غائب/);
 }
 if(role!=='deputy'){
  nav('grades').onclick();$('gradeStudent').value='a';$('subject').value='الرياضيات';$('score').value='91';$('gradeForm').listeners.input();await submit('gradeForm');assert.match($('gradeList').children[0].textContent,/91/);
 }else{
   const prev=calls.filter(p=>p.endsWith('/n62_save_grade')).length;await submit('gradeForm');assert.equal(calls.filter(p=>p.endsWith('/n62_save_grade')).length,prev);
 }
 $('logout').onclick();await wait();assert.equal($('workspace').hidden,true);assert.equal($('students').children.length,0);assert.equal($('navigation').children.length,0);assert.equal($('cardName').textContent,'');assert.equal($('cardGradeList').children.length,0);assert.equal($('cardAttendanceList').children.length,0);
}
console.log('PASS mock DOM: manager, deputy, teacher, search, attendance save, navigation, preserved draft, logout');



