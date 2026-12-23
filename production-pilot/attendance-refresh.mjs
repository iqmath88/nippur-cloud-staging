// Refresh only after a confirmed write; never retry an ambiguous write automatically.
import {sectionSummary} from './attendance-tools.mjs';
export async function saveAndRefresh({writer,reader,draft,isCurrent=()=>true}){
 const id=await writer.save(draft);
 if(!isCurrent())return {id,state:'saved-context-changed'};
 try{
 const data=await reader.sectionAttendance(draft.academic_year_id,draft.section_id);
 if(!isCurrent())return {id,state:'saved-context-changed'};
 if(!data.rows.some(r=>r.id===id&&r.student_id===draft.student_id))return {id,state:'saved-refresh-pending'};
 const summaries=sectionSummary(data.roster,data.rows,data.warnings);
 return {id,state:'refreshed',summaries,student:summaries.find(s=>s.id===draft.student_id)||null};
 }catch{return {id,state:'saved-refresh-pending'};}
}
