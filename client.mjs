// Staging-only transport. No persistence of credentials or auth tokens.
export function createStagingClient({url,key,fetcher=globalThis.fetch,timeoutMs=12000,now=()=>Date.now()}) {
 const origin=new URL(url);
 if(origin.href!=="https://jkjhsfycvbudzyniyhuu.supabase.co/") throw Error('Only the approved staging origin is allowed');
 if(typeof key!=='string'||!key) throw Error('Missing local public key');
 if(!key.startsWith('sb_publishable_')){try{if(JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role!=='anon')throw Error();}catch{throw Error('Only the local public/anon key is permitted');}}
 const allowed=new Set(['schools','members','sections','students','assignments','grades','attendance','audit','transfers','student_history','staff_profiles','subjects','workloads']);
 let access=null,identity=null,expires=0,epoch=0;
 const clear=()=>{access=null;identity=null;expires=0;++epoch;};
 async function call(path,{method='GET',body,token,signal}={}) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  let res,data;
  try{
   res=await fetcher(origin.origin+path,{method,headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal,cache:'no-store',redirect:'error'});
   data=await res.json().catch(()=>null);
  }catch{const e=Error(method==='GET'?'تعذر الاتصال بالسحابة؛ أعد المحاولة':'لم يتم تأكيد نتيجة الطلب؛ تحقق قبل إعادة الإرسال');e.code='NETWORK';throw e;}finally{clearTimeout(timer);}
  if(res.ok&&data===null&&!path.startsWith('/auth/v1/logout')){const e=Error('رد غير صالح من السحابة');e.code='NETWORK';throw e;}
  if(!res.ok){const e=Error(res.status===401?'انتهت الجلسة أو بيانات الدخول غير صحيحة':data?.code==='40001'?'تغير السجل؛ أعد تحميله قبل الحفظ':res.status===403?'الصلاحية غير متاحة':data?.code==='23505'?'السجل موجود مسبقًا':data?.code==='22023'?'تحقق من المدخلات':'تعذر تنفيذ الطلب');e.status=res.status;e.code=data?.code;throw e;}
  return data;
 }
 const requireSession=()=>{if(access&&now()>=expires)clear();if(!access)throw Error('انتهت الجلسة؛ سجل الدخول مجددًا');return {token:access,generation:epoch};};
 async function authorized(path,options={}){
  const s=requireSession();try{const result=await call(path,{...options,token:s.token});if(s.generation!==epoch)throw Error('انتهت الجلسة');return result;}catch(e){if(e.status===401&&s.generation===epoch)clear();throw e;}
 }
 return Object.freeze({
  async signIn(email,password){clear();const generation=epoch;const session=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});if(!session?.access_token||generation!==epoch)throw Error('تعذر بدء الجلسة');const user=await call('/auth/v1/user',{token:session.access_token});if(!user?.id||generation!==epoch)throw Error('تعذر التحقق من الحساب');if(!Number.isFinite(session.expires_in)||session.expires_in<=0)throw Error('مدة الجلسة غير صالحة');access=session.access_token;expires=now()+session.expires_in*1000;identity={id:user.id};return {...identity};},
  session:()=>{if(access&&now()>=expires)clear();return identity?{...identity}:null;},
  async verifySession(){const user=await authorized('/auth/v1/user');if(!identity||user?.id!==identity.id){clear();throw Error('انتهت الجلسة');}return {...identity};},
  async signOut(){const token=access;clear();if(token)await call('/auth/v1/logout?scope=local',{method:'POST',token});},
  async list(table,school){if(!allowed.has(table))throw Error('Unknown table');const q=new URLSearchParams({select:'*'});if(table==='student_history')q.set('order','occurred_at.desc,revision.desc');if(table==='transfers')q.set('order','moved_at.desc,revision.desc');if(table!=='schools'){if(!school)throw Error('اختر المدرسة');q.set('school_id','eq.'+school);}return authorized('/rest/v1/n62_'+table+'?'+q);},
  async setMember(s,target,new_role,enabled){return authorized('/rest/v1/rpc/n62_set_member',{method:'POST',body:{s,target,new_role,enabled}});},
  async setAssignment(s,target,section,subj,enabled){return authorized('/rest/v1/rpc/n62_set_assignment',{method:'POST',body:{s,target,section,subj,enabled}});},
  async saveProfile(s,target,teacher_name,spec,expected){return authorized('/rest/v1/rpc/n72_save_profile',{method:'POST',body:{s,target,teacher_name,spec,expected}});},
  async addSubject(s,label){return authorized('/rest/v1/rpc/n72_add_subject',{method:'POST',body:{s,label}});},
  async rehearseBackup(s,counts){return authorized('/rest/v1/rpc/n74_rehearse_backup',{method:'POST',body:{s,...counts}});},
  async readTimetable(s){return authorized('/rest/v1/rpc/n73_read_timetable',{method:'POST',body:{s}});},
  async publishTimetable(s,expected,source_hash,settings,entries){return authorized('/rest/v1/rpc/n73_publish_timetable',{method:'POST',body:{s,expected,source_hash,settings,entries}});},
  async saveWorkload(s,target,section,subj,periods,expected){return authorized('/rest/v1/rpc/n72_save_workload',{method:'POST',body:{s,target,section,subj,periods,expected}});},
  async addSection(s,label){return authorized('/rest/v1/rpc/n68_add_section',{method:'POST',body:{s,label}});},
  async addStudent(s,student,section,student_name){return authorized('/rest/v1/rpc/n68_add_student',{method:'POST',body:{s,student,section,student_name}});},
  async renameStudent(s,student,student_name,expected){return authorized('/rest/v1/rpc/n68_rename_student',{method:'POST',body:{s,student,student_name,expected}});},
  async editStudent(s,student,student_name,new_status,expected,note){return authorized('/rest/v1/rpc/n70_edit_student',{method:'POST',body:{s,student,student_name,new_status,expected,note}});},
  async transferStudent(s,student,destination,expected,note){return authorized('/rest/v1/rpc/n69_transfer_student',{method:'POST',body:{s,student,destination,expected,note}});},
  async saveGrade(s,student,subj,value,expected){return authorized('/rest/v1/rpc/n62_save_grade',{method:'POST',body:{s,student,subj,value,expected}});},
  async importStudents(s,section,rows){return authorized('/rest/v1/rpc/n71_import_students',{method:'POST',body:{s,section,rows}});},
  async saveAttendanceBatch(s,d,rows){return authorized('/rest/v1/rpc/n71_save_attendance_batch',{method:'POST',body:{s,d,rows}});},
  async saveAttendance(s,student,d,state,expected){return authorized('/rest/v1/rpc/n62_save_attendance',{method:'POST',body:{s,student,d,state,expected}});}
 });
}



