import {auth} from './identity.js';
import {GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signInWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {endpoint} from './config.js';
export async function openSocket(progress=()=>{}){
 if(!endpoint||!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(endpoint))throw Error('خادم زاد ميت غير مفعّل بعد. لم يتم إرسال أي بيانات.');
 await auth.authStateReady();
 const u=auth.currentUser;if(!u)throw Error('سجّل دخولك في زاد المعرفة أولًا');
 let res;
 const sameUser=()=>{if(auth.currentUser?.uid!==u.uid)throw Error('الحساب اتغيّر. افتح زاد ميت من حسابك الحالي.')};
 for(let attempt=0;attempt<2;attempt++){
  sameUser();
  const token=await u.getIdToken();
  sameUser();
  const controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),15000);
  try{res=await fetch(endpoint+'/ticket',{method:'POST',headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:controller.signal})}finally{clearTimeout(deadline)}
  sameUser();
  if(res.status===403){
   const code=(await res.json().catch(()=>null))?.code;
   if(code==='PENDING')throw Error('حسابك في انتظار موافقة إدارة زاد ميت. بعد الموافقة اضغط إعادة المحاولة.');
   if(code==='BLOCKED')throw Error('حساب زاد ميت موقوف. تواصل مع الإدارة.');
   break
  }
  if(![429,502,503,504].includes(res.status))break;
  const data=await res.json().catch(()=>null);
  const code=res.status===429?'ROOM_LIMIT':data?.code;
  const message={
   PROFILE_LIMIT:'تعذّر التحقق من الحساب.',
   ADMIN_LIMIT:'تعذّر التحقق من الصلاحيات بسبب حد الطلبات.',
   AUTH_LIMIT:'خدمة تسجيل الدخول وصلت لحد الطلبات.',
   ROOM_LIMIT:'طلبات دخول الحصص كثيرة حاليًا.',
   PROFILE_TEMP:'تعذّر تحميل بيانات الحساب مؤقتًا.',
   AUTH_TEMP:'خدمة تسجيل الدخول غير متاحة مؤقتًا.',
   ADMIN_TEMP:'تعذّر التحقق من الصلاحيات مؤقتًا.'
  }[code]||'خدمة الدخول غير متاحة مؤقتًا.';
  if(code==='PROFILE_LIMIT')throw Error('خدمة التحقق مشغولة (429). جرّب لاحقًا.');
  if(attempt||code==='ROOM_LIMIT')throw Error(message+' حاول بعد شوية.');
  progress('تعذّر الاتصال مؤقتًا. بنحاول مرة تانية تلقائيًا…');
  await new Promise(resolve=>setTimeout(resolve,3500+Math.random()*2500))
 }
 if(!res.ok)throw Error('تعذر إثبات صلاحية حسابك. تأكد من تفعيله وتسجيل الدخول.');
 const {ticket}=await res.json(),ws=new WebSocket(endpoint.replace('https:','wss:')+'/ws',ticket);
 const off=onAuthStateChanged(auth,x=>{if(x?.uid!==u.uid)ws.close()});ws.addEventListener('close',off,{once:true});return ws
}
export async function directory(){return (await admin('list')).filter(x=>['teacher','student'].includes(x.role))}
export async function admin(action,args={}){
 await auth.authStateReady();
 const u=auth.currentUser;
 if(!u)throw Error('سجّل الدخول أولًا');
 const token=await u.getIdToken();
 if(auth.currentUser?.uid!==u.uid)throw Error('تغير الحساب');
 const res=await fetch(endpoint+'/manage',{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...args,action})});
 if(!res.ok||auth.currentUser?.uid!==u.uid)throw Error('تعذر تنفيذ الطلب. راجع الصلاحيات وحالة الاتصال.');
 return res.json()
}
export const approved=(r,p)=>admin('approved',{id:r.id,uid:p.uid});
export const approve=(r,p,price)=>admin('approve',{id:r.id,uid:p.uid,price});

const googleButton=document.getElementById('siteGoogle');
if(googleButton){
 const $=id=>document.getElementById(id),logout=$('siteLogout'),form=$('siteEmailLogin');
 const err=s=>$('siteLoginError').textContent=s;
 let previous,working=false;
 function busy(v){working=v;googleButton.disabled=v;logout.disabled=v;form.querySelector('button').disabled=v}
 onAuthStateChanged(auth,u=>{
  const uid=u?.uid||null,changed=previous!==undefined&&previous!==uid;previous=uid;
  $('siteLogin').hidden=!!u;logout.hidden=!u;
  if(!u||changed)for(const id of ['lobby','preview','wait','call'])$(id).hidden=true;
  if(changed)location.reload()
 });
 googleButton.onclick=async()=>{
  if(working)return;busy(true);err('');
  try{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,p);location.reload()}
  catch{err('تعذّر تسجيل الدخول بجوجل. حاول مرة أخرى.');busy(false)}
 };
 form.onsubmit=async e=>{
  e.preventDefault();if(working)return;busy(true);err('');
  try{await signInWithEmailAndPassword(auth,$('siteEmail').value.trim(),$('sitePassword').value);$('sitePassword').value='';location.reload()}
  catch{err('تعذّر تسجيل الدخول. راجع البريد وكلمة المرور أو اتصال الإنترنت.');busy(false)}
 };
 logout.onclick=async()=>{
  if(working)return;
  if(['call','wait','preview'].some(id=>!$(id).hidden))return alert('غادر الحصة أولًا، ثم بدّل الحساب.');
  if(!confirm('تسجيل الخروج من حساب زاد المعرفة الحالي على هذا المتصفح؟'))return;
  busy(true);try{await window.zadPushBeforeLogout?.();await signOut(auth);location.reload()}catch{alert('تعذّر تسجيل الخروج. أعد المحاولة.');busy(false)}
 }
}
