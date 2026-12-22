// Presentation only: the report never writes attendance, payments or balances.
import {attendance} from './time.mjs?v=33';
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'});
export function cairoDate(t){const p=Object.fromEntries(dateFormat.formatToParts(t).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
export const statusLabel={present:'حاضر',absent:'غائب',noTeacher:'لم يحضر المعلم',noOverlap:'بدون وقت مشترك',cancelled:'ملغاة'};
export const financeLabel={paid:'مدفوعة / مغطاة',partial:'مدفوعة جزئيًا',unpaid:'غير مدفوعة',free:'مجانية',deleted:'محذوفة من الحضور',ambiguous:'تحتاج مراجعة',unknown:'غير متاح'};
export const duration=t=>t==null?'—':Math.floor(t/60000)+' د '+Math.floor(t/1000%60)+' ث';
export const stamp=t=>t?new Date(t).toLocaleString('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'short',timeStyle:'short',hour12:true}):'—';
export const amount=v=>v==null?'—':(v/100).toFixed(2)+' ج.م';
export const qualityLabel=q=>!q?'غير متاح':q.weak===0?'جيدة في القياسات المتاحة':q.weak/q.samples>=.3?'ضعيفة':'متذبذبة';
export const metric=(q,k)=>q?.metrics?.[k]?.avg??null;
export function roomReport(r,role){
 if(!r.ended)return null;
 if(r.smartReport?.version===1&&Array.isArray(r.smartReport.people))return r.smartReport;
 const a=role==='admin'&&r.people&&r.logs?attendance(r):r.attendance||[];
 const cancelled=r.ended<r.start&&!r.started;
 const people=a.map(x=>({...x,role:'student',disconnects:null,quality:null,
  status:cancelled?'cancelled':!x.total?'noTeacher':!x.present?'absent':x.shared?'present':'noOverlap'}));
 if(role!=='student'&&r.people?.[0]){
  const p=r.people[0],spans=[];
  for(const l of (r.logs||[]).filter(l=>l.uid===p.uid).sort((a,b)=>a.in-b.in)){
   const s=Math.max(l.in,r.start-300000),e=Math.min(l.out||r.ended,r.ended,r.end);
   if(s>=e)continue;const last=spans.at(-1);if(last&&s<=last[1])last[1]=Math.max(last[1],e);else spans.push([s,e])
  }
  const present=spans.reduce((n,[a,b])=>n+b-a,0);
  people.unshift({uid:p.uid,name:p.name,role:'teacher',present,first:spans[0]?.[0]??null,last:spans.at(-1)?.[1]??null,returns:Math.max(0,spans.length-1),late:present?Math.max(0,spans[0][0]-r.start):null,disconnects:null,quality:null,status:cancelled?'cancelled':present?'present':'absent'})
 }
 return {version:0,held:!!r.started,cancelled,people}
}
export function dateWindow(now,days){const last=cairoDate(now);const first=new Date(last+'T12:00:00Z');first.setUTCDate(first.getUTCDate()-days+1);return [first.toISOString().slice(0,10),last]}
export function selection(rows,role,now,days,search='',state='all',room=''){
 const [first,last]=dateWindow(now,days);
 const key=String(search).normalize('NFKC').toLowerCase().trim();
 const selected=[];
 for(const r of rows){
  if(!r.ended||(room&&r.id!==room))continue;
  const d=cairoDate(r.start);if(!room&&(d<first||d>last))continue;
  const data=roomReport(r,role);if(!data)continue;
  const people=data.people.filter(p=>(!key||[r.title,r.teacher,p.name].some(v=>String(v||'').normalize('NFKC').toLowerCase().includes(key)))&&(state==='all'||(state==='late'?p.late>0&&p.status==='present':p.status===state)));
  if(people.length||(!data.people.length&&state==='all'&&!key))selected.push({r,data,people})
 }
 return selected.sort((a,b)=>b.r.start-a.r.start)
}
export function summary(list){
 const people=list.flatMap(x=>x.people),students=people.filter(p=>p.role==='student'&&p.status!=='cancelled');
 return {lessons:list.length,held:list.filter(x=>x.data.held&&!x.data.cancelled).length,present:students.filter(x=>x.status==='present').length,absent:students.filter(x=>x.status==='absent').length,late:students.filter(x=>x.status==='present'&&x.late>0).length,minutes:Math.round(students.reduce((n,x)=>n+(x.shared||0),0)/60000),unmeasured:people.filter(p=>!p.quality).length}
}
export function exportRows(list,finance,role){
 const header=['الحصة','المعلم','التاريخ (القاهرة)','المشارك','الدور','الحالة','أول دخول','آخر خروج','وجود (ثانية)','مع المعلم (ثانية)','تأخير (ثانية)','الرجوع','انقطاع الاتصال','جودة الاتصال','عينات القياس','RTT (ms)','فقد الصوت (%)','تذبذب الصوت (ms)','فقد الفيديو (%)'];
 if(role==='admin')header.push('حالة الدفع','سعر الحصة (ج.م)','مدفوع نقداً (ج.م)','من المقدم (ج.م)','المتبقي (ج.م)');
 return [header,...list.flatMap(({r,people})=>people.map(p=>{
  const q=p.quality,f=finance.get(p.uid)?.[r.id];
  const row=[r.title,r.teacher,stamp(r.start),p.name,p.role==='teacher'?'معلم':'طالب',statusLabel[p.status]||'—',stamp(p.first),stamp(p.last),Math.round((p.present||0)/1000),p.shared==null?'':Math.round(p.shared/1000),p.late==null?'':Math.round(p.late/1000),p.returns??'',p.disconnects==null?'غير متاح':p.disconnectsPartial?('على الأقل '+p.disconnects):p.disconnects,qualityLabel(q),q?.samples??'',metric(q,'rtt')??'',metric(q,'audioLoss')??'',metric(q,'jitter')??'',metric(q,'videoLoss')??''];
  if(role==='admin')row.push(p.role==='teacher'?'—':financeLabel[f?.state]||'غير متاح',...[f?.due,f?.cash,f?.advance,f?.remaining].map(v=>v==null?'':v/100))
  return row
 }))]
}
