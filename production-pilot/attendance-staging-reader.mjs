const API='https://jkjhsfycvbudzyniyhuu.supabase.co';
export function createStagingAttendanceReader({key,getSession,fetcher=globalThis.fetch}={}){
 if(typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||typeof getSession!=='function')throw Error('إعداد اختبار غير صالح');
 return Object.freeze({async sectionAttendance(year,section){
 const session=await getSession();
 if(session?.projectRef!=='jkjhsfycvbudzyniyhuu'||typeof session.access_token!=='string'||!session.access_token)throw Error('يلزم تسجيل الدخول إلى بيئة الاختبار');
 const response=await fetcher(API+'/rest/v1/rpc/n80_staging_section_attendance',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({p_year:year,p_section:section}),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('تعذر تحديث كشف الشعبة');
 const data=await response.json();
 if(!Array.isArray(data?.roster)||!Array.isArray(data?.rows)||!Array.isArray(data?.warnings))throw Error('استجابة غير صالحة');
 return data;
 }});
}
