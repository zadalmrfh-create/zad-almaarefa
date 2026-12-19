export const LIMITS={devices:500,perUser:5,lease:30*86400000,jobAge:86400000,batch:4,readBatch:6};
export function noticeTarget(doc){const f=doc?.fields||{};// Legacy Meet reminders are delivered by the authoritative Meet server, not the platform cursor.
 if(f.type?.stringValue==='meet'&&/\/notifications\/meet-[a-f0-9-]{36}-[-\w]+$/.test(doc?.name||''))return null;
 const audience=f.audience?.stringValue;const uid=f.targetUid?.stringValue||'';if(audience==='user'&&uid)return {audience,uid};if(audience==='all')return {audience,uid:''};if(audience==='admin'&&['signup','booking','book-download'].includes(f.type?.stringValue)&&f.studentUid?.stringValue)return {audience,uid:'',sender:f.studentUid.stringValue};return null;}
export function validDevice(b){return typeof b?.id==='string'&&/^[0-9a-f-]{36}$/.test(b.id)&&typeof b.secret==='string'&&/^[a-f0-9]{64}$/.test(b.secret);}
// Data-only FCM: the existing service worker displays exactly one generic notification.
export function genericMessage(token,url,tag,role='student',kind='notice'){return {message:{token,data:{zad:'1',kind,tag,role:['student','teacher','admin'].includes(role)?role:'student'},webpush:{headers:{TTL:kind==='meet'?'120':kind==='reminder'?'900':'3600',Urgency:['chat','meet'].includes(kind)?'high':'normal'}}}};}

// Only allow known dashboard destinations; never accept arbitrary URLs.
export const destinations=['notifications','bookings','payments','schedule','exams','library','users','chat','meet'];
export function noticeContent(doc, audience, kind='notice', occurrence){
 const f=doc?.fields||{}, t=f.type?.stringValue||'';
 const safe=(x,n)=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
 if(kind==='reminder')return {title:'تذكير بموعد الحصة',body:'موعد حصتك خلال 15 دقيقة. '+safe(occurrence?.lesson?.subject||occurrence?.lesson?.title,100),section:'schedule'};
 // Student-created admin events cannot inject arbitrary text into administrator notifications.
 if(audience==='admin')return ({signup:{title:'حساب جديد',body:'تم تسجيل حساب جديد في المنصة.',section:'users'},booking:{title:'طلب حجز جديد',body:'وصل طلب حجز جديد.',section:'bookings'},'book-download':{title:'نشاط المكتبة',body:'تم تسجيل تنزيل كتاب جديد.',section:'library'}})[t]||{title:'إشعار إداري',body:'راجع إشعارات الإدارة.',section:'notifications'};
 const section=destinations.includes(f.pushSection?.stringValue)?f.pushSection.stringValue: t.includes('payment')?'payments':t.includes('booking')?'bookings':t.includes('exam')?'exams':t.includes('library')||t==='book'?'library':'notifications';
 // Financial and exam notices retain the existing status text, not amounts or grades.
 return {title:safe(f.title?.stringValue,100)||'أكاديمية زاد المعرفة',body:safe(f.message?.stringValue,500)||'لديك إشعار جديد.',section};
}
export function detailedMessage(token,url,tag,role,kind,content,show){
 const m=genericMessage(token,url,tag,role,kind);
 if(content){m.message.data.section=destinations.includes(content.section)?content.section:'notifications';if(show)Object.assign(m.message.data,{title:content.title,body:content.body,details:'1'});}
 return m;
}

