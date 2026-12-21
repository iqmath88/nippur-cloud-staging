// Staging-only transport. No persistence of credentials or auth tokens.
export function createStagingClient({url,key,fetcher=globalThis.fetch}) {
 const origin=new URL(url);
 if(origin.href!=="https://jkjhsfycvbudzyniyhuu.supabase.co/") throw Error('Only the approved staging origin is allowed');
 if(typeof key!=='string'||!key) throw Error('Missing local public key');
 if(!key.startsWith('sb_publishable_')){try{if(JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role!=='anon')throw Error();}catch{throw Error('Only the local public/anon key is permitted');}}
 const allowed=new Set(['schools','members','sections','students','assignments','grades','attendance','audit']);
 let access=null,identity=null,epoch=0;
 const clear=()=>{access=null;identity=null;++epoch;};
 async function call(path,{method='GET',body,token,signal}={}) {
  const res=await fetcher(origin.origin+path,{method,headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal,cache:'no-store',redirect:'error'});
  const data=await res.json().catch(()=>null);
  if(!res.ok){const e=Error(res.status===401?'انتهت الجلسة أو بيانات الدخول غير صحيحة':res.status===403?'الصلاحية غير متاحة':data?.code==='40001'?'تغير السجل؛ أعد تحميله قبل الحفظ':'تعذر تنفيذ الطلب');e.status=res.status;e.code=data?.code;throw e;}
  return data;
 }
 const requireSession=()=>{if(!access)throw Error('سجل الدخول أولاً');return {token:access,generation:epoch};};
 async function authorized(path,options={}){
  const s=requireSession();try{const result=await call(path,{...options,token:s.token});if(s.generation!==epoch)throw Error('انتهت الجلسة');return result;}catch(e){if(e.status===401&&s.generation===epoch)clear();throw e;}
 }
 return Object.freeze({
  async signIn(email,password){clear();const generation=epoch;const session=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});if(!session?.access_token||generation!==epoch)throw Error('تعذر بدء الجلسة');const user=await call('/auth/v1/user',{token:session.access_token});if(!user?.id||generation!==epoch)throw Error('تعذر التحقق من الحساب');access=session.access_token;identity={id:user.id};return {...identity};},
  session:()=>identity?{...identity}:null,
  async signOut(){const token=access;clear();if(token)await call('/auth/v1/logout?scope=local',{method:'POST',token});},
  async list(table,school){if(!allowed.has(table))throw Error('Unknown table');const q=new URLSearchParams({select:'*'});if(table!=='schools'){if(!school)throw Error('اختر المدرسة');q.set('school_id','eq.'+school);}return authorized('/rest/v1/n62_'+table+'?'+q);},
  async setMember(s,target,new_role,enabled){return authorized('/rest/v1/rpc/n62_set_member',{method:'POST',body:{s,target,new_role,enabled}});},
  async setAssignment(s,target,section,subj,enabled){return authorized('/rest/v1/rpc/n62_set_assignment',{method:'POST',body:{s,target,section,subj,enabled}});},
  async saveGrade(s,student,subj,value,expected){return authorized('/rest/v1/rpc/n62_save_grade',{method:'POST',body:{s,student,subj,value,expected}});},
  async saveAttendance(s,student,d,state,expected){return authorized('/rest/v1/rpc/n62_save_attendance',{method:'POST',body:{s,student,d,state,expected}});}
 });
}
