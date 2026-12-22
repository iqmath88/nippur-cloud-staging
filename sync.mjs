export const shouldSync=({online,visible,busy,dirty,authenticated})=>online&&visible&&!busy&&!dirty&&authenticated;
export async function readSnapshot(c,school){
 const person=(await c.list('members',school)).find(m=>m.user_id===c.session()?.id&&m.active);
 if(!person)return null;
 const role=person.role;
 if(!['manager','deputy','teacher'].includes(role))return null;
 const [students,grades,attendance,members,sections,audit,transfers,studentHistory,assignments,staffProfiles,subjects,workloads,timetable]=await Promise.all([
 c.list('students',school),role!=='deputy'?c.list('grades',school):[],role!=='teacher'?c.list('attendance',school):[],
 role==='manager'?c.list('members',school):[],c.list('sections',school),role==='manager'?c.list('audit',school):[],role==='manager'?c.list('transfers',school):[],role==='manager'?c.list('student_history',school):[],role!=='deputy'?c.list('assignments',school):[],role!=='deputy'?c.list('staff_profiles',school):[],role==='manager'?c.list('subjects',school):[],role!=='deputy'?c.list('workloads',school):[],c.readTimetable(school)]);
 return {role,students,grades,attendance,members,sections,audit,transfers,studentHistory,assignments,staffProfiles,subjects,workloads,timetable};
}


