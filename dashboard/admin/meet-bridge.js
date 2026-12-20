import {auth,db} from '../../firebase-config.js';
import {getDocs,collection,doc,serverTimestamp,Timestamp,runTransaction,writeBatch,getDoc} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {admin} from '../meet/platform.js?v=meet11';
import {local} from '../meet/time.mjs';
export async function sync(){
 const jobs=await admin('pull'),ids=[];
 for(const job of jobs){
  const {id,r,p,price,kind}=job;
  try{
   if(kind==='attendance'||kind==='autoRoll'){
    if(!await approved(r,p))await approve(r,p,price,local(r.start).slice(0,10),kind==='autoRoll')
   }else if(kind==='remind'){
    if(r.start>Date.now())await remind([r])
   }else if(kind==='cancel')await cancelReminders(r);
   else continue;
   ids.push(id)
  }catch(e){console.warn('تعذّر ترحيل عملية من زاد ميت',e.code);if(e.code==='resource-exhausted')break}
 }
 if(ids.length)await admin('ack',{ids});
 return {done:ids.length,total:jobs.length}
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
export async function approve(r,p,price,date,auto=false){
 if(!Number.isSafeInteger(Math.round(price*100))||price<0||price>100000||(!r.ended&&!auto)||p.role!=='student')throw Error('راجع بيانات الحضور');
 const ref=attendance(r,p);
 await runTransaction(db,async tx=>{
  if((await tx.get(ref)).exists())throw Error('تم اعتماد هذا الطالب مسبقًا');
  const [teacher,student]=await Promise.all([tx.get(doc(db,'users',r.people[0].uid)),tx.get(doc(db,'users',p.uid))]);
  if(teacher.data()?.role!=='teacher'||student.data()?.role!=='student')throw Error('راجع حساب المعلّم والطالب');
  tx.set(ref,{studentUid:p.uid,studentName:p.name,teacherUid:r.people[0].uid,teacherName:r.teacher,recordedByUid:auth.currentUser.uid,date,status:'حاضر',price:Math.round(price*100)/100,paid:false,advanceUseMode:auto?'deduct':'keep',currency:'EGP',note:'زاد ميت • '+r.id,source:'zad-meet',meetId:r.id,subjects:[r.title],subject:r.title,createdAt:serverTimestamp(),updatedAt:serverTimestamp()})
 })
}

export async function cancelReminders({id,people}){
 const batch=writeBatch(db);
 for(const p of people)batch.delete(doc(db,'notifications','meet-'+id+'-'+p.uid));
 await batch.commit()
}
