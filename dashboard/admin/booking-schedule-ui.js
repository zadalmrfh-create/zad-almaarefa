import {auth,db} from '../../firebase-config.js';
import {collection,doc,getDocs,query,where,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {isRetiredTeacherProfile} from '../../assets/english-teacher.js';
import {planBooking,sameStartConflict,managedStatus,scheduleId,closed} from './booking-schedule-core.js';
import {cairoNowSlot} from '../../sections/booking/booking-core.js';
const ref=(...parts)=>doc(db,...parts);
const fresh=path=>doc(collection(db,path));
function notice(tx,uid,title,message){if(uid)tx.set(fresh('notifications'),{audience:'user',targetUid:uid,title,message,type:'booking-status',pushSection:'bookings',createdAt:serverTimestamp(),readBy:[]});}
function history(tx,b,status){tx.set(fresh('bookingStatusHistory'),{bookingId:b.id,oldStatus:b.status||'جديد',newStatus:status,status,changedBy:auth.currentUser?.uid||null,createdAt:serverTimestamp()});}
function sameRecord(expected,b){if(expected.studentUid!==b.studentUid||expected.status!==b.status||expected.confirmedSlot!==b.confirmedSlot||expected.teacherUid!==b.teacherUid||expected.meetUrl!==b.meetUrl||expected.subject!==b.subject)throw Error('تم تغيير الحجز. حدّث القائمة وأعد المحاولة.');}
export async function updateManagedBooking(expected,status){
 await runTransaction(db,async tx=>{
  const r=ref('bookings',expected.id), snap=await tx.get(r);if(!snap.exists())throw Error('الحجز غير موجود.');const b={...snap.data(),id:snap.id};sameRecord(expected,b);
  const patch=managedStatus(b,status);const lesson=ref('studentSchedules',b.studentUid,'lessons',scheduleId(b.id));const ls=await tx.get(lesson);if(!ls.exists()||ls.data().sourceBookingId!==b.id)throw Error('سجل الموعد غير موجود. راجع الإدارة.');
  tx.update(r,{status,updatedAt:serverTimestamp()});tx.update(lesson,{...patch,updatedAt:serverTimestamp()});history(tx,b,status);
  for(const uid of new Set([b.studentUid,b.teacherUid]))notice(tx,uid,'تحديث الحجز',b.subject+' — '+status);
 });
}
async function saveBooking(expected,input){
 await runTransaction(db,async tx=>{
  const r=ref('bookings',expected.id), snap=await tx.get(r);if(!snap.exists())throw Error('الحجز غير موجود.');const b={...snap.data(),id:snap.id};sameRecord(expected,b);
  const teacher=await tx.get(ref('users',input.teacherUid));if(!teacher.exists()||isRetiredTeacherProfile(teacher.data()))throw Error('المعلم غير متاح.');
  const student=await tx.get(ref('users',b.studentUid));if(!student.exists()||student.data().role!=='student')throw Error('حساب الطالب غير متاح.');
  const p=planBooking(b,input,teacher.data());const lesson=ref('studentSchedules',b.studentUid,'lessons',scheduleId(b.id));const ls=await tx.get(lesson);
  if(ls.exists()&&ls.data().sourceBookingId!==b.id)throw Error('يوجد تعارض في سجل الموعد.');
  if(b.scheduleManaged===true&&b.confirmedSlot===p.booking.confirmedSlot&&b.teacherUid===p.booking.teacherUid&&(b.meetUrl||'')===p.booking.meetUrl&&ls.exists()&&ls.data().published===true)return;
  tx.update(r,{...p.booking,updatedAt:serverTimestamp()});tx.set(lesson,{...p.lesson,updatedAt:serverTimestamp()},{merge:true});history(tx,b,p.booking.status);
  const title=b.scheduleManaged?'تعديل موعد الحصة':'تم تأكيد موعد الحصة';
  for(const uid of new Set([b.studentUid,input.teacherUid]))notice(tx,uid,title,p.description);
  if(b.scheduleManaged&&b.teacherUid&&b.teacherUid!==input.teacherUid)notice(tx,b.teacherUid,'تغيير تكليف الحصة','تم إلغاء تكليفك السابق بهذه الحصة.');
 });
}
let dialog;
export async function openBookingSchedule(b,bookings,onSaved){
 if(!b.studentUid||closed(b)){alert('لا يمكن جدولة هذا الطلب المغلق أو غير المرتبط بحساب طالب.');return;}
 if(dialog?.open)return;
 dialog=document.createElement('dialog');dialog.className='zad-booking-schedule-dialog';dialog.setAttribute('aria-label','تأكيد موعد الحصة');
 dialog.innerHTML=`<form><h3>تأكيد / تعديل موعد الحصة</h3><p data-summary></p><label>المعلم<select name="teacher" required><option value="">جار تحميل المعلمين...</option></select></label><label>الموعد بتوقيت القاهرة<input name="slot" type="datetime-local" required></label><label>رابط الحصة (اختياري)<input name="meet" type="url" placeholder="https://"></label><p>سيضاف الموعد إلى جدول الطالب، ويظهر للمعلم، ويرسل إشعار للطرفين. لا يتم تسجيل حضور أو خصم مالي.</p><p>راجع المواعيد الأخرى قبل التأكيد؛ الفحص هنا يقتصر على الحجوزات المحملة ذات نفس وقت البداية.</p><p role="status" data-status></p><div class="zad-booking-schedule-actions"><button type="submit" class="btn gold" disabled>تأكيد الموعد</button><button type="button" class="btn" data-close>رجوع</button></div></form>`;
 document.body.append(dialog);const d=dialog,f=d.querySelector('form'),s=f.elements.teacher,submit=f.querySelector('[type=submit]'),msg=f.querySelector('[data-status]');let busy=false;
 f.querySelector('[data-summary]').textContent=(b.fullName||'طالب')+' — '+b.subject;f.elements.slot.min=cairoNowSlot();f.elements.slot.value=b.confirmedSlot||b.requestedSlot||'';f.elements.meet.value=b.meetUrl||'';
 d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;});d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});f.querySelector('[data-close]').onclick=()=>{if(!busy)d.close();};d.showModal();
 try{const snap=await getDocs(query(collection(db,'users'),where('role','==','teacher'),where('status','==','active')));if(!d.open)return;s.replaceChildren(new Option('اختر المعلم',''));for(const t of snap.docs){const p=t.data();if(isRetiredTeacherProfile(p))continue;const name=p.fullName||p.name||p.displayName;if(name)s.add(new Option(name,t.id));}s.value=b.teacherUid||'';submit.disabled=false;}catch(e){msg.textContent='تعذر تحميل المعلمين: '+(e.code||e.message);}
 f.addEventListener('submit',async e=>{e.preventDefault();if(busy||submit.disabled)return;const input={teacherUid:s.value,slot:f.elements.slot.value,meetUrl:f.elements.meet.value};if(sameStartConflict(bookings,b,input)){msg.textContent='يوجد حجز مؤكد للطالب أو المعلم في نفس الموعد. اختر وقتا آخر.';return;}busy=true;submit.disabled=true;msg.textContent='جار حفظ الموعد...';try{await saveBooking(b,input);d.close();await onSaved();}catch(err){msg.textContent='تعذر الحفظ: '+(err.code||err.message);console.error(err);}finally{busy=false;submit.disabled=false;}});
}
