import {createStagingClient} from './client.mjs';
import {config} from './config.mjs';
import {readSnapshot,shouldSync} from './sync.mjs';
import {pagesFor,safePage,summary,PAGE_LABELS} from './shell.mjs';
const $=id=>document.getElementById(id),value=id=>$(id).value;
const roles={manager:'مدير',deputy:'معاون',teacher:'مدرس'};
let c=null,school=null,grades=[],attendance=[],busy=false,dirty=false,stale=true,online=navigator.onLine!==false;
let lastSync=null,currentRole=null,page='home',studentRows=[];
const pageIds=Object.keys(PAGE_LABELS);
function showPage(target){
 page=safePage(currentRole,target);
 for(const id of pageIds)$(id).hidden=!pagesFor(currentRole).includes(id)||id!==page;
 for(const b of $('navigation').querySelectorAll('button')){if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
}
function navButton(id){const b=document.createElement('button');b.type='button';b.dataset.page=id;b.textContent=PAGE_LABELS[id];b.onclick=()=>showPage(id);return b;}
function displayStudents(){const q=value('studentSearch').trim();const rows=studentRows.filter(s=>s.display_name.includes(q));list('students',rows.map(s=>s.display_name));$('studentCount').textContent=rows.length+' من '+studentRows.length+' طالب';}
$('studentSearch').addEventListener('input',displayStudents);
function renderShell(snapshot,schoolName){
 currentRole=snapshot.role;studentRows=snapshot.students;displayStudents();
 $('schoolTitle').textContent=schoolName;
 $('metrics').replaceChildren(...summary(snapshot).map(m=>{const div=document.createElement('div');div.className='metric';const n=document.createElement('strong');n.textContent=m.value;const label=document.createElement('span');label.textContent=m.label;div.append(n,label);return div;}));
 $('navigation').replaceChildren(...pagesFor(currentRole).map(navButton));
 $('quickLinks').replaceChildren(...pagesFor(currentRole).filter(id=>id!=='home').map(navButton));
 showPage(page);
}
const status=m=>$('status').textContent=m;
const list=(id,rows)=>$(id).replaceChildren(...rows.map(v=>{const li=document.createElement('li');li.textContent=v;return li;}));
const options=(id,rows)=>$(id).replaceChildren(...rows.map(([v,l])=>new Option(l,v)));
const formIds=['gradeForm','attendanceForm','memberForm','assignForm'];
function paint(){
 $('connection').textContent=!online?'الاتصال منقطع — الحفظ معطل':stale?'يلزم تحديث السجلات قبل الحفظ':dirty?'مدخلات غير محفوظة — التحديث التلقائي متوقف':'متصل — السجلات محدثة';
 $('lastSync').textContent=lastSync?'آخر قراءة ناجحة: '+new Date(lastSync).toLocaleString('ar-IQ'):'لم تتم قراءة السجلات بعد';
 for(const el of document.querySelectorAll('button,select,input')){
  const write=!!el.closest(formIds.map(id=>'#'+id).join(','));
  el.disabled=busy||(write&&(!online||stale))||(el.id==='refresh'&&!online)||(el.closest('#loginForm')&&!online);
 }
}
function clearDrafts(){for(const id of ['subject','score','day','target','assignTarget','assignSubject'])$(id).value='';$('state').value='present';$('newRole').value='teacher';$('enabled').checked=true;$('assignEnabled').checked=true;dirty=false;}
function clearRecords(){grades=[];attendance=[];studentRows=[];currentRole=null;pageIds.forEach(id=>$(id).hidden=true);for(const id of ['navigation','quickLinks','metrics'])$(id).replaceChildren();$('schoolTitle').textContent='';$('studentSearch').value='';$('studentCount').textContent='';['students','gradeList','attendanceList','memberList','audit'].forEach(id=>list(id,[]));['gradeStudent','attendanceStudent','section'].forEach(id=>options(id,[]));$('role').textContent='';}
function reset(){page='home';clearDrafts();clearRecords();c=null;school=null;lastSync=null;stale=true;$('workspace').hidden=true;$('login').hidden=false;options('school',[]);$('email').value='';$('password').value='';paint();}
function canDiscard(){return !dirty||confirm('سيتم تجاهل المدخلات غير المحفوظة. متابعة؟');}
async function run(fn,{markStale=true}={}){
 if(busy)return;busy=true;paint();
 try{await fn();}catch(e){if(c&&!c.session()){reset();status('انتهت الجلسة؛ سجل الدخول مجددًا');}else{if(markStale){stale=true;if(e.status===403||e.code==='42501')clearRecords();}status(e.message);}}
 finally{busy=false;paint();}
}
async function refresh(target=school){
 if(!online)throw Error('الاتصال منقطع');
 await c.verifySession();
 const schools=await c.list('schools');
 const chosen=schools.some(s=>s.id===target)?target:schools[0]?.id;
 const snapshot=chosen?await readSnapshot(c,chosen):null;
 if(!online)throw Error('انقطع الاتصال أثناء التحديث');
 const previousPage=target===school?page:'home';clearRecords();clearDrafts();page=previousPage;options('school',schools.map(s=>[s.id,s.name]));school=chosen||null;$('school').value=school||'';
 if(!snapshot){stale=true;lastSync=null;status('لا توجد عضوية فعالة');return;}
 const {role,students,members,sections,audit}=snapshot;grades=snapshot.grades;attendance=snapshot.attendance;
 $('role').textContent=roles[role];const names=new Map(students.map(s=>[s.id,s.display_name]));
 list('students',students.map(s=>s.display_name));for(const id of ['gradeStudent','attendanceStudent'])options(id,students.map(s=>[s.id,s.display_name]));
 if(role!=='deputy'){list('gradeList',grades.map(g=>names.get(g.student_id)+' — '+g.subject+': '+g.score));}
 if(role!=='teacher'){const labels={present:'حاضر',absent:'غائب',excused:'بعذر',late:'متأخر'};list('attendanceList',attendance.map(a=>names.get(a.student_id)+' — '+a.day+' — '+(labels[a.status]||a.status)));}
 if(role==='manager'){list('memberList',members.map(m=>m.user_id+' | '+roles[m.role]+' | '+(m.active?'فعال':'معطل')));options('section',sections.map(s=>[s.id,s.label]));list('audit',audit.slice().sort((a,b)=>String(b.occurred_at).localeCompare(String(a.occurred_at))).slice(0,20).map(a=>a.occurred_at+' — '+a.action));}
 renderShell(snapshot,schools.find(s=>s.id===chosen).name);lastSync=Date.now();stale=false;status('تم تحميل السجلات المصرح بها');
}
function form(id,fn){$(id).onsubmit=e=>{e.preventDefault();run(fn);};}
form('loginForm',async()=>{if(!online)throw Error('الاتصال منقطع');try{c=createStagingClient({url:config.origin,key:config.key});await c.signIn(value('email'),value('password'));$('login').hidden=true;$('workspace').hidden=false;await refresh();}finally{$('password').value='';}});
$('logout').onclick=()=>{if(!canDiscard())return;run(async()=>{let remote=true;try{await c?.signOut();}catch{remote=false;}finally{reset();status(remote?'تم تسجيل الخروج':'تم مسح الجلسة من هذا الجهاز؛ تعذر تأكيد الخروج من الخادم');}})};
$('school').onchange=()=>{const target=value('school');$('school').value=school||'';if(canDiscard())run(()=>refresh(target));};
$('refresh').onclick=()=>{if(canDiscard())run(()=>refresh());};
function write(id,fn){form(id,async()=>{if(!online||stale)throw Error('حدّث السجلات قبل الحفظ');await fn();dirty=false;stale=true;status('تم الحفظ؛ جارٍ تحديث السجلات');try{await refresh();}catch(e){if(c?.session()){status('أكد الخادم الحفظ؛ تعذر تحديث العرض. حدّث السجلات.');clearDrafts();}else throw e;}});}
write('gradeForm',async()=>{const student=value('gradeStudent'),subj=value('subject').trim(),score=Number(value('score'));if(!student||!subj||value('score').trim()===''||!Number.isFinite(score)||score<0||score>100)throw Error('أكمل بيانات الدرجة');const old=grades.find(g=>g.student_id===student&&g.subject===subj);await c.saveGrade(school,student,subj,score,old?.revision||0);});
write('attendanceForm',async()=>{const student=value('attendanceStudent'),day=value('day');if(!student||!day)throw Error('أكمل بيانات الدوام');const old=attendance.find(a=>a.student_id===student&&a.day===day);await c.saveAttendance(school,student,day,value('state'),old?.revision||0);});
write('memberForm',()=>c.setMember(school,value('target').trim(),value('newRole'),$('enabled').checked));
write('assignForm',()=>c.setAssignment(school,value('assignTarget').trim(),value('section'),value('assignSubject').trim(),$('assignEnabled').checked));
for(const id of formIds)for(const event of ['input','change'])$(id).addEventListener(event,()=>{dirty=true;paint();});
function auto(){if(c&&!c.session()&&!busy){reset();status('انتهت الجلسة؛ سجل الدخول مجددًا');return;}if(shouldSync({online,visible:document.visibilityState==='visible',busy,dirty,authenticated:!!c?.session()}))run(()=>refresh());}
window.addEventListener('offline',()=>{online=false;stale=true;paint();status('الاتصال منقطع. لم تُجدول أي عمليات حفظ.');});
window.addEventListener('online',()=>{online=true;stale=true;paint();auto();});
document.addEventListener('visibilitychange',auto);
setInterval(auto,60000);
paint();

