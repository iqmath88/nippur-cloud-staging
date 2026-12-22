import { productionConfig as cfg } from './config.mjs';
const $=id=>document.getElementById(id);
const api='https://uyzytmghqaidaeowdqiw.supabase.co';
const origin='https://nippur-production-pilot.vercel.app';
const redirect=origin+'/recovery.html';
let token=null, busy=false, alive=true;
const status=message=>$('status').textContent=message;
const fragment=new URLSearchParams(location.hash.slice(1));
const callback=fragment.get('type')==='recovery';
let receivedToken=callback?fragment.get('access_token'):null;
fragment.delete('access_token');fragment.delete('refresh_token');
const hasError=fragment.has('error')||new URLSearchParams(location.search).has('error');
if(location.hash||location.search)history.replaceState(null,'',location.pathname);
const valid=cfg.enabled===true&&cfg.origin===origin&&location.origin===origin&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.key);
async function request(path,{method='GET',body,access}={}){
  const response=await fetch(api+path,{method,headers:{apikey:cfg.key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok)throw new Error('request failed');
  if(path.startsWith('/auth/v1/logout'))return null;
  return response.json().catch(()=>null);
}
async function verifyRecovery(access){
  const user=await request('/auth/v1/user',{access});
  if(!user?.id||! /^[0-9a-f-]{36}$/i.test(user.id))throw Error('invalid user');
  const params=new URLSearchParams({select:'id,role,is_active',id:'eq.'+user.id});
  const rows=await request('/rest/v1/n76_access?'+params,{access});
  if(!Array.isArray(rows)||rows.length!==1||rows[0].id!==user.id||rows[0].is_active!==true||!['manager','deputy'].includes(rows[0].role))throw Error('not authorized');
}
function clear(){token=null;$('newPassword').value='';$('confirmPassword').value='';$('change').hidden=true;}
async function init(){
  if(!valid){status('الاستعادة متاحة على رابط نيبور الرسمي فقط.');return;}
  if(receivedToken){
    try{await verifyRecovery(receivedToken);if(!alive){receivedToken=null;return;}token=receivedToken;receivedToken=null;$('change').hidden=false;status('تم التحقق من رابط الاستعادة. اختر كلمة مرور جديدة.');}
    catch{receivedToken=null;clear();$('request').hidden=false;status('تعذر التحقق من الرابط أو انتهت صلاحيته. اطلب رابطًا جديدًا.');}
  }else{$('request').hidden=false;status(hasError?'رابط الاستعادة غير صالح أو منتهي الصلاحية.':'أدخل البريد المسجل في حساب الإدارة.');}
}
$('request').addEventListener('submit',async e=>{
 e.preventDefault();if(!valid||busy)return;busy=true;const button=$('request').querySelector('button');button.disabled=true;
 try{await request('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{method:'POST',body:{email:$('recoveryEmail').value.trim()}});status('إذا كان العنوان مسجلًا، ستصلك رسالة استعادة. راجع البريد الوارد والرسائل غير المرغوبة.');}
 catch{status('تعذر إرسال الطلب الآن. حاول مرة أخرى لاحقًا.');}
 finally{busy=false;button.disabled=false;}
});
$('change').addEventListener('submit',async e=>{
 e.preventDefault();if(!valid||busy||!token)return;const password=$('newPassword').value;
 if(password.length<12||password!==$('confirmPassword').value){status('تأكد من أن كلمتي المرور متطابقتان ومن 12 حرفًا على الأقل.');return;}
 busy=true;const button=$('change').querySelector('button');button.disabled=true;
 const access=token;
 try{await verifyRecovery(access);await request('/auth/v1/user',{method:'PUT',access,body:{password}});clear();try{await request('/auth/v1/logout?scope=global',{method:'POST',access});}catch{}status('تم تعيين كلمة المرور. ارجع لتسجيل الدخول باستخدامها.');}
 catch{status('تعذر تغيير كلمة المرور. تحقق من الرابط أو اطلب رابطًا جديدًا.');}
 finally{$('newPassword').value='';$('confirmPassword').value='';button.disabled=false;busy=false;}
});
addEventListener('pagehide',()=>{alive=false;receivedToken=null;clear();});
addEventListener('pageshow',e=>{if(e.persisted){alive=true;clear();if(valid){$('request').hidden=false;status('اطلب رابط استعادة جديدًا عند الحاجة.');}}});
void init();
