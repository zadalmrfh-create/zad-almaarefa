import {publishTodayQueue} from './today-queues.js?v=20261122-step5';
import {sharedAdminGetDocs,clearAdminReadCache} from './firestore-read-cache.js';
const getDocs=(ref)=>sharedAdminGetDocs(ref,rawGetDocs,auth);
/* إدارة تحويلات فودافون كاش: إظهار مصدر التحويل، توقيته والحصص المرتبطة به؛ دون حذف سجلات مالية معتمدة. */
import {auth,db} from '../../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {collection,doc,getDoc,getDocFromServer,getDocs as rawGetDocs,query,where,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {amountDue,amountPaid,amountRemaining,money,html,isCharge} from '../payment-utils.js';
import {isCurrentPayment,ledgerStartedAt} from '../payment-ledger-period.js';
import {groupStudentAccounts,hasStudentFinancialActivity} from '../student-account-balance.js';
import {studentPaymentBreakdown} from '../student-payment-breakdown.js';
import {paymentReceiptHtml,paymentReceiptSummary} from '../payment-receipt.js?v=receipt-pro1';
import {receiptPdf,downloadReceipt} from '../receipt-pro-pdf.js?v=1';
import {sendApprovedReceipt} from '../receipt-pro-delivery.js?v=1';
const $=id=>document.getElementById(id);
let list=[],lessonMap=new Map(),students=[],busy=false;
let paymentRead=0;
const formatWhen=value=>{
  if(!value)return 'غير مسجل';
  try{
    const d=typeof value.toDate==='function'?value.toDate():value.seconds?new Date(value.seconds*1000):new Date(value);
    return Number.isNaN(d.getTime())?'غير مسجل':new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short'}).format(d);
  }catch{return 'غير مسجل';}
};
const statusName={approved:'✅ معتمد',pending:'⏳ بانتظار المراجعة',rejected:'❌ مرفوض'};
const msgEl=$('zadVodafoneAdminMessage');
function message(s,err=false){if(!msgEl)return;msgEl.textContent=s;msgEl.className=err?'zad-pay-error':'zad-pay-ok';}
function lessonLabel(id){
  const x=lessonMap.get(id);
  if(!x)return `<span class="zad-pay-missing">سجل الحصة غير متاح (${html(id)}) — راجع بيانات الحضور</span>`;
  const subjects=Array.isArray(x.subjects)&&x.subjects.length?x.subjects.join('، '):x.subject||'مادة غير محددة';
  return `<span><b>${html(subjects)}</b> · ${html(x.date||'تاريخ غير مسجل')} · ${html(x.teacherName||'معلم غير محدد')} ${x.deleted===true?'<strong class="zad-pay-cancelled">⚠️ حصة ملغاة</strong>':''}</span>`;
}
function details(p){
  const allocations=Array.isArray(p.allocations)?p.allocations:[];
  const planned=Array.isArray(p.lessonIds)?p.lessonIds:[];
  if(allocations.length){
    return `<div class="zad-pay-allocations"><b>الحصص التي وُزّع عليها المبلغ المعتمد</b>
      ${allocations.map(a=>{
        const id=String(a.attendanceId||'');
        const x=lessonMap.get(id);
        return `<div class="zad-pay-allocation">${lessonLabel(id)}<strong>${money(a.amountPiastres)}</strong>${!x||x.deleted===true?'<small class="zad-pay-cancelled">المبلغ محفوظ في سجل التحويل ويحتاج إلى تسوية إدارية (رد/تحويل لحصة أخرى). لا تتم التسوية تلقائيًا.</small>':''}</div>`;
      }).join('')}</div>`;
  }
  if(p.targetType==='lessons')return `<div class="zad-pay-allocations"><b>الحصص التي طلب الطالب سدادها</b>
    ${planned.length?planned.map(id=>`<div class="zad-pay-allocation">${lessonLabel(id)}</div>`).join(''):'<small>لم تُحدد حصص.</small>'}</div>`;
  const credit=Number(p.creditPiastres||0);
  if(p.status==='approved'&&credit>0)return `<div class="zad-pay-allocations"><b>✅ رصيد مقدم مسجل: ${money(credit)}</b><small>المبلغ متاح للحصص القادمة، ويُحسب تلقائيًا عند ظهور مستحقات.</small></div>`;
  return `<div class="zad-pay-allocations"><b>${p.targetType==='advance'?'دفعة مقدمة للحصص القادمة':'سداد مستحقات عامة'}</b><small>${p.status==='pending'?'سيحدد الرصيد المقدم والتوزيع وقت اعتماد التحويل.':p.status==='rejected'?'لم يُعتمد أي مبلغ.':'لا تتوفر بيانات توزيع هذا التحويل القديم.'}</small></div>`;
}

// كشف تفصيلي للمعلم/المادة/المقدم/المؤخر لكل حصة + كل تحويل مستقل للطالب.
const studentPaymentType=p=>p.targetType==='advance'?'💰 دفع مقدم':p.targetType==='lessons'?'سداد حصص محددة':'سداد عام / مؤخر';
const sessionPaymentLabel={paid:'✅ مدفوعة بالكامل',partial:'🟡 مدفوعة جزئياً',unpaid:'🔴 غير مدفوعة'};
const sessionAttendanceLabel={حاضر:'حاضر',غائب:'غائب',اعتذر:'اعتذر'};
function studentFinancialDetails(account){
  const b=account.balance;
  const {sessions,transfers,sessionCounts}=studentPaymentBreakdown(account.lessons,account.payments,b);
  const sessionsMarkup=sessions.length?`<div class="zad-student-detail-table-wrap"><table class="zad-student-detail-table">
    <thead><tr><th>تاريخ الحصة</th><th>المادة / المعلم</th><th>السعر</th><th>مدفوع مسجل</th><th>مغطى من المقدم</th><th>المؤخر (عليه)</th><th>الحالة</th></tr></thead>
    <tbody>${sessions.map(s=>`<tr>
      <td>${html(s.date||'غير محدد')}<small>${html(sessionAttendanceLabel[s.attendanceStatus]||s.attendanceStatus)}</small></td>
      <td><b>${html(s.subject)}</b><small>أ/ ${html(s.teacherName)}</small>${s.allocations.length?`<small class="zad-student-paid-source">مربوط بـ ${s.allocations.length} تحويل معتمد (ضمن المدفوع المسجل)</small>`:''}</td>
      <td>${money(s.pricePiastres)}</td><td>${money(s.paidInLessonPiastres)}</td>
      <td>${money(s.advanceUsedPiastres)}</td><td class="${s.outstandingPiastres?'zad-student-amount-debt':'zad-student-amount-paid'}">${money(s.outstandingPiastres)}</td>
      <td><span class="zad-student-session-state ${s.paymentStatus}">${sessionPaymentLabel[s.paymentStatus]}</span></td>
    </tr>`).join('')}</tbody>
  </table></div>`:'<p class="zad-pay-small">لم تُسجَّل حصص مالية لهذا الطالب بعد.</p>';
  const transfersMarkup=transfers.length?`<div class="zad-student-detail-table-wrap"><table class="zad-student-detail-table">
    <thead><tr><th>التاريخ</th><th>نوع الدفعة</th><th>قيمة التحويل</th><th>الموزع على الحصص</th><th>المقدم المحفوظ</th><th>حالة التحويل</th><th>المرجع</th><th>الإيصال</th></tr></thead>
    <tbody>${transfers.map(p=>{
      const allocated=p.allocations.reduce((sum,a)=>sum+Math.max(0,Number(a.amountPiastres)||0),0);
      const approved=p.status==='approved';
      const current=!p.archived;
      const paidParts=approved&&current?`${money(allocated)}${p.allocations.length?`<small>${p.allocations.length} حصة</small>`:''}`:'—';
      const credit=approved&&current?money(p.creditPiastres||0):'—';
      const state=p.archived?'📁 أرشيف (خارج الإجماليات)':p.status==='approved'?'✅ معتمد':p.status==='pending'?'⏳ بانتظار الاعتماد':p.status==='rejected'?'❌ مرفوض':'غير محدد';
      return `<tr><td>${html(formatWhen(p.createdAt))}</td><td>${html(studentPaymentType(p))}</td>
        <td>${money(p.amountPiastres)}</td><td>${paidParts}</td><td>${credit}</td>
        <td>${html(state)}</td><td>${html(p.reference||'—')}</td><td>${approved&&current?`<button type="button" class="btn zad-receipt-btn" data-action="receipt" data-payment-id="${html(p.id)}">🧾 طباعة الإيصال</button>`:'—'}</td></tr>`;
    }).join('')}</tbody></table></div>`:'<p class="zad-pay-small">لا يوجد سجل تحويلات لهذا الطالب حتى الآن.</p>';
  return `<details class="zad-student-detail-disclosure" data-student-detail="${html(account.uid)}">
    <summary>📋 عرض تفاصيل ما دفعه الطالب، والمقدم، والمؤخر، والحصص المدفوعة وغير المدفوعة</summary>
    <div class="zad-student-detail-content">
      <div class="zad-student-detail-counts">
        <span>✅ مدفوعة بالكامل: <strong>${sessionCounts.paid.toLocaleString('ar-EG')} حصة</strong></span>
        <span>🟡 مدفوعة جزئياً: <strong>${sessionCounts.partial.toLocaleString('ar-EG')} حصة</strong></span>
        <span>🔴 غير مدفوعة: <strong>${sessionCounts.unpaid.toLocaleString('ar-EG')} حصة</strong></span>
      </div>
      <h4>📚 الحصص: المدفوع من الحصة، والمغطى من المقدم، والباقي مؤخر</h4>
      ${sessionsMarkup}
      <h4>💳 التحويلات: كل دفعة مقدمة أو سداد حصص وما تم اعتماده</h4>
      ${transfersMarkup}
      <p class="zad-student-detail-warning">يُحتسب المقدم المعتمد تلقائياً لتغطية الحصص الأقدم أولاً. المبالغ المسجلة على الحصة لا تُضاف إلى التحويل مرة ثانية. التحويلات المعلقة والمرفوضة والأرشيف لا تدخل في إجماليات السجل الجديد. الحصص الملغاة لا تُحسب ضمن المستحقات.</p>
    </div>
  </details>`;
}

function renderStudentBalances() {
  const container=$('zadStudentBalanceCards');if(!container)return;
  const accounts=groupStudentAccounts(students,[...lessonMap.values()],list);
  const picker=$('zadStudentBalancePicker');
  const term=String($('zadStudentBalanceSearch')?.value||'').trim().toLocaleLowerCase('ar');
  const fullName=a=>String(a.student?.fullName||a.student?.name||a.payments[0]?.studentName||a.lessons[0]?.studentName||'طالب');
  const matches=(a,q)=>!q||(window.ZadNameSearch?.matches
    ? window.ZadNameSearch.matches([fullName(a),String(a.student?.email||'')],q)
    : (fullName(a)+' '+String(a.student?.email||'')).toLocaleLowerCase('ar').includes(q));
  const available=accounts.filter(a=>matches(a,term)).sort((a,b)=>fullName(a).localeCompare(fullName(b),'ar'));
  const selectedId=picker?.value||'';
  if(picker){
    picker.innerHTML='<option value="">— اختر الطالب أولًا —</option>'+available.map(a=>{
      const status=a.balance.owedByStudentPiastres>0?' — عليه مستحقات':a.balance.availableToStudentPiastres>0?' — له مقدم':'';
      return `<option value="${html(a.uid)}">${html(fullName(a))}${status}</option>`;
    }).join('');
    picker.value=available.some(a=>a.uid===selectedId)?selectedId:'';
  }
  const selected=accounts.find(a=>a.uid===(picker?.value||''));
  const filtered=selected?[selected]:[];
  const count=$('zadStudentBalanceCount');
  if(count)count.textContent=selected
    ? `عرض كشف حساب ${fullName(selected)} فقط — ${hasStudentFinancialActivity(selected)?'له حركة مالية مسجلة':'لا توجد عليه حركة مالية مسجلة بعد'}.`
    : `اختر طالبًا من ${available.length.toLocaleString('ar-EG')} حساب في القائمة لعرض حسابه منفردًا.`;
  container.innerHTML=filtered.length?filtered.map(a=>{
    const b=a.balance;
    const student=a.student||{};
    const name=student.fullName||student.name||a.payments[0]?.studentName||a.lessons[0]?.studentName||'طالب';
    const status=b.availableToStudentPiastres>0
      ? `<b class="zad-balance-badge is-credit">✅ له رصيد: ${money(b.availableToStudentPiastres)}</b>`
      : b.owedByStudentPiastres>0
        ? `<b class="zad-balance-badge is-debt">⏳ عليه مستحقات: ${money(b.owedByStudentPiastres)}</b>`
        : `<b class="zad-balance-badge is-credit">✅ ${b.totalPricePiastres>0?'حصصه مسددة بالكامل':'سجل دفع معتمد'}</b>`;
    const settlement=a.payments.filter(p=>p.status==='approved'&&isCurrentPayment(p)).reduce((s,p)=>s+(Array.isArray(p.allocations)?p.allocations.reduce((n,x)=>{
      const lesson=lessonMap.get(String(x.attendanceId||''));
      return n+(!lesson||lesson.deleted===true?Number(x.amountPiastres||0):0);
    },0):0),0);
    const item=(label,amount,extra='')=>`<div class="zad-account-cell ${extra}"><small>${label}</small><strong>${money(amount)}</strong></div>`;
    return `<article class="zad-student-account-card" data-student-uid="${html(a.uid)}">
      <header class="zad-student-account-header"><div><strong>${html(name)}</strong><small>${html(student.email||'معرّف الطالب: '+a.uid)}</small></div>${status}</header>
      <div class="zad-student-account-metrics">
        ${item('إجمالي ما حوّله واعتمدته الإدارة (السجل الجديد)',b.approvedTransfersPiastres)}
        ${item('إجمالي قيمة الحصص المسجلة',b.totalPricePiastres)}
        ${item('المدفوع المسجل على الحصص (منها تحويلات معتمدة)',b.paidOnLessonsPiastres)}
        ${item('إجمالي الحصص المغطاة بالسداد والمقدم',b.coveredLessonsPiastres)}
        ${item('إجمالي المقدم المضاف لحسابه',b.totalAdvancePiastres)}
        ${item('مقدم استُخدم في حصصه',b.usedAdvancePiastres)}
        ${item('✅ رصيد مقدم متاح له الآن',b.availableToStudentPiastres,'is-credit')}
        ${item('❌ مستحقات عليه لم يسددها',b.owedByStudentPiastres,'is-debt')}
      </div>
      ${settlement>0?`<p class="zad-pay-alert">⚠️ ${money(settlement)} مرتبط بحصص ملغاة ويحتاج تسوية يدوية. لم يُضَف لرصيده تلقائيًا.</p>`:''}
      ${studentFinancialDetails(a)}
    </article>`;
  }).join(''):'<div class="zad-finance-select-empty"><span aria-hidden="true">👤</span><strong>اختر الطالب أولًا</strong><p>لن تظهر بيانات حساب أي طالب حتى تختاره من القائمة بالأعلى.</p></div>';
}

function render(){
  const filter=$('zadVodafoneFilter')?.value||'all';
  const current=list.filter(isCurrentPayment);
  const found=filter==='archived' ? list.filter(p=>!isCurrentPayment(p)) : current.filter(p=>filter==='all'||p.status===filter);
  const htmlRows=found.map(p=>{
    const allocations=Array.isArray(p.allocations)?p.allocations:[];
    const cancelledValue=p.status==='approved'?allocations.reduce((n,a)=>{
      const lesson=lessonMap.get(String(a.attendanceId||''));
      return n+(!lesson||lesson.deleted===true?Number(a.amountPiastres||0):0);
    },0):0;
    return `<article class="zad-pay-request" data-id="${html(p.id)}">
      <div class="zad-pay-request-body">
        <div class="zad-pay-request-head"><b>${html(p.studentName||'طالب')}</b><strong>${money(p.amountPiastres)}</strong><span>${statusName[p.status]||html(p.status||'—')}</span></div>
        <div class="zad-pay-detail-grid">
          <div><small>الطالب صاحب الحساب</small><b>${html(p.studentName||'طالب')}</b></div>
          <div><small>رقم الهاتف الذي حُوِّل منه</small><b dir="ltr">${html(p.senderPhone||'—')}</b></div>
          <div><small>وقت إرسال طلب التحويل</small><b>${html(formatWhen(p.createdAt))}</b></div>
          <div><small>وقت مراجعة الإدارة</small><b>${html(formatWhen(p.reviewedAt))}</b></div>
          <div><small>مرجع عملية التحويل</small><b>${html(p.reference||'غير مذكور')}</b></div>
          <div><small>نوع السداد</small><b>${p.targetType==='lessons'?'حصص محددة':p.targetType==='advance'?'💰 دفع مقدم':'سداد عام (المتبقي مقدم)'}</b></div>
        </div>
        ${details(p)}
        ${Number(p.creditPiastres||0)>0 && Array.isArray(p.allocations)&&p.allocations.length?`<p class="zad-pay-ok">✅ الجزء الباقي محفوظ كرصيد مقدم: ${money(p.creditPiastres)}</p>`:''}
        ${cancelledValue>0?`<p class="zad-pay-alert">⚠️ ${money(cancelledValue)} من هذا التحويل مرتبط بحصة ملغاة؛ يحتاج إلى تسوية مالية مع الطالب. لم يُرد المبلغ أو يُنقل تلقائيًا.</p>`:''}
        ${p.note?`<small>ملاحظات الطالب: ${html(p.note)}</small>`:''}
        ${p.adminNote?`<small>رد الإدارة: ${html(p.adminNote)}</small>`:''}
      </div>
      ${p.status==='pending' && filter!=='archived'?`<div class="zad-pay-request-actions"><button class="btn gold" type="button" data-action="approve" ${busy?'disabled':''}>✅ اعتماد التحويل</button><button class="btn" type="button" data-action="reject" ${busy?'disabled':''}>❌ رفض</button></div>`:''}
      ${p.status==='approved'&&isCurrentPayment(p)?`<div class="zad-pay-request-actions zad-pay-receipt-actions"><button class="btn gold" type="button" data-action="receipt">🧾 معاينة وطباعة الإيصال / حفظ PDF</button><button class="btn" type="button" data-action="receipt-pdf">⬇ تحميل PDF</button><button class="btn" type="button" data-action="receipt-send">📨 إرسال / إعادة محاولة الإرسال</button><button class="btn" type="button" data-action="receipt-copy">📋 نسخ تفاصيل الإيصال</button></div>`:''}
    </article>`;
  });
  $('zadVodafoneRequests').innerHTML=htmlRows.length?htmlRows.join(''):(filter==='archived'?'<p>لا توجد تحويلات سابقة محفوظة.</p>':filter==='pending'?'<p>مفيش تحويلات بانتظار المراجعة.</p>':'<p>سجل المدفوعات الجديد فارغ حاليًا. ستظهر هنا طلبات التحويل الجديدة تلقائيًا.</p>');
  $('zadVodafonePendingCount').textContent=current.filter(x=>x.status==='pending').length;
  const needsSettlement=current.filter(x=>x.status==='approved').reduce((sum,p)=>sum+(Array.isArray(p.allocations)?p.allocations.reduce((n,a)=>{
    const x=lessonMap.get(String(a.attendanceId||''));
    return n+(!x||x.deleted===true?Number(a.amountPiastres||0):0);
  },0):0),0);
  const box=$('zadVodafoneNeedSettlement');if(box)box.textContent=money(needsSettlement);
  renderStudentBalances();
}
async function load(){
  const owner=auth.currentUser?.uid;
  const request=++paymentRead;
  if(!owner) return;
  try{
    message('جارٍ تحميل طلبات الدفع والحصص المرتبطة بها...');
    const [snap,lessons,userDocs]=await Promise.all([
      getDocs(collection(db,'vodafonePayments')),
      getDocs(collection(db,'lessonAttendance')),
      getDocs(collection(db,'users')).catch(error=>{console.warn('تعذر تحميل أسماء الطلاب؛ سيتم استخدام أسماء السجلات المالية',error);return null;})
    ]);
    if(request!==paymentRead || owner!==auth.currentUser?.uid) return;
    list=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    lessonMap=new Map(lessons.docs.map(d=>[d.id,{id:d.id,...d.data()}]));
    students=userDocs?userDocs.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.role==='student'):[];
    publishTodayQueue('payments', owner, {count:list.filter(p=>isCurrentPayment(p)&&p.status==='pending').length});
    render();message('سجل المدفوعات الجديد يبدأ من '+ledgerStartedAt+'؛ العمليات السابقة محفوظة في الأرشيف للمراجعة ولا تدخل في الإجماليات الجديدة.');
  }catch(e){
    if(request!==paymentRead || owner!==auth.currentUser?.uid) return;
    publishTodayQueue('payments', owner, {error:true});
    console.error(e);message('تعذر تحميل تفاصيل المدفوعات: '+(e.code||e.message),true);
  }
}
async function approve(p){
  if(p.reference && list.some(x=>x.id!==p.id && x.status==='approved' && x.reference?.trim()===p.reference.trim() && x.senderPhone===p.senderPhone))throw new Error('المرجع مستخدم في تحويل معتمد من نفس الهاتف.');
  if(!window.confirm('هل تأكدت بنفسك من وصول '+money(p.amountPiastres)+' إلى المحفظة 01042239704 وأن رقم العملية لم يُعتمد من قبل؟'))return false;
  const found=await getDocs(query(collection(db,'lessonAttendance'),where('studentUid','==',p.studentUid)));
  const candidates=found.docs.map(d=>({id:d.id,ref:d.ref,...d.data()})).filter(isCharge)
    .filter(x=>p.targetType==='advance'?false:p.targetType==='lessons'?(Array.isArray(p.lessonIds)&&p.lessonIds.includes(x.id)):true)
    .filter(x=>amountRemaining(x)>0).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  if(p.targetType==='lessons'&&!candidates.length)throw new Error('الحصص المختارة ليس عليها مستحقات حالياً؛ راجع الطلب مع الطالب.');
  if(candidates.length>150)throw new Error('أكثر من 150 حصة مستحقة؛ قسّم التسوية على عدة عمليات.');
  const referenceId=p.reference?.trim()
    ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(p.senderPhone+'|'+p.reference.trim().toLowerCase())))).map(b=>b.toString(16).padStart(2,'0')).join('')
    : null;
  await runTransaction(db,async tx=>{
    const ref=doc(db,'vodafonePayments',p.id);
    const paymentSnap=await tx.get(ref);
    if(!paymentSnap.exists()||paymentSnap.data().status!=='pending')throw new Error('التحويل لم يعد قيد المراجعة. حدّث القائمة.');
    const payment=paymentSnap.data();
    if(payment.studentUid!==p.studentUid||payment.amountPiastres!==p.amountPiastres||payment.targetType!==p.targetType)throw new Error('تغيرت بيانات طلب التحويل.');
    const claimRef=referenceId?doc(db,'vodafoneReferenceClaims',referenceId):null;
    if(claimRef){const claim=await tx.get(claimRef);if(claim.exists())throw new Error('سبق اعتماد عملية بنفس رقم المرجع ورقم المرسل.');}
    const snaps=[];
    for(const item of candidates)snaps.push({id:item.id,ref:item.ref,snap:await tx.get(item.ref)});
    let rest=payment.amountPiastres,allocations=[];
    for(const item of snaps){
      if(rest<=0)break;
      if(!item.snap.exists())continue;
      const r=item.snap.data();
      if(r.studentUid!==payment.studentUid||!isCharge(r))continue;
      const remaining=amountRemaining(r);
      if(remaining<=0)continue;
      const use=Math.min(rest,remaining);
      if(use>0)allocations.push({id:item.id,ref:item.ref,record:r,piastres:use});
      rest-=use;
    }
    if(payment.targetType==='lessons'&&rest!==0)throw new Error('قيمة التحويل أكبر من مستحقات الحصص المختارة.');
    // ما زاد عن المستحق، أو تحويل بلا مستحقات، يظل مقدمًا للطالب بعد مراجعة الإدارة.
    for(const a of allocations){
      const newPaid=amountPaid(a.record)+a.piastres;
      tx.update(a.ref,{cashPaidPiastres:newPaid,paid:newPaid>=amountDue(a.record),paidAt:newPaid>=amountDue(a.record)?serverTimestamp():null,updatedAt:serverTimestamp()});
    }
    if(claimRef)tx.set(claimRef,{paymentId:p.id,studentUid:p.studentUid,reviewedBy:auth.currentUser.uid,createdAt:serverTimestamp()});
    tx.update(ref,{status:'approved',reviewedAt:serverTimestamp(),reviewedBy:auth.currentUser.uid,
      allocations:allocations.map(a=>({attendanceId:a.id,amountPiastres:a.piastres})),
      creditPiastres:rest,approvedPiastres:payment.amountPiastres});
    tx.set(doc(db,'notifications','payment-approved-'+p.id),{audience:'user',targetUid:payment.studentUid,title:'تم اعتماد التحويل',message:'تم اعتماد دفعتك. يمكنك مراجعة حسابك داخل المنصة.',type:'payment-approved',createdAt:serverTimestamp(),readBy:[]});
  });
  return true;
}
async function reject(p){
  const note=window.prompt('سبب الرفض (يظهر للطالب):','تعذر تأكيد وصول التحويل إلى المحفظة.');
  if(note===null)return;
  await runTransaction(db,async tx=>{
    const ref=doc(db,'vodafonePayments',p.id),snap=await tx.get(ref);
    if(!snap.exists()||snap.data().status!=='pending')throw new Error('الطلب لم يعد بانتظار المراجعة.');
    tx.update(ref,{status:'rejected',adminNote:note.trim().slice(0,300),reviewedAt:serverTimestamp(),reviewedBy:auth.currentUser.uid});
    tx.set(doc(db,'notifications','payment-rejected-'+p.id),{audience:'user',targetUid:snap.data().studentUid,title:'تحديث طلب الدفع',message:'لم يتم اعتماد التحويل. راجع طلب الدفع في حسابك.',type:'payment-rejected',createdAt:serverTimestamp(),readBy:[]});
  });
}
// تُفتح نافذة المعاينة من ضغطة المستخدم مباشرة، ثم نتأكد من حالة التحويل في Firestore.
// لا يُصدر إيصال لطلب قيد المراجعة أو مرفوض، ولا يغيّر زر الطباعة أي رصيد مالي.
async function showReceipt(id){
  const popup=window.open('','_blank','width=760,height=850');
  if(!popup){message('المتصفح منع نافذة الإيصال. اسمح بالنوافذ المنبثقة لهذا الموقع ثم جرّب مجدداً.',true);return;}
  popup.document.write('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>التحقق من الإيصال</title><body style="font-family:Tahoma;padding:35px">جارٍ التأكد من اعتماد الدفعة...</body></html>');
  popup.document.close();
  try {
    const snap=await getDoc(doc(db,'vodafonePayments',id));
    if(!snap.exists())throw new Error('لم يعد سجل التحويل موجوداً.');
    const p={id:snap.id,...snap.data()};
    if(p.status!=='approved'||!isCurrentPayment(p))throw new Error('الإيصال متاح فقط للتحويلات المعتمدة في السجل الحالي.');
    const student=students.find(x=>x.id===p.studentUid)||{};
    const logo=new URL('../../images/logo.png',import.meta.url).href;
    const receipt=paymentReceiptHtml(p,lessonMap,student,logo);
    if(popup.closed)return;
    popup.document.open();popup.document.write(receipt);popup.document.close();popup.focus();
    message('تم فتح معاينة الإيصال. يمكنك تنزيل PDF مباشرة من سجل المدفوعات.');
  } catch(error) {
    if(!popup.closed){popup.document.open();popup.document.write('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><body style="font-family:Tahoma;padding:30px"><h2>تعذر إصدار الإيصال</h2><p>العملية غير متاحة أو لم يتأكد اعتمادها. ارجع إلى لوحة الإدارة وحدّث المدفوعات.</p></body></html>');popup.document.close();}
    message('تعذر إصدار الإيصال: '+(error.code||error.message),true);
  }
}
async function copyReceipt(id){
  const snap=await getDoc(doc(db,'vodafonePayments',id));
  if(!snap.exists())throw new Error('سجل الدفعة غير متاح.');
  const p={id:snap.id,...snap.data()};
  if(p.status!=='approved'||!isCurrentPayment(p))throw new Error('التحويل غير معتمد.');
  await navigator.clipboard.writeText(paymentReceiptSummary(p));
  message('تم نسخ ملخص الإيصال. يمكنك لصقه في رسالة للطالب، أو إرسال ملف PDF بعد حفظه من زر الطباعة.');
}
async function approvedReceiptData(id,expectedUid){
  const owner=auth.currentUser?.uid;if(!owner)throw Error('LOGIN_REQUIRED');
  const snap=await getDocFromServer(doc(db,'vodafonePayments',id));
  if(!snap.exists())throw Error('RECEIPT_NOT_FOUND');
  const p={...snap.data(),id:snap.id};
  if(p.status!=='approved'||!isCurrentPayment(p)||(expectedUid&&p.studentUid!==expectedUid))throw Error('RECEIPT_NOT_APPROVED');
  // Fetch exact allocation records from the server instead of the cached dashboard list.
  const entries=await Promise.all((p.allocations||[]).map(async a=>{const d=await getDocFromServer(doc(db,'lessonAttendance',String(a.attendanceId)));return [d.id,d.data()];}));
  if(auth.currentUser?.uid!==owner)throw Error('STALE_SESSION');
  return {p,map:new Map(entries),student:students.find(x=>x.id===p.studentUid)||{}};
}
async function deliverReceipt(id,expectedUid){const {p,map,student}=await approvedReceiptData(id,expectedUid);return sendApprovedReceipt(auth,p,map,student);}
async function paymentAction(event){
  const btn=event.target.closest('button[data-action]');if(!btn||busy)return;
  const action=btn.dataset.action;
  const id=btn.dataset.paymentId||btn.closest('[data-id]')?.dataset.id;
  if(!id)return;
  if(action==='receipt'){await showReceipt(id);return;}
  if(action==='receipt-send'||action==='receipt-pdf'){
    busy=true;btn.disabled=true;
    try{if(action==='receipt-send'){const j=await deliverReceipt(id);message(j.already?'الإيصال أرسل بالفعل؛ لم يتم إرسال نسخة مكررة.':'تم إرسال إيصال PDF إلى محادثة الطالب.');}else{const owner=auth.currentUser?.uid;const {p,map,student}=await approvedReceiptData(id);const blob=await receiptPdf(p,map,student);if(auth.currentUser?.uid!==owner)throw Error('STALE_SESSION');downloadReceipt(blob,id);message('تم تجهيز الإيصال PDF.');}}catch(error){message('تعذر تنفيذ إجراء الإيصال: '+(error.code||error.message)+'؛ لم تتغير الدفعة المالية.',true);}finally{busy=false;btn.disabled=false;render();}return;
  }
  if(action==='receipt-copy'){
    try{await copyReceipt(id);}catch(error){message('تعذر نسخ الإيصال: '+(error.code||error.message),true);}return;
  }
  const p=list.find(x=>x.id===id);
  if(!p||p.status!=='pending')return;
  busy=true;render();message('جارٍ تنفيذ الإجراء...');
  try {
    if(action==='approve'){
      const done=await approve(p);
      if(done){window.dispatchEvent(new Event('zad:payment-approved'));clearAdminReadCache();if($('zadVodafoneFilter'))$('zadVodafoneFilter').value='approved';let delivery;try{delivery=await deliverReceipt(p.id,p.studentUid);}catch(error){console.warn('Receipt delivery failed',error.code||error.message);}await load();message(delivery?'✅ تم اعتماد الدفعة وإرسال الإيصال في محادثة الطالب.':'✅ تم اعتماد الدفعة ماليًا، لكن تعذر تأكيد إرسال الإيصال. اضغط «إرسال / إعادة محاولة الإرسال» بجوار الدفعة.',!delivery);}
      else message('لم يتم اعتماد التحويل.');
    } else if(action==='reject'){await reject(p);await load();}
  } catch(error){console.error(error);message('تعذر الإجراء: '+(error.code||error.message),true);}
  finally{busy=false;render();}
}
$('zadVodafoneRequests')?.addEventListener('click',paymentAction);
$('zadStudentBalanceCards')?.addEventListener('click',paymentAction);
$('zadVodafoneRefreshAdmin')?.addEventListener('click',load);
$('zadVodafoneFilter')?.addEventListener('change',render);
$('zadStudentBalanceSearch')?.addEventListener('input',renderStudentBalances);
$('zadStudentBalancePicker')?.addEventListener('change',renderStudentBalances);
window.addEventListener('zad:attendance-archived',load);
window.addEventListener('zad:attendance-changed',load);
onAuthStateChanged(auth,user=>{if(user)load();});
