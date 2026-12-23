// Candidate only. No service-role keys, no storage, no write or RPC endpoints.
export const API='https://uyzytmghqaidaeowdqiw.supabase.co';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createProductionReader({key,fetcher=globalThis.fetch,now=Date.now,attendanceWriteEnabled=false}={}){
 if(typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('يلزم مفتاح نشر عام صالح');
 let access=null,expires=0,profile=null,generation=0,controller=new AbortController();
 const clear=()=>{controller.abort();controller=new AbortController();access=null;profile=null;expires=0;generation++};
 async function request(path,method='GET',body,token=access){
   const epoch=generation,signal=controller.signal;
   let response;
   try{response=await fetcher(API+path,{method,headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});}catch{throw Error('تعذر الاتصال؛ أعد تسجيل الدخول عند الحاجة');}
   if(epoch!==generation)throw Error('انتهت الجلسة');
   if(!response.ok){if(response.status===404&&path.startsWith('/rest/v1/n76_timetable?')){const e=Error('عرض الجدول غير مفعّل');e.code='SCHEDULE_UNAVAILABLE';throw e;}if(response.status===401||response.status===403)clear();throw Error('تعذر الوصول أو انتهت الصلاحية');}
   if(path.startsWith('/auth/v1/logout'))return null;
   const data=await response.json();
   if(epoch!==generation)throw Error('انتهت الجلسة');
   return data;
 }
 const rest=(table,params)=>request('/rest/v1/n76_'+table+'?'+new URLSearchParams(params));
 const assertId=id=>{if(!uuid.test(id))throw Error('معرف غير صالح');return id;};
 function requireAdmin(){if(!access||now()>=expires||!['manager','deputy'].includes(profile?.role)||!profile.is_active){clear();throw Error('يلزم حساب الإدارة الفعّال');}}
 async function verify(){requireAdmin();const rows=await rest('access',{select:'id,role,is_active',id:'eq.'+profile.id});if(rows.length!==1||!['manager','deputy'].includes(rows[0].role)||rows[0].is_active!==true||rows[0].role!==profile.role){clear();throw Error('انتهت صلاحية الإدارة');}}
 async function all(table,params){const rows=[];for(let offset=0;offset<100000;){requireAdmin();const page=await rest(table,{...params,order:'id.asc',limit:'200',offset:String(offset)});if(!Array.isArray(page)||page.some(x=>!uuid.test(x.id)))throw Error('رد غير صالح');if(!page.length)return rows;rows.push(...page);offset+=page.length;}throw Error('تجاوز حد القراءة؛ لا تعرض نتائج ناقصة');}
 return Object.freeze({
   async login(email,password){clear();const epoch=generation;try{const s=await request('/auth/v1/token?grant_type=password','POST',{email,password},null);if(!s.access_token||!Number.isFinite(s.expires_in)||s.expires_in<=0||epoch!==generation)throw Error();access=s.access_token;expires=now()+s.expires_in*1000;const user=await request('/auth/v1/user');assertId(user.id);const rows=await rest('access',{select:'id,role,is_active',id:'eq.'+user.id});if(rows.length!==1||rows[0].id!==user.id||!['manager','deputy'].includes(rows[0].role)||rows[0].is_active!==true)throw Error();profile=rows[0];return profile.role;}catch{clear();throw Error('الدخول مخصص لحساب الإدارة الفعّال في مسار');}},
   role(){return profile?.role||null},
   async saveAttendance(d){
     if(attendanceWriteEnabled!==true)throw Error('الحفظ الرسمي غير مفعّل');
     await verify();
     if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d.attendance_date)||!Number.isInteger(d.period)||d.period<0||d.period>7||!['absent','excused'].includes(d.status))throw Error('بيانات الغياب غير صالحة');
     const id=await request('/rest/v1/rpc/n80_record_attendance','POST',{p_student:assertId(d.student_id),p_section:assertId(d.section_id),p_year:assertId(d.academic_year_id),p_date:d.attendance_date,p_period:d.period,p_status:d.status});
     return assertId(id);
   },
   verifySession:verify,
   async staff(){await verify();if(profile.role!=='manager')throw Error('خاص بمدير النظام');return all('staff',{select:'id,full_name,specialization'});},
   async years(){await verify();return all('academic_years',{select:'id,name,start_date,end_date,is_active'});},
   async sections(year){await verify();return all('sections',{select:'id,grade_id,name,is_active',academic_year_id:'eq.'+assertId(year)});},
   async grades(){await verify();return all('grades',{select:'id,name,level'});},
   async students(year,section){await verify();const sections=await all('sections',{select:'id',academic_year_id:'eq.'+assertId(year),id:'eq.'+assertId(section)});if(sections.length!==1)throw Error('الشعبة لا تنتمي إلى العام المحدد');return all('students',{select:'id,student_code,full_name,section_id,status',section_id:'eq.'+section});},
   async sectionAttendance(year,section){await verify();const y=await all('academic_years',{select:'id,name,start_date,end_date',id:'eq.'+assertId(year)});const sections=await all('sections',{select:'id',academic_year_id:'eq.'+year,id:'eq.'+assertId(section)});if(y.length!==1||sections.length!==1)throw Error('العام أو الشعبة غير صالح');const roster=await all('students',{select:'id,student_code,full_name,section_id,status',section_id:'eq.'+section});const ids=roster.filter(s=>s.status==='active').map(s=>s.id);const rows=[],warnings=[];const start=y[0].name==='2026-2027'?'2026-09-01':y[0].start_date,end=y[0].name==='2026-2027'?'2027-08-31':y[0].end_date;for(let i=0;i<ids.length;i+=30){const scope='in.('+ids.slice(i,i+30).join(',')+')';rows.push(...await all('attendance_detail',{select:'id,student_id,attendance_date,period,status,period_estimated,subject_snapshot',student_id:scope,and:'(attendance_date.gte.'+start+',attendance_date.lte.'+end+')'}));warnings.push(...await all('warnings',{select:'id,student_id,academic_year,warning_level,document_number,issued_date,notified_date,status',student_id:scope,academic_year:'eq.'+y[0].name}));}return {roster,rows,warnings};},
   async timetable(year,section){await verify();const rows=await all('sections',{select:'id',academic_year_id:'eq.'+assertId(year),id:'eq.'+assertId(section)});if(rows.length!==1)throw Error('الشعبة لا تنتمي إلى العام المحدد');return all('timetable',{select:'id,section_id,academic_year_id,day_of_week,period_number,subject_name,teacher_name',academic_year_id:'eq.'+year,section_id:'eq.'+section});},
   async attendance(year,section,student){await verify();const y=await all('academic_years',{select:'id,start_date,end_date',id:'eq.'+assertId(year)});const sections=await all('sections',{select:'id',academic_year_id:'eq.'+year,id:'eq.'+assertId(section)});if(y.length!==1||sections.length!==1)throw Error('العام أو الشعبة غير صالح');const s=await all('students',{select:'id',id:'eq.'+assertId(student),section_id:'eq.'+section});if(s.length!==1)throw Error('الطالب لا ينتمي إلى الشعبة');return all('nippur_attendance',{select:'id,attendance_date,period,status,period_estimated',student_id:'eq.'+student,and:'(attendance_date.gte.'+y[0].start_date+',attendance_date.lte.'+y[0].end_date+')'});},
   async logout(){const token=access;clear();if(token)try{await request('/auth/v1/logout?scope=local','POST',undefined,token)}catch{}},
   active(){return Boolean(access&&now()<expires&&['manager','deputy'].includes(profile?.role))}
 });
}
