// Private service binding only. A create precondition preserves all edits and archived rows on retries.
export async function recordMeetAttendance(e,job,{google,profile,base,cairoMinute}){
 const {room,teacher,student,title,start,price,needsPrice}=job;
 if(!/^[a-f0-9-]{36}$/.test(room)||![teacher,student].every(u=>typeof u==='string'&&/^[-\w]{1,128}$/.test(u))||student===teacher||
    !Number.isSafeInteger(start)||typeof title!=='string'||!title.trim()||title.length>80||
    !Number.isFinite(price)||price<0||price>100000||Math.round(price*100)/100!==price)throw Error('BAD_ATTENDANCE');
 const [t,s]=await Promise.all([profile(e,teacher),profile(e,student)]);
 if(t.role!=='teacher'||s.role!=='student'||[t,s].some(p=>p.status&&p.status!=='active'))return {state:'review'};
 const str=x=>({stringValue:String(x)}),name=(p,fallback)=>str(String(p.fullName||p.name||p.displayName||fallback).slice(0,120));
 const id='meet-'+room+'-'+student;
 const fields={
  teacherUid:str(teacher),studentUid:str(student),teacherName:name(t,job.teacherName),studentName:name(s,job.studentName),
  recordedByUid:str('zad-meet-server'),date:str(cairoMinute(start).slice(0,10)),status:str('حاضر'),
  price:Number.isInteger(price)?{integerValue:String(price)}:{doubleValue:price},paid:{booleanValue:false},
  advanceUseMode:str('deduct'),currency:str('EGP'),note:str(needsPrice?'زاد ميت • راجع سعر الحصة':'زاد ميت • حضور تلقائي'),
  source:str('zad-meet'),meetId:str(room),subject:str(title),subjects:{arrayValue:{values:[str(title)]}}
 };
 const write={update:{name:base(e).slice('https://firestore.googleapis.com/v1/'.length)+'/lessonAttendance/'+id,fields},
  currentDocument:{exists:false},updateTransforms:['createdAt','updatedAt'].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))};
 const {r,j}=await google(e,base(e)+':commit',{writes:[write]});
 if(r.ok||j.error?.status==='ALREADY_EXISTS')return {state:'done'};
 if(r.status===403)return {state:'denied'};
 throw Error('ATTENDANCE_WRITE_FAILED')
}
