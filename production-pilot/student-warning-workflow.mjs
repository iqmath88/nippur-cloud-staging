import {summarize} from './attendance-tools.mjs';
export function prepareStudentDraft({name,section,year}){
 const full_name=String(name??'').trim().replace(/\s+/g,' ');
 if(full_name.length<3||full_name.length>160||!section?.is_active||!year?.is_active||section.academic_year_id!==year.id)throw Error('بيانات الطالب أو الشعبة غير صالحة');
 return Object.freeze({full_name,section_id:section.id,academic_year_id:year.id});
}
export function prepareWarningDraft({student,records=[],warnings=[],level,bookNumber}){
 if(!student?.id||student.status!=='active'||!Number.isInteger(level)||level<1||level>4)throw Error('بيانات الإنذار غير صالحة');
 if(records.some(r=>r.student_id!==student.id)||warnings.some(w=>w.student_id!==student.id))throw Error('سجلات طالب آخر');
 if(summarize(records).warning<level)throw Error('الإنذار غير مستحق');
 if(warnings.some(w=>Number(w.warning_level)===level&&['issued','notified'].includes(w.status)))throw Error('الإنذار صادر مسبقاً');
 const book=String(bookNumber??'').trim();
 if(!book||book.length>100)throw Error('رقم الكتاب مطلوب');
 return Object.freeze({student_id:student.id,warning_level:level,book_number:book,status:'issued'});
}
