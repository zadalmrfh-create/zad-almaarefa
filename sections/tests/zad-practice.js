import {examAuthReady} from './exam-auth-gate.js';
import {auth,db} from '../../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {doc,getDocFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
const host=document.getElementById('zad-practice');
await examAuthReady;
let generation=0;
onAuthStateChanged(auth,user=>{
 const token=++generation;
 host.replaceChildren();
 if(!user)return;
 const frame=document.createElement('div');
 host.append(frame);
 const ref=doc(db,'users',user.uid,'library','zadPracticeV2');
 function verify(){if(token!==generation||auth.currentUser?.uid!==user.uid)throw Error('Session changed')}
 const planRef=doc(db,'users',user.uid,'library','zadDailyStudyV3');
 const planner={
  async read(){
   verify();
   const [plan,bank]=await Promise.all([getDocFromServer(planRef),getDocFromServer(ref)]);
   verify();return {plan:plan.data(),bank:bank.data()||{}};
  },
  async write(version,next,entry){
   verify();
   return runTransaction(db,async tx=>{
    const snapshot=await tx.get(planRef);
    if((snapshot.data()?.version??0)!==version)throw Error('Plan conflict');
    const bank=entry?advance((await tx.get(ref)).data(),entry):null;
    verify();
    tx.set(planRef,{...next,version:version+1});
    if(bank)tx.set(ref,bank,{merge:true});
    return bank;
   });
  }
 };
 const readyRef=doc(db,'users',user.uid,'library','zadReadinessV4');
 mount(frame,{planner,
  async report(){verify();const result=await getDocFromServer(readyRef);verify();return result.data()},
  async goal(key,goal){verify();await runTransaction(db,async tx=>{verify();tx.set(readyRef,{[key]:{goal}},{merge:true})})},
  async load(){verify();const docSnap=await getDocFromServer(ref);verify();return docSnap.data()},
  async save(entry){verify();return runTransaction(db,async tx=>{
   const snap=await tx.get(ref);verify();
   const state=advance(snap.data(),entry);
   if(entry.measure&&entry.answers.length===10){
    const key=entry.measure;
    const row=(await tx.get(readyRef)).data()?.[key];
    const scores=Array.isArray(row?.scores)?row.scores.slice(-100):[];
    if(!scores.some(h=>h?.id===entry.id)){
     scores.push({id:entry.id,time:entry.time,score:5*entry.answers.filter(a=>a[1]===0).length});
     tx.set(readyRef,{[key]:{scores:scores.slice(-100)}},{merge:true});
    }
    verify();
   }
   tx.set(ref,state);
   return state;
  })},
  label:'محفوظ في حسابك'
 });
});
function advance(old,entry){
 const records={...old?.records},history=Array.isArray(old?.history)?old.history.slice(0,20):[];
 if(history.some(h=>h?.id===entry.id))return {records,history};
 let correct=0;
 for(const [id,pick] of entry.answers){records[id]=pick;if(pick===0)correct++}
 history.unshift({id:entry.id,time:entry.time,correct,total:entry.answers.length});
 return {records,history:history.slice(0,20)}
}
function mount(host,storage){

const root=host.attachShadow({mode:'open'}), questions=[], levels=['سهل','متوسط','متقدم'];
function add(subject,lesson,level,text,options,why){
 if(new Set(options).size!==options.length||questions.some(q=>q.text===text))throw Error(text);
 questions.push({subject,lesson,level:levels[level],text,options:options.map(String),why});
}
for(let k=1;k<=10;k++){
 const x=k+2,a=2+k%4,b=k+3,c=a*x+b;
 for(let d=0;d<3;d++){
 const eq=['x + '+b+' = '+(x+b),a+'x + '+b+' = '+c,(a+1)+'(x + 2) = x + '+(a*x+2*(a+1))][d];
 add('الرياضيات','المعادلات الخطية',d,'أوجد قيمة x في المعادلة|'+eq,[x,x+2,x-1,x+1],['اطرح '+b+' من الطرفين.','اطرح '+b+' من الطرفين، ثم اقسم على '+a+'.','فكّ القوس، ثم اطرح x و'+(2*(a+1))+' من الطرفين. اقسم الناتج على '+a+'.'][d]+' الناتج '+x+'.');
 const n=100+20*k,p=(d+1)*5,part=n*p/100;
 add('الرياضيات','النسبة المئوية',d,['ما قيمة '+p+'٪ من '+n+'؟','سعر كتاب '+n+' جنيهًا. كم تدفع بعد خصم '+p+'٪؟','بعد زيادة السعر بنسبة '+p+'٪ أصبح '+(n+part)+' جنيهًا. ما السعر قبل الزيادة؟'][d],
 [[part,part+2,part-2,n-part],[n-part,n+part,part,n],[n,n+part,n-part,n+2*part]][d],
 ['اضرب العدد في النسبة واقسم على 100.','احسب الخصم أولًا وهو '+part+'، ثم اطرحه من السعر الأصلي.','السعر النهائي يساوي '+(100+p)+'٪ من السعر الأصلي. اقسمه على 1.15.'][d]);
 }}
const grammar=[
['المضارع البسيط',[
['She ___ to school every day.','goes','go','going','مع she نستخدم goes في المضارع البسيط.'],
['We ___ English on Mondays.','study','studies','studying','مع we نستخدم الفعل في صورته الأساسية.'],
['My brother ___ football every Friday.','plays','play','playing','الفاعل مفرد غائب فنضيف s.'],
['They ___ near the station.','live','lives','living','لا نضيف s مع they.'],
['I ___ breakfast at seven every day.','have','has','having','مع I نستخدم have.'],
['___ Mariam walk to school every day?','Does','Do','Is','نستخدم Does مع المفرد الغائب ثم أصل الفعل.'],
['Ali does not ___ coffee.','drink','drinks','drinking','بعد does not يأتي الفعل في صورته الأساسية.'],
['How often ___ your friends visit you?','do','does','are','الفاعل your friends جمع، فنستخدم do.'],
['My father usually ___ the car himself.','washes','wash','washing','مع المفرد الغائب نضيف es للفعل المنتهي بـ sh.'],
['The bus ___ at six every morning.','leaves','leave','leaving','المواعيد المنتظمة تُعبّر عنها بصيغة المضارع البسيط. الفاعل مفرد.'],
['Each of the players ___ a locker.','has','have','having','الفاعل each مفرد رغم أن players جمع.'],
['One of my friends ___ in Aswan.','lives','live','living','الفاعل one مفرد.'],
['Neither answer ___ correct.','is','are','be','كلمة neither قبل اسم مفرد تأخذ فعلًا مفردًا.'],
['The news ___ surprising.','is','are','be','كلمة news تعامل معاملة المفرد.'],
['My sister, along with her friends, ___ every week.','swims','swim','swimming','الفاعل my sister مفرد وعبارة along with لا تغيره.']]],
['الماضي البسيط',[
['We ___ a movie yesterday.','watched','watch','watching','yesterday تشير للماضي، فنضيف ed إلى watch.'],
['I ___ my uncle last Friday.','visited','visit','visits','last Friday تشير إلى وقت انتهى في الماضي.'],
['She ___ to Luxor last year.','went','go','goes','الماضي من go هو went.'],
['He ___ a new bag yesterday.','bought','buys','buy','الماضي من buy هو bought.'],
['They ___ at home last night.','were','was','are','مع they في الماضي نستخدم were.'],
['Did you ___ the match yesterday?','see','saw','seen','بعد Did نستخدم أصل الفعل.'],
['He did not ___ the door.','open','opened','opens','did تحمل زمن الماضي فلا نضيف ed إلى الفعل.'],
['Where ___ you born?','were','was','did','نستخدم were born مع you.'],
['She ___ a letter two days ago.','wrote','written','writes','الماضي البسيط من write هو wrote.'],
['We ___ a taxi last night.','took','taken','take','الماضي البسيط من take هو took.'],
['Who ___ the window yesterday?','broke','did broke','broken','Who هي الفاعل هنا، فنستخدم الماضي broke مباشرة.'],
['It was time we ___ home.','went','goes','gone','بعد It was time we نستخدم الماضي البسيط.'],
['He ___ the book down and left.','laid','lay','lain','الفعل lay بمعنى يضع متعدٍّ وماضيه laid.'],
['The price ___ sharply last month.','rose','raised','risen','rise فعل لازم ماضيه rose، أما raise فيحتاج إلى مفعول.'],
['I wish I ___ the answer now.','knew','know','known','نستخدم صيغة الماضي بعد wish للتعبير عن أمنية عكس الواقع الحالي.']]]];
for(const [lesson,rows] of grammar)rows.forEach(([t,a,b,c,w],i)=>add('اللغة الإنجليزية',lesson,Math.floor(i/5),'اختر الكلمة المناسبة|'+t,[a,b,c],w));
const types=['طباق','جناس تام','تشبيه','أسلوب نداء'];
const groups=[
['الصور والأساليب',[
['العلم نورٌ',2,'شُبّه العلم بالنور مع حذف الأداة ووجه الشبه.'],
['يا طالب العلم، اجتهد',3,'بدأت العبارة بأداة النداء يا.'],
['الليل والنهار يتعاقبان',0,'الليل والنهار متضادان.'],
['الطفل كالقمر',2,'الكاف أداة تشبيه.'],
['يا صديقي، انتظر',3,'يا تنادي الصديق.'],
['يضحك تارةً ويبكي تارةً',0,'يضحك ويبكي فعلان متضادان.'],
['كأنّ النجوم مصابيح',2,'كأنّ تربط النجوم بالمصابيح.'],
['أيا رفيقي، تمهّل',3,'أيا من أدوات النداء.'],
['يظهر القمر ثم يختفي',0,'بين يظهر ويختفي تضاد.'],
['الجندي أسدٌ في الشجاعة',2,'ذُكر المشبّه والمشبّه به ووجه الشبه.'],
['رأيتُ عَيْنًا تراقب عَيْنًا من عيون الماء',1,'عَيْن بمعنى عضو الإبصار وعَيْن بمعنى النبع.'],
['يعلم الصادق ما لا يعلم غيره',0,'إثبات الفعل يعلم ونفيه طباق سلب.'],
['قلبه كالحجر في القسوة',2,'ذُكرت الأداة ووجه الشبه مع طرفي التشبيه.'],
['صَلَّيتُ المَغْرِبَ في المَغْرِبِ',1,'المغرب الأولى الصلاة والثانية البلد، واللفظ واحد.'],
['رأيتُ بَدْرًا يتأمّل بَدْرًا',1,'الأول اسم شخص والثاني القمر المكتمل.']]],
['طرق القصر',[
['إنما العلمُ بالتعلّم',0],['ما فاز إلا المجتهد',1],['إيّاك نعبد',2],['أحبّ الصدق لا الكذب',3],['إنما المؤمنون إخوة',0],
['لا ينجح إلا المثابر',1],['لك الحمد',2],['الشعر فنّ لا تجارة',3],['إنما الأعمال بالنيّات',0],['لم يحضر إلا خالد',1],
['بالصبر نبلغ غايتنا',2],['ليس المتفوّق مهملًا بل مجتهدًا',3],['ما الشاعر إلا مصوّر بالكلمات',1],['إنما يخشى اللهَ من عباده العلماءُ',0],['عليه توكّلتُ',2]]]];
for(const [l,rows] of groups)rows.forEach(([t,n,w],i)=>{let q=l==='طرق القصر',o=q?['إنما','النفي والاستثناء','تقديم ما حقّه التأخير','العطف']:types;add('البلاغة',l,Math.floor(i/5),(q?'ما طريق القصر في':'أيّ فنّ أو أسلوب يظهر في')+' «'+t+'»؟',[o[n],...o.filter((_,j)=>j!==n)],w||['افتتحت الجملة بأداة القصر إنما.','وقع الاستثناء بإلا بعد النفي.','تقدّم المعمول على عامله في هذا السياق لإفادة الاختصاص.','استُخدم حرف عطف لتخصيص الحكم بأحد الطرفين.'][n])});
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const val={subject:'',lesson:'',level:'',count:'10'};
let pool=[],quiz=[],idx=0,picks=[],miss=[],previous=[];
root.innerHTML=`<style>
:host{display:block;margin:20px auto;max-width:1050px;color-scheme:light;direction:rtl;font:16px/1.7 Tahoma,Arial,sans-serif;color:#132f46}*{box-sizing:border-box}article{border-radius:23px;overflow:hidden;background:white;border:1px solid #d9e4e6;box-shadow:0 9px 32px #092c4110}header,footer,.line{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}header{padding:22px 26px;background:linear-gradient(120deg,#095b64,#102d48 77%);color:white}h2,h3,p{margin:0}h2{font-size:24px}header p{color:#d0e7e8;font-size:14px}button,select{font:inherit;cursor:pointer;min-height:46px;border-radius:13px;padding:9px 18px;font-weight:bold;background:#fff;color:#14364b;border:1px solid #cedde3}button:hover:not(:disabled){border-color:#007b76;box-shadow:0 2px 6px #092c411c}button:disabled{opacity:.48;cursor:default}button:focus-visible,select:focus-visible{outline:3px solid #edaa36;outline-offset:2px}.gold{background:#ffd47e;border:0}.fill{background:#006963;color:white;border:0}main{padding:24px}small,label{font-size:14px;color:#486373}select{width:100%;margin-top:6px;padding-inline:10px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}footer{margin-top:22px}.ans{display:flex;gap:14px;align-items:center;width:100%;text-align:start;margin-top:10px;font-weight:normal}.ans span{background:#f1f5f8;border-radius:10px;padding:2px 10px;color:#164a5a}.ans[aria-pressed=true]{background:#def7f2;border:2px solid #00736b}.ans[aria-pressed=true] span{background:#006963;color:white}progress{width:100%;accent-color:#008879;height:10px;margin:14px 0}h3{font-size:21px;line-height:1.8;margin-bottom:20px;overflow-wrap:anywhere}bdi{display:block}section{background:#f4f8fa;padding:16px;border-radius:14px;margin-top:14px}section p{color:#036558}section .bad{color:#a03926}strong{font-size:20px}summary{cursor:pointer;font-weight:bold}details{margin-top:18px}button[hidden],main[hidden]{display:none} @media(max-width:740px){.grid{grid-template-columns:1fr 1fr}main,header{padding:16px}h3{font-size:18px}footer button{flex:auto}select{font-size:14px}label{min-width:0}}@media(max-width:405px){.grid{grid-template-columns:1fr}header button{width:100%}}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:20px 0}.tiles div{background:#eef6f6;border-radius:16px;text-align:center;font-size:14px;padding:14px 3px}.tiles strong{display:block;color:#07665f;font-size:26px}.tiles div:last-child{background:#fff3dc}.tiles div:last-child strong{color:#91420b}small button{margin-inline-start:8px}button{white-space:normal;max-width:100%}</style><article><header><div><h2>بنك الأسئلة</h2><p>تدريب حرّ مع شرح الإجابات • لا يُحتسب ضمن درجاتك</p></div><button class="gold" aria-expanded="false">جهّز تدريبك</button></header><main hidden tabindex="-1"></main></article>`;
const panel=root.querySelector('main'),toggle=root.querySelector('header button'),find=id=>root.getElementById(id);
toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.textContent=panel.hidden?'افتح التدريب':'إخفاء التدريب';toggle.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.childElementCount){setup();sync()}};
function focus(){panel.focus({preventScroll:true});if(panel.getBoundingClientRect().top<0||panel.getBoundingClientRect().bottom>innerHeight)host.scrollIntoView({block:'start'})}
function keyFor(t){let n=2166136261;for(const c of t)n=Math.imul(n^c.charCodeAt(0),16777619);return 'q'+(n>>>0).toString(36)}
for(const q of questions)q.id=keyFor(q.subject+'|'+q.lesson+'|'+q.text);
if(new Set(questions.map(q=>q.id)).size!==questions.length)throw Error('Question ID collision');
let saved={},pending=[],busy=false,loaded=false,failed=false,view='';
const msg=document.createElement('small');
msg.setAttribute('role','status');msg.style.cssText='display:block;padding:12px 20px;background:#edf6f5;color:#174e57';
root.querySelector('article').append(msg);
function status(){
 if(find('ready'))find('ready').disabled=busy;
 msg.textContent=failed?(pending.length?'لم يتم الحفظ بعد. أعد المحاولة قبل إغلاق الصفحة.':'تعذّر تحميل السجل. يمكنك التدريب وإعادة المحاولة.'):(busy||pending.length?(pending.length?'جارٍ حفظ إجاباتك…':'جارٍ تحميل سجلّك…'):storage.label);
 if(failed){const retry=document.createElement('button');retry.textContent='إعادة المحاولة';retry.onclick=sync;msg.append(retry)}
}
function data(){return pending.reduce(advance,saved)}
async function sync(){
 if(busy)return;
 busy=true;failed=false;status();
 try{
 if(!loaded){saved=await storage.load()||{};loaded=true}
 while(pending.length){saved=await storage.save(pending[0]);pending.shift()}
 }catch{failed=true}
 finally{busy=false;status();if(view==='book')book()}
}
function book(){
 view='book';
 const state=data(),records=state.records||{};
 const tried=questions.filter(q=>Number.isInteger(records[q.id])&&q.options[records[q.id]]!==undefined);
 const wrong=tried.filter(q=>records[q.id]!==0);
 const stats=[...new Set(tried.map(q=>q.lesson))].map(name=>{
 const all=tried.filter(q=>q.lesson===name),bad=wrong.filter(q=>q.lesson===name);
 return {name,bad,count:all.length,score:Math.round(100*(all.length-bad.length)/all.length),subject:all[0].subject}
 }).sort((a,b)=>a.score-b.score||b.count-a.count);
 const hist=(Array.isArray(state.history)?state.history:[]).slice(0,20).filter(h=>h&&Number.isInteger(h.correct)&&Number.isInteger(h.total)&&Number.isFinite(h.time));
 panel.innerHTML=`<div class="line"><h2>كشكول أخطائي</h2><button id="return">تدريب جديد</button></div>
 <div class="tiles"><div>أسئلة حلّيتها<strong>${tried.length}</strong></div><div>إجابات صحيحة<strong>${tried.length-wrong.length}</strong></div><div>للمراجعة<strong>${wrong.length}</strong></div></div>
 ${!loaded?'<p>السجل السابق غير متاح حاليًا. الأرقام المعروضة مؤقتة.</p>':''}
 ${wrong.length?'<button class="fill" id="redo">تدرّب على الأخطاء ('+Math.min(30,wrong.length)+')</button>':loaded?'<p>'+(tried.length?'أحسنت! مفيش أخطاء متبقية للمراجعة.':'ابدأ تدريبك الأول علشان تشوف هنا الدروس اللي محتاجة مراجعة.')+'</p>':''}
 ${stats.length?'<h3 style="margin:22px 0 0">مستواك حسب الدرس</h3><small>حسب آخر إجابة لكل سؤال مختلف، من الأقل للأعلى. النتيجة مبدئية قبل حل ٥ أسئلة في الدرس.</small>':''}
 ${stats.map((s,i)=>`<section><div class="line"><b>${s.subject} · ${s.name}</b><strong>${s.score}٪</strong></div><progress max="100" value="${s.score}"></progress><div class="line"><small>${s.count-s.bad.length} صح من ${s.count} · ${s.count<5?'نتيجة مبدئية':s.score<70?'محتاج مراجعة':s.score<100?'راجع أخطاءك':'كل الإجابات صحيحة'}</small>${s.bad.length?'<button id="lesson'+i+'">راجع الدرس</button>':''}</div></section>`).join('')}
 ${wrong.length?`<details><summary>أسئلتي الغلط مع الشرح (${wrong.length})</summary>${wrong.map(q=>`<section><b>${prompt(q)}</b><p class="bad">إجابتك: ${q.options[records[q.id]]}</p><p>الصواب: ${q.options[0]}</p><small>${q.why}</small></section>`).join('')}</details>`:''}
 ${hist.length?`<details><summary>آخر المحاولات (${hist.length})</summary>${hist.map(h=>`<section class="line"><b>${h.correct} من ${h.total}</b><small>${new Date(h.time).toLocaleString('ar-EG')}</small></section>`).join('')}</details>`:''}`;
 find('return').onclick=()=>{setup();focus()};
 if(wrong.length)find('redo').onclick=()=>begin(shuffle(wrong).slice(0,30));
 stats.forEach((s,i)=>{if(s.bad.length)find('lesson'+i).onclick=()=>begin(s.bad)});
}
function openBook(){book();focus()}
async function openPlan(){
 if(busy||pending.length){msg.textContent='انتظر اكتمال حفظ التدريب قبل فتح الخطة.';if(failed)await sync();if(busy||pending.length)return}
 view='plan';msg.hidden=true;panel.innerHTML='<div id="planHost"></div>';
 const wrap=find('planHost'),ui=wrap.attachShadow({mode:'open'});
 ui.innerHTML='<p role="status">جارٍ تحميل خطة مذاكرتك…</p>';focus();
 let response;
 try{response=await storage.planner.read()}catch{
 ui.innerHTML='<p>تعذّر تحميل خطتك. راجع الاتصال بالإنترنت ثم حاول مرة أخرى.</p><button>العودة إلى التدريب</button>';
 ui.querySelector('button').onclick=setup;return
 }
 if(!wrap.isConnected)return;
 saved=response.bank;loaded=true;failed=false;status();
 ui.innerHTML="<style>\n*{box-sizing:border-box}:host{display:block;margin:0;background:#f4f7fa;color:#112f49;font:16px/1.65 Tahoma,Arial,sans-serif}button,select{font:inherit;color:inherit;cursor:pointer;background:white;border:1px solid #dbe4e9;border-radius:12px;padding:9px 16px;font-weight:bold}button:enabled:hover{filter:brightness(.96);transform:translateY(-1px)}button:focus-visible,select:focus-visible{outline:3px solid #db942a;outline-offset:2px}button:disabled{cursor:default;opacity:.65}nav{background:white;border-bottom:1px solid #e5ebf0}main,nav>div{max-width:1110px;margin:auto;padding:0 22px}nav>div,.row,.brand,.pair{display:flex;align-items:center;gap:12px}nav>div,.row{justify-content:space-between}nav>div{padding-block:12px}.brand{font-size:21px;font-weight:bold}.brand img{width:52px;border-radius:50%}small,.sub{font-size:14px;color:#536c7e}.tag{background:#fff3d9;color:#82540c;border-radius:30px;padding:5px 13px;font-size:13px}h1,h2,h3,p{margin:0}h1{font-size:clamp(26px,4vw,36px)}h2{font-size:21px}h3{font-size:18px}main{padding:8px}.hero{position:relative;overflow:hidden;border-radius:24px;background:radial-gradient(circle at 8% 20%,#117973,transparent 45%),linear-gradient(115deg,#104157,#0b243e);padding:26px 36px;color:white}.hero:before{content:\"\";position:absolute;left:-50px;top:-160px;width:450px;height:450px;border-radius:50%;box-shadow:0 0 0 1px #ffffff15,0 0 0 36px #ffffff08,0 0 0 72px #ffffff07;pointer-events:none}.hero small{color:#c0e5e1}.hero p{color:#e0efee}.gold{color:#ffd383}.ring{flex:none;display:grid;place-items:center;background:conic-gradient(#ffd079 var(--done),#ffffff2b 0);border-radius:50%;width:138px;aspect-ratio:1;position:relative}.ring div{border-radius:50%;background:#104855;display:grid;align-content:center;justify-items:center;width:87%;height:87%;line-height:1.3}.ring b{font:700 31px Arial}.hero .pair{margin-top:15px;flex-wrap:wrap;font-size:14px}.box{background:white;border:1px solid #e1e9ef;border-radius:20px;padding:21px;box-shadow:0 4px 12px #17384f04}.week{margin:18px 0}.days{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:14px}.days button{display:grid;justify-items:center;padding:8px 0;background:#f7f9fb;border:1px solid transparent;font-size:14px;gap:1px}.days b{font:700 19px Arial}.days button[aria-pressed=true]{background:#096f6b;color:white}.days i{width:6px;height:6px;background:#c5d3da;border-radius:9px;margin-top:5px}.days i.yes{background:#ecac38;width:15px}.days .today{border-color:#0a827e}.layout{display:grid;grid-template-columns:1.8fr 1fr;gap:18px;align-items:start}.task{display:flex;align-items:center;gap:14px;padding:20px 0;border-top:1px solid #e7edf1}.task:last-child{padding-bottom:4px}.grow{flex:1;min-width:0}.token{display:grid;place-items:center;width:48px;height:48px;border-radius:15px;background:#e1f4f1;color:#036c66;font:bold 24px Arial}.c1{color:#82551b;background:#fff0d6}.c2{background:#e8edff;color:#40599a}.task button,.primary{border:0;background:#076c68;color:white;min-width:86px}.task .finished{background:#e7f7f1;color:#10684c}.line{height:8px;background:#edf1f4;border-radius:20px;overflow:hidden;margin-top:8px}.line i{display:block;background:#0b8780;height:100%;border-radius:20px}.metric{margin-top:16px}.metric b{font-size:15px}.metric small{font-size:13px}aside p{padding-top:15px}.muted{font-size:13px;color:#587084}.link{background:transparent;border:0;padding:7px;color:#066d68;font-size:14px}footer{margin:12px 0}.row.wrap{flex-wrap:wrap}dialog{color:inherit;width:min(94%,560px);padding:25px;border:0;border-radius:20px;max-height:90dvh}dialog::backdrop{background:#051b32aa}dialog h2{margin:18px 0}.opt{display:block;width:100%;text-align:start;margin:9px 0;overflow-wrap:anywhere}.opt:disabled{opacity:1}.ok{background:#dff6ee;color:#065746}.bad{background:#fff0e8;color:#943f27}#feedback{margin:14px 0}#feedback p{padding:13px;border-radius:12px}bdi{display:block}select{font-size:14px;padding:7px}#tasks{margin-top:15px}#note{margin-top:8px}#result{font-size:34px;color:#06736c}.pill{background:#e6f6f3;border-radius:9px;padding:3px 10px;color:#05665e;font-size:14px}\n@media(max-width:760px){main,nav>div{padding-inline:12px}.layout{grid-template-columns:1fr}.hero,.box{padding:16px}.ring{width:94px}.ring b{font-size:24px}.ring small{font-size:11px}.hero p{font-size:14px}.hero .pair{font-size:12px;gap:6px}.days{gap:3px}.days button{font-size:11px}.days b{font-size:16px}.brand{font-size:17px;gap:5px}.brand img{width:40px}.tag{font-size:11px}.task{gap:9px}.token{width:35px;height:40px;font-size:18px}.task button{font-size:14px;min-width:62px;padding:9px}.task h3{font-size:16px}h2{font-size:18px}.task small{font-size:12px}.row{gap:7px}footer{flex-wrap:wrap}.week{margin:12px 0}.hero h1{font-size:24px}}\n</style>\n<main><button id=\"backBank\" class=\"link\">← بنك الأسئلة</button>\n<div class=\"hero row\"><div><small id=\"date\"></small><h1>خطة مذاكرتي</h1><p id=\"hint\"></p><div class=\"pair\"><b id=\"streak\" class=\"gold\"></b><span id=\"summary\"></span></div></div><div class=\"ring\"><div><b id=\"pct\"></b><small>إنجاز اليوم</small></div></div></div>\n<div class=\"box week\"><div class=\"row wrap\"><h2>أسبوعي</h2><small id=\"week\"></small></div><div class=\"days\" id=\"days\"></div></div>\n<div class=\"layout\"><article class=\"box\"><div class=\"row wrap\"><h2 id=\"dayTitle\"></h2><label class=\"muted\">وقت التدريب <select id=\"time\"><option value=\"3\">١٥ دقيقة</option><option value=\"5\">٣٠ دقيقة</option><option value=\"8\">٤٥ دقيقة</option></select></label></div><p class=\"muted\" id=\"note\"></p><div id=\"tasks\"></div></article>\n<aside class=\"box\"><div class=\"row\"><h2>أولويات المراجعة</h2><span class=\"pill\" id=\"errors\"></span></div><div id=\"stats\"></div><small id=\"empty\"></small><p class=\"muted\">النسبة من آخر إجابة لكل سؤال مختلف. النتيجة مبدئية قبل حل ٥ أسئلة في الدرس. تبدأ الخطة بالأخطاء، ثم تضيف أسئلة جديدة.</p></aside></div>\n<footer class=\"row\"><small id=\"storage\" role=\"status\"></small><button class=\"link\" id=\"exit\">العودة لبنك الأسئلة</button></footer>\n</main><dialog id=\"quiz\"><div class=\"row\"><strong id=\"subject\"></strong><button class=\"link\" id=\"close\">إغلاق</button></div><div id=\"body\"></div></dialog>\n";
 const $=id=>ui.getElementById(id);
 let writing=false,version=response.plan?.version??0;
 const state={answers:{},days:{},size:[3,5,8].includes(response.plan?.size)?response.plan.size:5};
 const byKey=new Map(questions.map((q,i)=>[q.id,i]));
 for(const [id,pick] of Object.entries(saved.records||{})){
  const i=byKey.get(id);
  if(i!==undefined&&Number.isInteger(pick)&&questions[i].options[pick]!==undefined)state.answers[i]=pick;
 }
 const validDuration=n=>[3,5,8].includes(n);
 for(const [date,rows] of Object.entries(response.plan?.days||{})){
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Array.isArray(rows)||rows.length!==3)continue;
  const parsed=[];
  for(const row of rows){
   if(!Array.isArray(row?.ids)||!validDuration(row.ids.length)||!Array.isArray(row.picks)||row.picks.length>row.ids.length)continue;
   const seq=row.ids.map(id=>byKey.get(id));
   if(seq.some(i=>i===undefined)||new Set(seq).size!==seq.length||seq.some(i=>questions[i].lesson!==questions[seq[0]].lesson))continue;
   if(row.picks.some((v,i)=>!Number.isInteger(v)||questions[seq[i]].options[v]===undefined))continue;
   parsed.push({lesson:questions[seq[0]].lesson,ids:seq,picks:row.picks.slice(),review:Number.isInteger(row.review)?row.review:0});
  }
  if(parsed.length===3)state.days[date]=parsed;
 }
 let lastDay=typeof response.plan?.lastDay==='string'?response.plan.lastDay:'';
 let run=Number.isSafeInteger(response.plan?.run)?response.plan.run:0;
 async function persist(entry){
  writing=true;wrap.inert=true;$('quiz').oncancel=e=>e.preventDefault();
  $('close').disabled=true;$('storage').textContent='جارٍ حفظ الخطة…';
  if(current)$('feedback').textContent='جارٍ الحفظ…';
  const days={};
  for(const [date,rows] of Object.entries(state.days)){
   if(date<shift(today,-35)||date>today)continue;
   days[date]=rows.map(t=>({ids:t.ids.map(i=>questions[i].id),picks:[...t.picks],review:t.review}));
  }
  if(count(today)&&lastDay!==today){run=lastDay===shift(today,-1)?run+1:1;lastDay=today}
  try{
   const bank=await storage.planner.write(version,{size:state.size,days,lastDay,run},entry);
   version++;if(bank)saved=bank;
   $('storage').textContent='تم حفظ الخطة في حسابك';return true
  }catch{
   if($('quiz').open){$('quiz').onclose=null;$('quiz').close()}
   ui.innerHTML='<p role="alert">لم نتمكن من تأكيد الحفظ. افحص الاتصال وأعد تحميل آخر خطة محفوظة قبل المتابعة.</p><button>إعادة تحميل الخطة</button>';
   ui.querySelector('button').onclick=openPlan;return false
  }finally{
   writing=false;wrap.inert=false;if($('quiz')){$('quiz').oncancel=null;$('close').disabled=false}
  }
 }
const locale='ar-EG',fmt=n=>Number(n).toLocaleString(locale),zone='Africa/Cairo';
function dateKey(){const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:zone}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function shift(d,n){return new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)}
const day=(d,opt)=>new Date(d+'T12:00Z').toLocaleDateString(locale,{timeZone:zone,...opt});
const lessons=[...new Set(questions.map(q=>q.lesson))],ids=l=>questions.filter(q=>q.lesson===l).map(q=>questions.indexOf(q));
function stats(){return lessons.map(l=>{const all=ids(l),done=all.filter(i=>Number.isInteger(state.answers[i])),bad=done.filter(i=>state.answers[i]!==0),total=done.length,score=total?Math.round(100*(total-bad.length)/total):null;return {l,subject:questions[all[0]].subject,all,bad,total,score}}).sort((a,b)=>Number(!!b.bad.length)-Number(!!a.bad.length)||(a.score??50)-(b.score??50)||b.bad.length-a.bad.length)}
function plan(d){let list=stats(),used=new Set(),tasks=[];const offset=Math.floor(Date.parse(d)/86400000);
for(let s of list.filter(s=>s.bad.length||s.total>0&&s.total<5).concat(list.filter(s=>!s.total),list.filter(s=>s.total>=5&&!s.bad.length))){if(used.has(s.subject))continue;used.add(s.subject);let fresh=s.all.filter(i=>state.answers[i]===undefined),known=s.all.filter(i=>state.answers[i]===0);let rotate=a=>a.length?a.slice((offset*7)%a.length).concat(a.slice(0,(offset*7)%a.length)):[];const ordered=s.bad.concat(rotate(fresh),rotate(known));tasks.push({lesson:s.l,ids:ordered.slice(0,state.size),review:Math.min(s.bad.length,state.size),picks:[]})}
return tasks}
const complete=t=>t.picks.length===t.ids.length,count=d=>(state.days[d]||[]).filter(complete).length;
function streak(d){return lastDay===d||lastDay===shift(d,-1)?run:0}
let today=dateKey(),active=today,current=null;
function refresh(){let d=dateKey();if(today!==d){today=d;active=d}if(!state.days[d]||!state.days[d].some(t=>t.picks.length))state.days[d]=plan(d)}
function render(){
refresh();const tasks=state.days[today],done=count(today),percent=Math.round(done/3*100),next=tasks.find(t=>!complete(t));
$('date').textContent=day(today,{weekday:'long',day:'numeric',month:'long'});$('hint').textContent=next?'مهمتك الجاية: '+next.lesson:'أنجزت كل مهام اليوم. أحسنت!';
$('pct').textContent=fmt(percent)+'٪';$('pct').closest('.ring').style.setProperty('--done',percent+'%');
$('streak').textContent='أيام الالتزام المتتالية: '+fmt(streak(today));$('streak').title='إكمال تدريب واحد على الأقل في اليوم';$('summary').textContent='أنجزت '+fmt(done)+' من ٣ مهام';
const start=shift(today,-((new Date(today).getUTCDay()+1)%7));let week=0,target=0;$('days').replaceChildren();
for(let i=0;i<7;i++){let d=shift(start,i),b=document.createElement('button');week+=count(d);if(d>=today||state.days[d])target+=3;b.innerHTML=day(d,{weekday:'short'})+'<b>'+fmt(+d.slice(-2))+'</b><i class="'+(count(d)?'yes':'')+'"></i>';b.className=d===today?'today':'';b.setAttribute('aria-pressed',d===active);b.onclick=()=>{active=d;render()};$('days').append(b)}
$('week').textContent='إنجاز الأسبوع '+fmt(Math.round(week/target*100))+'٪ · '+fmt(week)+' من '+fmt(target)+' مهمة';
$('time').value=state.size;$('time').disabled=active!==today||tasks.some(t=>t.picks.length);
$('dayTitle').textContent=active===today?'مهام اليوم':day(active,{weekday:'long',day:'numeric',month:'long'});
$('note').textContent=active>today?'خطة مقترحة تتحدّث حسب مستواك عند بداية اليوم.':active<today?'سجلّ التدريب لهذا اليوم.':tasks.some(t=>t.picks.length)?'خطة اليوم ثابتة بعد بدء الحل. تتغيّر أولويات الغد حسب إجاباتك.':'اختار وقتك قبل أول إجابة. المدة تقديرية.';
let list=state.days[active]||(active>today?plan(active):[]);$('tasks').innerHTML=list.length?'':'لم تسجّل تدريبًا في اليوم ده.';
list.forEach((t,i)=>{const q=questions[t.ids[0]],n=['البلاغة','الرياضيات','اللغة الإنجليزية'].indexOf(q.subject),a=document.createElement('div');a.className='task';a.innerHTML=`<div class="token c${n}">${['ض','𝑥','Aa'][n]}</div><div class="grow"><small>${q.subject} · ${fmt(({3:5,5:10,8:15})[t.ids.length])} د تقريبًا</small><h3>${t.lesson}</h3><small>${complete(t)?'النتيجة '+fmt(t.picks.filter(v=>v===0).length)+' من '+fmt(t.ids.length):t.picks.length?'أجبت عن '+fmt(t.picks.length)+' من '+fmt(t.ids.length):'عدد الأسئلة: '+fmt(t.ids.length)+(t.review?' · للمراجعة: '+fmt(t.review):'')}</small></div>`;
if(active===today||complete(t)){const b=document.createElement('button');b.textContent=complete(t)?'مراجعة ✓':t.picks.length?'كمّل':'ابدأ';b.className=complete(t)?'finished':'';b.onclick=()=>{if(today!==dateKey()){render();return}current=t;$('subject').textContent=t.lesson;$('quiz').showModal();complete(t)?review():ask()};a.append(b)}$('tasks').append(a)});
const grades=stats().filter(s=>s.total);$('empty').textContent=grades.length?'':'ابدأ بأسئلة اليوم لتحديد أولوياتك.';$('errors').textContent='للمراجعة: '+fmt(grades.reduce((n,s)=>n+s.bad.length,0));$('stats').innerHTML=grades.map(s=>`<div class="metric"><div class="row"><b>${s.l}</b><b>${fmt(s.score)}٪</b></div><div class="line"><i style="width:${s.score}%;background:${s.score<70?'#d48828':'#0b8780'}"></i></div><small>${fmt(s.total-s.bad.length)} صح من ${fmt(s.total)}${s.total<5?' · مبدئي':''}</small></div>`).join('');
}
const promptQ=q=>q.text.split('|').map((x,i)=>i?'<bdi dir="ltr">'+x+'</bdi>':x).join('');
function answer(t,p){if(complete(t))return;const id=t.ids[t.picks.length];if(!Number.isInteger(p)||questions[id].options[p]===undefined)return;t.picks.push(p);if(complete(t))t.ids.forEach((id,k)=>state.answers[id]=t.picks[k])}
function ask(){
 const t=current,i=t.picks.length,q=questions[t.ids[i]];
 $('body').innerHTML=`<small>سؤال ${fmt(i+1)} من ${fmt(t.ids.length)} · ${q.level}</small><h2>${promptQ(q)}</h2><div id="choices"></div><div id="feedback" role="status"></div>`;
 for(let j of shuffle(q.options.map((_,j)=>j))){let b=document.createElement('button');b.className='opt';b.dir='auto';b.textContent=q.options[j];b.onclick=async()=>{if(writing)return;
 if(dateKey()!==today){$('quiz').close();return}
 if(i!==t.picks.length)return;
 answer(t,j);for(let c of $('choices').children)c.disabled=true;b.classList.add(j===0?'ok':'bad');
 const entry=complete(t)?{id:'plan-'+today+'-'+q.id,time:Date.now(),answers:t.ids.map((id,k)=>[questions[id].id,t.picks[k]])}:null;
 if(!await persist(entry))return;
 $('feedback').innerHTML=`<p class="${j===0?'ok':'bad'}"><b>${j===0?'إجابة صحيحة':'الصواب: '+q.options[0]}</b><br>${q.why}</p><button id="next" class="primary">${complete(t)?'شوف نتيجتك':'السؤال التالي'}</button>`;
 $('next').onclick=()=>complete(t)?review():ask();$('next').focus();
 };$('choices').append(b)}
 $('choices').firstElementChild.focus()
}
function review(){const t=current,score=t.picks.filter(v=>v===0).length;
 $('body').innerHTML=`<h2>اكتمل التدريب</h2><b id="result">${fmt(score)} من ${fmt(t.ids.length)}</b><p>${score===t.ids.length?'كل إجاباتك صحيحة.': 'راجع الشرح تحت كل سؤال غلط.'}</p>${t.ids.map((id,i)=>{const q=questions[id];return '<div class="box" style="margin:12px 0"><b>'+promptQ(q)+'</b><p class="'+(t.picks[i]===0?'ok':'bad')+'">إجابتك: '+q.options[t.picks[i]]+'</p>'+(t.picks[i]?'الصواب: '+q.options[0]+'<br>':'')+'<small>'+q.why+'</small></div>'}).join('')}<button class="primary" id="return">العودة للخطة</button>`;
 $('quiz').scrollTop=0;$('return').onclick=()=>$('quiz').close()
}
$('close').onclick=()=>{if(!writing)$('quiz').close()};$('quiz').onclose=()=>{current=null;render()};
$('time').onchange=async e=>{if(writing)return;state.size=+e.target.value;state.days[today]=plan(today);if(await persist())render()};

 $('exit').onclick=$('backBank').onclick=()=>{if(!writing){setup();focus()}};
 $('storage').textContent='تُحفظ إجاباتك تلقائيًا ويُحدّث كشكول الأخطاء بعد إتمام كل تدريب.';
 render();focus()
}

const subjects=['الرياضيات','البلاغة','اللغة الإنجليزية'];
let selected=0,measureKey=null;
async function readiness(){
 if(busy||pending.length||failed){
  if(busy){status();return}
  const original=find('ready');await sync();if(!original.isConnected)return;
  if(busy||pending.length||failed){status();return}
 }
 view='ready';
 panel.innerHTML='<div id="report"></div>';
 const box=find('report'),ui=box.attachShadow({mode:'open'});
 ui.innerHTML='<p role="status">جارٍ تحميل النتائج…</p>';focus();
 let report;
 try{
  const [bank,details]=await Promise.all([storage.load(),storage.report()]);
  if(!box.isConnected)return;
  saved=bank||{};report=details||{};
 }catch{
  ui.innerHTML='<p role="alert">تعذّر تحميل النتائج. تأكد من الاتصال بالإنترنت.</p><button>العودة لبنك الأسئلة</button>';
  ui.querySelector('button').onclick=setup;return
 }
 ui.innerHTML="<style>\n*{box-sizing:border-box}:host{display:block;margin:0;background:#f4f7fa;color:#112f49;font:16px/1.7 Tahoma,Arial,sans-serif}main,nav{width:min(100% - 32px,1000px);margin:auto}header{background:white;border-bottom:1px solid #dae6ed}nav,.row,.brand{display:flex;align-items:center;justify-content:space-between;gap:12px}nav{height:78px}.brand{font-weight:bold;font-size:20px}img{width:52px;height:52px;object-fit:contain}small,p{color:#546c7b}small{font-size:14px}h1,h2,h3,p{margin:0}h1{font-size:25px}h2{font-size:20px}.top{margin:26px 0 18px;flex-wrap:wrap}button,select{font:inherit;font-weight:bold;border-radius:12px;padding:9px 17px;cursor:pointer;background:white;border:1px solid #cfdce1;color:inherit}button:hover:not(:disabled),select:hover{border-color:#048775;box-shadow:0 3px 8px #04375318}button:focus-visible,select:focus-visible{outline:3px solid #d39e21}.badge{font-size:13px;background:#fff3d5;color:#805014;padding:4px 10px;border-radius:12px}.hero{background:linear-gradient(118deg,#066865,#102d48 78%);color:white;padding:30px 36px;border-radius:22px;display:flex;align-items:center;gap:32px;flex-wrap:wrap}.ring{width:150px;height:150px;border-radius:50%;background:conic-gradient(#62dfc0 var(--done),#ffffff26 0);padding:10px}.ring div{background:#103950;height:100%;border-radius:50%;display:grid;place-content:center;text-align:center;font-size:14px}.ring strong{font:700 36px Arial}.hero small,.hero p{color:#d3e9ed}.hero h2{font-size:31px;color:#ffda83}.grow{flex:1;min-width:155px}.goal{border-right:1px solid #ffffff40;padding-right:26px}.goal select{color:#10334c;margin:5px 0}.grid{display:grid;grid-template-columns:1.2fr 1fr;gap:18px;margin:18px 0}section,details,dialog{background:white;border:1px solid #dbe6ec;border-radius:19px;padding:24px;box-shadow:0 6px 20px #112f4905}.bar{background:#edf2f6;border-radius:8px;height:9px;margin:8px 0}.bar i{display:block;border-radius:8px;background:#0a8978;height:100%}.lesson{margin:18px 0}.cta{background:#066d63;color:white;border:0;width:100%;margin-top:16px;padding:13px}.advice{background:#edf8f6;border-radius:12px;padding:14px;color:#145954;margin-top:16px}.chart{display:flex;align-items:end;gap:12px;height:151px;margin:12px 0 4px;direction:rtl}.col{flex:1;text-align:center;font: bold 15px Arial}.col i{display:block;margin:6px auto 0;background:#a9d9d3;border-radius:8px 8px 0 0;width:75%}.col:last-child i{background:#08786f}.chart+div{border-top:1px solid #dbe6ec;padding-top:5px}.trend{font-weight:bold;color:#066d63;margin:18px 0 4px}summary{cursor:pointer;font-weight:bold}details{margin-bottom:24px;padding:16px 22px}dialog{width:min(94%,560px);color:inherit;max-height:92vh}dialog::backdrop{background:#0b273bb0}#body h2{margin:18px 0}.option{display:block;text-align:start;width:100%;margin:8px 0}.ok{background:#e2faf0;color:#086752}.bad{background:#fff0ed;color:#a33126}button:disabled{cursor:default;opacity:1}#feedback{margin-top:12px}#feedback:empty{display:none}footer{text-align:center;padding-bottom:24px;font-size:14px;color:#52677a}\n@media(max-width:740px){.grid{grid-template-columns:1fr}.hero{padding:20px;gap:16px}.goal{border:0;padding:0;display:flex;gap:10px;align-items:center;flex-wrap:wrap;width:100%}.ring{width:110px;height:110px;padding:7px}.ring strong{font-size:26px}.grow{min-width:135px}.hero h2{font-size:23px}section{padding:18px}.brand{font-size:16px;gap:5px}img{width:39px}.badge{font-size:12px}h1{font-size:24px}}\n</style>\n<main style=\"width:100%\"><button id=\"exitReport\">العودة لبنك الأسئلة</button> <small role=\"status\" id=\"notice\"></small><div class=\"row top\"><div><h1>جاهزيتي للامتحان</h1><p>شوف مستواك وحدّد هتراجع إيه النهارده.</p></div><select id=\"subject\" aria-label=\"المادة\"><option>الرياضيات</option><option>البلاغة</option><option>اللغة الإنجليزية</option></select></div>\n<div class=\"hero\"><div class=\"ring\" id=\"dial\"><div><strong id=\"avg\"></strong>متوسط الأداء</div></div><div class=\"grow\"><small>لو الامتحان بنفس مستوى التدريب</small><h2 id=\"range\"></h2><p id=\"caption\">نطاق آخر ٤ اختبارات من ٥٠ درجة</p></div><div class=\"goal\"><label for=\"goal\">هدفي من ٥٠</label><br><select id=\"goal\"><option>35</option><option>40</option><option selected>45</option><option>50</option></select><p id=\"gap\"></p></div></div>\n<button id=\"measure\" class=\"cta\">ابدأ اختبار قياس • ١٠ أسئلة</button><div class=\"grid\"><section><h2>أبدأ بإيه؟</h2><small>حسب آخر إجابة لكل سؤال في بنك الأسئلة</small><div id=\"lessons\"></div><p class=\"advice\" id=\"advice\"></p><button class=\"cta\" id=\"start\"></button></section>\n<section><div class=\"row\"><h2>تطوّر مستواك</h2><small>من ٥٠</small></div><div id=\"chart\" class=\"chart\"></div><div class=\"row\"><small>الأقدم</small><small>الأحدث</small></div><p id=\"trend\" class=\"trend\"></p><p id=\"compare\"></p><p id=\"last\"></p></section></div>\n<details><summary>إزاي حسبنا التقدير؟</summary><p>بنحسب متوسط آخر ٤ اختبارات متساوية الوزن، وبنعرض أقل وأعلى درجة فيها. ده مؤشر تقريبي لو صعوبة الامتحان وتوزيع الدروس متشابهين. النتيجة الفعلية ممكن تخرج عن النطاق ده. الأسبوع بيبدأ السبت بتوقيت مصر. المقارنة تشمل اختبارات القياس المحفوظة لكل أسبوع ضمن آخر ١٠٠ اختبار للمادة.</p><p>كل إجابة صحيحة في اختبار القياس تساوي ٥ درجات. التدريبات العادية والمخصصة بتحدّث نسب الدروس، ومش بتدخل في تقدير درجة القياس. التقدير خاص بدروس بنك الأسئلة فقط.</p></details>\n</main>";
 const el=id=>ui.getElementById(id),num=n=>n.toLocaleString('ar-EG',{maximumFractionDigits:2}),pct=n=>num(Math.round(n*10)/10)+'٪';
 el('subject').selectedIndex=selected;
 el('exitReport').onclick=()=>{setup();focus()};
 el('subject').onchange=()=>{selected=el('subject').selectedIndex;draw()};
 el('goal').onchange=async()=>{
  const k='s'+selected,g=+el('goal').value;
  if(![35,40,45,50].includes(g))return;
  box.inert=true;el('notice').textContent='جارٍ حفظ الهدف…';
  try{await storage.goal(k,g);report[k]={...report[k],goal:g};el('notice').textContent='تم حفظ الهدف'}
  catch{el('notice').textContent='تعذّر حفظ الهدف. حاول مرة أخرى.'}
  finally{box.inert=false;draw()}
 };
 function draw(){
  const k='s'+selected,subject=subjects[selected],row=report[k]||{},goal=[35,40,45,50].includes(row.goal)?row.goal:45;
  el('goal').value=goal;
  const records=saved.records||{},all=questions.filter(q=>q.subject===subject);
  const units=[...new Set(all.map(q=>q.lesson))].map(name=>{
   const pool=all.filter(q=>q.lesson===name),done=pool.filter(q=>Number.isInteger(records[q.id])&&q.options[records[q.id]]!==undefined);
   const correct=done.filter(q=>records[q.id]===0).length;
   return {name,pool,correct,total:done.length,rate:done.length?100*correct/done.length:null}
  }).sort((a,b)=>(a.rate??-1)-(b.rate??-1));
  const history=Array.isArray(row.scores)?row.scores.filter(h=>Number.isInteger(h?.score)&&h.score>=0&&h.score<=50&&Number.isFinite(h.time)&&h.time>0&&h.time<=8640000000000000):[];
  const last=history.slice(-4).map(h=>h.score),avg=last.reduce((s,n)=>s+n,0)/(last.length||1);
  el('avg').textContent=last.length?pct(avg*2):'—';
  el('dial').style.setProperty('--done',avg*2+'%');
  el('range').textContent=last.length<4?'اكتمل '+num(last.length)+' من ٤ اختبارات':'من '+num(Math.min(...last))+' إلى '+num(Math.max(...last))+' درجة';
  el('caption').textContent=last.length<4?'أكمل ٤ اختبارات قياس في المادة لعرض النطاق.':'نطاق آخر ٤ اختبارات قياس من ٥٠ درجة';
  el('gap').textContent=last.length<4?'المتوسط مبدئي':avg>=goal?'متوسطك وصل للهدف ✓':'الفارق عن هدفك '+num(goal-avg)+' درجة';
  el('lessons').innerHTML=units.map(u=>'<div class="lesson"><div class="row"><b>'+u.name+'</b><b>'+(u.total?pct(u.rate):'—')+'</b></div><div class="bar"><i style="width:'+(u.rate||0)+'%;background:'+(u.rate<70?'#d39527':'#088777')+'"></i></div><small>'+(u.total?num(u.correct)+' صح من '+num(u.total)+(u.total<5?' • مبدئي':''):'لسه ما جاوبتش على أسئلة الدرس')+'</small></div>').join('');
  const [weak,other]=units,hasGap=weak.rate!==null&&weak.rate<other.rate;
  el('advice').textContent=hasGap?'راجع '+weak.name+'، وبعدها حل ٤ أسئلة عليه وسؤال على '+other.name+'.':weak.total?'النسب متساوية. جرّب تدريبًا على الدرسين.':'ابدأ باختبار قياس عشان نحدد الدرس اللي محتاج مراجعة.';
  el('start').textContent='تدريب مخصص • ٥ أسئلة';
  el('start').onclick=()=>begin(units.flatMap((u,i)=>{
   const pool=shuffle(u.pool);
   return [...pool.filter(q=>records[q.id]>0),...pool.filter(q=>!(records[q.id]>0)&&records[q.id]!==0),...pool.filter(q=>records[q.id]===0)].slice(0,hasGap?(i?1:4):(i?2:3))
  }));
  el('measure').onclick=()=>begin(units.flatMap(u=>levels.flatMap((l,i)=>shuffle(u.pool.filter(q=>q.level===l)).slice(0,i===2?1:2))),k);
  el('chart').innerHTML=last.length?last.map(x=>'<div class="col">'+num(x)+'<i style="height:'+x*2.4+'px"></i></div>').join(''):'نتيجة أول اختبار قياس هتظهر هنا.';
  const day=t=>Math.floor(t/86400000);
  const cairo=t=>{const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Africa/Cairo'}).formatToParts(new Date(t));return day(Date.parse(['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')))};
  const today=cairo(Date.now()),start=today-(today+5)%7;
  const weekly=n=>{const list=history.filter(h=>cairo(h.time)>=n&&cairo(h.time)<n+7);return list.length?list.reduce((s,h)=>s+h.score*2,0)/list.length:null};
  const now=weekly(start),prev=weekly(start-7);
  el('trend').textContent=now===null||prev===null?'المقارنة تحتاج اختبار قياس في كل أسبوع':now===prev?'متوسطك ثابت':(now>prev?'تحسّن بـ ':'تراجع بـ ')+num(Math.abs(now-prev))+' نقطة مئوية';
  el('compare').textContent='الأسبوع ده '+(now===null?'—':pct(now))+' • الأسبوع اللي فات '+(prev===null?'—':pct(prev));
 }
 draw()
}

function setup(){
 view='setup';msg.hidden=false;
 panel.innerHTML='<div class="grid"></div><footer><small id="total" role="status"></small><button id="ready">جاهزيتي للامتحان</button><button id="plan" class="gold">خطة مذاكرتي</button><button id="book">كشكول أخطائي وتحليل مستواي</button><button class="fill" id="start">ابدأ التدريب</button></footer>';
 const labels={subject:'المادة',lesson:'الدرس',level:'المستوى',count:'عدد الأسئلة'};
 for(const key in labels){const l=document.createElement('label');l.textContent=labels[key];const s=document.createElement('select');s.id=key;l.append(s);panel.querySelector('.grid').append(l);s.onchange=()=>{val[key]=s.value;if(key==='subject')val.lesson='';filter()}}
 function menu(key,items,all){const s=find(key);s.replaceChildren();if(all)s.add(new Option(all,''));for(const v of items)s.add(new Option(v,v));s.value=val[key]}
 function filter(){
 const matching=questions.filter(q=>!val.subject||val.subject===q.subject);
 menu('subject',new Set(questions.map(q=>q.subject)),'كل المواد');menu('lesson',new Set(matching.map(q=>q.lesson)),'كل الدروس');menu('level',levels,'كل المستويات');
 pool=matching.filter(q=>(!val.lesson||q.lesson===val.lesson)&&(!val.level||q.level===val.level));
 const nums=[1,3,5,10,15,20,30].filter(n=>n<=pool.length);
 if(+val.count>pool.length)val.count=String(nums.at(-1));
 menu('count',nums);find('total').textContent='المتاح حسب اختيارك: '+pool.length+' سؤالًا';find('start').disabled=!pool.length
 }
 find('ready').disabled=busy;find('ready').onclick=readiness;find('plan').onclick=openPlan;find('book').onclick=openBook;filter();find('start').onclick=()=>{const all=shuffle(pool);previous=[...all.filter(q=>!previous.includes(q)),...all.filter(q=>previous.includes(q))].slice(0,+val.count);begin(previous)}
}
function begin(list,key=null){measureKey=key;view='quiz';idx=0;picks=[];quiz=shuffle(list).map(q=>({...q,choices:shuffle(q.options)}));render()}
function prompt(q){const [t,e]=q.text.split('|');return t+(e?'<bdi dir="ltr">'+e+'</bdi>':'')}
function render(){
 const q=quiz[idx],last=idx===quiz.length-1;
 panel.innerHTML=`<div class="line"><small>${q.subject} · ${q.lesson} · ${q.level}</small><b>السؤال ${idx+1} من ${quiz.length}</b></div><progress value="${idx+1}" max="${quiz.length}"></progress><h3>${prompt(q)}</h3><div id="choices"></div><footer><button id="back" ${idx?'':'disabled'}>السابق</button><button id="quit">إنهاء التدريب</button><button class="fill" id="next" disabled>${last?'اعرض النتيجة':'التالي'}</button></footer>`;
 const next=find('next');next.disabled=picks[idx]===undefined;
 q.choices.forEach((o,i)=>{const b=document.createElement('button');b.className='ans';b.setAttribute('aria-pressed',String(picks[idx]===o));b.innerHTML='<span>'+'أبجد'[i]+'</span><bdi dir="auto">'+o+'</bdi>';b.onclick=()=>{picks[idx]=o;for(const x of find('choices').children)x.setAttribute('aria-pressed',String(x===b));next.disabled=false};find('choices').append(b)});
 find('back').onclick=()=>{idx--;render()};find('quit').onclick=()=>{if(confirm('الخروج من التدريب وفقد الإجابات الحالية؟')){setup();focus()}};next.onclick=()=>{if(last)results();else{idx++;render()}};focus()
}
function results(){
 if(view!=='quiz')return;
 view='result';if(measureKey)selected=Number(measureKey.slice(1));
 pending.push({measure:measureKey,id:Date.now()+'-'+Math.random().toString(36).slice(2),time:Date.now(),answers:quiz.map((q,i)=>[q.id,q.options.indexOf(picks[i])])});
 sync();
 miss=quiz.filter((q,i)=>picks[i]!==q.options[0]);const n=quiz.length-miss.length;
 panel.innerHTML=`<div class="line"><strong>${measureKey?'اختبار القياس • '+(5*n)+' من ٥٠ • ':''}أجبت صح عن ${n} من ${quiz.length}</strong><strong>${Math.round(100*n/quiz.length)}٪</strong></div><progress max="${quiz.length}" value="${n}"></progress><p>${miss.length?'راجع الدروس دي: '+[...new Set(miss.map(q=>q.lesson))].join('، '):'ممتاز! كل إجاباتك صحيحة.'}</p><footer><button id="retry" class="fill" ${miss.length?'':'hidden'}>أعد الأسئلة الغلط (${miss.length})</button><button id="ready">جاهزيتي للامتحان</button><button id="plan" class="gold">خطة مذاكرتي</button><button id="book">كشكول أخطائي</button><button id="again">تدريب جديد</button></footer><details ${miss.length?'open':''}><summary>مراجعة الإجابات والشرح</summary>${quiz.map((q,i)=>`<section><b>${i+1}. ${prompt(q)}</b><p class="${q.options[0]===picks[i]?'':'bad'}">إجابتك: ${picks[i]}</p>${q.options[0]!==picks[i]?'<p>الصواب: '+q.options[0]+'</p>':''}<small>${q.why}</small></section>`).join('')}</details>`;
 find('ready').disabled=busy;find('ready').onclick=readiness;find('plan').onclick=openPlan;find('book').onclick=openBook;find('retry').onclick=()=>begin(miss);find('again').onclick=()=>{setup();focus()};focus()
}
}
