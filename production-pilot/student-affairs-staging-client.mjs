import {prepareStudentDraft,prepareWarningDraft} from './student-warning-workflow.mjs';
const origin='https://jkjhsfycvbudzyniyhuu.supabase.co';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createStudentAffairsStagingClient({key,getSession,fetcher=globalThis.fetch}={}){
 if(typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||typeof getSession!=='function')throw Error('إعداد اختبار غير صالح');
 let pending=false;
 async function call(name,args){
 if(pending)throw Error('عملية قيد التنفيذ');
 pending=true;
 try{
 const session=await getSession();
 if(session?.projectRef!=='jkjhsfycvbudzyniyhuu'||typeof session.access_token!=='string'||!session.access_token)throw Error('يلزم تسجيل الدخول إلى بيئة الاختبار');
 const response=await fetcher(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error(response.status===401||response.status===403?'لا توجد صلاحية للعملية':'تعذر تأكيد العملية؛ تحقق من السجل قبل إعادة المحاولة');
 const id=await response.json();
 if(typeof id!=='string'||!uuid.test(id))throw Error('تعذر تأكيد الحفظ');
 return id;
 }finally{pending=false;}
 }
 return Object.freeze({
 register(input){const d=prepareStudentDraft(input);if(!uuid.test(d.section_id)||!uuid.test(d.academic_year_id))throw Error('معرف غير صالح');return call('n80_staging_register_student',{p_name:d.full_name,p_section:d.section_id,p_year:d.academic_year_id});},
 issue(input,year){const d=prepareWarningDraft(input);if(!uuid.test(d.student_id)||!uuid.test(year?.id)||year.is_active!==true)throw Error('معرف غير صالح');return call('n80_staging_issue_warning',{p_student:d.student_id,p_year:year.id,p_level:d.warning_level,p_book:d.book_number});}
 });
}
