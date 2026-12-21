import {collection,query,where,orderBy,limit,getDocsFromServer} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
const labels={
 periodic:'تكرر الانقطاع بعد عدد الثواني التالي',standby:'انتقل جدول الحصص للاتصال الاحتياطي',writeFailed:'تعذّر إرسال فحص الاتصال',handshake:'لم يصل جدول الحصص بعد فتح الاتصال',idleClose:'أغلق الطرف الآخر الاتصال أو غادر',
 attempt:'محاولة الاتصال بزاد ميت',connected:'نجح الاتصال ووصل جدول الحصص',
 PENDING:'الحساب ينتظر الموافقة',BLOCKED:'الحساب موقوف',AUTH_LIMIT:'تجاوز حد طلبات تسجيل الدخول',ADMIN_LIMIT:'تجاوز حد التحقق من الصلاحيات',PROFILE_LIMIT:'تجاوز حد التحقق من الحساب',ROOM_LIMIT:'طلبات دخول كثيرة',
 AUTH_TEMP:'خدمة الدخول غير متاحة مؤقتًا',ADMIN_TEMP:'تعذّر فحص الصلاحيات',PROFILE_TEMP:'تعذّر تحميل الحساب',ticket:'رفض خادم الدخول الطلب',token:'تعذّر تجديد جلسة المنصة',
 timeout:'انتهت مهلة طلب الدخول',network:'تعذّر الوصول لخدمة الدخول',socket:'انقطع الاتصال بالخادم',closed:'أُغلقت قناة الاتصال',policy:'رفض الخادم الاتصال وفق سياسة الوصول',size:'تجاوز حجم الرسالة الحد المسموح',heartbeat:'لم يرد الخادم في المهلة المحددة',exhausted:'تستمر محاولة الاستعادة كل دقيقة',unknown:'فشل بدء الاتصال دون سبب محدد',
 script:'خطأ في التطبيق',offline:'انقطعت شبكة الجهاز',ice:'فشل اتصال الوسائط المباشر',weak:'جودة الشبكة ضعيفة',camera:'تعذّر تشغيل الكاميرا',mic:'تعذّر تشغيل الميكروفون',permission:'رفض إذن الصوت أو الصورة',record:'فشل التسجيل',renderer:'توقف عرض الصفحة',startup:'تعطّل عند الفتح',native:'توقف التطبيق',memory:'نفاد الذاكرة'
};
const when=t=>new Date(t).toLocaleString('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'medium',timeStyle:'medium'});
async function read(db,uid,field,n){
 const prefix=uid+':';
 const result=await getDocsFromServer(query(collection(db,'loginLogs'),where(field,'>=',prefix),where(field,'<',prefix+';'),orderBy(field,'desc'),limit(n)));
 return result.docs.flatMap(doc=>{
  const data=doc.data();
  if(data.uid!==uid||typeof data.meetReport!=='string'||data.meetReport.length>800)return [];
  try{
   const e=JSON.parse(data.meetReport);
   if(!Number.isSafeInteger(e.time)||e.time<1e12||e.time>1e13||data[field]!==prefix+e.time||typeof e.device!=='string'||!Object.hasOwn(labels,e.code))return [];
   return [e];
  }catch{return []}
 });
}
export function showReports(db,uid,name){
 const d=document.createElement('dialog');
 d.dir='rtl';d.style.cssText='width:min(620px,94vw);box-sizing:border-box;border:1px solid #81939766;border-radius:18px;padding:20px;background:Canvas;color:CanvasText;line-height:1.7;max-height:85vh;overflow:auto';
 function add(root,tag,text){const el=document.createElement(tag);el.textContent=text;root.append(el);return el}
 add(d,'h2','سجل زاد ميت • '+name);
 const refresh=add(d,'button','تحديث'),close=add(d,'button','إغلاق');
 for(const b of [refresh,close]){b.type='button';b.className='btn';b.style.margin='4px'}
 close.onclick=()=>d.close();d.onclose=()=>d.remove();
 const body=add(d,'section','');body.setAttribute('aria-live','polite');
 refresh.onclick=async()=>{
  refresh.disabled=true;body.textContent='جارٍ تحميل تقارير الطالب…';
  try{
   const [rows,attempt,ok]=await Promise.all([read(db,uid,'meetStamp',50),read(db,uid,'meetAttempt',1),read(db,uid,'meetSuccess',1)]);
   body.replaceChildren();
   if(!rows.length){add(body,'p','لم يصل تقرير لهذا الحساب حتى الآن. يلزم تفعيل مشاركة التقارير على جهاز الطالب والوصول إلى المنصة.');return}
   for(const [title,e] of [['آخر محاولة',attempt[0]],['آخر اتصال ناجح',ok[0]]]){
    add(body,'p',title+' • '+(e?when(e.time)+' • '+e.device.slice(0,90):'لم يصل تقرير'));
   }
   add(body,'small','آخر ٥٠ حدثًا من أجهزة الحساب بتوقيت القاهرة. الوقت والنظام حسب ما يبلّغه الجهاز.');
   for(const e of rows){
    const line=add(body,'article','');line.style.cssText='border-top:1px solid #81939755;padding:12px 0';
    const detail=e.code==='connected'?(e.detail?' • عدد الحصص '+e.detail:' • الجدول فارغ'):Number.isInteger(e.detail)&&e.detail>0?' • '+e.detail:'';
    add(line,'strong',labels[e.code]+detail).style.color=e.code==='connected'?'#098875':'inherit';
    add(line,'div',when(e.time)+' • '+e.device.slice(0,90));
    add(line,'small',e.code+(Number.isSafeInteger(e.duration)&&e.duration>=0?' • مدة الاتصال '+e.duration+' ثانية':''));
   }
  }catch{body.textContent='تعذّر تحميل التقارير. راجع اتصال المنصة وصلاحية الأدمن ثم اضغط تحديث.'}
  finally{refresh.disabled=false}
 };
 document.body.append(d);d.showModal();refresh.click();
}
