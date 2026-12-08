import {CHAT_API} from '../assets/chat-config.js';
import {receiptPdf} from './receipt-pro-pdf.js?v=1';
import {receiptIdOk} from './receipt-pro-core.js?v=1';
const MAX=5*1024*1024;
export async function sendApprovedReceipt(auth,p,lessonMap,student){
 if(p?.status!=='approved'||!receiptIdOk(p.id)||!p.studentUid)throw Error('RECEIPT_NOT_APPROVED');
 const owner=auth.currentUser;if(!owner)throw Error('LOGIN_REQUIRED');
 const api=async(path,b)=>{if(auth.currentUser?.uid!==owner.uid)throw Error('STALE_SESSION');const token=await owner.getIdToken();if(auth.currentUser?.uid!==owner.uid)throw Error('STALE_SESSION');const res=await fetch(CHAT_API+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(b),cache:'no-store',signal:AbortSignal.timeout(60000)});const j=await res.json();if(!res.ok||!j.ok)throw Error(j.error||'CHAT_UNAVAILABLE');return j;};
 const thread=await api('/open',{uid:p.studentUid});
 const blob=await receiptPdf(p,lessonMap,student);
 if(blob.size>MAX)throw Error('RECEIPT_TOO_LARGE');
 const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('PDF_READ_FAILED'));r.readAsDataURL(blob);});
 return api('/send',{id:thread.id,receiptId:p.id,text:'تم اعتماد دفعتك بنجاح. مرفق إيصال استلام الدفعة المعتمد من إدارة أكاديمية زاد المعرفة. شكرًا لثقتكم بنا.',file:{name:`ZAD-${p.id}.pdf`,mime:'application/pdf',data}});
}
