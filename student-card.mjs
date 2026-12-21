import {pagesFor} from './shell.mjs';
export const ATTENDANCE_LABELS=Object.freeze({present:'حاضر',absent:'غائب',excused:'بعذر',late:'متأخر'});
export function studentCard({role,students,grades,attendance},id){
 const allowed=pagesFor(role);
 const student=allowed.includes('registry')?students.find(s=>s.id===id):null;
 if(!student)return null;
 const attendanceRows=allowed.includes('attendance')?attendance.filter(a=>a.student_id===id).sort((a,b)=>String(b.day).localeCompare(String(a.day))):null;
 const gradeRows=allowed.includes('grades')?grades.filter(g=>g.student_id===id).sort((a,b)=>String(a.subject).localeCompare(String(b.subject),'ar')):null;
 return {name:student.display_name,attendance:attendanceRows,grades:gradeRows,counts:attendanceRows?Object.fromEntries(Object.keys(ATTENDANCE_LABELS).map(state=>[state,attendanceRows.filter(a=>a.status===state).length])):null};
}
