// Read-only, authenticated queries restricted to the selected student.
// Reuse EXACTLY the platform's advance allocation, never debit/write here.
import {advanceSnapshot} from '../advance-credit.js';
import {amountDue,amountPaid,amountRemaining} from '../payment-utils.js';
const unpack=v=>v?.stringValue??v?.booleanValue??(v?.integerValue!=null?Number(v.integerValue):v?.doubleValue??v?.timestampValue??null);
export function decodeDocs(rows){return rows.filter(r=>r.document).map(({document:d})=>({id:d.name.split('/').at(-1),...Object.fromEntries(Object.entries(d.fields||{}).map(([k,v])=>[k,unpack(v)]))}))}
export function financialRows(lessons,payments){
 const {byLesson}=advanceSnapshot(lessons,payments),result=Object.create(null);
 for(const r of lessons){
  if(typeof r.meetId!=='string'||!/^[-\w]{1,128}$/.test(r.meetId))continue;
  const key=r.meetId;
  // Prefer active canonical rows; flag ambiguous duplicates rather than guess.
  if(result[key]&&!result[key].deleted&&!r.deleted){result[key]={state:'ambiguous'};continue}
  if(result[key]&&!result[key].deleted)continue;
  if(r.deleted===true){result[key]={state:'deleted',deleted:true};continue}
  const due=amountDue(r),cash=amountPaid(r),advance=byLesson.get(r.id)?.advanceAppliedPiastres||0,
    remaining=byLesson.get(r.id)?.afterPiastres??amountRemaining(r);
  result[key]={state:due===0?'free':remaining===0?'paid':remaining<due?'partial':'unpaid',due,cash,advance,remaining}
 }
 return result
}
export async function fetchReportFinance(auth,student,account){
 await auth.authStateReady();const u=auth.currentUser;
 if(!u||u.uid!==account||typeof student!=='string'||!/^[-\w]{1,128}$/.test(student))throw Error('account');
 const token=await u.getIdToken();
 const project=auth.app.options.projectId;
 if(!/^[a-z0-9-]+$/.test(project)||auth.currentUser?.uid!==account)throw Error('account');
 const url='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents:runQuery';
 async function query(collection,fields){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
  try{
   const r=await fetch(url,{method:'POST',cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:controller.signal,
    body:JSON.stringify({structuredQuery:{from:[{collectionId:collection}],select:{fields:fields.map(fieldPath=>({fieldPath}))},where:{fieldFilter:{field:{fieldPath:'studentUid'},op:'EQUAL',value:{stringValue:student}}}}})});
   if(!r.ok||auth.currentUser?.uid!==account)throw Error('permission');
   const rows=await r.json();if(!Array.isArray(rows))throw Error('query');return decodeDocs(rows)
  }finally{clearTimeout(timer)}
 }
 const [lessons,payments]=await Promise.all([query('lessonAttendance',['meetId','studentUid','date','price','status','paid','cashPaidPiastres','advanceUseMode','deleted']),query('vodafonePayments',['status','creditPiastres','createdAt'])]);
 if(auth.currentUser?.uid!==account)throw Error('account');
 return financialRows(lessons,payments)
}
