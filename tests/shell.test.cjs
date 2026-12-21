const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.slice(1);if(!['index.html','icon-192.png','style.css','ui.mjs','client.mjs','sync.mjs','shell.mjs','student-card.mjs','config.mjs'].includes(name)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.png')?'image/png':name.endsWith('.mjs')?'text/javascript':name.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(path.join(root,name)));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 let browser;
 try{browser=await engine.launch(name==='Chromium'?{...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']}:{});}catch(e){if(name==='WebKit'&&/Executable doesn't exist|missing dependencies/i.test(e.message)){console.log('SKIP WebKit: browser unavailable');continue;}throw e;}
 try{
 for(const role of ['manager','deputy','teacher']){
 const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});
 const page=await context.newPage();const errors=[],calls=[];let record=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://jkjhsfycvbudzyniyhuu.supabase.co/**',async route=>{
 const url=new URL(route.request().url());const p=url.pathname;calls.push(p);
 const data=p.endsWith('/token')?{access_token:'fake',expires_in:3600}:p.endsWith('/user')?{id:'u'}:p.endsWith('/n62_schools')?[{id:'s',name:'مدرسة اختبار أ'}]:p.endsWith('/n62_members')?[{user_id:'u',active:true,role}]:p.endsWith('/n62_students')?[{id:'a',display_name:'طالب وهمي أ'},{id:'b',display_name:'طالب وهمي ب'}]:p.endsWith('/n62_attendance')?record:p.endsWith('/n62_save_attendance')?(record=[{student_id:'a',day:'2026-12-22',status:'absent',revision:1}],1):[];
 await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify(data)});
 });
 await page.goto(origin);await page.locator('#email').fill('test@example.com');await page.locator('#password').fill('test');await page.locator('#loginForm button').click();
 await page.locator('#home').waitFor({state:'visible'});
 assert.equal(await page.locator('#schoolTitle').innerText(),'مدرسة اختبار أ');
 const nav=page.locator('#navigation');assert.equal(await nav.locator('button').count(),role==='manager'?5:3);
 assert.equal(await nav.locator('[data-page="grades"]').count(),role==='deputy'?0:1);
 assert.equal(await nav.locator('[data-page="attendance"]').count(),role==='teacher'?0:1);
 assert.equal(await nav.locator('[data-page="members"]').count(),role==='manager'?1:0);
 await nav.locator('[data-page="registry"]').click();await page.locator('#studentSearch').fill('وهمي ب');assert.equal(await page.locator('#students li').count(),1);await page.locator('#students button').click();await page.locator('#studentCard').waitFor();assert.equal(await page.locator('#cardName').innerText(),'طالب وهمي ب');assert.equal(await page.locator('#cardGrades').isVisible(),role!=='deputy');assert.equal(await page.locator('#cardAttendance').isVisible(),role!=='teacher');
 if(role!=='teacher'){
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
