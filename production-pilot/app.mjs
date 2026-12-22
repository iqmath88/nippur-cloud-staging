import {createProductionReader} from './client.mjs';
import {productionConfig as cfg} from './config.mjs';
const $=id=>document.getElementById(id);
let client,students=[],grades=[],generation=0;
const msg=s=>$('message').textContent=s;
const clear=()=>{generation++;students=[];grades=[];for(const id of ['year','section','students','attendance'])$(id).replaceChildren();for(const id of ['count','name','search']){const e=$(id);if(id==='search')e.value='';else e.textContent='';}$('detail').hidden=true;};
function lock(){clear();$('staff').hidden=true;$('staffCount').textContent='';$('role').textContent='';$('workspace').hidden=true;$('login').hidden=false;}
function option(value,label){const e=document.createElement('option');e.value=value;e.textContent=label;return e}
function render(){const term=$('search').value.trim();$('students').replaceChildren();for(const s of students.filter(s=>s.full_name.includes(term))){const b=document.createElement('button');b.textContent=s.full_name+' · '+s.student_code;b.onclick=()=>details(s);$('students').append(b);}$('count').textContent='السجلات: '+students.length;}
async function details(s){const g=++generation;$('detail').hidden=true;$('attendance').replaceChildren();try{const rows=await client.attendance($('year').value,$('section').value,s.id);if(g!==generation)return;$('name').textContent=s.full_name;const labels={absent:'غائب',excused:'بعذر',present:'حاضر',late:'متأخر'};for(const row of rows.sort((a,b)=>a.attendance_date.localeCompare(b.attendance_date)||a.period-b.period)){const p=document.createElement('p');p.textContent=row.attendance_date+' — '+(row.period===0?'يومي':'الحصة '+row.period)+' — '+(labels[row.status]||row.status)+(row.period_estimated?' (تقديري)':'');$('attendance').append(p);}if(!rows.length)$('attendance').textContent='لا توجد سجلات في هذا العام';$('detail').hidden=false;}catch(e){if(g===generation)fail(e)}}
function fail(e){lock();void client.logout();msg(e.message);}
async function loadStudents(){const g=++generation;students=[];render();$('detail').hidden=true;$('attendance').replaceChildren();try{if(!$('section').value)return;const rows=await client.students($('year').value,$('section').value);if(g!==generation)return;students=rows.sort((a,b)=>a.full_name.localeCompare(b.full_name,'ar'));render();msg('تمت قراءة السجلات');}catch(e){if(g===generation)fail(e)}}
async function loadSections(){const g=++generation;students=[];render();$('detail').hidden=true;$('section').replaceChildren();try{const rows=await client.sections($('year').value);if(g!==generation)return;for(const s of rows)$('section').append(option(s.id,(grades.find(x=>x.id===s.grade_id)?.name||'')+' / '+s.name));await loadStudents();}catch(e){if(g===generation)fail(e)}}
if(cfg.enabled===true&&cfg.origin===location.origin&&location.protocol==='https:'&&!location.hostname.includes('staging')){
 try{client=createProductionReader({key:cfg.key});$('login').hidden=false;msg('سجل الدخول بحساب إدارة مسار.');}catch{msg('إعداد الإنتاج غير صالح.');}
}
if(client){
 $('login').onsubmit=async e=>{e.preventDefault();const pw=$('password').value,em=$('email').value;$('password').value='';$('login').querySelector('button').disabled=true;try{const role=await client.login(em,pw);clear();$('role').textContent=role==='manager'?'مدير النظام':'معاون';$('staff').hidden=role!=='manager';if(role==='manager')$('staffCount').textContent='عدد التدريسيين: '+(await client.staff()).length;const years=await client.years();grades=await client.grades();for(const y of years)$('year').append(option(y.id,y.name));const active=years.find(y=>y.is_active);if(active)$('year').value=active.id;$('workspace').hidden=false;$('login').hidden=true;if(years.length)await loadSections();}catch(e){fail(e)}finally{$('login').querySelector('button').disabled=false}};
 $('year').onchange=loadSections;$('section').onchange=loadStudents;$('search').oninput=render;$('logout').onclick=async()=>{lock();await client.logout();msg('تم تسجيل الخروج');};
 setInterval(()=>{if(!$('workspace').hidden&&!client.active()){lock();msg('انتهت الجلسة');}},1000);
 let checking=false;
 async function recheck(){if(checking||$('workspace').hidden)return;checking=true;const g=generation;try{await client.verifySession();}catch(e){if(g===generation)fail(e);}finally{checking=false;}}
 setInterval(recheck,60000);
 addEventListener('focus',recheck);
 addEventListener('pagehide',()=>{lock();void client.logout();});
 addEventListener('pageshow',e=>{if(e.persisted){lock();void client.logout();msg('سجل الدخول مجدداً');}});
}
