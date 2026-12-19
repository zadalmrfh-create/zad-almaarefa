import {auth,db} from '../../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {getDocs,collection,doc,serverTimestamp,Timestamp,runTransaction,writeBatch,getDoc} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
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
  res=await fetch(endpoint+'/ticket',{method:'POST',headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store'});
  sameUser();
  if(![429,502,503,504].includes(res.status))break;
  const data=await res.json().catch(()=>null);
  const code=res.status===429?'ROOM_LIMIT':data?.code;
  const message={
   PROFILE_LIMIT:'قاعدة بيانات المنصة وصلت لحد الطلبات. تعذّر التحقق من الحساب حاليًا.',
   ADMIN_LIMIT:'تعذّر التحقق من الصلاحيات بسبب حد الطلبات.',
   AUTH_LIMIT:'خدمة تسجيل الدخول وصلت لحد الطلبات.',
   ROOM_LIMIT:'طلبات دخول الحصص كثيرة حاليًا.',
   PROFILE_TEMP:'تعذّر تحميل بيانات الحساب مؤقتًا.',
   AUTH_TEMP:'خدمة تسجيل الدخول غير متاحة مؤقتًا.',
   ADMIN_TEMP:'تعذّر التحقق من الصلاحيات مؤقتًا.'
  }[code]||'خدمة الدخول غير متاحة مؤقتًا.';
  if(code==='PROFILE_LIMIT')throw Error('تعذّر التحقق من الحساب لأن قاعدة زاد المعرفة الأساسية حدّت من طلبات القراءة (429). جرّب لاحقًا من غير تكرار تحديث الصفحة.');
  if(attempt||code==='ROOM_LIMIT')throw Error(message+' حاول بعد شوية.');
  progress('تعذّر الاتصال مؤقتًا. بنحاول مرة تانية تلقائيًا…');
  await new Promise(resolve=>setTimeout(resolve,3500+Math.random()*2500))
 }
 if(!res.ok)throw Error('تعذر إثبات صلاحية حسابك. تأكد من تفعيله وتسجيل الدخول.');
 const {ticket}=await res.json(),ws=new WebSocket(endpoint.replace('https:','wss:')+'/ws',ticket);
 const off=onAuthStateChanged(auth,x=>{if(x?.uid!==u.uid)ws.close()});ws.addEventListener('close',off,{once:true});return ws
}
export async function directory(){
 return (await getDocs(collection(db,'users'))).docs.map(d=>{const p=d.data();return {uid:d.id,email:p.role==='student'&&typeof p.email==='string'?p.email.trim():'',name:p.fullName||p.name||p.displayName||'بدون اسم',role:p.role,status:p.status}}).filter(x=>x.status==='active'&&['student','teacher'].includes(x.role))
}
export async function remind(rows){
 const b=writeBatch(db);
 for(const r of rows)for(const p of r.people){
  const id='meet-'+r.id+'-'+p.uid;
  b.set(doc(db,'notifications',id),{audience:'user',targetUid:p.uid,createdBy:auth.currentUser.uid,readBy:[],type:'meet',title:'موعد زاد ميت • '+r.title,message:'افتح زاد ميت من لوحتك. موعد الحصة '+new Date(r.start).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'}),createdAt:Timestamp.fromMillis(Math.max(Date.now(),r.start-900000))})
 }
 await b.commit()
}
const attendance=(r,p)=>doc(db,'lessonAttendance','meet-'+r.id+'-'+p.uid);
export async function approved(r,p){return (await getDoc(attendance(r,p))).exists()}
export async function approve(r,p,price,date){
 if(!Number.isSafeInteger(Math.round(price*100))||price<0||price>100000||!r.ended||p.role!=='student')throw Error('راجع بيانات الحضور');
 const ref=attendance(r,p);
 await runTransaction(db,async tx=>{
  if((await tx.get(ref)).exists())throw Error('تم اعتماد هذا الطالب مسبقًا');
  const [teacher,student]=await Promise.all([tx.get(doc(db,'users',r.people[0].uid)),tx.get(doc(db,'users',p.uid))]);
  if(teacher.data()?.role!=='teacher'||student.data()?.role!=='student')throw Error('راجع حساب المعلّم والطالب');
  tx.set(ref,{studentUid:p.uid,studentName:p.name,teacherUid:r.people[0].uid,teacherName:r.teacher,recordedByUid:auth.currentUser.uid,date,status:'حاضر',price:Math.round(price*100)/100,paid:false,advanceUseMode:'keep',currency:'EGP',note:'زاد ميت • '+r.id,source:'zad-meet',meetId:r.id,subjects:[r.title],subject:r.title,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})
 })
}

export async function cancelReminders({id,people}){
 const batch=writeBatch(db);
 for(const p of people)batch.delete(doc(db,'notifications','meet-'+id+'-'+p.uid));
 await batch.commit()
}
