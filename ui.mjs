import {createStagingClient} from './client.mjs';
import {config} from './config.mjs';
import {readSnapshot,shouldSync} from './sync.mjs';
import {pagesFor,safePage,summary,PAGE_LABELS} from './shell.mjs';
import {studentCard,ATTENDANCE_LABELS} from './student-card.mjs';
import {parseNames,attendanceChanges} from './batch.mjs';
import {DAY_NAMES,DEFAULT_DAYS,buildEngine,normalizeResult,generateInWorker} from './timetable.mjs';
import {parseBackup,backupCounts,syntheticFixture} from './migration-preview.mjs';
import {teacherCards,validPeriods} from './staff.mjs';
let staffCards=[],catalog=[];
const $=id=>document.getElementById(id),value=id=>$(id).value;
const enrollmentLabels={active:'مستمر',archived:'مؤرشف',withdrawn:'منسحب',graduated:'متخرج',deregistered:'مرقن القيد'};
const enrollment=row=>row.enrollment_status||'active';
const activeRows=rows=>rows.filter(s=>enrollment(s)==='active');
let studentHistory=[];
let batchChoices=new Map(),batchStudents=[],batchContext={section:"",day:""};
const roles={manager:'مدير',deputy:'معاون',teacher:'مدرس'};
let c=null,school=null,grades=[],attendance=[],busy=false,dirty=false,stale=true,online=navigator.onLine!==false;
let lastSync=null,currentRole=null,page='home',studentRows=[],selectedStudent=null,sectionRows=[],pendingStudentId=null,transferRows=[],transferSelected=null;
const pageIds=Object.keys(PAGE_LABELS);
function showPage(target){
 page=safePage(currentRole,target);
 for(const id of pageIds)$(id).hidden=!pagesFor(currentRole).includes(id)||id!==page;
 for(const b of $('navigation').querySelectorAll('button')){if(b.dataset.page===(page==='transfer'?'registry':page))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
}
const navShort={home:'الرئيسية',registry:'الطلبة',attendance:'الدوام',grades:'الدرجات',members:'الحسابات',staff:'التدريسيون',timetable:'الجدول',migration:'النقل'};
const navGlyph={home:'⌂',registry:'♙',attendance:'✓',grades:'▤',members:'⚙',staff:'♙',timetable:'▦',migration:'⇩'};
function navButton(id,compact=false){
 const b=document.createElement('button');b.type='button';b.dataset.page=id;b.setAttribute('aria-label',PAGE_LABELS[id]);
 if(compact){const icon=document.createElement('span');icon.className='nav-icon';icon.setAttribute('aria-hidden','true');icon.textContent=navGlyph[id];const title=document.createElement('span');title.textContent=navShort[id];b.append(icon,title);}
 else b.textContent=PAGE_LABELS[id];
 b.onclick=()=>showPage(id);return b;
}
function metric(label,count){const div=document.createElement('div');div.className='metric';const n=document.createElement('strong');n.textContent=count;const span=document.createElement('span');span.textContent=label;div.append(n,span);return div;}
function clearCard(){
 selectedStudent=null;$('cardEnrollment').textContent='';$('lifecyclePanel').hidden=true;$('enrollmentReason').value='';list('studentHistory',[]);$('renameName').value='';$('renameForm').hidden=true;$('cardSection').textContent='';$('studentCard').hidden=true;$('cardName').textContent='';$('cardScope').textContent='';
 for(const id of ['cardAttendance','cardGrades'])$(id).hidden=true;
 for(const id of ['cardCounts','cardAttendanceList','cardGradeList'])$(id).replaceChildren();
}
function renderCard(){
 const card=studentCard({role:currentRole,students:studentRows,grades,attendance},selectedStudent);
 if(!card){clearCard();return;}
 $('studentCard').hidden=false;$('cardName').textContent=card.name;
 $('cardScope').textContent='بطاقة طالب — '+roles[currentRole];
 const row=studentRows.find(s=>s.id===selectedStudent);
 const section=sectionRows.find(s=>s.id===row.section_id);
 $('cardSection').textContent=section?'الشعبة: '+section.label:'';
 $('cardEnrollment').textContent='حالة القيد: '+enrollmentLabels[enrollment(row)];
 $('lifecyclePanel').hidden=currentRole!=='manager';
 options('enrollmentState',Object.entries(enrollmentLabels).map(([k,v])=>[k,v]));$('enrollmentState').value=enrollment(row);
 $('enrollmentReason').value='';
 const changes=studentHistory.filter(h=>h.student_id===row.id);
 list('studentHistory',changes.length?changes.map(h=>new Date(h.occurred_at).toLocaleString('ar-IQ')+' · '+(h.old_name!==h.new_name?h.old_name+' ← '+h.new_name+' · ':'')+enrollmentLabels[h.old_status]+' ← '+enrollmentLabels[h.new_status]+' · '+h.reason+' · معرف المنفذ: '+h.actor):['لا توجد تعديلات إدارية محملة']);
 $('renameForm').hidden=currentRole!=='manager';
 $('renameName').value=currentRole==='manager'?row.display_name:'';
 $('cardAttendance').hidden=card.attendance===null;$('cardGrades').hidden=card.grades===null;
 $('cardCounts').replaceChildren(...(card.counts?Object.entries(card.counts).map(([k,v])=>metric(ATTENDANCE_LABELS[k],v)):[]));
 list('cardAttendanceList',card.attendance?.length?card.attendance.map(a=>a.day+' — '+(ATTENDANCE_LABELS[a.status]||a.status)):card.attendance?['لا توجد سجلات دوام محملة']:[]);
 list('cardGradeList',card.grades?.length?card.grades.map(g=>g.subject+' — '+g.score+' / 100'+(g.historical?' (قبل النقل)':'')):card.grades?['لا توجد درجات محملة']:[]);
}
$('closeCard').onclick=()=>{if(dirty)return status('احفظ المدخلات أو حدّث السجلات لتجاهلها');clearCard();displayStudents();};
function displayStudents(){
 const q=value('studentSearch').trim();const sec=value('sectionFilter'),state=value('statusFilter');const rows=studentRows.filter(s=>s.display_name.includes(q)&&(!sec||s.section_id===sec)&&(!state||state==='all'||enrollment(s)===state));
 $('students').replaceChildren(...rows.map(s=>{const li=document.createElement('li');const b=document.createElement('button');b.type='button';b.className='student-link';b.textContent=s.display_name+' — '+sectionName(s.section_id)+(enrollment(s)!=='active'?' · '+enrollmentLabels[enrollment(s)]: '');b.setAttribute('aria-label','بطاقة '+s.display_name);b.setAttribute('aria-expanded',String(selectedStudent===s.id));b.onclick=()=>{if(dirty)return status('احفظ المدخلات أو حدّث السجلات لتجاهلها');selectedStudent=s.id;displayStudents();renderCard();};li.append(b);return li;}));
 $('studentCount').textContent=rows.length+' من '+studentRows.length+' طالب';
}
$('studentSearch').addEventListener('input',displayStudents);for(const id of ['sectionFilter','statusFilter'])$(id).addEventListener('change',displayStudents);
function renderShell(snapshot,schoolName){
 currentRole=snapshot.role;studentRows=snapshot.students;sectionRows=snapshot.sections;transferRows=snapshot.transfers||[];studentHistory=snapshot.studentHistory||[];const filter=value('sectionFilter'),stateFilter=value('statusFilter');options('sectionFilter',[['','كل الشعب'],...sectionRows.map(s=>[s.id,s.label])]);$('sectionFilter').value=sectionRows.some(s=>s.id===filter)?filter:'';options('statusFilter',[...Object.entries(enrollmentLabels),['all','جميع الحالات']]);$('statusFilter').value=stateFilter||'active';renderTransfer();options('importSection',sectionRows.map(s=>[s.id,s.label]));
 options('batchSection',[['','اختر الشعبة'],...sectionRows.map(s=>[s.id,s.label])]);renderBatch();
 $('sectionOverview').replaceChildren(...sectionRows.map(sec=>{const card=document.createElement('p');card.textContent=sec.label+' — '+activeRows(studentRows).filter(st=>st.section_id===sec.id).length+' مستمر / '+studentRows.filter(st=>st.section_id===sec.id).length+' إجمالي';return card;}));
 $('registryAdmin').hidden=currentRole!=='manager';options('studentSection',sectionRows.map(s=>[s.id,s.label]));renderCard();displayStudents();
 $('schoolTitle').textContent=schoolName;$('printSchool').textContent=schoolName;
 $('metrics').replaceChildren(...summary(snapshot).map(m=>metric(m.label,m.value)));
 $('navigation').replaceChildren(...pagesFor(currentRole).filter(id=>id!=='transfer').map(id=>navButton(id,true)));
 $('quickLinks').replaceChildren(...pagesFor(currentRole).filter(id=>id!=='home').map(id=>navButton(id)));
 renderStaff(snapshot);renderTimetable(snapshot.timetable);showPage(page);
}
const status=m=>$('status').textContent=m;
const list=(id,rows)=>$(id).replaceChildren(...rows.map(v=>{const li=document.createElement('li');li.textContent=v;return li;}));
const options=(id,rows)=>$(id).replaceChildren(...rows.map(([v,l])=>new Option(l,v)));
function selectedWorkload(){
 return staffCards.find(x=>x.id===value('workloadTeacher'))?.rows.find(r=>r.section_id===value('workloadSection')&&r.subject===value('workloadSubject'));
}
function loadProfile(){
 const card=staffCards.find(x=>x.id===value('staffTarget'));
 $('staffName').value=card?.revision?card.name:'';$('staffSpec').value=card?.revision?card.specialization:'';
}
function loadWorkload(){
 const w=selectedWorkload();$('workloadPeriods').value=w?.weeklyPeriods??'';
 $('workloadCurrent').textContent=w?'تكليف موجود — '+(w.weeklyPeriods??'النصاب غير محدد'):'تكليف جديد';
}
function renderStaff(snapshot){
 staffCards=teacherCards(snapshot,c.session()?.id);catalog=[...new Set([...(snapshot.subjects||[]).map(x=>x.label),...(snapshot.assignments||[]).map(x=>x.subject)])].sort((a,b)=>a.localeCompare(b,'ar'));
 $('staffAdmin').hidden=currentRole!=='manager';
 const choices=[['','اختر المدرس'],...staffCards.map(x=>[x.id,x.name])];
 options('staffTarget',choices);options('workloadTeacher',choices);options('workloadSection',[['','اختر الشعبة'],...sectionRows.map(x=>[x.id,x.label])]);options('workloadSubject',[['','اختر المادة'],...catalog.map(x=>[x,x])]);
 list('subjectCatalog',catalog);loadProfile();loadWorkload();
 $('staffCards').replaceChildren(...staffCards.map(card=>{
  const el=document.createElement('article');el.className='staff-card';
  const h=document.createElement('h3');h.textContent=card.name;
  const spec=document.createElement('p');spec.textContent='الاختصاص: '+card.specialization;
  const total=document.createElement('strong');total.textContent=card.total+' حصة أسبوعيًا محددة';
  const missing=document.createElement('p');missing.textContent=card.missing?'تكليفات دون نصاب: '+card.missing:'التكليفات: '+card.rows.length;
  const ul=document.createElement('ul');ul.className='record-list';
  for(const r of card.rows){const li=document.createElement('li');li.textContent=r.section+' — '+r.subject+' — '+(r.weeklyPeriods===null?'غير محدد':r.weeklyPeriods+' حصة');ul.append(li);}
  el.append(h,spec,total,missing,ul);return el;
 }));
}
$('staffTarget').onchange=loadProfile;
for(const id of ['workloadTeacher','workloadSection','workloadSubject'])$(id).onchange=loadWorkload;
let scheduleState=null,scheduleDraft=null,scheduleSettings=null,scheduleRules={};
function currentSettings(){return {days:DAY_NAMES.map((_,i)=>Number(value('scheduleDay'+i))),rules:structuredClone(scheduleRules)}}
function renderScheduleRows(){
 const rows=scheduleDraft||scheduleState?.entries||[],filter=value('scheduleFilter');
 const visible=rows.filter(r=>!filter||filter==='all'||filter==='s:'+r.section_id||filter==='t:'+r.teacher_id);
 const groups=DAY_NAMES.map((name,day)=>({name,rows:visible.filter(x=>x.day===day).sort((a,b)=>a.period-b.period||a.section_name.localeCompare(b.section_name,'ar'))})).filter(x=>x.rows.length);
 $('scheduleGrid').replaceChildren(...groups.map(g=>{const article=document.createElement('article');article.className='staff-card';const h=document.createElement('h3');h.textContent=g.name;const ul=document.createElement('ul');ul.className='record-list';for(const r of g.rows){const li=document.createElement('li');li.textContent='الحصة '+r.period+' — '+r.section_name+' — '+r.subject+' — '+r.teacher_name;ul.append(li)}article.append(h,ul);return article}));
 if(!groups.length){const p=document.createElement('p');p.textContent='لا توجد حصص في العرض الحالي';$('scheduleGrid').append(p);}
}
function scheduleFilters(){
 const rows=scheduleDraft||scheduleState?.entries||[];
 const prev=value('scheduleFilter');const choices=[['all','الجدول العام']];
 if(currentRole!=='teacher'){for(const [id,name] of new Map(rows.map(r=>[r.section_id,r.section_name])))choices.push(['s:'+id,'شعبة: '+name]);for(const [id,name] of new Map(rows.map(r=>[r.teacher_id,r.teacher_name])))choices.push(['t:'+id,'مدرس: '+name]);}else choices[0]=['all','جدولي'];
 options('scheduleFilter',choices);if(choices.some(x=>x[0]===prev))$('scheduleFilter').value=prev;renderScheduleRows();
}
function loadScheduleRule(){const r=scheduleRules[value('scheduleTeacher')]||{max:8,blocked:[]};$('scheduleMax').value=r.max;DAY_NAMES.forEach((_,i)=>$('blockedDay'+i).checked=r.blocked.includes(i))}
function renderTimetable(state){
 scheduleState=state&&Array.isArray(state.entries)?state:{revision:0,source:[],entries:[]};scheduleDraft=null;scheduleSettings=null;
 scheduleRules=Object.fromEntries(Object.entries(state?.settings?.rules||{}).filter(([k])=>state?.source?.some(x=>x.teacher_id===k)));
 $('scheduleForm').hidden=currentRole!=='manager';
 DAY_NAMES.forEach((_,i)=>$('scheduleDay'+i).value=state?.settings?.days?.[i]??DEFAULT_DAYS[i]);
 options('scheduleTeacher',[['','اختر المدرس'],...[...new Map((state?.source||[]).map(x=>[x.teacher_id,x.teacher_name]))]]);
 loadScheduleRule();$('scheduleRules').textContent=Object.keys(scheduleRules).length+' مدرس له قيد محفوظ في المسودة';
 $('scheduleNotice').textContent=state?.revision?(state.outdated?'جدول سابق — تغيرت التكليفات؛ يلزم إعادة التوليد':'الجدول المحفوظ سحابياً — مراجعة '+state.revision):'لا يوجد جدول منشور بعد';
 $('generationNotice').textContent='';scheduleFilters();
}
$('scheduleFilter').onchange=renderScheduleRows;
$('scheduleTeacher').onchange=loadScheduleRule;
$('scheduleRule').onclick=()=>{if(currentRole!=='manager'||busy||stale)return;const t=value('scheduleTeacher'),max=Number(value('scheduleMax'));if(!t||!Number.isInteger(max)||max<1||max>8)return status('اختر المدرس والحد اليومي');scheduleRules[t]={max,blocked:DAY_NAMES.map((_,i)=>i).filter(i=>$('blockedDay'+i).checked)};scheduleDraft=null;scheduleSettings=null;dirty=true;dirtyForm='scheduleForm';$('scheduleRules').textContent=Object.keys(scheduleRules).length+' مدرس له قيد في المسودة';$('generationNotice').textContent='تم تثبيت القيد؛ أعد التوليد';scheduleFilters();paint();};
$('generateSchedule').onclick=()=>run(async()=>{
 if(currentRole!=='manager'||stale||!online||dirtyForm&&dirtyForm!=='scheduleForm')return;
 const settings=currentSettings(),db=buildEngine(scheduleState.source,settings);$('generationNotice').textContent='جارٍ البحث عن جدول دون تعارض...';
 scheduleDraft=null;scheduleSettings=null;
 try{const result=await generateInWorker(db);scheduleDraft=normalizeResult(result,scheduleState.source);scheduleSettings=settings;dirty=true;dirtyForm='scheduleForm';$('generationNotice').textContent='مسودة تضم '+scheduleDraft.length+' حصة؛ لم تحفظ بعد';}
 catch(e){$('generationNotice').textContent=e.message;status(e.message);}
 scheduleFilters();
},{markStale:false});
let migrationFixture=null,migrationEpoch=0;
function clearMigration(){migrationEpoch++;migrationFixture=null;$('migrationFile').value='';$('migrationCounts').replaceChildren();$('migrationNotice').textContent='';}
function displayMigration(b){const counts=backupCounts(b);const labels={sections:'الشعب',students:'الطلبة',daily:'دوام يومي',lessons:'غياب حصص',teachers:'التدريسيون',subjects:'المواد',assignments:'التكليفات',timetable:'حصص الجدول',scores:'الدرجات',warnings:'الإنذارات'};$('migrationCounts').replaceChildren(...Object.entries(counts).map(([k,v])=>metric(labels[k],v)));try{migrationFixture=syntheticFixture(b);$('migrationNotice').textContent=(b.kind==='local'?'نسخة جدول محلية؛ لا تحتوي سجل الطلبة':'تصدير Masar')+' — المعاينة ناجحة، لم يُرسل الملف';}catch(e){migrationFixture=null;$('migrationNotice').textContent=e.message;}}
$('migrationFile').addEventListener('change',async()=>{if(currentRole!=='manager')return;const file=$('migrationFile').files?.[0],epoch=++migrationEpoch;migrationFixture=null;$('migrationCounts').replaceChildren();if(!file)return;try{if(file.size>25000000)throw Error('الملف أكبر من 25 ميغابايت');const raw=await file.text();if(epoch!==migrationEpoch||currentRole!=='manager')return;displayMigration(parseBackup(raw));}catch(e){if(epoch===migrationEpoch)$('migrationNotice').textContent=e.message;}});
$('migrationSample').onclick=()=>{if(currentRole!=='manager'||busy||stale||dirtyForm&&dirtyForm!=='migrationForm')return;clearMigration();displayMigration({kind:'masar',sections:[{}],students:[{},{}],attendance:[{period:0},{period:1}],teachers:[],subjects:[{}],assignments:[],timetable:[],scores:[],warnings:[]});dirty=true;dirtyForm='migrationForm';paint();};
function sectionName(id){return sectionRows.find(s=>s.id===id)?.label||'شعبة غير متاحة';}
function renderTransfer(){
 const row=activeRows(studentRows).find(s=>s.id===transferSelected);
 options('transferStudent',[['','اختر الطالب'],...activeRows(studentRows).map(s=>[s.id,s.display_name+' — '+sectionName(s.section_id)])]);
 $('transferStudent').value=row?.id||'';
 $('transferCurrent').textContent=row?'الشعبة الحالية: '+sectionName(row.section_id):'اختر طالبًا لعرض شعبته';
 options('transferDestination',[['','اختر الشعبة الجديدة'],...sectionRows.filter(s=>row&&s.id!==row.section_id).map(s=>[s.id,s.label])]);
 $('transferDestination').value='';
 list('transferHistory',row?transferRows.filter(t=>t.student_id===row.id).map(t=>'من '+sectionName(t.from_section)+' إلى '+sectionName(t.to_section)+' · '+new Date(t.moved_at).toLocaleString('ar-IQ')+' · '+t.reason):[]);
 if(row&&!$('transferHistory').children.length)list('transferHistory',['لا توجد عمليات نقل محملة لهذا الطالب']);
}
$('openTransfer').onclick=()=>{if(currentRole==='manager')showPage('transfer');};
$('backRegistry').onclick=()=>showPage('registry');
$('transferStudent').onchange=()=>{transferSelected=value('transferStudent');renderTransfer();$('transferReason').value='';$('transferResult').textContent='';};
function renderBatch(){
 batchContext={section:value('batchSection'),day:value('batchDay')};batchChoices=new Map();
 batchStudents=batchContext.section&&batchContext.day?activeRows(studentRows).filter(s=>s.section_id===batchContext.section):[];
 $('batchRows').replaceChildren(...batchStudents.map(st=>{
   const row=document.createElement('div');row.className='batch-row';
   const name=document.createElement('span');name.textContent=st.display_name;
   const sel=document.createElement('select');sel.setAttribute('aria-label','دوام '+st.display_name);
   sel.replaceChildren(new Option('دون تغيير',''),...Object.entries(ATTENDANCE_LABELS).map(([k,v])=>new Option(v,k)));
   const old=attendance.find(a=>a.student_id===st.id&&a.day===batchContext.day);sel.value=old?.status||'';
   if(old)batchChoices.set(st.id,old.status);
   sel.onchange=()=>{batchChoices.set(st.id,sel.value);batchSummary();};
   row.append(name,sel);return row;
 }));batchSummary();
}
function batchSummary(){
 const pending=attendanceChanges(batchStudents,attendance,batchContext.day,batchChoices).length;
 $('batchCount').textContent=batchStudents.length+' طالب · '+pending+' تعديل غير محفوظ'+(pending>100?' — الحد 100 لكل دفعة':'');
}
function switchBatch(){
 if(attendanceChanges(batchStudents,attendance,batchContext.day,batchChoices).length&&!confirm('تجاهل تعديلات الدوام غير المحفوظة؟')){$('batchSection').value=batchContext.section;$('batchDay').value=batchContext.day;return;}
 renderBatch();
}
$('batchSection').onchange=switchBatch;$('batchDay').onchange=switchBatch;
$('markPresent').onclick=()=>{
 if(!online||stale||busy||dirtyForm&&dirtyForm!=='batchForm')return;
 batchStudents.forEach((st,i)=>{if(!attendance.some(a=>a.student_id===st.id&&a.day===batchContext.day)&&!batchChoices.get(st.id)){batchChoices.set(st.id,'present');$('batchRows').children[i].children[1].value='present';}});
 dirty=true;dirtyForm='batchForm';batchSummary();paint();
};
function importList(){
 const section=value('importSection');if(!sectionRows.some(s=>s.id===section))throw Error('اختر الشعبة');
 const names=parseNames(value('importNames'));
 if(names.some(n=>studentRows.some(st=>st.section_id===section&&st.display_name.trim()===n)))throw Error('يوجد اسم مسجل في الشعبة؛ راجع التكرار');
 return names;
}
$('previewImport').onclick=()=>{try{$('importPreview').textContent=importList().join('، ')+' — '+importList().length+' طالب';}catch(e){$('importPreview').textContent=e.message;}};
$('importFile').onchange=async()=>{
 const f=$('importFile').files?.[0],context=school,session=c; if(!f)return;
 try{if(f.size>100000)throw Error('الملف كبير؛ استخدم CSV أصغر');const raw=await f.text();if(c!==session||school!==context||currentRole!=='manager')return;$('importNames').value=raw;dirty=true;dirtyForm='importForm';$('previewImport').onclick();paint();}catch(e){status(e.message);}
};
const formIds=['migrationForm','scheduleForm','staffForm','catalogForm','workloadForm','importForm','batchForm','gradeForm','attendanceForm','memberForm','assignForm','sectionForm','studentForm','renameForm','transferForm','lifecycleForm'];
const registryForms=['importForm','sectionForm','studentForm','renameForm','transferForm','lifecycleForm'];
let dirtyForm=null;
function paint(){
 $('connection').textContent=!online?'الاتصال منقطع — الحفظ معطل':stale?'يلزم تحديث السجلات قبل الحفظ':dirty?'مدخلات غير محفوظة — التحديث التلقائي متوقف':'متصل — السجلات محدثة';
 $('lastSync').textContent=lastSync?'آخر قراءة ناجحة: '+new Date(lastSync).toLocaleString('ar-IQ'):'لم تتم قراءة السجلات بعد';
 for(const el of document.querySelectorAll('button,select,input,textarea')){
  const owner=el.closest(formIds.map(id=>'#'+id).join(','));const write=!!owner;
  el.disabled=busy||(write&&dirtyForm!==null&&owner.id!==dirtyForm)||((el.id==='printCard'||el.id==='printDaily')&&(!online||stale||dirty))||(write&&(!online||stale))||(el.id==='refresh'&&!online)||(el.closest('#loginForm')&&!online);
 }
}
function clearDrafts(){for(const id of ['staffName','staffSpec','catalogName','workloadPeriods','subject','score','day','target','assignTarget','assignSubject','sectionLabel','studentName','renameName','transferReason','enrollmentReason','importNames','importFile','batchDay'])$(id).value='';$('importPreview').textContent='';batchChoices=new Map();batchStudents=[];batchContext={section:'',day:''};$('batchRows').replaceChildren();$('batchCount').textContent='';$('state').value='present';$('newRole').value='teacher';$('enabled').checked=true;$('assignEnabled').checked=true;dirty=false;dirtyForm=null;pendingStudentId=null;}
function clearRecords(){clearMigration();scheduleState=null;scheduleDraft=null;scheduleSettings=null;scheduleRules={};$('scheduleForm').hidden=true;$('scheduleGrid').replaceChildren();options('scheduleTeacher',[]);options('scheduleFilter',[]);$('scheduleNotice').textContent='';$('generationNotice').textContent='';$('scheduleRules').textContent='';staffCards=[];catalog=[];$('staffAdmin').hidden=true;$('staffCards').replaceChildren();list('subjectCatalog',[]);for(const id of ['staffTarget','workloadTeacher','workloadSection','workloadSubject'])options(id,[]);$('workloadCurrent').textContent='';document.body?.classList.remove('printing-card');document.body?.classList.remove('printing-daily');$('dailyPrintRows').replaceChildren();$('dailyHeading').textContent='';$('dailyMeta').textContent='';grades=[];attendance=[];studentRows=[];sectionRows=[];transferRows=[];studentHistory=[];transferSelected=null;options('sectionFilter',[]);options('statusFilter',[]);options('transferStudent',[]);options('transferDestination',[]);$('transferCurrent').textContent='';$('transferResult').textContent='';list('transferHistory',[]);currentRole=null;$('registryAdmin').hidden=true;options('studentSection',[]);options('importSection',[]);options('batchSection',[]);$('sectionOverview').replaceChildren();list('assignmentList',[]);$('printSchool').textContent='';clearCard();pageIds.forEach(id=>$(id).hidden=true);for(const id of ['navigation','quickLinks','metrics'])$(id).replaceChildren();$('schoolTitle').textContent='';$('studentSearch').value='';$('studentCount').textContent='';['students','gradeList','attendanceList','memberList','audit'].forEach(id=>list(id,[]));['gradeStudent','attendanceStudent','section'].forEach(id=>options(id,[]));$('role').textContent='';}
function reset(){page='home';clearDrafts();clearRecords();c=null;school=null;lastSync=null;stale=true;$('workspace').hidden=true;$('login').hidden=false;options('school',[]);$('email').value='';$('password').value='';paint();}
function canDiscard(){return !dirty||confirm('سيتم تجاهل المدخلات غير المحفوظة. متابعة؟');}
async function run(fn,{markStale=true}={}){
 if(busy)return;busy=true;paint();
 try{await fn();}catch(e){if(c&&!c.session()){reset();status('انتهت الجلسة؛ سجل الدخول مجددًا');}else{if(markStale){stale=true;if(e.status===403||e.code==='42501')clearRecords();}status(e.message);if(page==='transfer')$('transferResult').textContent=e.message;}}
 finally{busy=false;paint();}
}
async function refresh(target=school,{silent=false}={}){
 if(!online)throw Error('الاتصال منقطع');
 await c.verifySession();
 const schools=await c.list('schools');
 const chosen=schools.some(s=>s.id===target)?target:schools[0]?.id;
 const snapshot=chosen?await readSnapshot(c,chosen):null;
 if(!online)throw Error('انقطع الاتصال أثناء التحديث');
 const sameContext=chosen===school&&snapshot?.role===currentRole;const previousPage=sameContext?page:'home';const previousStudent=sameContext?selectedStudent:null;const previousSearch=sameContext?value('studentSearch'):'';const previousTransfer=sameContext?transferSelected:null;const previousSection=sameContext?value('sectionFilter'):'';const previousStatus=sameContext?value('statusFilter'):'active';const previousBatch=sameContext?{...batchContext}:{};clearRecords();clearDrafts();page=previousPage;selectedStudent=previousStudent;transferSelected=previousTransfer;$('studentSearch').value=previousSearch;options('school',schools.map(s=>[s.id,s.name]));school=chosen||null;$('school').value=school||'';
 if(!snapshot){stale=true;lastSync=null;status('لا توجد عضوية فعالة');return;}
 const {role,students,members,sections,audit}=snapshot;grades=snapshot.grades;attendance=snapshot.attendance;
 $('role').textContent=roles[role];const names=new Map(students.map(s=>[s.id,s.display_name]));
 for(const id of ['gradeStudent','attendanceStudent'])options(id,activeRows(students).map(s=>[s.id,s.display_name]));
 if(role!=='deputy'){list('gradeList',grades.length?grades.map(g=>(names.get(g.student_id)||'طالب')+' — '+g.subject+': '+g.score+' / 100'+(g.historical?' (قبل النقل)':'')):['لا توجد درجات مسجلة']);}
 if(role!=='teacher'){const labels=ATTENDANCE_LABELS;list('attendanceList',attendance.length?attendance.map(a=>(names.get(a.student_id)||'طالب')+' — '+a.day+' — '+(labels[a.status]||a.status)):['لا توجد سجلات دوام']);}
 if(role==='manager'){list('memberList',members.map(m=>m.user_id+' | '+roles[m.role]+' | '+(m.active?'فعال':'معطل')));options('section',sections.map(s=>[s.id,s.label]));list('assignmentList',(snapshot.assignments||[]).map(a=>a.user_id+' · '+(sections.find(sec=>sec.id===a.section_id)?.label||'شعبة')+' · '+a.subject));list('audit',audit.slice().sort((a,b)=>String(b.occurred_at).localeCompare(String(a.occurred_at))).slice(0,20).map(a=>a.occurred_at+' — '+a.action));}
 renderShell(snapshot,schools.find(s=>s.id===chosen).name);if(previousBatch.section&&sections.some(s=>s.id===previousBatch.section)){$('batchSection').value=previousBatch.section;$('batchDay').value=previousBatch.day;renderBatch();}$('sectionFilter').value=sections.some(s=>s.id===previousSection)?previousSection:'';$('statusFilter').value=previousStatus||'active';displayStudents();lastSync=Date.now();stale=false;if(!silent)status('تم تحميل السجلات المصرح بها');
}
function form(id,fn){$(id).onsubmit=e=>{e.preventDefault();run(fn);};}
form('loginForm',async()=>{if(!online)throw Error('الاتصال منقطع');try{c=createStagingClient({url:config.origin,key:config.key});await c.signIn(value('email'),value('password'));$('login').hidden=true;$('workspace').hidden=false;await refresh();}finally{$('password').value='';}});
$('logout').onclick=()=>{if(!canDiscard())return;run(async()=>{let remote=true;try{await c?.signOut();}catch{remote=false;}finally{reset();status(remote?'تم تسجيل الخروج':'تم مسح الجلسة من هذا الجهاز؛ تعذر تأكيد الخروج من الخادم');}})};
$('school').onchange=()=>{const target=value('school');$('school').value=school||'';if(canDiscard())run(()=>refresh(target));};
$('refresh').onclick=()=>{if(canDiscard())run(()=>refresh());};
function write(id,fn){form(id,async()=>{if(!online||stale)throw Error('حدّث السجلات قبل الحفظ');const required={migrationForm:'migration',scheduleForm:'timetable',staffForm:'staff',catalogForm:'staff',workloadForm:'staff',gradeForm:'grades',attendanceForm:'attendance',batchForm:'attendance',memberForm:'members',assignForm:'members'}[id];if([...registryForms,'migrationForm','scheduleForm','staffForm','catalogForm','workloadForm'].includes(id)?currentRole!=='manager':!pagesFor(currentRole).includes(required))throw Error('الصلاحية غير متاحة');if(dirtyForm&&dirtyForm!==id)throw Error('يوجد نموذج آخر لم يُحفظ؛ احفظه أو حدّث السجلات أولًا');await fn();dirty=false;dirtyForm=null;stale=true;status('تم الحفظ؛ جارٍ تحديث السجلات');try{await refresh();status('تم الحفظ وتحديث السجلات');if(id==='transferForm')$('transferResult').textContent='تم النقل وتحديث الشعبة والسجل';}catch(e){if(c?.session()){status('أكد الخادم الحفظ؛ تعذر تحديث العرض. حدّث السجلات.');clearDrafts();}else throw e;}});}
write('migrationForm',async()=>{if(!migrationFixture)throw Error('عاين الملف أولًا');if(!confirm('ستضاف سجلات وهمية إلى مدرسة الاختبار الحالية؛ لا تُرسل أي بيانات أصلية. متابعة؟'))throw Error('أُلغي الاختبار دون حفظ');const receipt=await c.rehearseBackup(school,migrationFixture);if(!receipt?.counts)throw Error('تعذر تأكيد نتيجة الاختبار');});
write('scheduleForm',async()=>{if(!scheduleDraft||!scheduleSettings||JSON.stringify(currentSettings())!==JSON.stringify(scheduleSettings))throw Error('ولّد الجدول بالإعدادات الحالية أولًا');await c.publishTimetable(school,scheduleState.revision,scheduleState.source_hash,scheduleSettings,scheduleDraft);});
write('staffForm',async()=>{
 const card=staffCards.find(x=>x.id===value('staffTarget')),name=value('staffName').trim(),spec=value('staffSpec').trim();
 if(!card||!name||!spec)throw Error('أكمل بيانات المدرس');await c.saveProfile(school,card.id,name,spec,card.revision);
});
write('catalogForm',async()=>{const label=value('catalogName').trim();if(!label||catalog.includes(label))throw Error('أدخل مادة جديدة');await c.addSubject(school,label);});
write('workloadForm',async()=>{
 const target=value('workloadTeacher'),section=value('workloadSection'),subj=value('workloadSubject'),periods=validPeriods(value('workloadPeriods'));
 if(!staffCards.some(x=>x.id===target)||!sectionRows.some(x=>x.id===section)||!catalog.includes(subj))throw Error('أكمل التكليف');
 const old=selectedWorkload();if(!old&&!confirm('إنشاء تكليف جديد يمنح المدرس صلاحية المادة والشعبة المحددتين؟'))throw Error('تم إلغاء التكليف');
 await c.saveWorkload(school,target,section,subj,periods,old?.revision??0);
});
write('gradeForm',async()=>{const student=value('gradeStudent'),subj=value('subject').trim(),score=Number(value('score'));if(!student||!subj||value('score').trim()===''||!Number.isFinite(score)||score<0||score>100)throw Error('أكمل بيانات الدرجة');const old=grades.find(g=>g.student_id===student&&g.subject===subj);await c.saveGrade(school,student,subj,score,old?.revision||0);});
write('attendanceForm',async()=>{const student=value('attendanceStudent'),day=value('day');if(!student||!day)throw Error('أكمل بيانات الدوام');const old=attendance.find(a=>a.student_id===student&&a.day===day);await c.saveAttendance(school,student,day,value('state'),old?.revision||0);});
write('importForm',async()=>{
 const names=importList();if(!confirm('استيراد '+names.length+' اسمًا وهميًا إلى الشعبة المحددة؟'))throw Error('تم إلغاء الاستيراد');
 const rows=names.map(student_name=>({student:crypto.randomUUID(),student_name}));
 await c.importStudents(school,value('importSection'),rows);
});
write('batchForm',async()=>{
 const rows=attendanceChanges(batchStudents,attendance,batchContext.day,batchChoices);
 if(!batchContext.day||!rows.length||rows.length>100)throw Error('حدد من 1 إلى 100 تعديل للحفظ');
 if(!confirm('حفظ '+rows.length+' سجل دوام لهذا اليوم؟'))throw Error('تم إلغاء الحفظ');
 await c.saveAttendanceBatch(school,batchContext.day,rows);
});
write('memberForm',()=>c.setMember(school,value('target').trim(),value('newRole'),$('enabled').checked));
write('assignForm',()=>c.setAssignment(school,value('assignTarget').trim(),value('section'),value('assignSubject').trim(),$('assignEnabled').checked));
write('sectionForm',async()=>{const label=value('sectionLabel').trim();if(!label||label.length>80)throw Error('أدخل اسم الشعبة');await c.addSection(school,label);});
write('studentForm',async()=>{const name=value('studentName').trim(),section=value('studentSection');if(!name||name.length>160||!sectionRows.some(s=>s.id===section))throw Error('أكمل بيانات الطالب والشعبة');pendingStudentId??=crypto.randomUUID();await c.addStudent(school,pendingStudentId,section,name);});
write('renameForm',async()=>{const row=studentRows.find(s=>s.id===selectedStudent),name=value('renameName').trim();if(!row||!name||name.length>160||!Number.isInteger(row.revision)||row.revision<1)throw Error('حدّث السجلات وتحقق من الاسم');await c.editStudent(school,row.id,name,enrollment(row),row.revision,'تعديل اسم الطالب');});
write('lifecycleForm',async()=>{const row=studentRows.find(s=>s.id===selectedStudent),next=value('enrollmentState'),note=value('enrollmentReason').trim();
 if(!row||!Object.hasOwn(enrollmentLabels,next)||next===enrollment(row)||!note||note.length>240)throw Error('اختر حالة مختلفة وأدخل سبب التغيير');
 await c.editStudent(school,row.id,row.display_name,next,row.revision,note);
});
const submitLifecycle=$('lifecycleForm').onsubmit;
$('lifecycleForm').onsubmit=e=>{e.preventDefault();if(currentRole!=='manager'||busy||stale||!online)return;const row=studentRows.find(s=>s.id===selectedStudent),next=value('enrollmentState');if(row&&next!==enrollment(row)&&confirm('تغيير حالة '+row.display_name+' إلى '+enrollmentLabels[next]+'؟ ستبقى السجلات السابقة محفوظة.'))submitLifecycle(e);};
write('transferForm',async()=>{const row=activeRows(studentRows).find(s=>s.id===value('transferStudent')),destination=value('transferDestination'),note=value('transferReason').trim();
 if(!row||!sectionRows.some(s=>s.id===destination)||row.section_id===destination||!note||note.length>240||!Number.isInteger(row.revision))throw Error('أكمل الطالب والشعبة الجديدة وسبب النقل');
 transferSelected=row.id;await c.transferStudent(school,row.id,destination,row.revision,note);
});
$('printCard').onclick=()=>{if(!selectedStudent||stale||dirty||!online||busy||!c?.session()||!pagesFor(currentRole).includes('registry'))return;document.body.classList.add('printing-card');try{window.print();}catch{document.body.classList.remove('printing-card');status('تعذرت الطباعة');}};
const submitTransfer=$('transferForm').onsubmit;
$('transferForm').onsubmit=e=>{e.preventDefault();if(currentRole!=='manager'||busy||stale||!online)return;const row=activeRows(studentRows).find(s=>s.id===value('transferStudent')),dest=value('transferDestination');if(row&&dest&&dest!==row.section_id&&!confirm('نقل '+row.display_name+' من '+sectionName(row.section_id)+' إلى '+sectionName(dest)+'؟ تبقى السجلات السابقة محفوظة.'))return;submitTransfer(e);};
$('printDaily').onclick=()=>{
 if(!online||stale||dirty||busy||!c?.session()||!pagesFor(currentRole).includes('attendance')||!batchStudents.length)return;
 $('dailyHeading').textContent=$('schoolTitle').textContent+' — كشف الدوام اليومي';
 $('dailyMeta').textContent=sectionName(batchContext.section)+' · '+batchContext.day;
 $('dailyPrintRows').replaceChildren(...batchStudents.map((st,i)=>{const tr=document.createElement('tr');const saved=attendance.find(a=>a.student_id===st.id&&a.day===batchContext.day);for(const val of [String(i+1),st.display_name,ATTENDANCE_LABELS[saved?.status]||'غير مسجل']){const td=document.createElement('td');td.textContent=val;tr.append(td);}return tr;}));
 document.body.classList.add('printing-daily');try{window.print();}finally{document.body.classList.remove('printing-daily');$('dailyPrintRows').replaceChildren();}
};
for(const id of formIds)for(const event of ['input','change'])$(id).addEventListener(event,()=>{
 if(id==='scheduleForm'){scheduleDraft=null;scheduleSettings=null;$('generationNotice').textContent='تغيرت المدخلات؛ أعد التوليد';scheduleFilters();}
 if(id==='batchForm'){const changed=attendanceChanges(batchStudents,attendance,batchContext.day,batchChoices).length>0;if(changed){dirty=true;dirtyForm=id;}else if(dirtyForm===id){dirty=false;dirtyForm=null;}paint();return;}
 dirty=true;dirtyForm??=id;paint();
});
function auto(){if(c&&!c.session()&&!busy){reset();status('انتهت الجلسة؛ سجل الدخول مجددًا');return;}if(shouldSync({online,visible:document.visibilityState==='visible',busy,dirty,authenticated:!!c?.session()}))run(()=>refresh(school,{silent:true}));}
window.addEventListener('afterprint',()=>document.body.classList.remove('printing-card'));
window.addEventListener('offline',()=>{online=false;stale=true;paint();status('الاتصال منقطع. لم تُجدول أي عمليات حفظ.');});
window.addEventListener('online',()=>{online=true;stale=true;paint();auto();});
document.addEventListener('visibilitychange',auto);
setInterval(auto,60000);
paint();




