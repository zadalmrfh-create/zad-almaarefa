import {lessonStartMs} from '../student/student-today-core.js';
import {validBookingSlot,formatBookingSlot} from '../../sections/booking/booking-core.js';
export const managed = b=>b?.scheduleManaged===true;
export const scheduleId = id=>'booking-'+id;
export const closed = b=>['مكتمل','ملغي'].includes(b?.status);
const uidValid = s=>typeof s==='string'&&s.length>0&&s.length<=128&&!s.includes('/');
export function planBooking(b, input, teacher, now=Date.now()) {
  if(!uidValid(b?.studentUid)||!b.subject||closed(b))throw Error('لا يمكن جدولة هذا الطلب. راجع حساب الطالب والحالة.');
  if(!uidValid(input.teacherUid)||teacher?.role!=='teacher'||teacher?.status!=='active')throw Error('اختر معلما معتمدا.');
  const slot=input.slot;
  if(!validBookingSlot(slot)||!Number.isFinite(lessonStartMs(slot))||lessonStartMs(slot)<=now)throw Error('اختر موعدا مستقبليا صالحا بتوقيت القاهرة.');
  const teacherName=String(teacher.fullName||teacher.name||teacher.displayName||'').trim();
  if(!teacherName)throw Error('اسم المعلم غير متاح.');
  const meetUrl=String(input.meetUrl||'').trim();
  if(meetUrl){let url;try{url=new URL(meetUrl);}catch{}if(url?.protocol!=='https:'||url.username||url.password||meetUrl.length>1000)throw Error('رابط الحصة يجب أن يبدأ بـ https://.');}
  const booking={status:'تم الحجز',confirmedSlot:slot,teacherUid:input.teacherUid,teacherName,scheduleManaged:true,meetUrl};
  const lesson={title:'حصة '+b.subject,subject:b.subject,teacherUid:input.teacherUid,teacherName,meetUrl,date:slot,recurrence:'once',weekdays:[],endDate:'',status:'scheduled',published:true,sourceBookingId:b.id};
  return {booking,lesson,description:b.subject+' — '+formatBookingSlot(slot)};
}
export function sameStartConflict(bookings,b,input){return bookings.find(x=>x.id!==b.id&&x.status==='تم الحجز'&&(x.confirmedSlot||x.finalSlot||x.scheduledSlot)===input.slot&&(x.teacherUid===input.teacherUid||x.studentUid===b.studentUid));}
export function managedStatus(b,status){if(!managed(b)||b.status!=='تم الحجز'||!['مكتمل','ملغي'].includes(status))throw Error('لتغيير الموعد استخدم زر تعديل الموعد، ولا يمكن إعادة فتح حجز مغلق.');return status==='ملغي'?{status:'cancelled',published:false}:{status:'completed'};}
export function teacherBookingLesson(b){if(!managed(b)||!['تم الحجز','مكتمل'].includes(b.status)||!validBookingSlot(b.confirmedSlot)||!b.studentUid)return null;return {id:scheduleId(b.id),title:'حصة '+b.subject,subject:b.subject,date:b.confirmedSlot,teacherUid:b.teacherUid,teacherName:b.teacherName,audience:'selected',targetUids:[b.studentUid],published:true};}
