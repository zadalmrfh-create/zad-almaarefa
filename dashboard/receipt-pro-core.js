export const receiptIdOk=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
export function receiptModel(p,map=new Map(),student={}){
 if(p?.status!=='approved'||!receiptIdOk(p.id))throw Error('RECEIPT_NOT_APPROVED');
 const amount=p.approvedPiastres??p.amountPiastres;
 if(!Number.isSafeInteger(amount)||amount<=0)throw Error('INVALID_AMOUNT');
 const rows=(Array.isArray(p.allocations)?p.allocations:[]).map(a=>{
  if(!Number.isSafeInteger(a.amountPiastres)||a.amountPiastres<0)throw Error('INVALID_ALLOCATION');
  const l=map.get(String(a.attendanceId||''));
  return {name:(l?(Array.isArray(l.subjects)&&l.subjects.length?l.subjects.join('، '):l.subject||'حصة تعليمية'):'حصة مسجلة')+(l?.deleted===true?' (ملغاة)':''),date:l?.date||'غير متاح',amount:a.amountPiastres};
 });
 const allocated=rows.reduce((a,b)=>a+b.amount,0),credit=p.creditPiastres??Math.max(0,amount-allocated);
 if(!Number.isSafeInteger(credit)||credit<0)throw Error('INVALID_CREDIT');
 return {id:p.id,number:'ZAD-'+p.id.toUpperCase(),uid:p.studentUid,student:p.studentName||student.fullName||student.name||'طالب',amount,rows,allocated,credit,mismatch:allocated+credit!==amount,created:p.createdAt,reviewed:p.reviewedAt,method:'فودافون كاش',kind:p.targetType==='advance'?'مقدم لحصص قادمة':p.targetType==='lessons'?'سداد حصص محددة':'سداد مستحقات / مقدم',reference:p.reference||'غير مذكور'};
}
export const egp=n=>(n/100).toFixed(2)+' ج.م';
const ones=['','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة'];
const tens=['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];
const hundreds=['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'];
function words(n){if(n===0)return 'صفر';for(const [k,singular,dual,plural] of [[1000000,'مليون','مليونان','ملايين'],[1000,'ألف','ألفان','آلاف']])if(n>=k){let a=Math.floor(n/k),r=n%k;return (a===1?singular:a===2?dual:a<=10?words(a)+' '+plural:words(a)+' '+singular)+(r?' و'+words(r):'');}if(n>=100)return hundreds[Math.floor(n/100)]+(n%100?' و'+words(n%100):'');if(n<10)return ones[n];if(n===10)return 'عشرة';if(n===11)return 'أحد عشر';if(n===12)return 'اثنا عشر';if(n<20)return ones[n-10]+' عشر';return (n%10?ones[n%10]+' و':'')+tens[Math.floor(n/10)];}
export function amountWords(n){if(!Number.isSafeInteger(n)||n<0)throw Error('INVALID_AMOUNT');const p=n%100;return words(Math.floor(n/100))+' جنيه مصري'+(p?' و'+words(p)+' قرش':'')+' فقط لا غير';}
export function pagesFor(rows,size=12){if(!Number.isInteger(size)||size<1)throw Error('INVALID_PAGE_SIZE');return rows.length?Array.from({length:Math.ceil(rows.length/size)},(_,i)=>rows.slice(i*size,(i+1)*size)):[[]];}
export function receiptLink(id,base){if(!receiptIdOk(id))throw Error('INVALID_RECEIPT_ID');const u=new URL('receipt-verify.html',base);u.searchParams.set('id',id);return u.href;}
