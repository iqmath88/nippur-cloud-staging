// Staging only. Not imported by production. Requires an authenticated staging RPC.
const API='https://jkjhsfycvbudzyniyhuu.supabase.co';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createStagingAttendanceWriter({key,getSession,fetcher=globalThis.fetch}={}){
 if(typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||typeof getSession!=='function')throw Error('إعداد اختبار غير صالح');
 let pending=false;
 return Object.freeze({async save(draft){
 if(pending)throw Error('عملية حفظ قيد التنفيذ');
 if(!draft||![draft.student_id,draft.section_id,draft.academic_year_id].every(x=>typeof x==='string'&&uuid.test(x))||!/^\d{4}-\d{2}-\d{2}$/.test(draft.attendance_date)||!Number.isInteger(draft.period)||draft.period<0||draft.period>7||!['absent','excused'].includes(draft.status))throw Error('مسودة غير صالحة');
 pending=true;
 try{
 const session=await getSession();
 if(session?.projectRef!=='jkjhsfycvbudzyniyhuu'||typeof session.access_token!=='string'||!session.access_token)throw Error('يلزم تسجيل الدخول إلى بيئة الاختبار');
 const response=await fetcher(API+'/rest/v1/rpc/n80_staging_record_attendance',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({p_student:draft.student_id,p_section:draft.section_id,p_year:draft.academic_year_id,p_date:draft.attendance_date,p_period:draft.period,p_status:draft.status}),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error(response.status===401||response.status===403?'لا توجد صلاحية للحفظ':'تعذر تأكيد الحفظ؛ تحقق من السجل قبل إعادة المحاولة');
 const id=await response.json();
 if(typeof id!=='string'||!uuid.test(id))throw Error('تعذر تأكيد الحفظ؛ تحقق من السجل');
 return id;
 }finally{pending=false;}
 }});
}
