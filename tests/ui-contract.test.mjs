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
globalThis.document={getElementById:id=>elements[id],createElement:()=>new Element(),querySelectorAll:()=>[],addEventListener(){},visibilityState:'visible'};
globalThis.window={addEventListener(){}};
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
globalThis.setInterval=()=>0;
globalThis.confirm=()=>true;
let role='manager',records=[],scores=[],calls=[];
globalThis.fetch=async(url,opts)=>{
 const p=new URL(url).pathname;calls.push(p);
 const data=p.endsWith('/token')?{access_token:'fake',expires_in:3600}:p.endsWith('/user')?{id:'u'}:p.endsWith('/n62_schools')?[{id:'s',name:'مدرسة اختبار أ'}]:p.endsWith('/n62_members')?[{user_id:'u',active:true,role}]:p.endsWith('/n62_students')?[{id:'a',display_name:'طالب وهمي أ'},{id:'b',display_name:'طالب وهمي ب'}]:p.endsWith('/n62_grades')?scores:p.endsWith('/n62_save_grade')?(scores=[{student_id:'a',subject:'الرياضيات',score:91,revision:1}],1):p.endsWith('/n62_attendance')?records:p.endsWith('/n62_save_attendance')?(records=[{student_id:'a',day:'2026-12-22',status:'absent',revision:1}],1):[];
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
 assert.equal($('cardAttendance').hidden,role==='teacher');assert.equal($('cardGrades').hidden,role==='deputy');
 $('refresh').onclick();await wait();assert.equal($('studentCard').hidden,false);assert.equal($('cardName').textContent,'طالب وهمي ب');assert.equal($('studentSearch').value,'وهمي ب');
 $('closeCard').onclick();assert.equal($('studentCard').hidden,true);assert.equal($('cardName').textContent,'');
 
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
