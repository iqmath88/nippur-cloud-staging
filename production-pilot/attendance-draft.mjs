// Pure validation for attendance drafts. No persistence or network access.
export function prepareAttendance({student,section,year,date,period,status,records=[],timetable=[],workingDays=[],serverValidatesWorkingDay=false,now=new Date()}){
 if(!student||student.status!=='active'||student.section_id!==section?.id||section.is_active!==true||section.academic_year_id!==year?.id||year.is_active!==true)throw Error('الطالب أو الشعبة أو العام غير صالح');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<year.start_date||date>year.end_date)throw Error('تاريخ غير صالح');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Baghdad',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const part=k=>parts.find(p=>p.type===k).value;
 if(date>part('year')+'-'+part('month')+'-'+part('day'))throw Error('لا يمكن تسجيل غياب مستقبلي');
 const day=new Date(date+'T12:00:00Z').getUTCDay()+1;
 if(!workingDays.includes(day)&&!(period===0&&serverValidatesWorkingDay===true))throw Error('ليس يوم دوام معتمداً');
 if(!Number.isInteger(period)||period<0||period>7||!['absent','excused'].includes(status))throw Error('نوع الغياب أو الحصة غير صالح');
 const existing=records.filter(r=>r.student_id===student.id&&r.attendance_date===date);
 if(existing.some(r=>r.period===period||r.period===0||period===0))throw Error('سجل مكرر أو متعارض');
 const slots=timetable.filter(t=>t.section_id===section.id&&t.academic_year_id===year.id&&t.day_of_week===day&&t.period_number===period);
 if(period>0&&(slots.length!==1||!slots[0].subject_name))throw Error('الحصة غير مثبتة في الجدول');
 return Object.freeze({student_id:student.id,section_id:section.id,academic_year_id:year.id,attendance_date:date,period,status,period_estimated:false,subject_snapshot:period?slots[0].subject_name:null});
}
