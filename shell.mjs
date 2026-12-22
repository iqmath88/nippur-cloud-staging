export const ROLE_PAGES=Object.freeze({
 manager:Object.freeze(['home','registry','attendance','grades','members','transfer','staff','timetable','migration']),
 deputy:Object.freeze(['home','registry','attendance','timetable']),
 teacher:Object.freeze(['home','registry','grades','staff','timetable'])
});
export const PAGE_LABELS=Object.freeze({home:'لوحة التحكم',registry:'سجل الطلبة',attendance:'الدوام',grades:'الدرجات',members:'الحسابات والتكليفات',transfer:'نقل الطلبة',staff:'شؤون التدريسيين',timetable:'جدول الحصص',migration:'نقل النسخة'});
export const pagesFor=role=>Object.hasOwn(ROLE_PAGES,role)?ROLE_PAGES[role]:[];
export const safePage=(role,page)=>pagesFor(role).includes(page)?page:'home';
export function summary(snapshot){
 const {role,students,attendance,grades}=snapshot;
 return [
 {label:'الطلبة المصرح برؤيتهم',value:students.length},
 ...(role!=='teacher'?[{label:'سجلات الدوام المسجلة',value:attendance.length}]:[]),
 ...(role!=='deputy'?[{label:'الدرجات المسجلة',value:grades.length}]:[])
 ];
}


