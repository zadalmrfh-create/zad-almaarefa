import {selection,summary,exportRows,duration,stamp,amount,qualityLabel,metric,statusLabel,financeLabel,dateWindow} from './report-model.mjs?v=56';
import {csv,xlsx,pdf,saveReport} from './report-export.mjs?v=56';
const desc='المدة من وقت السماح بالدخول، والرجوع يشمل أي مغادرة. جودة الاتصال تقديرية من قياسات الأجهزة، وليست قياسًا سمعيًا. التقارير متاحة ما دامت الحصة محفوظة (٣٠ يومًا).';
export function createReportUI(root,context,financeLoader,note){
 const doc=root.ownerDocument,el=(tag,text='',cls='')=>{const a=doc.createElement(tag);a.textContent=text;a.className=cls;return a};
 const b=(text,fn,cls='')=>{const a=el('button',text,cls);a.type='button';a.onclick=fn;return a};
 const filters=el('div','','reportFilters'),controls=el('div','','tools'),metrics=el('div','','reportStats'),list=el('div','','reportList'),notice=el('p','','muted'),heading=el('h2','تقارير الحصص');
 const sel=(label,options)=>{const a=el('label',label),s=el('select');for(const [value,text] of options){const o=el('option',text);o.value=value;s.append(o)}a.append(s);filters.append(a);return s};
 const period=sel('الفترة',[['7','آخر ٧ أيام'],['30','آخر ٣٠ يومًا']]);const status=sel('الحضور',[['all','الكل'],['present','حاضر'],['absent','غائب'],['late','متأخر'],['noTeacher','لم يحضر المعلم'],['noOverlap','بدون تزامن'],['cancelled','ملغاة']]);
 const search=el('input');search.type='search';search.placeholder='اسم الحصة أو المعلم أو الطالب';search.setAttribute('aria-label','بحث في التقارير');const sl=el('label','بحث');sl.append(search);filters.append(sl);
 const top=el('div','','card reportIntro');top.append(heading,el('p',desc,'muted'),filters,controls,notice,metrics);root.replaceChildren(top,list);
 let finance=new Map(),lastUid='',room='',busy=false,generation=0;
 const current=()=>{const x=context();return {...x,items:x.scheduleLoaded===false?[]:selection(x.rows,x.role,x.now,Number(period.value),search.value,status.value,room)}};
 function resetAccount(){const {uid,role}=context();const key=uid+'|'+role;if(key!==lastUid){generation++;lastUid=key;finance.clear();room='';busy=false;notice.textContent=''}}
 const all=b('كل التقارير',()=>{room='';search.value='';status.value='all';render()});all.hidden=true;
 const load=b('تحديث حالة الدفع',async()=>{
  const x=current();if(x.role!=='admin'||!x.authenticated||busy)return;
  const gen=++generation;
  const uids=[...new Set(x.items.flatMap(z=>z.people.filter(p=>p.role==='student'&&p.status!=='cancelled').map(p=>p.uid)))];
  busy=true;finance.clear();render();let failed=0;
  for(let i=0;i<uids.length;i+=3){
   if(gen!==generation||context().uid!==x.uid)break;
   notice.textContent='جارٍ التحقق من سجل الحسابات: '+Math.min(i+3,uids.length)+' / '+uids.length;
   await Promise.all(uids.slice(i,i+3).map(async uid=>{try{const value=await financeLoader(uid,x.uid);if(gen===generation&&context().uid===x.uid)finance.set(uid,value)}catch{failed++}}))
  }
  if(gen!==generation||context().uid!==x.uid)return;
  busy=false;notice.textContent=failed?'تعذّر قراءة بعض الحسابات. لن يعرض التقرير تخمينًا لحالة الدفع.':'تم التحقق من الحسابات الآن. حالة الدفع حسب السجل الحالي وليست وقت الحصة.';
  render()
 });
 const run=kind=>async()=>{
  if(busy)return;const x=current();if(!x.uid||!x.items.length)return;
  const rows=exportRows(x.items,finance,x.role),uid=x.uid,epoch=generation;
  const d=dateWindow(x.now,Number(period.value)),range=room?'حصة محددة':d.join(' — ');
  busy=true;render();notice.textContent='جارٍ تجهيز الملف…';
  try{
   const blob=kind==='pdf'?await pdf(rows,range,desc):kind==='xlsx'?xlsx(rows):csv(rows);
   if(context().uid!==uid||generation!==epoch||root.hidden)return;
   await saveReport(blob,kind,'Zad-Meet-Report-'+d[1]);notice.textContent='تم تجهيز التقرير للحفظ.'
  }catch{notice.textContent='تعذّر تجهيز أو حفظ التقرير. جرّب مرة أخرى.'}finally{if(generation===epoch){busy=false;render()}}
 };
 const pdfButton=b('تنزيل PDF',run('pdf'),'primary'),excelButton=b(window.Zad?.save?'Excel (CSV)':'Excel (.xlsx)',run(window.Zad?.save?'csv':'xlsx'),'primary');
 controls.append(all,load,pdfButton,excelButton);
 for(const node of [period,status,search])node.addEventListener(node===search?'input':'change',()=>{room='';render()});
 function render(){
  resetAccount();const x=current(),data=summary(x.items);
  all.hidden=!room;load.hidden=x.role!=='admin';load.disabled=busy||!x.authenticated||!x.items.length;pdfButton.disabled=excelButton.disabled=busy||!x.items.some(v=>v.people.length);
  period.disabled=!!room;heading.textContent=room?'تقرير الحصة':'تقارير الحصص';
  metrics.replaceChildren();
  if(x.scheduleLoaded===false){list.replaceChildren(el('p','لم يتم تحميل سجل الحصص بعد. أعد الاتصال من قسم الحصص والفصول.','card'));return}
  const blocks=[['الحصص المكتملة',data.held],['حضور الطلاب',data.present],['الغياب',data.absent],['التأخر',data.late],['دقائق مع المعلم',data.minutes]];
  for(const [label,value] of blocks){const a=el('div','','reportStat');a.append(el('strong',String(value)),el('small',label));metrics.append(a)}
  list.replaceChildren();
  if(!x.items.length){list.append(el('p','لا توجد تقارير مطابقة في المدة المختارة.','card'));return}
  for(const {r,data,people} of x.items){
   const card=el('article','','card reportLesson'),title=el('div','','reportHeading');
   title.append(el('h3',r.title),el('small',stamp(r.start)+' • أ. '+r.teacher+' • '+(data.cancelled?'ملغاة':data.held?'انعقدت':'لم تبدأ')));card.append(title);
   if(!people.length){card.append(el('p','لا توجد تفاصيل حضور محفوظة لهذه الحصة.'));list.append(card);continue}
   for(const p of people){
    const a=el('section','','reportPerson'),name=el('div','','reportPersonTitle');
    name.append(el('strong',p.name+' · '+(p.role==='teacher'?'معلّم':'طالب')),el('span',statusLabel[p.status]||'—','reportStatus '+p.status));a.append(name);
    const q=p.quality,details=el('div','','reportDetails');
    const item=(label,value)=>{const d=el('div');d.append(el('small',label),el('b',String(value)));details.append(d)};
    item('الدخول',stamp(p.first));item('الخروج',stamp(p.last));item('مدة الوجود',duration(p.present));if(p.role==='student')item('مع المعلم',duration(p.shared));item('التأخير',duration(p.late));item('مرات الرجوع',p.returns??'—');item('انقطاع الاتصال',p.disconnects==null?'غير متاح':(p.disconnectsPartial?'≥ ':'')+p.disconnects);
    item('جودة الاتصال',qualityLabel(q));item('متوسط زمن الاستجابة',metric(q,'rtt')==null?'—':metric(q,'rtt')+' ms');item('متوسط فقد الصوت',metric(q,'audioLoss')==null?'—':metric(q,'audioLoss')+'٪');item('تذبذب الصوت',metric(q,'jitter')==null?'—':metric(q,'jitter')+' ms');item('فقد الفيديو',metric(q,'videoLoss')==null?'—':metric(q,'videoLoss')+'٪');item('عينات الجودة',q?.samples??'—');
    a.append(details);
    if(x.role==='admin'&&p.role==='student'&&p.status!=='cancelled'){
     const f=finance.get(p.uid)?.[r.id],roll=r.roll?.find(v=>v.uid===p.uid),fin=el('div','','reportFinance');
     fin.append(el('strong','الدفع • '+(financeLabel[f?.state]||'غير متحقق')),el('small',f&&f.due!=null?'السعر '+amount(f.due)+' • نقدًا '+amount(f.cash)+' • من المقدم '+amount(f.advance)+' • المتبقي '+amount(f.remaining):roll?'حالة مزامنة الحضور: '+({done:'مسجل',pending:'جارٍ التسجيل',bridge:'بانتظار المزامنة',review:'مراجعة'}[roll.state]||'غير متاح'):'اضغط تحديث حالة الدفع لقراءة السجل.'));
     a.append(fin)
    }
    card.append(a)
   }
   list.append(card)
  }
 }
 return {render,open(id=''){resetAccount();room=id;search.value='';status.value='all';render()},clear(){generation++;finance.clear();room='';busy=false;notice.textContent='';list.replaceChildren()}}
}
