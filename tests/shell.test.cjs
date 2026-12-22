const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.slice(1).split('?')[0];if(!['index.html','icon-192.png','style.css','ui.mjs','client.mjs','sync.mjs','shell.mjs','student-card.mjs','batch.mjs','staff.mjs','timetable.mjs','timetable-worker.js','migration-preview.mjs','config.mjs'].includes(name)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.png')?'image/png':(name.endsWith('.mjs')||name.endsWith('.js'))?'text/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(path.join(root,name)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 let browser;
 try{browser=await engine.launch(name==='Chromium'?{...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']}:{});}catch(e){if(name==='WebKit'&&/Executable doesn't exist|missing dependencies/i.test(e.message)){console.log('SKIP WebKit: browser unavailable');continue;}throw e;}
 try{
 for(const role of ['manager','deputy','teacher']){
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});
 const page=await context.newPage();const errors=[],calls=[];let schedule={revision:0,entries:[],settings:null},profiles=[],subjects=[],workloads=[],assignments=[],record=[],roster=[{id:'a',section_id:'sec',display_name:'طالب وهمي أ'},{id:'b',section_id:'sec',display_name:'طالب وهمي ب'}];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://jkjhsfycvbudzyniyhuu.supabase.co/**',async route=>{
 const url=new URL(route.request().url());const p=url.pathname;calls.push(p);
 const data=p.endsWith('/token')?{access_token:'fake',expires_in:3600}:p.endsWith('/user')?{id:'u'}:p.endsWith('/n62_schools')?[{id:'s',name:'مدرسة اختبار أ'}]:p.endsWith('/n62_members')?[{user_id:'u',active:true,role},...(role==='manager'?[{user_id:'t',role:'teacher',active:true}]:[])]:p.endsWith('/n74_rehearse_backup')?((b)=>{assert.equal(role,'manager');assert.deepEqual(b,{s:'s',sections:1,students:2,subjects:1,daily:1,lessons:1});return {already_imported:false,counts:b};})(route.request().postDataJSON()):p.endsWith('/n73_read_timetable')?{...schedule,source_hash:'hash',source:role==='manager'?workloads.map(w=>({teacher_id:w.user_id,section_id:w.section_id,subject:w.subject,weekly_periods:w.weekly_periods,teacher_name:'مدرس اختبار',section_name:'أ'})):[]}:p.endsWith('/n73_publish_timetable')?((b)=>{assert.equal(role,'manager');assert.equal(b.entries.length,5);schedule={revision:1,entries:b.entries,settings:b.settings};return 1;})(route.request().postDataJSON()):p.endsWith('/n62_staff_profiles')?profiles:p.endsWith('/n62_subjects')?subjects:p.endsWith('/n62_workloads')?workloads:p.endsWith('/n62_assignments')?assignments:p.endsWith('/n72_save_profile')?((b)=>{profiles=[{user_id:b.target,display_name:b.teacher_name,specialization:b.spec,revision:1}];return 1;})(route.request().postDataJSON()):p.endsWith('/n72_add_subject')?((b)=>{subjects=[{label:b.label}];return b.label;})(route.request().postDataJSON()):p.endsWith('/n72_save_workload')?((b)=>{assignments=[{user_id:b.target,section_id:b.section,subject:b.subj}];workloads=[{...assignments[0],weekly_periods:b.periods,revision:1}];return 1;})(route.request().postDataJSON()):p.endsWith('/n62_students')?roster:p.endsWith('/n62_sections')?[{id:'sec',label:'أ'}]:p.endsWith('/n71_import_students')?((b)=>{roster.push(...b.rows.map(r=>({id:r.student,section_id:b.section,display_name:r.student_name})));return b.rows.length;})(route.request().postDataJSON()):p.endsWith('/n71_save_attendance_batch')?((b)=>{for(const r of b.rows){record=record.filter(x=>x.student_id!==r.student||x.day!==b.d);record.push({student_id:r.student,day:b.d,status:r.state,revision:r.expected+1});}return b.rows.length;})(route.request().postDataJSON()):p.endsWith('/n62_attendance')?record:p.endsWith('/n62_save_attendance')?(record=[{student_id:'a',day:'2026-12-22',status:'absent',revision:1}],1):[];
 await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify(data)});
 });
 await page.goto(origin);await page.locator('#email').fill('test@example.com');await page.locator('#password').fill('test');await page.locator('#loginForm button').click();
 await page.locator('#home').waitFor({state:'visible'});
 assert.equal(await page.locator('#schoolTitle').innerText(),'مدرسة اختبار أ');
 const nav=page.locator('#navigation');assert.equal(await nav.locator('button').count(),role==='manager'?8:role==='teacher'?5:4);
 assert.equal(await nav.locator('[data-page="grades"]').count(),role==='deputy'?0:1);
 assert.equal(await nav.locator('[data-page="attendance"]').count(),role==='teacher'?0:1);
 assert.equal(await nav.locator('[data-page="members"]').count(),role==='manager'?1:0);
 assert.equal(await nav.locator('[data-page="staff"]').count(),role==='deputy'?0:1);
 if(role!=='deputy'){
 await nav.locator('[data-page="staff"]').click();assert.equal(await page.locator('#staffAdmin').isVisible(),role==='manager');
 if(role==='manager'){
 await page.locator('#staffAdmin details').nth(0).locator('summary').click();
 await page.locator('#staffTarget').selectOption('t');await page.locator('#staffName').fill('مدرس اختبار');await page.locator('#staffSpec').fill('رياضيات');await page.locator('#staffForm button').click();await page.locator('#staffCards').getByText('مدرس اختبار',{exact:true}).waitFor();
 await page.locator('#staffAdmin details').nth(1).locator('summary').evaluate(el=>el.parentElement.open) || await page.locator('#staffAdmin details').nth(1).locator('summary').click();
 await page.locator('#catalogName').fill('رياضيات');await page.locator('#catalogForm button').click();await page.locator('#subjectCatalog').getByText('رياضيات',{exact:true}).waitFor();
 await page.locator('#staffAdmin details').nth(2).locator('summary').click();
 await page.locator('#workloadTeacher').selectOption('t');await page.locator('#workloadSection').selectOption('sec');await page.locator('#workloadSubject').selectOption('رياضيات');await page.locator('#workloadPeriods').fill('5');
 page.once('dialog',d=>d.accept());await page.locator('#workloadForm button').click();await page.locator('#staffCards').getByText('5 حصة أسبوعيًا محددة',{exact:true}).waitFor();
 }else{assert.equal(await page.locator('#staffCards article').count(),1);}
 }
 await nav.locator('[data-page="timetable"]').click();assert.equal(await page.locator('#scheduleForm').isVisible(),role==='manager');
 if(role==='manager'){
 await page.locator('#generateSchedule').click();await page.locator('#generationNotice').filter({hasText:'مسودة تضم 5 حصة'}).waitFor();
 await page.locator('#publishSchedule').click();await page.locator('#scheduleNotice').filter({hasText:'مراجعة 1'}).waitFor();assert.equal(await page.locator('#scheduleGrid li').count(),5);
 }
 assert.equal(await nav.locator('[data-page="migration"]').count(),role==='manager'?1:0);
 if(role==='manager'){
 await nav.locator('[data-page="migration"]').click();await page.locator('#migrationSample').click();assert.match(await page.locator('#migrationNotice').innerText(),/المعاينة ناجحة/);
 page.once('dialog',d=>d.accept());await page.locator('#migrationRun').click();
 await page.locator('#status').filter({hasText:'تم الحفظ وتحديث السجلات'}).waitFor();
 assert.ok(calls.includes('/rest/v1/rpc/n74_rehearse_backup'));
 }
 await nav.locator('[data-page="registry"]').click();await page.locator('#studentSearch').fill('وهمي ب');assert.equal(await page.locator('#students li').count(),1);await page.locator('#students button').click();await page.locator('#studentCard').waitFor();assert.equal(await page.locator('#cardName').innerText(),'طالب وهمي ب');assert.equal(await page.locator('#cardGrades').isVisible(),role!=='deputy');assert.equal(await page.locator('#cardAttendance').isVisible(),role!=='teacher');
 if(role==='manager'){
 await page.locator('#registryAdmin details').nth(1).locator('summary').click();
 await page.locator('#importNames').fill('اسم الطالب\nطالب دفعة جديد');await page.locator('#previewImport').click();assert.match(await page.locator('#importPreview').innerText(),/طالب دفعة جديد/);
 page.once('dialog',d=>d.accept());await page.locator('#importForm button[type=submit],#importForm button:not([type])').click();
 await page.locator('#status').filter({hasText:'تم الحفظ وتحديث السجلات'}).waitFor();assert.ok(roster.some(x=>x.display_name==='طالب دفعة جديد'));
 }
 if(role!=='teacher'){
 await nav.locator('[data-page="attendance"]').click();await page.locator('#batchSection').selectOption('sec');await page.locator('#batchDay').fill('2026-12-21');await page.locator('#markPresent').click();
 assert.match(await page.locator('#batchCount').innerText(),/تعديل غير محفوظ/);
 page.once('dialog',d=>d.accept());await page.locator('#batchSave').click();await page.locator('#status').filter({hasText:'تم الحفظ وتحديث السجلات'}).waitFor();assert.equal(record.filter(x=>x.day==='2026-12-21').length,roster.length);
 await nav.locator('[data-page="attendance"]').click();await page.locator('#day').fill('2026-12-22');await page.locator('#state').selectOption('absent');
 await nav.locator('[data-page="home"]').click();await nav.locator('[data-page="attendance"]').click();assert.equal(await page.locator('#day').inputValue(),'2026-12-22');assert.equal(await page.locator('#state').inputValue(),'absent');
 await page.locator('#attendanceForm button').click();await page.locator('#attendanceList').getByText('غائب',{exact:false}).waitFor();assert.match(await page.locator('#attendanceList').innerText(),/غائب/);
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(calls.includes('/rest/v1/n62_grades'),role!=='deputy');assert.equal(calls.includes('/rest/v1/n62_attendance'),role!=='teacher');assert.equal(calls.includes('/rest/v1/n62_audit'),role==='manager');
 await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});assert.equal(await page.locator('#students li').count(),0);assert.equal(await nav.locator('button').count(),0);
 assert.deepEqual(errors,[]);await context.close();console.log('PASS '+name+' '+role+' navigation, permissions, search, logout, layout'+(role!=='teacher'?', draft preservation and attendance save':''));
 }
 }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());

