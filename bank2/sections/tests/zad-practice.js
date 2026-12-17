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
 mount(frame,{
  async load(){verify();const docSnap=await getDocFromServer(ref);verify();return docSnap.data()},
  async save(entry){verify();return runTransaction(db,async tx=>{
   const snap=await tx.get(ref);verify();
   const state=advance(snap.data(),entry);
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
function setup(){
 view='setup';
 panel.innerHTML='<div class="grid"></div><footer><small id="total" role="status"></small><button id="book">كشكول أخطائي وتحليل مستواي</button><button class="fill" id="start">ابدأ التدريب</button></footer>';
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
 find('book').onclick=openBook;filter();find('start').onclick=()=>{const all=shuffle(pool);previous=[...all.filter(q=>!previous.includes(q)),...all.filter(q=>previous.includes(q))].slice(0,+val.count);begin(previous)}
}
function begin(list){view='quiz';idx=0;picks=[];quiz=shuffle(list).map(q=>({...q,choices:shuffle(q.options)}));render()}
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
 view='result';
 pending.push({id:Date.now()+'-'+Math.random().toString(36).slice(2),time:Date.now(),answers:quiz.map((q,i)=>[q.id,q.options.indexOf(picks[i])])});
 sync();
 miss=quiz.filter((q,i)=>picks[i]!==q.options[0]);const n=quiz.length-miss.length;
 panel.innerHTML=`<div class="line"><strong>أجبت صح عن ${n} من ${quiz.length}</strong><strong>${Math.round(100*n/quiz.length)}٪</strong></div><progress max="${quiz.length}" value="${n}"></progress><p>${miss.length?'راجع الدروس دي: '+[...new Set(miss.map(q=>q.lesson))].join('، '):'ممتاز! كل إجاباتك صحيحة.'}</p><footer><button id="retry" class="fill" ${miss.length?'':'hidden'}>أعد الأسئلة الغلط (${miss.length})</button><button id="book">كشكول أخطائي</button><button id="again">تدريب جديد</button></footer><details ${miss.length?'open':''}><summary>مراجعة الإجابات والشرح</summary>${quiz.map((q,i)=>`<section><b>${i+1}. ${prompt(q)}</b><p class="${q.options[0]===picks[i]?'':'bad'}">إجابتك: ${picks[i]}</p>${q.options[0]!==picks[i]?'<p>الصواب: '+q.options[0]+'</p>':''}<small>${q.why}</small></section>`).join('')}</details>`;
 find('book').onclick=openBook;find('retry').onclick=()=>begin(miss);find('again').onclick=()=>{setup();focus()};focus()
}
}
