import {getPreviewContext} from '../admin-preview-core.js';
import {auth,db} from '../../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {collection,addDoc,getDocs,onSnapshot,query,where,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {toPiastres,amountDue,amountPaid,amountRemaining,money,html,isCharge} from '../payment-utils.js';
import {isCurrentPayment,paymentCreatedMs} from '../payment-ledger-period.js';
import {advanceSnapshot} from '../advance-credit.js';
import {receiptLink} from '../receipt-pro-core.js?v=1';
const $=id=>document.getElementById(id);
let uid='',lessons=[],requests=[],profile={},busy=false;
let unsubLive=[],liveRefreshTimer=null;
function stopLiveUpdates(){
  for(const stop of unsubLive){try{stop();}catch(e){console.warn(e);}}
  unsubLive=[];
  if(liveRefreshTimer)clearTimeout(liveRefreshTimer);
  liveRefreshTimer=null;
}
function enableLiveUpdates(){
  stopLiveUpdates();
  if(!uid)return;
  const activeUid=uid;
  for(const name of ['lessonAttendance','vodafonePayments']){
    let first=true;
    const unsub=onSnapshot(query(collection(db,name),where('studentUid','==',activeUid)),
      ()=>{
        if(first){first=false;return;}
        if(uid!==activeUid)return;
        if(liveRefreshTimer)clearTimeout(liveRefreshTimer);
        liveRefreshTimer=setTimeout(()=>{if(uid===activeUid)load().catch(console.error);},250);
      },error=>{
        feedback('⚠️ التحديث المباشر غير متاح لـ '+name+': '+(error.code||error.message),true);
      });
    unsubLive.push(unsub);
  }
}

const statusText={pending:'⏳ قيد مراجعة الإدارة',approved:'✅ معتمد',rejected:'❌ مرفوض'};
const form=$('zadVodafonePaymentForm'),msg=$('zadVodafoneMessage');
function feedback(text,error=false){msg.textContent=text;msg.className=error?'zad-pay-error':'zad-pay-ok';}
function draw(){
 const dueLessons=lessons.filter(isCharge).filter(x=>amountRemaining(x)>0);
 const total=lessons.filter(isCharge).reduce((s,x)=>s+amountDue(x),0);
 const paid=lessons.filter(isCharge).reduce((s,x)=>s+amountPaid(x),0);
 const advance=advanceSnapshot(lessons,requests);
 $('zadVodafoneDue').textContent=money(total);$('zadVodafonePaid').textContent=money(paid);
 $('zadVodafoneRemaining').textContent=money(advance.unpaidAfterPiastres);
 $('zadVodafoneAdvance').textContent=money(advance.availableAdvancePiastres);
 $('zadVodafoneUsedAdvance').textContent=money(advance.usedAdvancePiastres);
 const status=$('zadVodafoneAccountStatus');
 if(status){
   status.className='zad-student-balance-indicator '+(advance.availableAdvancePiastres>0?'is-credit':advance.unpaidAfterPiastres>0?'is-debt':'is-zero');
   status.textContent=advance.availableAdvancePiastres>0?'✅ لك عند المنصة رصيد مقدم '+money(advance.availableAdvancePiastres):advance.unpaidAfterPiastres>0?'❌ عليك مستحقات غير مسددة '+money(advance.unpaidAfterPiastres):'✔️ حسابك متوازن، لا يوجد رصيد مقدم أو مستحقات الآن.';
 }
 const chosen=new Set([...document.querySelectorAll('[name="zadVodafoneLesson"]:checked')].map(c=>c.value));
 $('zadVodafoneLessons').innerHTML=dueLessons.length?dueLessons.map(x=>`<label class="zad-pay-lesson"><input type="checkbox" name="zadVodafoneLesson" value="${html(x.id)}" ${chosen.has(x.id)?'checked':''}><span><b>${html(x.subject||'حصة')}</b> — ${html(x.date||'بلا تاريخ')}<small>المتبقي ${money(amountRemaining(x))} من ${money(amountDue(x))}</small></span></label>`).join(''):'<p>لا توجد حصص مستحقة حاليًا.</p>';
 $('zadVodafoneHistory').innerHTML=requests.length?requests.map(x=>{
   const related=(Array.isArray(x.allocations)&&x.allocations.length?x.allocations.map(a=>({id:a.attendanceId,amount:a.amountPiastres})):Array.isArray(x.lessonIds)?x.lessonIds.map(id=>({id,amount:null})):[]);
   const cancelled=related.filter(a=>{
     const item=lessons.find(l=>l.id===a.id);
     return !item||item.deleted===true;
   });
   const warning=x.status==='approved'&&cancelled.length?'⚠️ مبلغ مرتبط بحصة ملغاة، يرجى مراجعة الإدارة للتسوية. ':'';
   const subjectList=related.map(a=>{
     const item=lessons.find(l=>l.id===a.id);
     return item?(item.subject||'حصة')+(item.deleted===true?' (ملغاة)':''):'حصة غير متاحة';
   }).join('، ');
   const date=x.createdAt?.toDate?x.createdAt.toDate().toLocaleString('ar-EG'):'تاريخ غير مسجل';
   const archived=!isCurrentPayment(x);
   const credit=Number(x.creditPiastres||0);
   const purpose=x.targetType==='advance'?'دفعة مقدمة للحصص القادمة':(subjectList||'سداد مستحقات عامة')+(credit>0?' + رصيد مقدم '+money(credit):'');
   return `<tr><td>${money(x.amountPiastres)}</td><td>${html(purpose)}${archived?'<small style="display:block;color:#eac36e">📁 عملية مؤرشفة (عرض فقط، لا تُحسب في السجل المالي الجديد)</small>':''}<small style="display:block">${html(date)}</small></td><td>${html(x.reference||'—')}</td><td>${statusText[x.status]||'—'}</td><td>${html(warning+(x.adminNote||''))||'—'}${x.status==='approved'&&!archived?`<br><a class="btn" href="${html(receiptLink(x.id,new URL('../receipt-pro-core.js',import.meta.url)))}" target="_blank" rel="noopener">🧾 عرض / تحميل الإيصال</a>`:''}</td></tr>`;
 }).join(''):'<tr><td colspan="5">لا توجد طلبات تحويل بعد.</td></tr>';
 const hasDues=dueLessons.length>0;$('zadVodafoneSend').disabled=busy;
 $('zadVodafoneNoDue').hidden=hasDues;
 $('zadVodafoneNoDue').textContent='لا توجد حصص مستحقة الآن. يمكنك الدفع مقدمًا وسيُحسب رصيدًا لك بعد اعتماد الإدارة.';
}
async function load(){
 if(!uid)return;
 try{
  feedback('جارٍ تحميل مستحقاتك وطلبات الدفع...');
  const [as,ps]=await Promise.allSettled([
   getDocs(query(collection(db,'lessonAttendance'),where('studentUid','==',uid))),
   getDocs(query(collection(db,'vodafonePayments'),where('studentUid','==',uid)))
  ]);
  if(as.status==='rejected'||ps.status==='rejected'){
   const failed=as.status==='rejected'?'سجلات الحصص':'التحويلات';
   const err=(as.status==='rejected'?as:ps).reason;
   const text=err?.code==='permission-denied'?'صلاحيات Firebase أو حساب الدخول الحالي لا تسمح بعرض السجلات.':'تحقق من الاتصال ثم أعد المحاولة.';
   feedback('تعذر تحميل '+failed+': '+text+' '+(err?.code||err?.message||''),true);
   console.error('Student payments read failed',err);return;
  }
  lessons=as.value.docs.map(d=>({id:d.id,...d.data()}));
  requests=ps.value.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>paymentCreatedMs(b)-paymentCreatedMs(a));
  draw();feedback('✅ تم تحديث الحصص والتحويلات المعتمدة والمؤرشفة.');
  window.dispatchEvent(new Event('zad:payments-updated'));
 }catch(e){console.error('Vodafone payment student load:',e);feedback('تعذر تحميل البيانات: '+(e.code||e.message),true);}
}
$('zadVodafoneCopy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText('01042239704');feedback('تم نسخ رقم المحفظة.');}catch{feedback('رقم المحفظة: 01042239704');}});
$('zadVodafoneRefresh')?.addEventListener('click',load);
window.addEventListener('zad:refresh-student-payment-section',load);
$('zadVodafoneMode')?.addEventListener('change',()=>{$('zadVodafoneChooseLessons').hidden=$('zadVodafoneMode').value!=='lessons';});
form?.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!uid)return;
 const amt=toPiastres($('zadVodafoneAmount').value);
 const mode=$('zadVodafoneMode').value;
 const selected=[...form.querySelectorAll('[name="zadVodafoneLesson"]:checked')].map(x=>x.value);
 const sender=$('zadVodafoneSender').value.trim();
 const candidates=lessons.filter(isCharge).filter(r=>amountRemaining(r)>0 && (mode==='balance'||selected.includes(r.id)));
 const cap=candidates.reduce((s,x)=>s+amountRemaining(x),0);
 if(!['lessons','balance','advance'].includes(mode)){feedback('اختر طريقة السداد.',true);return;}
 if(mode==='lessons'&&!selected.length){feedback('اختر حصة واحدة على الأقل.',true);return;}
 if(!/^01\d{9}$/.test(sender)){feedback('أدخل رقم هاتف مصري صحيح مكوّن من 11 رقمًا.',true);return;}
 if(!Number.isSafeInteger(amt)||amt<100||amt>100000000){feedback('المبلغ يجب أن يكون من جنيه واحد إلى مليون جنيه.',true);return;}
 if(mode==='lessons'&&amt>cap){feedback('المبلغ أكبر من المتبقي في الحصص المختارة: '+money(cap),true);return;}
 if(!window.confirm('هل حوّلت '+money(amt)+' بالفعل إلى 01042239704؟ تقديم الطلب لا يؤكد وصول المبلغ.'))return;
 busy=true;draw();feedback('جارٍ إرسال طلب المراجعة...');
 try{
  await addDoc(collection(db,'vodafonePayments'),{
   studentUid:uid,studentName:String(profile.fullName||profile.name||auth.currentUser?.displayName||'طالب').slice(0,120),
   amountPiastres:amt,targetType:mode,lessonIds:mode==='lessons'?selected:[],
   senderPhone:sender,reference:$('zadVodafoneReference').value.trim().slice(0,100),
   note:$('zadVodafoneNote').value.trim().slice(0,350),
   method:'vodafone-cash',status:'pending',createdAt:serverTimestamp()
  });
  form.reset();$('zadVodafoneChooseLessons').hidden=true;
  await load();feedback('✅ تم إرسال طلب التحويل. لو المبلغ مقدم أو زائد عن المستحقات، سيظهر كرصد مقدم بعد اعتماد الإدارة.');
 }catch(err){console.error(err);feedback('تعذر إرسال الطلب: '+(err.code||err.message),true);}
 finally{busy=false;draw();}
});
onAuthStateChanged(auth,async user=>{
  stopLiveUpdates();
  if(!user){uid='';feedback('سجّل الدخول بحساب الطالب أولًا.',true);return;}
  const pv=await getPreviewContext(user,'student');
  if(pv.denied)return;
  uid=pv.uid;
  try {
    const p=await import('https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js');
    const snap=await p.getDoc(p.doc(db,'users',uid));profile=snap.data()||{};
  }catch(e){console.warn(e);}
  await load();
  enableLiveUpdates();
});
