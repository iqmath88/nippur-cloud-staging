import assert from 'node:assert/strict';
import {createStagingClient} from '../client.mjs';
import {readSnapshot,shouldSync} from '../sync.mjs';
const url='https://jkjhsfycvbudzyniyhuu.supabase.co',key='sb_publishable_TEST';
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
let clock=1000,mode='good',calls=[];
const fetcher=async(u,o)=>{
 calls.push({u,o});
 if(mode==='offline')throw new TypeError('offline');
 if(mode==='timeout')return new Promise((_,rej)=>o.signal.addEventListener('abort',()=>rej(Error('abort')),{once:true}));
 if(mode==='unauth')return response({},401);
 if(u.includes('/token?'))return response({access_token:'test-token',expires_in:60});
 if(u.endsWith('/user'))return response({id:'teacher'});
 if(u.includes('logout'))return response(null,204);
 if(mode==='conflict')return response({code:'40001'},409);
 if(u.includes('rpc'))return response(1);
 return response([]);
};
const c=createStagingClient({url,key,fetcher,now:()=>clock,timeoutMs:25});
await c.signIn('teacher@example.com','test');assert.equal(c.session().id,'teacher');
assert.equal(calls[0].o.headers.Authorization,undefined);assert.equal(calls[1].o.headers.Authorization,'Bearer test-token');assert.ok(calls.every(x=>x.o.cache==='no-store'));
await c.verifySession();mode='offline';await assert.rejects(()=>c.saveGrade('s','t','math',90,0),e=>e.code==='NETWORK');assert.equal(calls.filter(x=>x.u.includes('rpc')).length,1);assert.equal(c.session().id,'teacher');
mode='timeout';await assert.rejects(()=>c.list('schools'),e=>e.code==='NETWORK');mode='conflict';await assert.rejects(()=>c.saveGrade('s','t','math',90,0),e=>e.code==='40001');assert.equal(calls.filter(x=>x.u.includes('rpc')).length,2);
mode='good';clock=62000;assert.equal(c.session(),null);await assert.rejects(()=>c.list('schools'));
await c.signIn('teacher@example.com','test');mode='unauth';await assert.rejects(()=>c.verifySession());assert.equal(c.session(),null);
mode='good';await c.signIn('teacher@example.com','test');mode='offline';await assert.rejects(()=>c.signOut());assert.equal(c.session(),null);
mode='good';await c.signIn('teacher@example.com','test');await c.signOut();assert.equal(c.session(),null);
assert.throws(()=>createStagingClient({url:'https://example.com',key,fetcher}));
assert.throws(()=>createStagingClient({url,key:'sb_secret_123',fetcher}));
const valid={online:true,visible:true,busy:false,dirty:false,authenticated:true};assert.equal(shouldSync(valid),true);
for(const [k,v] of Object.entries(valid))assert.equal(shouldSync({...valid,[k]:!v}),false);
for(const role of ['manager','deputy','teacher']){
 const requested=[];const mock={readTimetable:async()=>({}),session:()=>({id:'u'}),list:async(t,s)=>{assert.equal(s,'school-a');requested.push(t);return t==='members'?[{user_id:'u',active:true,role}]:[];}};
 assert.equal((await readSnapshot(mock,'school-a')).role,role);
 assert.equal(requested.includes('grades'),role!=='deputy');assert.equal(requested.includes('attendance'),role!=='teacher');assert.equal(requested.includes('audit'),role==='manager');assert.equal(requested.includes('student_history'),role==='manager');assert.equal(requested.includes('sections'),true);
}
let called=[];assert.equal(await readSnapshot({session:()=>({id:'u'}),readTimetable:async()=>null,list:async(t)=>{called.push(t);return []}},'school-a'),null);assert.deepEqual(called,['members']);
await assert.rejects(()=>readSnapshot({session:()=>({id:'u'}),readTimetable:async()=>null,list:async(t)=>{if(t==='members')return [{user_id:'u',active:true,role:'manager'}];throw Error('network');}},'school-a'));
console.log('PASS: endpoint, login, session expiry, 401, offline logout, timeout, no automatic retry, revision conflict, sync gating, role snapshot');

