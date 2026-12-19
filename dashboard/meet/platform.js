import {auth,db} from '../../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {getDocs,collection,doc,serverTimestamp,Timestamp,runTransaction,writeBatch,getDoc} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {endpoint} from './config.js';
export async function openSocket(){
 if(!endpoint||!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(endpoint))throw Error('خادم زاد ميت غير مفعّل بعد. لم يتم إرسال أي بيانات.');
 await auth.authStateReady();
 const u=auth.currentUser;if(!u)throw Error('سجّل دخولك في زاد المعرفة أولًا');
 const res=await fetch(endpoint+'/ticket',{method:'POST',headers:{Authorization:'Bearer '+await u.getIdToken()},redirect:'error',cache:'no-store'});
 if(res.status===503||res.status===429)throw Error('خدمة التحقق مشغولة أو وصلت لحد الاستخدام. حاول لاحقًا.');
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
