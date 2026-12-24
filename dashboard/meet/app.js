import {suggestedPrice} from './rates.mjs';
import {cairoDay,shiftDay,weekSchedule,lessonStatus,calendarFile} from './calendar.mjs?v=33';
import {openSocket,directory,admin,approved,approve} from './platform.js?v=board58';
import {weeks,local,overlap,attendance,attendanceCSV} from './time.mjs?v=33';
import {media} from './media.js?v=board58';
const $=id=>document.getElementById(id),show=(id,v)=>$(id).hidden=!v;
function el(tag,text='',cls=''){const e=document.createElement(tag);e.textContent=text;e.className=cls;return e}
function button(text,fn,cls=''){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b}
function note(s){$('notice').textContent=s;show('notice',!!s)}
function view(id){const previous=document.body.dataset.meetView;document.body.dataset.meetView=id;if(id==='call'&&previous!==id)setCallPane('video',false);if(id!=='call')closeSheets();if(id!=='lobby'&&$('installApple'))$('installApple').hidden=true;for(const v of ['lobby','preview','wait','call'])show(v,v===id)}
// Keep the original media controls and their permission checks.
const dock=$('controls'),more=$('moreMeet'),menu=$('meetMenu'),prefs=$('meetSettings');
function dockLabels(){
 for(const b of dock.children){
  const label=b.textContent;
  b.title=label;b.setAttribute('aria-label',label);
 }
 $('hand').setAttribute('aria-pressed',String($('hand').textContent.includes('إنزال')));
 $('screen').setAttribute('aria-pressed',String($('screen').textContent!=='مشاركة الشاشة'));
}
new MutationObserver(dockLabels).observe(dock,{childList:true,subtree:true,characterData:true});
dockLabels();
more.onclick=()=>{more.setAttribute('aria-expanded','true');menu.showModal()};
menu.onclose=()=>more.setAttribute('aria-expanded','false');
for(const sheet of [menu,prefs]){
 sheet.addEventListener('click',e=>{
  if(e.target.closest('[data-close]'))sheet.close();
  if(e.target!==sheet)return;
  const r=sheet.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()
 });
}
menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.close()},true);
function closeSheets(){
 if(prefs.open){prefs.close();return true}
 if(menu.open){menu.close();return true}
 return false
}
// Independent call pages. Keep the original media nodes and controls mounted.
const call=$('call'),stage=call.querySelector('.stage'),oldAside=stage.querySelector('aside');
const callNav=el('nav','','callNav');callNav.setAttribute('aria-label','صفحات الحصة');
const panels=el('div','','callPages');
const pageNodes={};
for(const [name,label] of [['video','المكالمة'],['board','السبورة'],['people','المشاركون'],['chat','المحادثة'],['tools','الأدوات']]){
 const pane=el('section','','callPage');pane.id='callPane-'+name;pageNodes[name]=pane;
 const b=button(label,()=>setCallPane(name));b.dataset.pane=name;b.setAttribute('aria-controls',pane.id);callNav.append(b);panels.append(pane);
}
stage.before(callNav,panels);
const stats=$('linkStatus').parentElement;
pageNodes.video.append($('tiles'),stats);
const emptyBoard=el('div','','boardEmpty');
emptyBoard.append(el('h3','سبورة الحصة'),el('p','عند مشاركة السبورة ستظهر هنا بملء المساحة.'));
const startBoard=button('فتح السبورة',()=>$('board').click(),'primary');
emptyBoard.append(startBoard);
pageNodes.board.append(emptyBoard,$('pad'),$('guestBoard'));
// A focused whiteboard occupies the viewport; the live call stays mounted.
const boardBar=el('div','','boardFocusBar');boardBar.hidden=true;
const boardBack=button('رجوع للمكالمة',()=>setCallPane('video'));
const boardTools=button('الأدوات',()=>setBoardTools(!toolsOpen));
const boardFit=button('احتواء',()=>$( !$('pad').hidden?'fitBoard':'fitGuest').click());
const boardMic=button('مايك',()=>$('mic').click());
boardBack.setAttribute('aria-label','رجوع للمكالمة دون إغلاق السبورة');
boardBar.append(boardBack,boardTools,boardFit,boardMic);
call.querySelector(':scope > .row').prepend(boardBar);
for(const id of ['pad','guestBoard']){
 const panel=$(id),toolbar=el('div','','boardToolRows');
 for(const item of [...panel.children].filter(x=>x.matches('h3,.tools,small')))toolbar.append(item);
 panel.prepend(toolbar);
}
let toolsOpen=false,focusWasOn=false;
function setBoardTools(open){
 toolsOpen=open;pageNodes.board.classList.toggle('boardToolsOpen',open);
 boardTools.setAttribute('aria-expanded',String(open));boardTools.textContent=open?'إخفاء الأدوات':'الأدوات';
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
}
function updateBoardMic(){
 const m=$('mic');const on=m.getAttribute('aria-pressed')==='true';
 boardMic.textContent=on?'مايك شغال':'مايك مقفول';boardMic.setAttribute('aria-pressed',String(on));boardMic.disabled=m.disabled;
}
function updateBoardFit(){
 const label=$(!$('pad').hidden?'fitBoard':'fitGuest').textContent;
 boardFit.textContent=label.includes('ملء')?'ملء الشاشة':'احتواء الصفحة';
}
function syncBoardFocus(){
 const localOpen=!$('pad').hidden,guestOpen=!$('guestBoard').hidden;
 const focused=document.body.dataset.callPane==='board'&&(localOpen||guestOpen);
 document.body.dataset.boardFocus=focused?'on':'off';boardBar.hidden=!focused;
 if(focused&&!focusWasOn){setBoardTools(false);updateBoardFit();updateBoardMic()}
 focusWasOn=focused;
}
new MutationObserver(updateBoardMic).observe($('mic'),{attributes:true,attributeFilter:['aria-pressed','disabled']});
const fitWatcher=new MutationObserver(updateBoardFit);
for(const id of ['fitBoard','fitGuest'])fitWatcher.observe($(id),{childList:true,subtree:true,characterData:true});

for(const [name,heading,content] of [['people','المشاركون',$('people')],['chat','المحادثة الجماعية',$('messages')]]){
 const card=el('div','','card callPanelCard');card.append(el('h3',heading));
 if(name==='people')card.append($('handsLive'));
 if(name==='chat')card.append(oldAside.querySelector('small'));
 card.append(content);if(name==='chat')card.append($('chat'));pageNodes[name].append(card);
}
pageNodes.tools.append($('liveQuiz'),$('qualityPanel'));
const shareOptions=$('shareOptions');if(shareOptions)pageNodes.video.append(shareOptions);
// The native share dialog and the controls must stay outside individually hidden panes.
for(const child of [...stage.querySelectorAll('dialog')])call.append(child);
call.append(dock);stage.remove();
function setCallPane(name,scroll=true){
 if(!pageNodes[name])return;
 document.body.dataset.callPane=name;
 for(const [key,pane] of Object.entries(pageNodes))pane.hidden=key!==name;
 for(const b of callNav.children)b.setAttribute('aria-pressed',String(b.dataset.pane===name));
 syncBoardFocus();
 if(scroll){window.scrollTo(0,0);requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))}
}
function syncBoardPage(){
 const localOpen=!$('pad').hidden,guestOpen=!$('guestBoard').hidden;
 emptyBoard.hidden=localOpen||guestOpen;startBoard.hidden=$('board').hidden||$('board').disabled;
 pageNodes.board.classList.toggle('localBoardOpen',localOpen);
 syncBoardFocus();updateBoardFit();
}
let boardWasOpen=false,guestWasOpen=false;
const watchBoard=new MutationObserver(()=>{
 const localOpen=!$('pad').hidden,guestOpen=!$('guestBoard').hidden;
 const opened=localOpen&&!boardWasOpen||guestOpen&&!guestWasOpen;boardWasOpen=localOpen;guestWasOpen=guestOpen;
 syncBoardPage();
 if(document.body.dataset.meetView==='call'&&opened)setCallPane('board');
});
for(const id of ['pad','guestBoard','board'])watchBoard.observe($(id),{attributes:true,attributeFilter:['hidden','disabled']});
setCallPane('video',false);syncBoardPage();
window.zadDismissSheet=()=>{if(closeSheets())return true;if(document.body.dataset.meetView==='call'&&document.body.dataset.callPane!=='video'){setCallPane('video');return true}return false};
$('goChat').onclick=()=>setCallPane('chat');
$('goPeople').onclick=()=>setCallPane('people');
const qualityMenu=$('callQuality');
for(const opt of $('quality').options)qualityMenu.add(opt.cloneNode(true));
function updateThemeButton(){
 const dark=document.body.classList.contains('night');
 $('meetTheme').textContent=dark?'الوضع الداكن • مفعّل':'الوضع الداكن • متوقف';
 $('meetTheme').setAttribute('aria-pressed',String(dark))
}
$('meetPrefs').onclick=()=>{qualityMenu.value=$('quality').value;updateThemeButton();prefs.showModal()};
$('meetTheme').onclick=()=>{$('theme').click();updateThemeButton()};
$('preDevices').onclick=()=>$('meetPrefs').click();
qualityMenu.onchange=async()=>{
 $('quality').value=qualityMenu.value;qualityMenu.disabled=true;
 try{await $('quality').onchange()}finally{
  $('cam').disabled=!!self?.videoOff||!+qualityMenu.value;
  qualityMenu.disabled=false
 }
};

const when=ms=>new Date(ms).toLocaleString('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'medium',timeStyle:'short',hour12:true});
const names={student:'طالب',teacher:'معلّم',admin:'إدارة'};
 const deviceKey=(()=>{try{if(window.top!==window.self)return crypto.randomUUID();let key=sessionStorage.getItem('zad.meet.device');if(!key){key=crypto.randomUUID();sessionStorage.setItem('zad.meet.device',key)}return key}catch{return crypto.randomUUID()}})();
 const joinOptions=()=>({consent:true,visual:true,multiDevice:role==='teacher',deviceKey});

let socket,uid,role,offset=0,rows=[],active='',past=false,users=[],self,recording=false,closeTime,reportId='',timer,ping;
let scheduleLoaded=false;
const now=()=>Date.now()+offset;
function send(op,data={}){
 const ws=socket;
 if(ws?.readyState===1&&authenticated){
  try{ws.send(JSON.stringify({op,id:active,...data}));return true}catch{}
 }
 if(op==='join'&&joining&&active){
  resumeRoom={id:active,uid,role};
  joining=false;av.close();view('wait');
  note('جارٍ استعادة الاتصال لدخول الحصة…');
 }else if(op!=='ping'&&op!=='signal')note('جارٍ استعادة الاتصال. أعد المحاولة بعد الاتصال.');
 if(ws&&ws.readyState===1&&authenticated)lost(ws,-2);
 else if(!ws&&!connecting&&!stopped){clearTimeout(retryTimer);start()}
 return false
}
const faults={
 script:['خطأ في التطبيق','حدّث الصفحة أو التطبيق. لو تكرر الخطأ، بلّغ الإدارة برمز العطل.'],
 offline:['انقطاع الإنترنت','راجع الشبكة ثم انتظر إعادة الاتصال.'],
 socket:['انقطع اتصال الخادم','جرّب شبكة أخرى لو استمر الانقطاع.'],
 ice:['تعذّر الاتصال المباشر','جرّب التبديل بين الواي فاي وبيانات الهاتف.'],
 weak:['جودة الشبكة ضعيفة','فعّل توفير الباقة وأوقف الكاميرا مؤقتًا.'],
 camera:['تعذّر تشغيل الكاميرا','اقفل التطبيقات اللي بتستخدم الكاميرا وراجع إذنها.'],
 mic:['تعذّر تشغيل الميكروفون','راجع إذن الميكروفون واختيار جهاز الصوت.'],
 permission:['رفض إذن الصوت أو الصورة','اسمح بالوصول من إعدادات الجهاز أو المتصفح.'],
 record:['تعذّر بدء التسجيل','راجع دعم التسجيل والمساحة المتاحة.'],
 renderer:['توقف عرض الصفحة','حدّث Chrome وAndroid System WebView ثم أعد فتح التطبيق.'],
 startup:['تعطّل أثناء الفتح','حدّث WebView وأعد تشغيل الهاتف.'],
 native:['توقف تطبيق أندرويد','أعد فتح التطبيق وحدّثه إذا تكرر العطل.'],
 memory:['نفاد الذاكرة','أغلق التطبيقات الأخرى وأوقف الفيديو مؤقتًا.']
};
const support=import('./support.js?v=2').catch(()=>null);
function reportMeetEvent(code,detail,duration){support.then(mod=>mod?.report(code,detail,duration)).catch(()=>{})}
const diagKey='zad.meet.diagnostics.1', shareKey=diagKey+'.share';
let historyRows=[],transmitting=false;
const opt=$('shareDiagnostics'),feed=$('diagFeed');
try{
 historyRows=JSON.parse(localStorage.getItem(diagKey)||'[]').filter(x=>x&&typeof x.code==='string'&&Object.prototype.hasOwnProperty.call(faults,x.code)&&Number.isSafeInteger(x.time)&&x.time>Date.now()-604800000&&x.time<=Date.now()+60000&&['start','lobby','call'].includes(x.phase)&&['web-35','android-0.35','web-34','android-0.34','web-33','android-0.33','web-32','android-0.32','web-31','android-0.31','web-29','android-0.29','web-24','android-0.24','web-23','android-0.23','web-22','android-0.22','web-21','android-0.21','web-14','web-16','web-19','android-0.19','web-18','android-0.18','android-0.14','android-0.16'].includes(x.client)&&Number.isInteger(x.api)&&x.api>=0&&x.api<=100).slice(0,30);
 persistErrors();
 opt.checked=localStorage.getItem(shareKey)==='yes'
}catch{}
function persistErrors(){try{localStorage.setItem(diagKey,JSON.stringify(historyRows))}catch{}}
function displayErrors(target,rows){
 target.replaceChildren();
 if(!rows.length)target.append(el('p','لا توجد أعطال مسجلة.'));
 for(const x of rows){
  const info=faults[x.code];if(!Array.isArray(info))continue;
  const line=el('div');line.style.cssText='padding:10px 0;border-bottom:1px solid #81939755';
  line.append(el('strong',info[0]+' · '+x.code),el('div',new Date(x.time).toLocaleString('ar-EG')+' • '+x.client+(x.api?' • API '+x.api:'')+' • '+({start:'بدء التشغيل',call:'الحصة',lobby:'التطبيق'}[x.phase])),el('small',info[1]));
  target.append(line)
 }
}
function flushErrors(){
 if(!opt.checked||transmitting||socket?.readyState!==1||!uid)return;
 const pending=historyRows.filter(x=>!x.sent&&x.time>Date.now()-604800000).slice(0,10).map(({code,time,phase,api,client})=>({code,time,phase,api,client}));
 if(!pending.length)return;
 transmitting=true;
 try{socket.send(JSON.stringify({op:'diagnostics',rows:pending}))}catch{transmitting=false}
 setTimeout(()=>{transmitting=false},10000)
}
function fault(code,phase=active?'call':'lobby',time=Date.now()){
 if(!Object.prototype.hasOwnProperty.call(faults,code)||historyRows.some(x=>x.code===code&&Math.abs(time-x.time)<60000))return;
 if(code!=='socket'&&time>Date.now()-2000)reportMeetEvent(code);
 const client=window.Zad?'android-0.35':'web-35';
 const api=Number(window.Zad?.deviceApi?.()||0);
 historyRows.unshift({code,phase,time,api,client,sent:false});
 historyRows=historyRows.filter(x=>x.time>Date.now()-604800000).slice(0,30);
 persistErrors();displayErrors(feed,historyRows);flushErrors()
}
window.addEventListener('error',()=>fault('script'));
window.addEventListener('unhandledrejection',()=>fault('script'));
window.addEventListener('offline',()=>fault('offline'));
opt.onchange=()=>{try{localStorage.setItem(shareKey,opt.checked?'yes':'no')}catch{}flushErrors()};
$('wipeLocal').onclick=()=>{historyRows=[];persistErrors();displayErrors(feed,[])};
$('adminDiagnostics').onclick=async()=>{
 const target=$('adminFeed');target.textContent='جارٍ تحميل السجل…';
 try{displayErrors(target,await admin('diagnostics'))}catch{target.textContent='تعذّر تحميل السجل. راجع الاتصال وصلاحية الإدارة.'}
};
$('checkDevice').onclick=async()=>{
 const lines=[navigator.onLine?'الجهاز متصل بشبكة':'الجهاز غير متصل',socket?.readyState===1&&authenticated?(performance.now()-lastReply<25000?'الخادم متصل':'جارٍ التحقق من الاتصال'):'الخادم غير متصل',typeof RTCPeerConnection==='function'?'المكالمات مدعومة':'المكالمات غير مدعومة'];
 try{
  const devices=await navigator.mediaDevices.enumerateDevices();
  for(const [kind,name] of [['audioinput','الميكروفون'],['videoinput','الكاميرا']])lines.push(name+(devices.some(d=>d.kind===kind)?' متاح للفحص':' غير ظاهر، راجع الأذونات'))
 }catch{lines.push('تعذّر فحص الأجهزة')}
 $('deviceResult').textContent=lines.join(' • ')
};
displayErrors(feed,historyRows);

try{
 const previous=JSON.parse(window.Zad?.previousFault?.()||'null');
 if(previous){fault(previous.code,previous.code==='native'?'lobby':'start',previous.time);window.Zad.clearFault()}
}catch{}
let reportVersion=0,reportUI=null,reportLoading=null;
 const av=media($,send,note,fault,sample=>{
  if(reportVersion===1&&active&&authenticated&&self&&!$('call').hidden&&role!=='admin')send('reportQuality',{sample})
 });
 async function openReports(id=''){
  tab('reports');
  if(reportUI){reportUI.open(id);return}
  const host=$('reportsPane');host.textContent='جارٍ تحميل التقارير…';
  try{
   if(!reportLoading)reportLoading=import('./report-ui.js?v=56');
   const mod=await reportLoading;
   if(!reportUI)reportUI=mod.createReportUI(host,()=>({rows,role,uid,now:now(),authenticated,scheduleLoaded}),async(student,account)=>{
    if(role!=='admin'||uid!==account||!authenticated)throw Error('permission');
    const mod=await import('./platform.js?v=board58');
    return mod.reportFinance(student,account)
   },note);
   if(!host.hidden)reportUI.open(id)
  }catch{reportLoading=null;host.textContent='تعذّر تحميل التقارير. أعد فتح القسم.'}
 }
function exit(why){
 reportVersion=0;
 show('ringStatus',false);clearTimeout(receiptTimeout);
 
 currentQuiz=null;$('quizForm').reset();show('quizForm',false);
 resumeRoom=null;joining=false;
 const id=active;active='';closeTime=0;self=null;recording=false;av.close();view('lobby');note(why);
 $('messages').replaceChildren();$('people').replaceChildren();$('text').value='';$('enter').disabled=false;
 if(role==='student'&&rows.find(r=>r.id===id)?.attended&&why.includes('انته')){past=true}
 render()
}
const androidMember=()=>/Android/i.test(navigator.userAgent)&&['student','teacher'].includes(role);
let launchTimer,installDialog;
function offerInstall(id){
 clearTimeout(launchTimer);
 if(!androidMember()||active||document.hidden||installDialog?.open)return;
 const r=rows.find(x=>x.id===id);
 if(!r)return;
 const d=installDialog=el('dialog');
 d.style.cssText='width:min(92vw,410px);padding:22px;border:1px solid var(--line);border-radius:20px;background:var(--card);color:var(--ink);box-shadow:0 20px 90px #0004';
 const actions=el('div','','tools');
 const link=el('a','تحميل أو تحديث زاد ميت','link');
 link.href=new URL('./android.html',import.meta.url).href;
 link.style.cssText='background:var(--accent);color:white;border-radius:12px;padding:10px 16px;text-decoration:none';
 const retry=button('فتح التطبيق',()=>{d.close();launchLesson(r)});
 const browser=button('الدخول من المتصفح',()=>{
  d.close();
  const current=rows.find(x=>x.id===id);
  if(!current||current.ended||now()<current.start-300000||now()>=current.end)return note('الحصة غير متاحة الآن.');
  join(current)
 });
 actions.append(link,retry,browser,button('إغلاق',()=>d.close()));
 d.append(el('h2','زاد ميت للأندرويد'),el('strong',r.title),el('p','لو التطبيق ما فتحش، نزّل أحدث نسخة وثبّتها، وبعدها ارجع هنا واضغط «فتح التطبيق». لو بتستخدم متصفح داخل تطبيق تاني، افتح الصفحة في Chrome.'),actions);
 d.onclose=()=>d.remove();document.body.append(d);d.showModal()
}
function handleFallback(){
 const match=location.hash.match(/^#install-meet=([0-9a-f-]{36})$/);
 if(!match||!role)return;
 history.replaceState(history.state,'',location.pathname+location.search);
 offerInstall(match[1])
}
window.addEventListener('hashchange',handleFallback);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(launchTimer)});
function launchLesson(r){
 if(!androidMember()||!/^\w{8}-[a-f0-9-]{27}$/.test(r.id))return join(r);
 const fallback=new URL(location.href);fallback.hash='install-meet='+r.id;
 clearTimeout(launchTimer);
 launchTimer=setTimeout(()=>offerInstall(r.id),1800);
 const intent='intent://join/'+r.id+'#Intent;scheme=zadmeet;S.browser_fallback_url='+encodeURIComponent(fallback.href)+';end';
 try{location.assign(intent)}catch{offerInstall(r.id)}
}
let inviteTimer,receiptTimeout,hiddenRing='';
const dismissedInvites=new Set();
// A foreground chime requires a user gesture. Background sound belongs to iOS.
const appleDevice=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let chimeContext,chimeTimer,chimeRoom='',chimeGain;
const chimed=new Set();
function stopChime(){
 clearInterval(chimeTimer);chimeTimer=null;chimeRoom='';
 if(chimeGain){chimeGain.disconnect();chimeGain=null}
}
function unlockChime(){
 if(!appleDevice||!window.AudioContext)return;
 try{
  chimeContext??=new AudioContext();
  if(chimeContext.state!=='running')chimeContext.resume().catch(()=>{})
 }catch{}
}
function chime(id,until,test=false){
 if(!appleDevice||document.hidden||active||!chimeContext||chimeContext.state!=='running'||(!test&&(chimed.has(id)||!window.zadMeetAlertEnabled?.(uid))))return;
 stopChime();chimeRoom=id;if(!test)chimed.add(id);
 const ac=chimeContext;chimeGain=ac.createGain();chimeGain.gain.value=.12;chimeGain.connect(ac.destination);
 const pulse=()=>{
  if(active||document.hidden||now()>=until||(!test&&(!authenticated||!window.zadMeetAlertEnabled?.(uid))))return stopChime();
  for(const [delta,hz] of [[0,660],[.25,880]]){
   const at=ac.currentTime+delta,o=ac.createOscillator(),g=ac.createGain();
   o.frequency.value=hz;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(.8,at+.02);g.gain.linearRampToValueAtTime(0,at+.22);
   o.connect(g);g.connect(chimeGain);o.start(at);o.stop(at+.24)
  }
 };
 chimeTimer=setInterval(pulse,1600);pulse()
}
if(appleDevice){
 document.addEventListener('click',unlockChime,{capture:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopChime()});
 window.addEventListener('pagehide',stopChime);
 const box=$('meetPushSettings'),test=button('اختبار رنين الحصة داخل التطبيق',async()=>{
  unlockChime();try{await chimeContext?.resume()}catch{}
  if(chimeContext?.state==='running')chime('test',now()+1400,true);
  else note('تعذّر تشغيل الصوت. راجع مستوى الصوت وحاول تاني.')
 });
 box.append(test)
}
function webInviteUntil(r){
 if(r.inviteUntil)return r.inviteUntil;
 if(appleDevice&&['teacher','student'].includes(role)&&!r.attended&&r.start<=now())return Math.min(r.end,r.start+45000);
 return 0
}
function syncInvitation(){
 const box=$('liveInvite');
 clearTimeout(inviteTimer);
 const room=!active&&rows.find(x=>webInviteUntil(x)>now()&&!x.ended&&!dismissedInvites.has(x.id));
 if(!room){if(chimeRoom!=='test')stopChime();box.hidden=true;return}
 chime(room.id,webInviteUntil(room));
 const open=button('فتح الحصة',()=>{
  if(!authenticated||webInviteUntil(room)<=now()||active)return syncInvitation();
  dismissedInvites.add(room.id);box.hidden=true;join(room)
 },'primary');
 box.replaceChildren(el('strong','بدأت حصتك الآن'),el('p',room.title+' • '+room.teacher),open,document.createTextNode(' '),button('تجاهل',()=>{dismissedInvites.add(room.id);syncInvitation()}));
 box.hidden=false;
 inviteTimer=setTimeout(syncInvitation,Math.max(1,webInviteUntil(room)-now()))
}
function join(r){
 discardBackup();
 stopChime();
 $('liveInvite').hidden=true;clearTimeout(inviteTimer);
 dismissedInvites.add(r.id);
 show('ringStatus',false);
 retryCount=0;
 note('');active=r.id;$('topic').textContent=$('previewName').textContent=r.title+' • '+r.teacher;
 $('enter').disabled=false;
 clearTimeout(receiptTimeout);
 if(role==='admin'&&r.instant){
  hiddenRing='';
  const status=$('ringStatus');status.hidden=false;
  status.textContent='تنبيهات الحصة • جارٍ مراجعة اتصال الهواتف…';
  if(now()-r.start>=120000)status.textContent='انتهت مهلة عرض تنبيهات بدء الحصة.';
  else{
   receiptTimeout=setTimeout(()=>{if(active===r.id)status.textContent='لم تصل حالة الرنين من السيرفر. راجع اتصال الإدارة.'},7000);
   send('ringStatus',{id:r.id})
  }
 }
 view('preview');show('recordHelp',role!=='student');show('multiHelp',role==='teacher');av.prepare()
}
$('enter').onclick=()=>{av.resume();$('enter').disabled=true;joining=true;send('join',joinOptions())};
$('cancel').onclick=()=>exit('');
$('withdraw').onclick=$('leave').onclick=()=>{if(resumeRoom||socket?.readyState!==1)return exit('غادرت الحصة');send('leave')};
$('end').onclick=()=>{if(confirm('إنهاء الحصة لكل المشاركين وتنزيل أي تسجيل جارٍ؟'))send('end')};
$('hand').onclick=()=>send('hand',{on:!self.hand});
$('record').onclick=()=>{av.resume();send('record',{on:!recording})};
$('chat').onsubmit=e=>{e.preventDefault();send('chat',{text:$('text').value});$('text').value=''};
$('theme').onclick=()=>{document.body.classList.toggle('night');localStorage.zadMeetTheme=document.body.className};
document.body.classList.toggle('night',localStorage.zadMeetTheme==='night');
$('home').onclick=e=>{if(active){e.preventDefault();note('غادر الحصة قبل الرجوع للوحة')}};
$('next').onclick=()=>{past=false;render()};$('past').onclick=()=>{past=true;render()};
let fileTransfer=null;
 function failWork(message){
  const t=fileTransfer;if(!t)return;fileTransfer=null;clearTimeout(t.timer);t.reject(Error(message||'تعذّر نقل الملف'))
 }
 function waitFile(mode,key){
  if(fileTransfer)throw Error('انتظر اكتمال نقل الملف الحالي');
  let t;const promise=new Promise((resolve,reject)=>{t={mode,key,resolve,reject,parts:[],timer:setTimeout(()=>failWork('انتهت مهلة نقل الملف'),25000)}});
  fileTransfer=t;return {t,promise}
 }
 async function uploadWork(id,file){
  const kind={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[file.type];
  if(!kind||!file.size||file.size>3145728)throw Error('اختر PDF أو JPG أو PNG حتى ٣ ميجابايت');
  const key=crypto.randomUUID(),count=Math.ceil(file.size/36864);
  for(let part=0;part<count;part++){
   const bytes=new Uint8Array(await file.slice(part*36864,(part+1)*36864).arrayBuffer());
   const {t,promise}=waitFile('upload',key);t.part=part;
   if(!send('workUpload',{id,key,kind,count,part,data:btoa(String.fromCharCode(...bytes))}))failWork();
   await promise
  }
  return key
 }
 function receiveWork(m){
  const t=fileTransfer;if(!t||t.key!==m.key)return;
  if(m.type==='workError')return failWork(m.message);
  if(m.type==='workAck'&&t.mode==='upload'&&m.part===t.part){clearTimeout(t.timer);fileTransfer=null;t.resolve();return}
  if(m.type!=='workData'||t.mode!=='read'||t.parts.length!==m.part)return;
  t.parts.push(Uint8Array.from(atob(m.data),c=>c.charCodeAt(0)));
  if(t.parts.length===m.count){clearTimeout(t.timer);fileTransfer=null;t.resolve(new Blob(t.parts,{type:{pdf:'application/pdf',jpg:'image/jpeg',png:'image/png'}[m.kind]}))}
 }
 function workDownload(id,file){
  return button('تنزيل '+file.kind.toUpperCase()+' • '+Math.ceil(file.size/1024)+' KB',async()=>{
   try{
    const {promise}=waitFile('read',file.key);
    if(!send('workRead',{id,key:file.key}))failWork();
    const blob=await promise;
    if(window.Zad)return saveAttachment(blob,file.kind);
    const a=el('a'),url=URL.createObjectURL(blob);a.href=url;a.download='Zad-Homework.'+file.kind;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
   }catch(e){note(e.message)}
  })
 }
async function saveAttachment(blob,kind){
 if(!Zad.save('start',kind))return note('تعذر بدء الحفظ');
 try{
  for(let n=0;n<blob.size;n+=32768){
   const bytes=new Uint8Array(await blob.slice(n,n+32768).arrayBuffer());
   if(!Zad.save('write',btoa(String.fromCharCode(...bytes))))throw Error()
  }
  if(!Zad.save('done',''))throw Error()
 }catch{Zad.save('cancel','');note('تعذر حفظ الملف')}
}
function message(m){const node=el('div');node.append(el('b',m.name+' • '),document.createTextNode(m.body));$('messages').append(node);$('messages').scrollTop=$('messages').scrollHeight}
let currentQuiz=null;
const answers=[];
for(let i=0;i<4;i++){
 const line=el('label'),radio=el('input'),input=el('input');
 radio.type='radio';radio.name='right';radio.checked=i===0;radio.style.width='auto';radio.setAttribute('aria-label','الإجابة الصحيحة '+(i+1));
 input.placeholder='اختيار '+(i+1)+(i>1?' (اختياري)':'');input.maxLength=100;input.required=i<2;input.style.width='80%';
 line.append(radio,input);$('quizChoices').append(line);answers.push({radio,input})
}
$('composeQuiz').onclick=()=>{$('quizForm').hidden=!$('quizForm').hidden};
$('quizForm').onsubmit=e=>{
 e.preventDefault();
 const rows=answers.filter(x=>x.input.value.trim()),choices=rows.map(x=>x.input.value.trim()),correct=rows.findIndex(x=>x.radio.checked);
 if(!$('quizText').value.trim()||choices.length<2||correct<0||new Set(choices).size!==choices.length)return note('اكتب السؤال واختيارين مختلفين على الأقل وحدد الإجابة الصحيحة بالدائرة.');
 send('quizStart',{text:$('quizText').value.trim(),choices,correct,seconds:Number($('quizTime').value)})
};
function quizTick(){
 const q=currentQuiz;
 $('quizClock').textContent=q&&!q.closed?'المتبقي '+Math.max(0,Math.ceil((q.until-now())/1000))+' ث':''
}
function drawQuiz(m){
 const q=m.quiz,host=role!=='student',body=$('quizBody');
 const hands=m.members.filter(x=>x.hand).sort((a,b)=>a.handAt-b.handAt);
 $('handsLive').textContent=hands.length?'✋ بالترتيب • '+hands.map(x=>x.name).join('، '):'';
 $('hand').setAttribute('aria-pressed',String(!!self.hand));
 show('liveQuiz',host||!!q);show('composeQuiz',host&&(!q||q.closed));
 if(!host||q&&!q.closed)show('quizForm',false);
 if(q&&currentQuiz?.id!==q.id){$('quizForm').reset();if(!host&&!q.closed)setCallPane('tools')}
 currentQuiz=q;body.replaceChildren();quizTick();if(!q)return;
 body.append(el('h3',q.text));
 q.choices.forEach((choice,i)=>{
  const b=button((q.closed&&q.correct===i?'✓ ':'')+choice+(q.mine===i?' • اختيارك':''),()=>{
   if(now()>=q.until)return;
   for(const x of body.querySelectorAll('button'))x.disabled=true;
   send('quizAnswer',{question:q.id,choice:i})
  });
  b.style.cssText='display:block;width:100%;margin:5px 0;white-space:normal;overflow-wrap:anywhere;text-align:start';
  b.disabled=host||q.closed||q.mine!=null;
  if(q.closed&&q.correct===i)b.style.background='#b3f2d2',b.style.color='#12312b',b.style.opacity='1';
  body.append(b)
 });
 if(host){
  body.append(el('p','عدد الإجابات • '+q.count));
  for(const a of q.answers)body.append(el('div',a.name+' — '+q.choices[a.choice]+(a.choice===q.correct?' ✓':' ✗')));
  if(!q.closed)body.append(button('إنهاء السؤال وإظهار النتيجة',()=>send('quizEnd',{question:q.id})))
 }else body.append(el('p',q.closed?(q.mine==null?'انتهى الوقت بدون إجابة':q.mine===q.correct?'إجابتك صحيحة ✓':'إجابة غير صحيحة'):(q.mine==null?'اختار إجابة واحدة':'تم تسجيل إجابتك')))
}

function room(m){
 retryCount=0;joining=false;
 if(m.id!==active)return;
 reportVersion=m.reportVersion||0;view('call');self=m.members.find(x=>x.uid===(m.selfId||uid));if(!self)return;closeTime=m.end;timingInfo={phase:m.phase,hardEnd:m.hardEnd,autoContinue:m.autoContinue};$('chat').hidden=role==='student'&&!self.permissions?.chat;
 const mine=m.rec&&(m.recorder?m.recorder===self.uid:role==='teacher');
 if(!mine)av.record(false);
 av.sync(m.members,self,m.relay);recording=mine;
 if(mine)av.record(true);
 const who=m.members.find(x=>x.uid===m.recorder);
 $('rec').textContent='● جارٍ التسجيل على جهاز '+(names[who?.role]||'المعلّم');
 show('rec',m.rec);show('record',role!=='student');show('end',role!=='student');
 const legacy=m.members.some(x=>x.consent===false);
 $('record').disabled=!mine&&(m.rec||legacy);
 $('record').textContent=mine?'إيقاف التسجيل':m.rec?'التسجيل على جهاز آخر':legacy?'مشارك بنسخة قديمة يحتاج لتحديثها أو السماح بالتسجيل':'بدء التسجيل';
 $('hand').textContent=self.hand?'إنزال اليد':'رفع اليد';
 drawQuiz(m);
 const people=$('people');people.replaceChildren();
 for(const x of m.waiting){
  const row=el('div',x.name+' • في الانتظار ');
  row.append(button('قبول',()=>send('admit',{target:x.uid}),'primary'),button('رفض',()=>send('kick',{target:x.uid})));people.append(row)
 }
 for(const x of m.blocked)people.append(button('رفع المنع عن '+x.name,()=>send('restore',{target:x.uid})));
 for(const x of m.members){
  const row=el('div',x.name+' • '+names[x.role]+(x.role==='teacher'&&m.members.filter(y=>(y.accountUid||y.uid)===(x.accountUid||x.uid)).length>1?' • جهاز '+x.device:'')+(x.hand?' ✋':''));
  if(role!=='student'&&x.role==='student'){
   for(const [key,label] of [['chat','العام']]){
    const on=!!x.permissions?.[key];
    row.append(button((on?'منع ':'السماح • ')+label,()=>send('permit',{target:x.uid,key,on:!on})))
   }
   if(x.hand)row.append(button('إنزال اليد',()=>send('lowerHand',{target:x.uid})));
   row.append(el('br'));
   for(const [op,key,on,off] of [['mute','muted','كتم','السماح بالصوت'],['camera','videoOff','إيقاف الكاميرا','السماح بالكاميرا'],['share','share','السماح بالمشاركة','منع المشاركة']])row.append(button(x[key]?off:on,()=>send(op,{target:x.uid,on:!x[key]})));
   row.append(button('إخراج',()=>{if(confirm('منع عودته حتى رفع المنع؟'))send('kick',{target:x.uid})},'danger'))
  }
  people.append(row)
 }
 if(role==='admin'&&m.end!==m.hardEnd)people.append(button('تمديد حتى ١٥ دقيقة',()=>send('extend')));
 $('messages').replaceChildren();m.chat.forEach(message);tick()
}
let taskFocus=0,taskFilter='all',taskLimit=12;
function taskCenter(){
 const box=$('taskCenter'),student=role==='student',stamp=now(),items=[];
 for(const r of [...rows,...groups])for(const [i,[due,missing,pending,graded,score]] of (r.work||[]).entries()){
  const open=missing>0&&due>=stamp,urgent=open&&due-stamp<=86400000;
  items.push({r,num:i+1,due,missing,pending,graded,score,open,urgent,late:missing>0&&!open})
 }
 box.replaceChildren();
 const count=k=>items.filter(x=>x[k]).length;
 const total=k=>items.reduce((v,x)=>v+x[k],0);
 const heading=el('h2','مركز الواجبات'),filters=el('div','','tools'),feed=el('div');
 box.append(heading,el('p',student?'مطلوب منك '+total('missing')+' بما فيها الفائتة • بانتظار التصحيح '+total('pending')+' • تم التصحيح '+total('graded'):'تسليمات تحتاج تصحيح '+total('pending')+' • لم تُسلّم '+total('missing')+' • تم تصحيحها '+total('graded')));
 if(count('urgent'))box.append(el('strong','⏰ آخر ٢٤ ساعة لتسليم '+count('urgent')+' من الواجبات المتبقية'));
 const picker=el('select');picker.setAttribute('aria-label','اختيار الفصل أو الحصة');
 picker.append(new Option('اختر الفصل أو الحصة',''));
 for(const r of [...groups,...rows].filter(r=>role==='student'?r.taskCount:!r.archived||r.taskCount))picker.append(new Option(r.title+' • '+(r.isGroup?'فصل دائم':when(r.start)),r.id));
 const launch=button(role==='student'?'عرض الواجبات':'فتح الواجبات أو نشر تكليف',()=>{if(picker.value)loadTasks(picker.value);else note('اختر الفصل أو الحصة')},'primary');
 box.append(picker,launch,filters,feed);
 for(const [key,label] of [['all','الكل'],['open','لم يُسلّم'],['urgent','خلال ٢٤ ساعة'],['pending','بانتظار التصحيح'],['graded','تم التصحيح'],['late','فات الموعد']]){
  const b=button(label,()=>{taskFilter=key;taskLimit=12;taskCenter()},taskFilter===key?'primary':'');
  b.setAttribute('aria-pressed',String(key===taskFilter));filters.append(b)
 }
 const rank=x=>student?(x.open?0:x.pending?1:x.late?2:3):(x.pending?0:x.open?1:x.late?2:3);
 const list=items.filter(x=>taskFilter==='all'||x[taskFilter]).sort((a,b)=>rank(a)-rank(b)||a.due-b.due);
 if(!list.length)feed.append(el('p','لا توجد واجبات في هذا القسم.'));
 for(const x of list.slice(0,taskLimit)){
  const line=el('article');line.style.cssText='border-top:1px solid #81939755;padding:12px 0;overflow-wrap:anywhere';
  const state=student?(x.graded?'درجتك '+x.score+'/100':x.pending?'بانتظار التصحيح':x.late?'فات موعد التسليم':'مطلوب منك'):'بانتظار التصحيح '+x.pending+' • تم التصحيح '+x.graded+' • لم يسلّم '+x.missing;
  line.append(el('strong',x.r.title+' • واجب '+x.num+' • '+x.r.teacher),el('div',state),
   el('p',(x.urgent?'⏰ باقي '+Math.ceil((x.due-stamp)/60000)+' دقيقة • ':'')+'آخر تسليم '+when(x.due)),
   button(student?'فتح الواجب':'مراجعة التسليمات',()=>loadTasks(x.r.id,x.num)));
  feed.append(line)
 }
 if(list.length>taskLimit)feed.append(button('عرض المزيد',()=>{taskLimit+=12;taskCenter()}))
}
setInterval(()=>{if(!document.hidden&&!$('lobby').hidden&&rows.length)taskCenter()},60000);
let groups=[],selectedGroup='',groupKey='';
$('makeGroup').onclick=()=>{
 const people=['teacher','first','second'].map(k=>$(k).value).filter(Boolean).map(uid=>({uid}));
 if(!$('title').value.trim()||!$('teacher').value||!$('first').value)return note('اكتب اسم الفصل واختر المعلم والطلاب');
 send('makeGroup',{title:$('title').value,people})
};
function configurePrice(title,price){
 price.min='0';price.max='100000';price.step='0.01';price.required=true;
 let edited=false;
 const suggest=()=>{if(!edited)price.value=suggestedPrice(title.value)??''};
 price.oninput=()=>{edited=price.value!==''};title.addEventListener('input',suggest);suggest();
 return ()=>{edited=false;suggest()}
}
const updatePrice=configurePrice($('title'),$('lessonPrice'));
function showPortrait(photo,name){
 const img=$('myPhoto');img.hidden=!photo;
 if(photo)img.src=photo;else img.removeAttribute('src');
 $('myInitial').textContent=Array.from((name||'').trim())[0]?.toUpperCase()||'؟';
 $('removePhoto').hidden=!photo;$('profileBox').hidden=false;
 $('photoLabel').textContent=photo?'تغيير الصورة':'إضافة صورة'
}
$('removePhoto').onclick=()=>send('portrait',{photo:''});
$('photoFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 if(!/^image\/(png|jpe?g|webp)$/i.test(file.type)||file.size>10485760)return note('اختر صورة JPG أو PNG أو WebP حتى ١٠ ميجابايت.');
 const url=URL.createObjectURL(file),user=uid;
 try{
  const img=new Image();await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url});
  const side=Math.min(img.naturalWidth,img.naturalHeight),canvas=document.createElement('canvas');
  canvas.width=canvas.height=144;
  canvas.getContext('2d').drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,144,144);
  let photo=canvas.toDataURL('image/jpeg',.78);
  if(photo.length>24000)photo=canvas.toDataURL('image/jpeg',.5);
  if(user===uid&&photo.length<=24000)send('portrait',{photo});else note('تعذّر حفظ الصورة. جرّب صورة أخرى.')
 }catch{note('تعذّر فتح الصورة. جرّب صورة أخرى.')}finally{URL.revokeObjectURL(url)}
};

function scheduleGroup(g){
 const panel=$('groupSchedule');panel.replaceChildren();panel.hidden=false;
 panel.append(el('h3','جدولة • '+g.title),el('small','بتوقيت القاهرة • نفس اليوم والوقت كل أسبوع'));
 function field(label,type,value){
  const l=el('label',label),input=el('input');input.type=type;input.required=true;input.value=value;l.append(input);panel.append(l);return input
 }
 const title=field('عنوان الحصة','text',g.title),date=field('أول يوم','date',local(now()+86400000).slice(0,10)),minutes=field('المدة بالدقائق','number','60'),repeat=field('عدد الأسابيع من ١ إلى ١٢','number','4');
 const price=field('سعر الحصة لكل طالب بالجنيه • ٠ للمجانية','number','');configurePrice(title,price);
 const timeBox=el('div'),holder=el('div','وقت البداية بتوقيت القاهرة');holder.append(timeBox);panel.append(holder);
 const time=timePicker(timeBox,'18:00'),auto=el('input'),policy=el('label','استمرار تلقائي بوجود المعلّم وطالب حتى ٤ ساعات');auto.type='checkbox';auto.checked=true;auto.style.width='auto';policy.prepend(auto);panel.append(policy);
 minutes.min=1;minutes.max=240;repeat.min=1;repeat.max=12;title.maxLength=80;
 const preview=el('p');
 function planned(){return weeks(date.value+'T'+time.read(),Number(repeat.value))}
 panel.oninput=()=>{try{const list=planned();preview.textContent='آخر موعد • '+when(list.at(-1))}catch{preview.textContent='راجع التاريخ وعدد الأسابيع'}};
 const submit=el('button','حفظ المواعيد','primary');submit.type='submit';
 panel.append(preview,submit,button('إلغاء',()=>panel.hidden=true));panel.oninput();
 panel.onsubmit=e=>{
  e.preventDefault();try{
   const starts=planned();if(!starts.length)throw Error('راجع المواعيد');
   if(send('schedule',{groupId:g.id,autoContinue:auto.checked,title:title.value,price:+price.value,minutes:+minutes.value,starts})){submit.disabled=true;setTimeout(()=>submit.disabled=false,2000)}
  }catch(err){note(err.message)}
 };panel.scrollIntoView({block:'center'})
}
const expandedProgress=new Set();
function progressPanel(g){
 const panel=el('details'),label=el('summary','متابعة الفصل');
 label.style.cursor='pointer';panel.append(label);
 panel.open=expandedProgress.has(g.id);
 panel.ontoggle=()=>{if(panel.isConnected)panel.open?expandedProgress.add(g.id):expandedProgress.delete(g.id)};
 panel.append(el('small','الحضور في الحصص المنتهية المحفوظة خلال آخر ٣٠ يومًا • الواجبات تشمل الفصل وحصصه المحفوظة'));
 for(const p of g.progress){
  const row=el('section','','card');
  row.append(el('strong',role==='student'?'متابعتي':p.name));
  row.append(el('p',p.total?'حضر '+p.present+' من '+p.sessions+' حصص • '+Math.round(p.shared/60000)+' دقيقة مع المعلّم • '+Math.round(100*p.shared/p.total)+'٪ من وقت الشرح':'لا توجد حصص مكتملة بوقت شرح مسجّل'));
  row.append(el('div','تم التسليم '+p.sent+' من '+p.tasks+' • متأخر '+p.overdue+' • متبقي قبل الموعد '+(p.tasks-p.sent-p.overdue)));
  row.append(el('p','بانتظار التصحيح '+(p.sent-p.graded)+' • '+(p.graded?'متوسط '+p.graded+' واجب مصحّح '+Math.round(p.points/p.graded)+' من ١٠٠':'لا توجد درجات بعد')));
  panel.append(row)
 }
 return panel
}
function groupPanel(){
 const box=$('classList');
 if(selectedGroup&&!groups.some(x=>x.id===selectedGroup))selectedGroup='';
 const key=JSON.stringify([groups,selectedGroup,role,rows.map(r=>[r.groupId,r.start,r.ended])]);
 if(key===groupKey)return;groupKey=key;box.replaceChildren();
 const details=$('classes');details.hidden=!groups.length&&role==='student';
 $('classHeading').textContent='الفصول الدائمة ('+groups.filter(g=>!g.archived).length+')';
 const pick=id=>{selectedGroup=id;past=false;render();$('cards').scrollIntoView({block:'start'})};
 box.append(button('كل الحصص',()=>pick('')));
 if(!groups.length)box.append(el('p',role==='admin'?'من جدولة حصة اختار المعلم والطلاب واكتب الاسم، ثم اضغط حفظ كفصل دائم.':'تظهر هنا الفصول التي تثبتها الإدارة.'));
 for(const g of groups){
  const card=el('article','','card'),tools=el('div','','tools');
  const sessions=rows.filter(x=>x.groupId===g.id&&!x.ended).sort((a,b)=>a.start-b.start);
  card.append(el('h3',g.title+(g.archived?' • مؤرشف':'')),el('div','المعلّم • '+g.teacher));
  if(g.students)card.append(el('div','الطلاب • '+g.students.join('، ')));
  card.append(el('small',sessions.length?'الموعد الأقرب • '+when(sessions[0].start):'لا توجد حصص قادمة'));
  tools.append(button('حصص الفصل',()=>pick(g.id)));
  if(role==='admin'){
   if(!g.archived)tools.append(button('جدولة أسبوعية',()=>scheduleGroup(g),'primary'));
   tools.append(button(g.archived?'إعادة فتح الفصل':'أرشفة',()=>{
    if(g.archived||confirm('الأرشفة توقف النشر والتسليم والتصحيح في الفصل. المواعيد المحجوزة ستظل قائمة.'))send('archiveGroup',{id:g.id,archive:!g.archived})
   }))
  }
  card.append(tools);if(g.progress)card.append(progressPanel(g));box.append(card)
 }
}
function render(){
 if(!$('reportsPane').hidden)reportUI?.render();
 if(!$('calendarPane').hidden)drawCalendar();
 if(!$('libraryPane').hidden)drawLibrary();
 groupPanel();
 taskCenter();
 $('next').className=past?'':'primary';$('past').className=past?'primary':'';
 const box=$('cards');box.replaceChildren();
 if(!scheduleLoaded){box.append(schedulePending());return}
 if(!authenticated)box.append(scheduleReadOnly());
 const filter=groups.find(g=>g.id===selectedGroup);if(filter)box.append(el('h3',filter.title),button('عرض كل الحصص',()=>{selectedGroup='';render()}));
 const list=rows.filter(r=>(!selectedGroup||r.groupId===selectedGroup)&&!!r.ended===past).sort((a,b)=>(a.start-b.start)*(past?-1:1));
 if(!list.length)box.append(el('p',past?'لا توجد حصص سابقة خلال آخر ٣٠ يوم.':'مفيش حصص مجدولة حاليًا. هتظهر هنا لما الإدارة تحدّد موعدك.','card'));
 for(const r of list){
  const card=el('article','','card'),tools=el('div','','tools');
  card.append(el('small',when(r.start)+' • '+Math.round(((r.plannedEnd||r.end)-r.start)/60000)+' دقيقة'+(!r.ended&&r.phase==='overtime'?' • وقت إضافي':!r.ended&&r.phase==='grace'?' • مهلة سماح':'')),el('h2',r.title),el('div','أ. '+r.teacher));
  if(!past){
   const live=now()>=r.start-300000&&now()<r.end;
   card.append(el('p',live?(r.count?'داخل الغرفة '+r.count+' جهاز':'الغرفة مفتوحة')+(r.started?' • منذ '+Math.floor((now()-r.started)/60000)+' دقيقة':''):'يفتح الدخول '+when(r.start-300000)+' (بتوقيت القاهرة)'));
   const enter=button('دخول الحصة',()=>launchLesson(r),'primary');enter.disabled=!live||!authenticated;tools.append(enter);
   if(role==='admin'){
    if(!r.roll?.length)tools.append(button(r.price==null?'تحديد سعر الحصة':'السعر للطالب • '+r.price+' ج.م',()=>{
     const n=prompt('السعر لكل طالب بالجنيه، أو صفر للمجانية',r.price??'');
     if(n===null)return;
     if(!/^\d+(\.\d{1,2})?$/.test(n.trim())||+n>100000)return note('راجع سعر الحصة');
     send('setPrice',{id:r.id,price:+n})
    }));
    if(live&&r.end!==r.hardEnd)tools.append(button('تمديد حتى ١٥ دقيقة',()=>send('extend',{id:r.id})));
    tools.append(button(live?'إنهاء':'إلغاء الموعد',()=>{if(confirm('تأكيد الإنهاء للجميع؟'))send('end',{id:r.id})},'danger'))
   }
  }else{
   if(role==='student'&&r.attended)tools.append(r.rated?el('small','تم التقييم'):button('تقييم الحصة والمعلّم',()=>{
    const score=Number(prompt('قيّم الحصة والمعلّم من ١ إلى ٥. تقييمك يظهر للإدارة باسمك.'));if(score)send('review',{id:r.id,score,note:prompt('تعليق اختياري')||''})
   },'gold'));
   if(role!=='student'&&r.started)tools.append(button('إضافة رابط التسجيل',()=>{tab('library');libraryForm(r);$('libraryType').value='recording';libraryHint()}));
   if(r.recording||(r.resources||[]).length)tools.append(button('التسجيلات والمواد',()=>{tab('library');$('libraryScope').value=r.id;drawLibrary()}));
  }
  if(role!=='admin'&&r.ended&&r.attendance?.length)tools.append(button(role==='student'?'حضوري':'تقرير الحضور',()=>report(r)));
  if(role==='admin')tools.append(button('سجل الحصة',()=>report(r)));
  if(r.ended)tools.append(button('التقرير الذكي',()=>openReports(r.id)));
  if(role==='admin'&&!r.groupId)tools.append(button('إنشاء فصل دائم',()=>{
   const title=prompt('اسم الفصل بنفس المعلم والطلاب',r.title);if(title?.trim())send('makeGroup',{source:r.id,title})
  }));
  card.append(tools);box.append(card)
 }
}
let homeworkId='';
 let calendarDay='',calendarPick='';
 const calendarFormat=new Intl.DateTimeFormat('ar-EG',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'});
 function calendarLabel(day){return calendarFormat.format(new Date(day+'T12:00:00Z'))}
 function tab(name){
  for(const [pane,control,key] of [['lessonPane','lessonTab','lesson'],['workPane','workTab','work'],['calendarPane','calendarTab','calendar'],['libraryPane','libraryTab','library'],['reportsPane','reportsTab','reports']]){
   show(pane,key===name);$(control).className=key===name?'primary':'';$(control).setAttribute('aria-pressed',String(key===name))
  }
  if(name!=='work'){homeworkId='';show('workDetail',false)}
  if(name!=='library')libraryClose();
  if(name==='work')taskCenter();if(name==='calendar')drawCalendar();if(name==='library')drawLibrary()
 }
 function workTab(open){tab(open?'work':'lesson')}
 $('workTab').onclick=()=>tab('work');$('lessonTab').onclick=()=>tab('lesson');$('calendarTab').onclick=()=>tab('calendar');
 $('libraryTab').onclick=()=>tab('library');$('reportsTab').onclick=()=>openReports();
let libraryEdit='',libraryEditScope='';
const libraryScopes=()=>[...groups,...rows].sort((a,b)=>(b.isGroup?1:0)-(a.isGroup?1:0)||(b.start||0)-(a.start||0));
const libraryLabel=r=>(r.isGroup?'فصل • ':when(r.start)+' • ')+r.title;
const libraryCanEdit=r=>role!=='student'&&!r.archived;
function libraryOptions(node,scopes,all=false){
 const value=node.value;node.replaceChildren();
 if(all){const o=el('option','الكل');o.value='';node.append(o)}
 for(const r of scopes){const o=el('option',libraryLabel(r));o.value=r.id;node.append(o)}
 if([...node.options].some(o=>o.value===value))node.value=value
}
function libraryHint(){
 const r=libraryScopes().find(x=>x.id===$('libraryTarget').value);
 const rec=$('libraryType').querySelector('option[value="recording"]');
 rec.disabled=!r||r.isGroup||!r.ended||!r.started;
 if(rec.disabled&&$('libraryType').value==='recording')$('libraryType').value='material';
 $('libraryHint').textContent=$('libraryType').value==='recording'?'استخدم Google Drive أو MEGA، وشارك التسجيل مع المشاركين المصرح لهم فقط وبعد موافقتهم.':'أضف رابط ملف أو فيديو أو صفحة تعليمية (HTTPS). اضبط صلاحيات الوصول على مصدر الرابط.';
}
function libraryForm(r,item){
 if(!authenticated||role==='student')return note('تأكد من الاتصال بحسابك.');
 const targets=libraryScopes().filter(libraryCanEdit);if(!targets.length)return;
 libraryEdit=item?.id||'';libraryEditScope=item?r.id:'';
 libraryOptions($('libraryTarget'),targets);$('libraryTarget').value=r?.id||targets[0].id;
 $('libraryTarget').disabled=!!item;$('libraryType').value=item?.kind||'material';
 $('libraryTitle').value=item?.title||'';$('libraryURL').value=item?.url||'';
 $('libraryFormTitle').textContent=item?'تعديل الرابط':'إضافة رابط';
 libraryHint();show('libraryForm',true);$('libraryTitle').focus()
}
function libraryClose(){libraryEdit='';libraryEditScope='';show('libraryForm',false)}
$('libraryAdd').onclick=()=>libraryForm(libraryScopes().find(x=>x.id===$('libraryScope').value&&libraryCanEdit(x)));
$('libraryCancel').onclick=libraryClose;
$('libraryTarget').onchange=$('libraryType').onchange=libraryHint;
$('libraryForm').onsubmit=e=>{
 e.preventDefault();if(!authenticated)return note('الاتصال غير متاح حاليًا.');
 const id=$('libraryTarget').value;if(libraryEditScope&&id!==libraryEditScope)return;
 const kind=$('libraryType').value,title=$('libraryTitle').value.trim(),url=$('libraryURL').value.trim();
 if(!title)return note('اكتب عنوان الرابط.');
 try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||u.port||kind==='recording'&&!['drive.google.com','mega.nz'].includes(u.hostname))throw Error()}catch{return note('راجع الرابط. يجب أن يبدأ بـ HTTPS، والتسجيلات من Google Drive أو MEGA.')}
 if(kind==='recording'&&!confirm('هل تأكدت من موافقة المشاركين ومن صلاحيات مشاهدة التسجيل؟'))return;
 if(send('library',{id,action:libraryEdit?'edit':'add',item:libraryEdit,kind,title,url}))libraryClose()
};
for(const id of ['librarySearch','libraryKind','libraryScope'])$(id).addEventListener(id==='librarySearch'?'input':'change',drawLibrary);
function drawLibrary(){
 const scopes=libraryScopes();libraryOptions($('libraryScope'),scopes,true);
 show('libraryAdd',role!=='student'&&scopes.some(libraryCanEdit));
 if(!$('libraryForm').hidden&&!scopes.some(x=>x.id===$('libraryTarget').value&&libraryCanEdit(x)))libraryClose();
 const search=$('librarySearch').value.trim().toLocaleLowerCase('ar'),kind=$('libraryKind').value,scope=$('libraryScope').value,box=$('libraryCards');box.replaceChildren();
 let count=0;
 for(const r of scopes){
  if(scope&&scope!==r.id)continue;
  const items=r.resources||(r.recording?[{id:'legacy',kind:'recording',title:'تسجيل الحصة',url:r.recording,at:r.ended}]:[]);
  for(const item of [...items].sort((a,b)=>b.at-a.at)){
   if(kind&&kind!==item.kind||search&&!(r.title+' '+item.title+' '+r.teacher).toLocaleLowerCase('ar').includes(search))continue;
   let u;try{u=new URL(item.url);if(u.protocol!=='https:'||u.username||u.password)continue}catch{continue}
   count++;const card=el('article','','card libraryEntry'),tools=el('div','','tools'),a=el('a',item.kind==='recording'?'مشاهدة التسجيل':'فتح المادة','link');
   a.href=u.href;if(!window.Zad)a.target='_blank';a.rel='noopener noreferrer';tools.append(a);
   card.append(el('small',item.kind==='recording'?'تسجيل':'مادة تعليمية'),el('h3',item.title),el('p',libraryLabel(r)),el('small','أ. '+r.teacher+' • '+u.hostname));
   if(libraryCanEdit(r)){tools.append(button('تعديل',()=>libraryForm(r,item)),button('حذف الرابط',()=>{if(authenticated&&confirm('حذف الرابط من المكتبة؟ لن يُحذف الملف الأصلي.'))send('library',{id:r.id,action:'remove',item:item.id})},'danger'))}
   card.append(tools);box.append(card)
  }
 }
 if(!count){const empty=el('div','','card libraryEmpty');empty.append(el('strong',search||scope||kind?'لا توجد روابط مطابقة':'المكتبة فارغة حاليًا'));empty.append(el('p',search||scope||kind?'جرّب تغيير البحث أو الفلتر.':role==='student'?'ستظهر هنا التسجيلات ومواد المراجعة عندما ينشرها المعلم.':'اضغط إضافة رابط لنشر تسجيل حصة أو ملف مراجعة للطلاب المحددين.'));box.append(empty)}
}
 function currentCalendar(){
  if(!calendarDay)calendarDay=cairoDay(now());
  return weekSchedule(rows,calendarDay)
 }
 function chooseCalendar(day){
  try{weekSchedule([],day);calendarDay=day;calendarPick='';drawCalendar()}catch{note('راجع تاريخ التقويم')}
 }
 $('calendarToday').onclick=()=>chooseCalendar(cairoDay(now()));
 $('calendarDate').onchange=()=>chooseCalendar($('calendarDate').value);
 $('calendarPrev').onclick=()=>chooseCalendar(shiftDay(currentCalendar().days[0],-7));
 $('calendarNext').onclick=()=>chooseCalendar(shiftDay(currentCalendar().days[0],7));
 async function exportCalendar(lessons){
  const current=lessons.filter(x=>!x.calendarHidden&&lessonStatus(x,now())!=='ended');
  if(!current.length)return note('لا توجد مواعيد قادمة للحفظ.');
  const blob=new Blob([calendarFile(current,now())],{type:'text/calendar;charset=utf-8'});
  if(window.Zad)return saveAttachment(blob,'ics');
  const a=el('a'),url=URL.createObjectURL(blob);a.href=url;a.download='Zad-Meet-'+cairoDay(now())+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 $('calendarExport').onclick=()=>exportCalendar(currentCalendar().rows.filter(r=>!r.calendarHidden));
 $('calendarFilter').onchange=drawCalendar;
 $('calendarAll').onclick=()=>{calendarPick='';drawCalendar()};
 function addCalendar(r){
  if(lessonStatus(r,now())==='ended')return note('انتهى موعد الحصة.');
  if(window.Zad?.calendar){
   try{Zad.calendar('زاد ميت • '+r.title,r.start,r.end);return}catch{}
  }
  exportCalendar([r])
 }
 function drawCalendar(){
  const {days,rows:weekRows,byDay}=currentCalendar(),stamp=now(),today=cairoDay(stamp);
  if(calendarPick&&!days.includes(calendarPick))calendarPick='';
  $('calendarDate').value=calendarDay;
  $('calendarRange').textContent=calendarLabel(days[0])+' — '+calendarLabel(days[6]);
  const filter=$('calendarFilter'),hiddenOption=filter.querySelector('option[value="hidden"]');
  hiddenOption.hidden=role!=='admin';if(role!=='admin'&&filter.value==='hidden')filter.value='all';
  if(!scheduleLoaded){
   $('calendarSummary').textContent='لم يتم تحميل جدول الحصص بعد';
   $('calendarExport').disabled=true;$('calendarStrip').replaceChildren();
   $('calendarDays').replaceChildren(schedulePending());return
  }
  const mode=filter.value,visible=r=>mode==='hidden'?role==='admin'&&r.calendarHidden:!r.calendarHidden&&(mode==='all'||(mode==='ended')===(lessonStatus(r,stamp)==='ended'));
  const upcoming=weekRows.filter(r=>!r.calendarHidden&&lessonStatus(r,stamp)!=='ended').length;
  const completed=weekRows.filter(r=>!r.calendarHidden&&lessonStatus(r,stamp)==='ended').length;
  const hidden=weekRows.filter(r=>r.calendarHidden).length;
  $('calendarSummary').textContent=upcoming+' قادمة وجارية • '+completed+' منتهية'+(role==='admin'&&hidden?' • '+hidden+' محذوفة':'');
  $('calendarExport').disabled=!upcoming;
  const chips=$('calendarStrip');chips.replaceChildren();
  $('calendarAll').className=calendarPick?'':'primary';$('calendarAll').setAttribute('aria-pressed',String(!calendarPick));
  for(let i=0;i<days.length;i++){
   const day=days[i],d=button(calendarLabel(day),()=>{calendarPick=calendarPick===day?'':day;drawCalendar()},day===calendarPick?'primary calendarChip':'calendarChip');
   d.append(el('small',byDay[i].filter(visible).length+' حصة'+(day===today?' • اليوم':'')));d.setAttribute('aria-pressed',String(day===calendarPick));chips.append(d)
  }
  const box=$('calendarDays');box.replaceChildren();
  if(!authenticated)box.append(scheduleReadOnly());
  for(let i=0;i<days.length;i++){
   const day=days[i];if(calendarPick&&day!==calendarPick)continue;
   const list=byDay[i].filter(visible),section=el('section','','calendarDay'),heading=el('h3',calendarLabel(day));
   if(day===today){heading.append(el('small',' • اليوم'));section.classList.add('calendarToday')}
   heading.append(el('span',list.length+' حصة','calendarDayCount'));section.append(heading);
   const cards=el('div','','calendarLessons');
   if(!list.length)cards.append(el('p',mode==='hidden'?'لا توجد مواعيد محذوفة':'لا توجد حصص','calendarEmpty'));
   for(const r of list){
    const state=lessonStatus(r,stamp),card=el('article','','calendarLesson '+(r.calendarHidden?'calendarRemoved':state));
    const actualEnd=r.ended&&r.ended>r.start?Math.min(r.end,r.ended):r.end;
    const start=cairoDay(r.start)<day?'من اليوم السابق':clockLabel(r.start),end=cairoDay(actualEnd-1)>day?'حتى اليوم التالي':clockLabel(actualEnd);
    const top=el('div','','calendarLessonTop'),status=el('span',r.calendarHidden?'محذوفة من التقويم':state==='ended'?(r.started?'منتهية':'أُغلقت'):state==='open'?'متاحة للدخول':'مجدولة','calendarStatus '+state);
    top.append(el('small',start+' — '+end),status);
    card.append(top,el('strong',r.title),el('small','أ. '+r.teacher));
    const tools=el('div','','calendarTools');
    if(!r.calendarHidden&&state!=='ended'){
     if(state==='open'){
      const enter=button('دخول',()=>{const fresh=rows.find(x=>x.id===r.id);if(!authenticated||!fresh||lessonStatus(fresh,now())!=='open')return note('الحصة غير متاحة الآن.');launchLesson(fresh)},'primary');
      enter.disabled=!authenticated;tools.append(enter)
     }
     tools.append(button(window.Zad?.calendar?'إضافة للتقويم':'حفظ الموعد',()=>addCalendar(r)))
    }
    if(role==='admin'){
     if(r.calendarHidden)tools.append(button('استعادة العرض',()=>{if(authenticated&&confirm('استعادة الموعد في التقويم؟ سيظل سجل الحصة مغلقًا.'))send('calendarRestore',{id:r.id})}));
     else if(state==='ended'||!r.started&&!r.count){
      const del=button('حذف من التقويم',()=>{if(authenticated&&confirm(state==='ended'?'حذف الموعد من التقويم؟ سيبقى سجل الحضور والتقييمات والواجبات محفوظًا، ويمكن استعادة عرضه.':'إلغاء الموعد وحذفه من التقويم؟ سيتم حفظه في السجل وإلغاء تذكيراته.'))send('calendarDelete',{id:r.id})},'calendarDelete');
      del.disabled=!authenticated;tools.append(del)
     }
    }
    if(tools.childElementCount)card.append(tools);cards.append(card)
   }
   section.append(cards);box.append(section)
  }
 }

function loadTasks(id,num=0){
 workTab(true);taskFocus=num;
 homeworkId=id;send('homework',{id,action:'list'})
}
function drawTasks(m){
 const r=[...rows,...groups].find(x=>x.id===m.id);if(!r||m.id!==homeworkId)return;
 const box=$('workDetail');
 box.replaceChildren(button('إغلاق',()=>{homeworkId='';show('workDetail',false)}),el('h2','واجبات • '+r.title),el('small',r.isGroup?(r.archived?'مؤرشف • للقراءة فقط':'واجبات دائمة للفصل • المواعيد بتوقيت القاهرة'):'المواعيد بتوقيت القاهرة. تتاح الواجبات حتى حذف سجل الحصة بعد ٣٠ يومًا من انتهائها.'));
 function form(parent,label,max,action,extra,initial='',initialLink=''){
  const f=el('form'),input=el('textarea'),submit=el('button',label,'primary');
  input.value=initial;input.maxLength=max;input.placeholder=action.action==='grade'?'ملاحظات التصحيح':'اكتب النص أو الصق رابط الملف';input.required=false;input.style.cssText='width:100%;min-height:90px;margin:10px 0';
  f.append(input);let n,link,file;
  if(action.action!=='grade'){
   link=el('input');link.type='url';link.placeholder='رابط HTTPS (اختياري)';link.value=initialLink||'';
   file=el('input');file.type='file';file.accept='application/pdf,image/jpeg,image/png';
   const l=el('label','صورة أو ملف PDF حتى ٣ ميجابايت');l.append(file);f.append(link,l)
  }
  if(extra){
   n=el('input');n.type='number';n.min=extra[1];n.max=extra[2];n.value=extra[3];n.required=true;
   const l=el('label',extra[0]);l.append(n);f.append(l)
  }
  submit.type='submit';f.append(submit);parent.append(f);
  f.onsubmit=async e=>{
   e.preventDefault();if(submit.disabled)return;
   submit.disabled=true;
   try{
    const key=file?.files[0]?await uploadWork(r.id,file.files[0]):null;
    if(!send('homework',{id:r.id,...action,text:input.value.trim(),...(link?{link:link.value.trim()}:{}),...(key?{file:key}:{}),...(n?{[extra[4]]:Number(n.value)}:{})}))throw Error('تعذّر إرسال الواجب');
   }catch(e){note(e.message)}finally{setTimeout(()=>submit.disabled=false,800)}
  }
 }
 if(!r.archived&&role!=='student'&&m.tasks.length<(r.isGroup?50:10))form(box,'نشر واجب',800,{action:'add'},['مهلة التسليم بالأيام',1,14,7,'days']);
 if(!m.tasks.length)box.append(el('p','لا توجد واجبات بعد.'));
 function attachments(card,x){
  if(x.link){const a=el('a','فتح الرابط','link');a.href=x.link;a.target='_blank';a.rel='noopener noreferrer';card.append(a)}
  if(x.file)card.append(workDownload(r.id,x.file))
 }
 for(const t of m.tasks){
  const card=el('article','','card');card.id='work-'+t.number;box.append(card);card.style.overflowWrap='anywhere';
  card.append(el('h3','واجب '+t.number+' • '+t.text),el('small','آخر تسليم '+when(t.due)));attachments(card,t);
  for(const p of t.students){
   const a=p.answer;
   card.append(el('h4',p.name+' • '+(!a?'لم يسلّم':a.score==null?'بانتظار التصحيح':a.score+'/100')));
   if(a){card.append(el('p',a.text),el('small',when(a.at)),el('p',a.feedback||''));attachments(card,a)}
   if(r.archived)continue;
   if(role==='student'&&a?.score==null){
    if(now()>t.due)card.append(el('p','انتهت المهلة'));
    else form(card,a?'تعديل الإجابة':'تسليم الحل',2000,{action:'submit',number:t.number},null,a?.text,a?.link)
   }else if(role!=='student'&&a)form(card,'حفظ التصحيح',500,{action:'grade',number:t.number,student:p.number,at:a.at},['الدرجة من ١٠٠',0,100,a.score??'','score'],a.feedback)
  }
 }
 show('workDetail',true);($('work-'+taskFocus)||box).scrollIntoView({block:'center'})
}
function attendanceView(r,box){
 const data=role==='admin'?attendance(r):r.attendance;
 if(!data?.length)return;
 const duration=n=>n==null?'—':Math.floor(n/60000)+' د و'+Math.floor(n/1000%60)+' ث';
 const title=role==='student'?'حضوري':'ملخص الحضور';
 box.append(el('h3',title),el('p','مدة وجود المعلّم '+duration(data[0].total)+' • النسبة من وقت وجوده داخل الحصة.'));
 const output=[['الحصة','المعلم','تاريخ الحصة بتوقيت القاهرة','الطالب','أول دخول','آخر خروج','الرجوع','وقت الطالب بالثواني','وقت المعلم بالثواني','الوقت المشترك بالثواني','النسبة المئوية','التأخير بالثواني','الحالة']];
 for(const x of data){
  const state=!x.total?'لم يحضر المعلّم':!x.present?'غائب':!x.shared?'لم يتزامن مع المعلّم':'حاضر';
  const item=el('div','','card');
  item.append(el('strong',x.name+' • '+state+(x.percent==null?'':' • '+x.percent+'٪')));
  if(x.present)item.append(el('p','أول دخول '+when(x.first)+' • آخر خروج '+when(x.last)),el('p','إجمالي الوجود '+duration(x.present)+' • مع المعلّم '+duration(x.shared)),el('p','التأخير '+duration(x.late)+' • مرات الرجوع '+x.returns));
  box.append(item);
  output.push([r.title,r.teacher,local(r.start),x.name,x.first?local(x.first):'',x.last?local(x.last):'',x.returns,x.present/1000,x.total/1000,x.shared/1000,x.percent??'',x.late==null?'':x.late/1000,state])
 }
 box.append(el('small','التأخير من الموعد أو دخول المعلّم، أيهما أحدث، حتى أول لقاء. الرجوع يشمل الخروج والعودة لأي سبب.'));
 if(role!=='student')box.append(button('تنزيل الحضور CSV',()=>{
  const a=el('a'),url=URL.createObjectURL(new Blob([attendanceCSV(output)],{type:'text/csv;charset=utf-8'}));
  a.href=url;a.download='Zad-attendance-'+r.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }))
}
function report(r){
 homeworkId="";
 if(role!=='admin'){
  const box=$('report');reportId=r.id;box.replaceChildren(button('إغلاق',()=>{show('report',false);reportId=''}),el('h2',r.title+' • '+when(r.start)));
  attendanceView(r,box);show('report',true);box.scrollIntoView();return
 }
 const box=$('report');reportId=r.id;box.replaceChildren(button('إغلاق',()=>{show('report',false);reportId=''}),el('h2',r.title+' • '+when(r.start)),el('h3','الدخول والخروج'));
 for(const l of r.logs)box.append(el('div',l.name+' • '+when(l.in)+' ← '+(l.out?when(l.out):'متصل')));
 if(r.ended){
  attendanceView(r,box);
  box.append(el('h3','مراجعة الحضور'),el('p','يُسجّل الحضور تلقائيًا عند دخول المعلم والطالب معًا. عدّل السعر أو احذف الحصة من سجل الحضور في لوحة الإدارة.'));
  for(const p of r.people.slice(1)){
   const ms=overlap(r,p.uid),row=el('div',p.name+' • مع المعلّم '+Math.floor(ms/60000)+' د و'+Math.floor(ms/1000%60)+' ث ');
   const entry=r.roll?.find(x=>x.uid===p.uid);
   if(entry){
    const state={pending:'جارٍ المزامنة',done:'تم تسجيل الحضور',bridge:'افتح لوحة الإدارة لاستكمال المزامنة',review:'راجع تفعيل الحسابين في المنصة'};
    row.append(el('small',(state[entry.state]||'قيد المراجعة')+' • '+(entry.needsPrice?'راجع السعر في سجل الحضور':entry.price+' ج.م')))
   }else if(ms>=1000){
    const b=button('التحقق…',async()=>{
     const v=prompt('سعر الحصة بالجنيه للطالب '+p.name);
     if(!v?.trim()||!/^\d+(\.\d{1,2})?$/.test(v.trim())||!confirm('اعتماد حضور '+p.name+' بـ '+v+' جنيه وإضافة أجر المعلّم؟'))return;
     b.disabled=true;
     try{await approve(r,p,Number(v),local(r.start).slice(0,10));b.textContent='اعتمد في ميت'}
     catch(e){b.disabled=false;note(e.message)}
    },'primary');
    b.disabled=true;row.append(b);
    approved(r,p).then(ok=>{b.textContent=ok?'اعتمد في ميت':'اعتماد الحضور';b.disabled=ok}).catch(()=>b.textContent='تعذر التحقق')
   }else row.append(el('small','لا يوجد حضور مشترك كافٍ'));
   box.append(row)
  }
 }
 box.append(el('h3','تقييمات الطلاب'));for(const v of r.reviews)box.append(el('div',r.people.find(p=>p.uid===v.uid)?.name+' • '+v.score+'/5 '+v.note));
 box.append(el('h3','محادثة الحصة'));send('history',{id:r.id});
 show('report',true);box.scrollIntoView()
}
async function loadRoster(){
 const panel=$('roster');
 panel.replaceChildren(el('h3','حسابات زاد ميت'),el('p','الصلاحيات هنا مستقلة. راجع البريد ومعرّف الحساب قبل التفعيل. لإيقاف حساب في ميت، اختَر إيقاف هنا.'),button('تحديث',loadRoster),button('إغلاق',()=>show('roster',false)));
 show('roster',true);
 try{
  const list=await admin('list');
  if(!list.length)panel.append(el('p','لا توجد طلبات. افتح زاد ميت بحساب الطالب أو المعلم، أو انسخ الحسابات من لوحة الإدارة ← المستخدمون.'));
  for(const u of list.sort((a,b)=>Number(b.role==='pending')-Number(a.role==='pending'))){
   const status={pending:'ينتظر الموافقة',blocked:'موقوف',student:'طالب',teacher:'معلّم'};
   const row=el('div','','card');
   row.append(el('strong',u.name+' • '+status[u.role]),el('p',(u.email||'بريد غير مؤكد')+' • '+u.uid));
   for(const r of ['student','teacher','blocked'])if(r!==u.role)row.append(button(r==='blocked'?'إيقاف':status[r],async()=>{
    if(!confirm('تغيير صلاحية '+(u.email||u.uid)+' إلى '+status[r]+'؟'))return;
    try{await admin('role',{uid:u.uid,role:r});show('schedule',false);await loadRoster()}catch(e){note(e.message)}
   }));
   panel.append(row)
  }
 }catch(e){note(e.message)}
}
$('members').onclick=loadRoster;
// Search only the already-authorized roster. The selected value remains the account UID.
function nameText(value){
 return String(value||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670ـ\u200b-\u200f]/g,'').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^a-z0-9ء-ي]+/g,' ').trim()
}
const spellings=new Map();
for(const group of [
 'محمد mohamed mohammed muhammad muhammad mohamad mohammad muhammed mohammed mohamed',
 'أحمد ahmed ahmad','مالك malek malik','سامح sameh samih','محمود mahmoud mahmud mahmood',
 'ضياء diaa deyaa dia deaa diyaa zia','الدين eldin aldin eddin eldeen aldeen','نبيل nabil nabeel',
 'عبد abd abdel abdul abdal','الله allah alla','عبدالله abdullah abdallah','الرحمن rahman rahmaan',
 'السلام salam salaam elsalam alsalam','إيمان eman iman imane','إسماعيل ismail ismael esmail',
 'أسماء asmaa asma','آية aya ayah aia','آيات ayat','نور nour noor nur','عمر omar omr umar',
 'فاطمة fatma fatima fatimah','مريم mariam maryam meriem','سارة sara sarah','سعد saad sad',
 'علي ali aly','علاء alaa ala','خالد khaled khalid','حسن hassan hasan','حسين hussein hussain husain',
 'يوسف youssef yousef yusuf yossef','مصطفى mostafa mustafa','طلعت talaat talat','أحلام ahlam',
 'سمية somia somaya sumaya soumaya','نرمين nermeen nermin nermein','رياحين rayaheen rayahen',
 'حواء hawaa hawa hawwa','عيد eid aid','حبيبة habiba habibah','عائشة aisha aesha ayesha',
 'مؤمن moamen momen moumen','مراد morad murad','أبو abo abu','ميس mayes mais','مي mai may',
 'يحيى yahya yehia','سلمى salma selma','زينب zeinab zainab','ياسين yassin yaseen yassine',
 'آلاء alaa ala','طارق tarek tariq','عمرو amr','شهد shahd shahed','مصعب mosab musab',
 'مروة marwa marwah','شيماء shaimaa shaima shimaa','رانيا rania ranya','إبراهيم ibrahim ebrahim'
]){
 const words=group.split(' '),key=words[1];
 for(const w of words)spellings.set(nameText(w),key)
}
function soundKey(word){
 const chars={'ا':'a','ب':'b','ت':'t','ث':'s','ج':'g','ح':'h','خ':'x','د':'d','ذ':'z','ر':'r','ز':'z','س':'s','ش':'c','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'a','غ':'g','ف':'f','ق':'k','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ء':''};
 return word.replace(/[ء-ي]/g,c=>chars[c]??c).replace(/kh/g,'x').replace(/sh/g,'c').replace(/gh/g,'g').replace(/th/g,'s').replace(/ph/g,'f').replace(/[q]/g,'k').replace(/j/g,'g').replace(/3/g,'a').replace(/7/g,'h').replace(/5/g,'x').replace(/^[aeiou]/,'A').replace(/[aeiouwy]/g,'').replace(/(.)\1+/g,'$1')
}
function nameKeys(value){
 const text=nameText(value);
 const words=text.replace(/عبد\s*ال/g,'عبد ال').replace(/abd(?:el|al|ul)(?=[a-z])/g,'abd ').replace(/\b(?:el|al) (?=[a-z])/g,'').split(' ');
 const canonical=words.map(w=>spellings.get(w)||w);
 return {text,joined:text.replace(/ /g,''),exact:canonical.join(''),phone:canonical.map(soundKey).join(''),raw:soundKey(text.replace(/ /g,''))}
}
function nameRank(entry,q){
 const n=entry.keys;
 if(n.text===q.text)return 0;
 if(n.joined.includes(q.joined))return 1;
 if(n.exact.includes(q.exact))return 2;
 if(q.joined.length<2)return 99;
 if(q.phone.length>=2&&n.phone.includes(q.phone)||q.raw.length>=2&&n.raw.includes(q.raw))return 3;
 if(q.text.includes(' ')&&q.text.split(' ').every(w=>{
  const k=nameKeys(w);
  return n.joined.includes(k.joined)||n.exact.includes(k.exact)||k.phone.length>=2&&n.phone.includes(k.phone)
 }))return 4;
 return 99
}
function initPeopleSearch(id,people){
 const select=$(id),input=$(id+'Search'),list=$(id+'Matches'),hint=$(id+'Count');
 const entries=people.map(u=>{
  const account=id!=='teacher'&&u.email?u.email:u.uid.slice(-5);
  const presence=({push:'جاهز لإشعارات جوجل',connected:'الهاتف متصل',offline:'خدمة الرنين مفصولة',disabled:'التنبيهات غير مفعّلة'})[u.phoneStatus];
  return {uid:u.uid,keys:nameKeys(u.name),label:'\u2068'+u.name+'\u2069 • \u2066'+account+'\u2069'+(presence?' • '+presence:'')}
 });
 function display(matches,value=''){
  select.replaceChildren(new Option(matches.length?'اختر':'لا توجد نتائج',''));
  for(const item of matches)select.add(new Option(item.label,item.uid));
  select.value=value;list.replaceChildren();hint.textContent='';
 }
 function choose(value){
  input.value='';display(entries,value);select.focus()
 }
 input.value='';display(entries);
 select.onchange=()=>choose(select.value);
 input.oninput=()=>{
  const q=nameKeys(input.value);
  if(!q.text){display(entries);return}
  const matches=entries.map(item=>({item,rank:nameRank(item,q)})).filter(x=>x.rank<99).sort((a,b)=>a.rank-b.rank).map(x=>x.item);
  display(matches);
  hint.textContent=matches.length?(matches.length>5?'أول ٥ نتائج من '+matches.length+' • باقي النتائج في القائمة':'اختَر الحساب • '+matches.length):'مفيش نتائج. جرّب جزء من الاسم.';
  for(const item of matches.slice(0,5)){
   const b=button(item.label,()=>choose(item.uid));b.style.cssText='width:100%;display:block;white-space:normal;text-align:start;overflow-wrap:anywhere;margin-block:4px;line-height:1.5;height:auto;padding:9px';
   list.append(b)
  }
 };
 input.onkeydown=e=>{
  if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();list.firstElementChild?.focus()}
  if(e.key==='Escape'){e.preventDefault();input.value='';display(entries,select.value)}
 };
}
function time12(value){
 const [hour,minute]=value.split(':').map(Number);
 return {hour:String(hour%12||12),minute:String(minute).padStart(2,'0'),period:hour>=12?'pm':'am'}
}
function clockLabel(ms){
 const t=time12(local(ms).slice(11));
 return t.hour+':'+t.minute+(t.period==='am'?' ص':' م')
}
function timePicker(host,initial){
 const make=(label,options)=>{
  const select=el('select');select.setAttribute('aria-label',label);select.style.cssText='width:100%;min-width:0;padding:8px 3px';select.required=true;
  for(const [value,text] of options)select.add(new Option(text,value));
  host.append(select);return select
 };
 host.style.cssText='display:grid;grid-template-columns:1fr 1fr 1.35fr;gap:5px;direction:ltr;margin-top:5px';
 const hour=make('الساعة',Array.from({length:12},(_,i)=>[String(i+1),String(i+1)]));
 const minute=make('الدقيقة',Array.from({length:60},(_,i)=>[String(i).padStart(2,'0'),String(i).padStart(2,'0')]));
 const period=make('صباحًا أو مساءً',[['am','صباحًا'],['pm','مساءً']]);
 const set=value=>{const t=time12(value);hour.value=t.hour;minute.value=t.minute;period.value=t.period};
 set(initial);
 return {set,read:()=>String(+hour.value%12+(period.value==='pm'?12:0)).padStart(2,'0')+':'+minute.value}
}
const scheduleTime=timePicker($('startTime'),'18:00');
let timingInfo={};
function lessonClock(){
 const seconds=Math.max(0,Math.ceil((closeTime-now())/1000)),minutes=Math.ceil(seconds/60);
 const phase=timingInfo.phase,cap=timingInfo.hardEnd===closeTime;
 const stage=phase==='overtime'?'وقت إضافي • حتى '+clockLabel(closeTime):phase==='grace'?'مهلة سماح':'الوقت المتبقي';
 $('clock').textContent=stage+' • '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 const warn=$('lessonWarning'),host=role==='teacher'||role==='admin';
 let text='';
 if(minutes<=10&&minutes>0&&host){
  const threshold=minutes<=1?1:minutes<=5?5:10;
  const label=threshold===1?'دقيقة واحدة':threshold===5?'٥ دقائق':'١٠ دقائق';
  text='متبقّي '+label+' أو أقل '+(cap?'للوصول للحد الأقصى • الحصة هتنتهي تلقائيًا':phase==='grace'?'لانتهاء المهلة':timingInfo.autoContinue?'على الموعد المحدد • الحصة هتستمر لو المعلّم وطالب موجودين':'على الموعد المحدد');
 }
 if(phase==='overtime'&&host&&rows.some(r=>r.id!==active&&!r.ended&&r.start>now()-300000&&r.start<=now()+600000))text+=(text?' • ':'')+'راجع الحصة التالية في جدولك';
 if(phase==='grace'&&!text)text=timingInfo.autoContinue?'في انتظار رجوع المعلّم وطالب قبل انتهاء المهلة':'ستنتهي الحصة بانتهاء مهلة السماح';
 if(warn.textContent!==text)warn.textContent=text;
 warn.hidden=!text
}
let instantSchedule=false;
 function scheduleHint(){
  $('scheduleHint').textContent=instantSchedule?'ستفتح الغرفة فور الحفظ. اختر المعلّم والطلاب والمدة.':'بتوقيت القاهرة • ١٢ صباحًا منتصف الليل، و١٢ مساءً الظهر.';
 }
 $('scheduleCancel').onclick=()=>show('schedule',false);
 $('schedule').addEventListener('input',scheduleHint);
 $('new').onclick=()=>openSchedule(false);
 $('instant').onclick=()=>openSchedule(true);
 async function openSchedule(instant){
  if(!authenticated||role!=='admin')return note('اتصل بحساب الإدارة أولًا.');
  $('new').disabled=$('instant').disabled=true;

 try{
  users=await directory();if(!users.length)note('افتح حسابات زاد ميت للموافقة على الطلبات، أو انسخ الحسابات من لوحة الإدارة ← المستخدمون.');
  for(const id of ['teacher','first','second'])initPeopleSearch(id,users.filter(u=>u.role===(id==='teacher'?'teacher':'student')));
  instantSchedule=instant;updatePrice();
  $('scheduleTitle').textContent=instant?'بدء حصة الآن':'موعد جديد';
  $('startField').hidden=instant;$('continuousLesson').checked=true;for(const k of ['date','repeat']){const field=$(k);field.disabled=instant;field.closest('label').hidden=instant}
  $('makeGroup').hidden=instant;
  $('save').textContent=instant?'بدء الحصة الآن':'حفظ وإرسال التذكيرات';$('save').disabled=false;
  if(!instant){const start=local(now()+300000);$('date').value=start.slice(0,10);scheduleTime.set(start.slice(11))}
  scheduleHint();show('schedule',true);$('schedule').scrollIntoView({block:'center'})
 }catch{note('تعذّر تحميل الحسابات النشطة')}finally{$('new').disabled=$('instant').disabled=false}
}

$('schedule').onsubmit=e=>{
 e.preventDefault();try{
  let timing={instant:true};
  if(!instantSchedule){
   timing={starts:weeks($('date').value+'T'+scheduleTime.read(),+$('repeat').value)}
  }
  const people=['teacher','first','second'].map(k=>users.find(u=>u.uid===$(k).value)).filter(Boolean)
   .map(({uid,name,role,status})=>({uid,name,role,status}));
  if(!$('lessonPrice').value)updatePrice();
  if(!$('lessonPrice').value)throw Error('حدّد سعر الحصة أو اكتب صفرًا للحصة المجانية');
  if(send('schedule',{...timing,autoContinue:$('continuousLesson').checked,people,price:+$('lessonPrice').value,title:$('title').value,minutes:+$('duration').value}))$('save').disabled=true
 }catch(e){note(e.message)}
};
const reminded=new Set();
function tick(){
 if(appleDevice&&authenticated&&!active&&rows.some(r=>!r.ended&&webInviteUntil(r)>now()&&!dismissedInvites.has(r.id)&&!chimed.has(r.id)))syncInvitation();
 quizTick();
 if(active&&closeTime){
  lessonClock()
 }
 for(const r of rows)if(!r.ended&&r.start>now()&&r.start-now()<=900000&&!reminded.has(r.id)){reminded.add(r.id);note('اقتربت حصة '+r.title+' • '+when(r.start))}
}
function received({data}){
 const m=JSON.parse(data);
 if(m.type==='pong'){av.preflightPong?.();return}
 if(m.type==='ringStatus'&&m.id!==hiddenRing&&role==='admin'&&active===m.id){
  clearTimeout(receiptTimeout);
  const box=$('ringStatus');
  const cards=m.rows.map(p=>{
   const messages={posted:'أكد الهاتف عرض الإشعار',silent:'ظهر الإشعار • راجع صوت الرنين',blocked:'الإشعارات مغلقة على الهاتف',failed:'تعذّر عرض الإشعار'};
   const info=messages[p.status]||({accepted:'قبلت جوجل الطلب • في انتظار تأكيد الهاتف',pending:'جارٍ إرسال الدعوة عبر جوجل',failed:'تعذّر الإرسال عبر جوجل'})[p.push]||(p.status==='sent'?'في انتظار تأكيد الهاتف':'الهاتف غير متصل • لا يوجد تأكيد');
   const card=el('div');
   card.style.cssText='margin-block:8px;padding:8px 12px;border-radius:10px;background:rgba(128,128,128,.09);border-inline-start:4px solid '+(p.status==='posted'?'#169b81':['blocked','failed'].includes(p.status)?'#d45a67':'#d7a742');
   card.append(el('strong',(p.role==='teacher'?'المعلم • ':'الطالب • ')+p.name),el('div',info));
   if(p.web==='accepted')card.append(el('small','قبلت خدمة المتصفح إرسال تنبيه منفصل'));
   return card
  });
  const confirmed=m.rows.filter(p=>['posted','silent'].includes(p.status)).length;
  const refresh=button('تحديث الحالة',()=>{
   if(active!==m.id||role!=='admin')return;
   const lesson=rows.find(r=>r.id===m.id);
   if(lesson&&now()-lesson.start>=120000){refresh.textContent='انتهت مهلة المتابعة';refresh.disabled=true;return}
   if(!send('ringStatus',{id:m.id})){refresh.textContent='الاتصال انقطع • حاول مجددًا';return}
   refresh.disabled=true;
   receiptTimeout=setTimeout(()=>{refresh.disabled=false;refresh.textContent='لم يصل رد • حاول مجددًا'},7000)
  });
  box.replaceChildren(el('strong','تأكيد عرض إشعار الحصة • '+confirmed+' من '+cards.length),...cards,refresh,button('إخفاء',()=>{hiddenRing=m.id;box.hidden=true}));
  show('ringStatus',true);return
 }
 if(m.type==='portrait')return showPortrait(m.photo,m.name);
 if(['face','visual'].includes(m.type)&&m.id===active)return av.visual(m);
 if(['workAck','workData','workError'].includes(m.type))return receiveWork(m);
 if(m.type==='diagnosticsAck'){
  for(const x of historyRows)if(m.accepted.some(([t,c])=>t===x.time&&c===x.code))x.sent=true;
  persistErrors();return
 }
 if(m.type==='homework')return drawTasks(m);
 if(m.type==='history'){
  if(m.id===reportId)for(const x of m.chat)$('report').append(el('div',when(x.at)+' • '+x.name+' — '+x.body));
 }else if(m.type==='cancelReminders'){
  note('تم إلغاء الموعد وإيقاف تذكيراته الجديدة.')
 }else if(m.type==='list'){
  if(!validSchedule(m))return;
  scheduleLoaded=true;
  if(!authenticated)reportMeetEvent('connected',m.rows?.length||0);
  if(active&&uid&&(m.uid!==uid||m.role!==role))exit('تغيّر الحساب، اختر الحصة من جديد');authenticated=true;if(attempts||slowRetry)note('');attempts=0;slowRetry=false;groups=m.groups||[];rows=m.rows;offset=m.now-Date.now();role=m.role;uid=m.uid;syncInvitation();
  $('state').textContent='متصل • '+names[role];$('home').href='../'+role+'/';show('new',role==='admin');show('instant',role==='admin');show('members',role==='admin');show('adminDiagnostics',role==='admin');if(role!=='admin')$('adminFeed').replaceChildren();flushErrors();render();handleFallback();
  if(new URLSearchParams(location.search).get('backgroundAlerts')==='1'&&!active){
   const panel=$('meetPushSettings');
   panel.open=true;panel.prepend(el('p','تأكد إن ده نفس حساب زاد ميت على التطبيق. فعّل إشعارات الجهاز هنا ثم جرّب الإشعار التجريبي. الاشتراك يخص إشعارات المنصة كلها.'));
   panel.scrollIntoView({block:'center'});
   const link=new URL(location.href);link.searchParams.delete('backgroundAlerts');history.replaceState(null,'',link)
  }
  resume();
  if(homeworkId&&![...rows,...groups].some(r=>r.id===homeworkId)){homeworkId='';show('workDetail',false)}
  if(reportId&&![...rows,...groups].some(r=>r.id===reportId)){show('report',false);reportId=''}
 }else if(m.type==='groupCreated'){
  $('classes').open=true;show('schedule',false);note('تم إنشاء الفصل الدائم');$('classes').scrollIntoView()
 }else if(m.type==='scheduled'){
  $('groupSchedule').hidden=true;past=false;selectedGroup=m.rows[0]?.groupId||'';
  $('save').disabled=false;show('schedule',false);note('تم حفظ المواعيد');
  if(m.instant&&m.rows.length===1){note('');join(m.rows[0])}else note('تم حفظ المواعيد. يرسل السيرفر التذكيرات تلقائيًا للمشاركين الذين فعّلوا الإشعارات.')
 }else if(m.type==='waiting')view('wait');
 else if(m.type==='room')room(m);
 else if(m.type==='signal'&&m.id===active)av.signal(m);
 else if(m.type==='message')message(m.message);
 else if(m.type==='left'){exit(m.why);if(role==='student'&&m.why.includes('انته'))past=true}
 else if(m.type==='error'){if(joining&&active){joining=false;if(m.message.includes('الجلسة المفتوحة')&&retryCount++<13){const id=active,old=socket;setTimeout(()=>{if(active===id&&old===socket&&!self){joining=true;send('join',joinOptions())}},Math.min(10000,500*2**retryCount));note('جارٍ إغلاق الاتصال السابق…');return}return exit(m.message)}note(m.message);$('save').disabled=false;$('enter').disabled=false;if(!self&&active&&!$('preview').hidden)exit(m.message)}
}
window.addEventListener('beforeunload',e=>{if(recording){e.preventDefault();e.returnValue=''}});
let retryCount=0;
let authenticated=false,stopped=false,connecting=false,retryTimer,attempts=0,resumeRoom=null,lastReply,joining=false;
// Use elapsed time, independent of adjustments to the user's clock.
let openedAt=0,probeAt=null,nextBackupAt=0,backup=null,lastDrop=null,pattern=false,shortDrops=0;
let locked=false,slowRetry=false;
function canPrepare(){
 return authenticated&&role==='student'&&!active&&!fileTransfer&&!document.hidden&&!stopped&&navigator.onLine!==false;
}
function discardBackup(){
 const b=backup;backup=null;
 if(b){clearTimeout(b.timeout);clearInterval(b.ping);try{b.ws?.close()}catch{}}
}
function rememberDrop(code){
 if(!authenticated||role!=='student'||code===1008||code===1009)return;
 const t=performance.now(),gap=lastDrop===null?0:t-lastDrop;
 lastDrop=t;
 const age=t-openedAt;
 pattern=(gap>=165000&&gap<=195000)||(pattern&&age>=165000&&age<=195000);
 if(pattern)reportMeetEvent('periodic',Math.round(gap/1000));
}
// Only prepare a short-lived standby after observing the recurring interval.
// It never joins a room, requests media, or replaces a healthy connection.
async function prepareBackup(primary){
 nextBackupAt=0;
 const b=backup={};
 b.timeout=setTimeout(()=>{if(backup===b)discardBackup()},45000);
 try{
  const ws=await openSocket();
  if(backup!==b||socket!==primary||!canPrepare()){
   ws.close();if(backup===b)discardBackup();return
  }
  b.ws=ws;b.opened=performance.now();
  ws.onclose=()=>{if(backup===b)discardBackup()};
  ws.onmessage=e=>{
   if(backup!==b)return;
   try{
    const m=JSON.parse(e.data);
    if(m.type==='list'){
     if(m.uid!==uid||m.role!==role||!Array.isArray(m.rows))return discardBackup();
     b.list=e;
    }
    b.last=performance.now();
   }catch{discardBackup()}
  };
  b.ping=setInterval(()=>{
   if(backup!==b)return;
   if(!canPrepare()||ws.readyState!==1)return discardBackup();
   try{ws.send('{"op":"ping"}')}catch{discardBackup()}
  },6000);
 }catch{if(backup===b)discardBackup()}
}
function useBackup(){
 const b=backup;
 if(!b?.list||!canPrepare()||b.ws.readyState!==1||performance.now()-b.last>9000)return false;
 clearTimeout(b.timeout);clearInterval(b.ping);backup=null;
 authenticated=false;transmitting=false;
 attach(b.ws,b.opened);
 received(b.list);
 reportMeetEvent('standby');
 return true
}
function probe(ws){
 if(socket!==ws||stopped||!authenticated||ws.readyState!==1)return;
 try{ws.send('{"op":"ping"}')}catch{return lost(ws,-2)}
}
// A throttled tab may resume after a long pause with a perfectly good socket.
function inspectConnection(ws){
 if(socket!==ws||stopped)return;
 const t=performance.now();
 if(ws.readyState>=2&&t-lastReply<35000)return; // allow the close event to provide the actual status
 if(ws.readyState>=2)return lost(ws);
 if(!authenticated){
  if(t-openedAt>25000)lost(ws,-3);
  return
 }
 if(probeAt!==null){
  if(t-probeAt>=7000)lost(ws,-1);
 }else if(t-lastReply>=25000){
  probeAt=t;probe(ws)
 }
 if(socket===ws&&nextBackupAt&&t>=nextBackupAt&&canPrepare()&&!backup){
  if(t-nextBackupAt<20000)prepareBackup(ws);
  else nextBackupAt=0;
 }
}
function attach(ws,started=performance.now()){
 clearInterval(timer);clearInterval(ping);clearTimeout(retryTimer);
 socket=ws;openedAt=started;lastReply=performance.now();probeAt=null;
 nextBackupAt=pattern?Math.min(lastDrop,started)+162000:0;
 ws.onmessage=e=>{
  if(socket!==ws||stopped)return;
  lastReply=performance.now();probeAt=null;received(e)
 };
 ws.onclose=e=>lost(ws,e.code);
 if(ws.readyState>=2)return lost(ws);
 timer=setInterval(()=>{
  inspectConnection(ws);
  if(socket!==ws||stopped)return;
  tick();if(!active&&(!past||!$('calendarPane').hidden)&&(rows.some(r=>Math.abs(r.start-now()-300000)<1500||Math.abs(r.end-now())<1500)||Math.floor(now()/1000)%60===0))render()
 },1000);
 ping=setInterval(()=>{
  if(socket!==ws||!authenticated||stopped)return;
  probe(ws);flushErrors()
 },8000)
}
function lost(ws,code){
 if(ws!==socket||stopped)return;
 const terminal=code===1008||code===1009;
 const wasConnected=authenticated;
 if(wasConnected)shortDrops=performance.now()-openedAt<10000?shortDrops+1:0;
 rememberDrop(code);
 const duration=Math.floor((performance.now()-openedAt)/1000);
 reportMeetEvent(code===1008?'policy':code===1009?'size':code===-1?'heartbeat':code===-2?'writeFailed':code===-3?'handshake':code===1001?'idleClose':'closed',code,duration);
 if(!terminal&&code!==undefined&&useBackup()){try{ws.close()}catch{}return}
 discardBackup();locked=terminal;
 authenticated=false;socket=null;transmitting=false;if(!$('lobby').hidden&&uid)render();failWork('انقطع الاتصال');if(code!==1008)fault("socket");clearInterval(timer);clearInterval(ping);
 try{ws.close()}catch{}
 if(!resumeRoom&&active&&(self||joining||!$('wait').hidden)){
  resumeRoom={id:active,uid,role};
  av.close();recording=false;self=null;closeTime=0;view('wait')
 }
 joining=false;
 if(terminal){if(typeof reportUI!=='undefined')reportUI?.clear();scheduleLoaded=false;rows=[];groups=[];render();resumeRoom=null;exit('انتهى الاتصال. راجع صلاحياتك.');$('state').textContent='غير متصل';return}
 if(shortDrops>1)attempts=Math.max(attempts,Math.min(5,shortDrops-1));
 retry(wasConnected&&shortDrops<2)
}
function retry(fast=false){
 if(stopped)return;
 clearTimeout(retryTimer);
 $('state').textContent='جارٍ استعادة الاتصال';
 note(resumeRoom?'انقطع الاتصال. هنحاول نرجع تلقائيًا. الميكروفون والكاميرا مقفولين عند الرجوع.':'جارٍ إعادة الاتصال بجدول الحصص…');
 if(attempts>=9){
  if(!slowRetry)reportMeetEvent('exhausted');
  slowRetry=true;
  $('state').textContent='بانتظار عودة الاتصال';
  note('الاتصال متعذّر مؤقتًا. هنحاول تلقائيًا كل دقيقة. المواعيد المعروضة قديمة لحين التحديث.');
  retryTimer=setTimeout(()=>{if(!document.hidden&&navigator.onLine!==false)start();else retry()},60000);
  return
 }
 const delay=fast?200:Math.min(20000,1000*2**attempts);
 attempts++;
 retryTimer=setTimeout(start,delay)
}
function resume(){
 const r=resumeRoom;if(!r)return;
 resumeRoom=null;
 if(active!==r.id||uid!==r.uid||role!==r.role||!rows.some(x=>x.id===active&&!x.ended&&x.end>now()))return exit('لم يعد الدخول للحصة متاحًا');
 joining=true;if(send('join',joinOptions()))note('تم استعادة الاتصال. افتح الميكروفون والكاميرا عند الحاجة.')
}
function wakeConnection(){
 if(stopped||connecting||locked||document.hidden)return;
 if(!socket){if(attempts){clearTimeout(retryTimer);start()}return}
 if(socket.readyState>=2)return;
 if(authenticated){
  if(performance.now()-lastReply>=25000)probeAt=performance.now();
  probe(socket)
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)discardBackup();else wakeConnection()});
window.addEventListener('online',wakeConnection);
window.addEventListener('pagehide',()=>{stopped=true;discardBackup();clearTimeout(retryTimer);clearInterval(timer);clearInterval(ping);av.close();socket?.close()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function validSchedule(m){
 return !!m&&m.type==='list'&&typeof m.uid==='string'&&['student','teacher','admin'].includes(m.role)&&Number.isFinite(m.now)&&Array.isArray(m.rows)&&Array.isArray(m.groups)
}
function readSchedule(m){
 if(stopped||authenticated||!validSchedule(m))return;
 if(uid&&(uid!==m.uid||role!==m.role)){
  if(typeof reportUI!=='undefined')reportUI?.clear();
  if(active)exit('تغيّر الحساب، اختر الحصة من جديد');
  selectedGroup='';calendarPick='';reportId='';homeworkId='';show('report',false);show('workDetail',false)
 }
 scheduleLoaded=true;groups=m.groups;rows=m.rows;offset=m.now-Date.now();role=m.role;uid=m.uid;
 $('state').textContent='الجدول متاح • جارٍ الاتصال';
 $('home').href='../'+role+'/';
 render()
}
function schedulePending(){
 const panel=el('div','','card');
 panel.append(el('p','تعذّر عرض جدول الحصص لحين الاتصال. لم يتم التأكد من المواعيد بعد.'),button('إعادة تحميل الحصص',retrySchedule,'primary'));return panel
}
function scheduleReadOnly(){
 const panel=el('div','','card');
 panel.append(el('p','آخر جدول تم تحميله. جارٍ استعادة اتصال المكالمات، وقد تكون بعض المواعيد تغيّرت.'),button('إعادة الاتصال',retrySchedule));return panel
}
function retrySchedule(){
 if(stopped||connecting)return;
 locked=false;attempts=0;slowRetry=false;clearTimeout(retryTimer);
 if(socket&&!authenticated)lost(socket,-3);
 if(!socket){clearTimeout(retryTimer);start()}
}
async function start(){
 if(connecting||socket||stopped||locked)return;
 clearTimeout(retryTimer);
 connecting=true;
 try{
  $('state').textContent='جارٍ الاتصال';
  reportMeetEvent('attempt');
  const ws=await openSocket(note,readSchedule);
  if(stopped){ws.close();return}
  attach(ws)
 }catch(e){
  if(stopped)return;
  reportMeetEvent(e.reason||'unknown',e.status);
  if(e instanceof TypeError)fault('socket');
  if(/موقوف|موافقة|429|صلاحية|سجّل|اتغيّر|غير مفعّل/.test(e.message)){
   locked=true;resumeRoom=null;scheduleLoaded=false;rows=[];groups=[];render();if(active)exit(e.message);
   $('state').textContent='غير متصل';note(e.message);
   $('cards').replaceChildren(button('إعادة المحاولة',()=>{locked=false;attempts=0;start()}))
  }else {if(!$('lobby').hidden)render();retry()}
 }finally{connecting=false}
}
render();
start()
