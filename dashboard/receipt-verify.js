import {auth,db} from '../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {receiptIdOk,receiptModel,egp} from './receipt-pro-core.js?v=1';
import {receiptPdf,downloadReceipt} from './receipt-pro-pdf.js?v=1';
const $=id=>document.getElementById(id),status=$('receiptStatus'),details=$('receiptDetails'),download=$('receiptDownload'),login=$('receiptLogin');
const id=new URL(location.href).searchParams.get('id');let generation=0;
onAuthStateChanged(auth,async user=>{const g=++generation;details.textContent='';download.hidden=true;download.onclick=null;login.hidden=true;
 if(!receiptIdOk(id)){status.textContent='رقم إيصال غير صالح.';return;}
 if(!user){status.textContent='سجّل الدخول بحساب صاحب الإيصال أو الإدارة ثم افتح الرابط مجددًا.';login.hidden=false;return;}
 try{const s=await getDocFromServer(doc(db,'vodafonePayments',id));if(g!==generation)return;if(!s.exists())throw Error('NOT_FOUND');const p={...s.data(),id:s.id};const m=receiptModel(p);status.textContent='تم التحقق من وجود دفعة معتمدة في سجلات أكاديمية زاد المعرفة.';details.textContent=`رقم الإيصال: ${m.number} | الطالب: ${m.student} | المبلغ: ${egp(m.amount)}. قارن هذه البيانات بالإيصال الموجود معك.`;
 download.hidden=false;download.onclick=async()=>{download.disabled=true;try{const rows=await Promise.all((p.allocations||[]).map(async a=>{try{const s=await getDocFromServer(doc(db,'lessonAttendance',String(a.attendanceId)));return [s.id,s.data()];}catch{return [String(a.attendanceId),null];}}));if(g!==generation||auth.currentUser?.uid!==user.uid)return;const pdf=await receiptPdf(p,new Map(rows));if(g===generation&&auth.currentUser?.uid===user.uid)downloadReceipt(pdf,p.id);}catch{status.textContent='تعذر تنزيل الإيصال. حاول مرة أخرى.';}finally{download.disabled=false;}};
 }catch{if(g===generation)status.textContent='لم يتأكد وجود إيصال معتمد متاح لحسابك. راجع تسجيل الدخول أو تواصل مع الإدارة.';}
});
