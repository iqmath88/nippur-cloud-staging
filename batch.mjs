// CSV exported from Excel: one name column, optional header, quoted fields and UTF-8 BOM.
export function parseNames(raw){
 if(typeof raw!=='string'||raw.length>50000)throw Error('الملف كبير؛ استخدم دفعة أصغر');
 const values=raw.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/).map(x=>x.trim()).filter(Boolean).map((line,i)=>{
  if(line.startsWith('"')){if(!/^"(?:[^"]|"")*"$/.test(line))throw Error('سطر غير صالح: '+(i+1));line=line.slice(1,-1).replace(/""/g,'"');}
  else if(/[,;\t"]/.test(line))throw Error('استخدم عمود اسم الطالب فقط — السطر '+(i+1));
  return line.trim();
 });
 if(['اسم الطالب','الاسم','name','student_name'].includes(values[0]?.toLowerCase()))values.shift();
 if(!values.length||values.length>100)throw Error('أدخل من 1 إلى 100 اسم في الدفعة');
 if(values.some(v=>!v||v.length>160||/[\u0000-\u001f\u007f]/.test(v)))throw Error('يوجد اسم غير صالح');
 if(new Set(values).size!==values.length)throw Error('أزل الأسماء المكررة؛ يمكن إضافة المتشابهين يدويًا');
 return values;
}
export function attendanceChanges(students,records,day,choices){
 return students.flatMap(s=>{const state=choices.get(s.id);if(!state)return [];if(!['present','absent','excused','late'].includes(state))throw Error('حالة دوام غير صالحة');const old=records.find(r=>r.student_id===s.id&&r.day===day);return old?.status===state?[]:[{student:s.id,state,expected:old?.revision??0}];});
}
