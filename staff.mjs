export function teacherCards({role,members=[],staffProfiles=[],assignments=[],workloads=[],sections=[]},userId){
 const ids=role==='manager'?members.filter(m=>m.active&&m.role==='teacher').map(m=>m.user_id):role==='teacher'?[userId]:[];
 return ids.map(id=>{
  const profile=staffProfiles.find(p=>p.user_id===id);
  const rows=assignments.filter(a=>a.user_id===id).map(a=>{
   const w=workloads.find(w=>w.user_id===id&&w.section_id===a.section_id&&w.subject===a.subject);
   return {...a,section:sections.find(s=>s.id===a.section_id)?.label||'شعبة',weeklyPeriods:w?.weekly_periods??null,revision:w?.revision??0};
  });
  return {id,name:profile?.display_name||'مدرس — '+id.slice(0,8),specialization:profile?.specialization||'غير محدد',revision:profile?.revision??0,rows,total:rows.reduce((n,r)=>n+(r.weeklyPeriods??0),0),missing:rows.filter(r=>r.weeklyPeriods===null).length};
 });
}
export function validPeriods(value){const n=Number(value);if(!Number.isInteger(n)||n<1||n>35)throw Error('أدخل عدد حصص صحيحًا من 1 إلى 35');return n;}
