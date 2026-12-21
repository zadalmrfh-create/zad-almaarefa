import {getChoice,setChoice,canSubscribe,showPushConsent,deviceDetails} from './push-consent.js?v=2.5';
import {auth,FCM_VAPID_KEY} from '../firebase-config.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {getMessaging,getToken,deleteToken,isSupported,onMessage} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-messaging.js';
import {PUSH_API} from './push-config.js';
const key='zad-push-device-v1';const root=new URL('../',import.meta.url);const onHomePage=[root.pathname,root.pathname+'index.html'].includes(location.pathname);let consentRunning=false;let messaging,reg,ui,user,working=false,unsubscribeMessage;
const load=()=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
const save=x=>{if(x)localStorage.setItem(key,JSON.stringify(x));else localStorage.removeItem(key);};
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const info=(s)=>{if(ui)ui.querySelector('[data-status]').textContent=s;};
async function api(path,d,u){const headers={'Content-Type':'application/json'};if(u)headers.Authorization='Bearer '+await u.getIdToken();const r=await fetch(PUSH_API+path,{method:'POST',headers,body:JSON.stringify(d),signal:AbortSignal.timeout(15000)});const j=await r.json();if(!r.ok||!j.ok)throw new Error(j.error||'REQUEST_FAILED');return j;}
async function init(){if(!('Notification'in window)||!('serviceWorker'in navigator)||!await isSupported())throw new Error('UNSUPPORTED');reg=await navigator.serviceWorker.register(new URL('sw.js',root),{scope:root.pathname});await navigator.serviceWorker.ready;messaging=getMessaging();if(!unsubscribeMessage)unsubscribeMessage=onMessage(messaging,()=>{if(user){info('وصل إشعار جديد. راجع جرس الإشعارات.');window.dispatchEvent(new Event('zad:push-received'));}});}
const appleMeet=!!document.getElementById('meetPushSettings')&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
const homeIcon=()=>!!navigator.standalone||matchMedia('(display-mode: standalone)').matches;
function appleState(){
 if(!homeIcon())return 'افتح زاد ميت من أيقونته على الشاشة الرئيسية، مش من تبويب المتصفح. للتثبيت افتح الرابط في Safari ثم مشاركة ← إضافة إلى الشاشة الرئيسية.';
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))return 'إشعارات الآيفون تحتاج iOS 16.4 أو أحدث وفتح زاد ميت من الشاشة الرئيسية.';
 if(Notification.permission==='denied')return 'الإذن مقفول. افتح إعدادات الآيفون ← الإشعارات ← زاد ميت، وفعّل السماح بالإشعارات والأصوات، ثم ارجع هنا.';
 return ''
}
if(appleMeet)window.zadMeetAlertEnabled=uid=>{
 const d=load();return !!uid&&uid===user?.uid&&uid===d?.uid&&d.enabled&&getChoice()==='allow'&&!appleState()&&Notification.permission==='granted'
};
function applePanel(){
 if(!appleMeet||!ui||!user)return;
 const box=document.getElementById('meetPushSettings'),d=load();
 const allowed=window.Notification?.permission==='granted',issue=appleState();
 const active=!issue&&allowed&&d?.uid===user.uid&&d.enabled;
 let tip=ui.querySelector('[data-apple]');
 if(!tip){
  tip=document.createElement('p');tip.dataset.apple='1';tip.style.cssText='padding:10px;border-inline-start:3px solid #efc76a;background:#ffffff0b';
  ui.querySelector('p').after(tip);
  ui.querySelector('h3').textContent='تنبيهات زاد ميت على الآيفون';
  ui.querySelector('p').textContent='استقبل إشعار بدء الحصة حتى لو التطبيق مقفول. الصوت حسب إعدادات الآيفون ووضع التركيز. تقدر تخفي التفاصيل من شاشة القفل بعد التفعيل.';
  const retry=document.createElement('button');retry.type='button';retry.textContent='تجديد تسجيل الجهاز';retry.dataset.renew='1';
  retry.onclick=()=>act(()=>enable(false));ui.querySelector('[data-test]').after(retry);
  if(!active)box.open=true;
 }
 tip.textContent=issue||(active?'الجهاز مسجّل. جرّب إرسال إشعار للتأكد من وصوله.':'اضغط «تفعيل تنبيهات الحصص» ووافق على طلب الآيفون.');
 const toggle=ui.querySelector('[data-toggle]');
 toggle.textContent=active?'إيقاف الإشعارات على هذا الجهاز':'تفعيل تنبيهات الحصص';
 toggle.hidden=!!issue;toggle.disabled=working;
 ui.querySelector('[data-renew]').hidden=!active;
 ui.querySelector('[data-test]').hidden=!active;
 ui.querySelector('[data-details]').disabled=!active||working;
 if(issue)info('');
}
if(appleMeet){
 const refresh=()=>{if(!document.hidden&&user&&!working){render();if(!appleState()&&getChoice()==='allow'&&window.Notification?.permission==='granted'&&!load()?.enabled)applyConsent()}};
 document.addEventListener('visibilitychange',refresh);window.addEventListener('pageshow',refresh);
}
function render(){if(!ui)return;const d=load();const active=!!user&&d?.uid===user.uid&&d.enabled;ui.hidden=!user||onHomePage;ui.querySelector('[data-toggle]').textContent=active?'إيقاف الإشعارات على هذا الجهاز':'تفعيل الإشعارات على هذا الجهاز';ui.querySelector('[data-test]').hidden=!active;ui.querySelector('[data-details]').checked=deviceDetails(d,user?.uid);ui.querySelector('[data-details]').disabled=!active||working;ui.querySelectorAll('button').forEach(b=>b.disabled=working);applePanel();}
async function enable(prompt){if(appleMeet&&appleState())return info(appleState());const u=user;if(!u)throw new Error('LOGIN_REQUIRED');if(prompt){if(!('Notification'in window))throw new Error('UNSUPPORTED');if(await Notification.requestPermission()!=='granted')throw new Error('PERMISSION_DENIED');}if(Notification.permission!=='granted')throw new Error('PERMISSION_DENIED');setChoice('allow');await init();const old=load();if(old?.uid&&old.uid!==u.uid)await revoke();if(!load()){try{await deleteToken(messaging);}catch{}}const existing=load();const d={...(existing||{id:crypto.randomUUID(),secret:secret()}),details:deviceDetails(existing,u.uid)};save({...d,uid:u.uid,enabled:false});const token=await getToken(messaging,{vapidKey:FCM_VAPID_KEY,serviceWorkerRegistration:reg});if(!token||auth.currentUser?.uid!==u.uid)throw new Error('LOGIN_REQUIRED');await api('/subscribe',{id:d.id,secret:d.secret,token,details:d.details===true},u);save({...d,uid:u.uid,enabled:true,updated:Date.now()});info('الإشعارات مفعّلة على هذا الجهاز.');}
async function revoke(){const d=load();if(!d)return;let removed=false;try{await api('/unsubscribe',{id:d.id,secret:d.secret});removed=true;}catch{}try{if(!messaging&&await isSupported())messaging=getMessaging();if(messaging)await deleteToken(messaging);}catch{}if(removed)save(null);else save({...d,enabled:false});}
window.zadPushBeforeLogout=async()=>{await revoke();};
async function act(fn){if(working)return;working=true;render();try{await fn();}catch(err){const map={UNSUPPORTED:'هذا الجهاز أو المتصفح لا يدعم الإشعارات. على آيفون جرّب تثبيت الموقع على الشاشة الرئيسية.',PERMISSION_DENIED:'السماح بالإشعارات غير مفعّل. راجع إعدادات المتصفح.',DEVICE_LIMIT:'وصلت إلى الحد المسموح للأجهزة.',RATE_LIMIT:'حاول مرة أخرى لاحقًا.',FCM_SEND_FAILED:'تعذر إرسال الاختبار. راجع إعدادات الخدمة.'};info(map[err.message]||'تعذر التنفيذ. تأكد من الاتصال وإعداد الخدمة.');}finally{working=false;render();}}
function mount(){if(ui)return;const s=document.createElement('style');s.textContent='.zad-push-box{direction:rtl;margin:16px auto;padding:16px;border:1px solid #c9a84c88;border-radius:16px;background:#172437;color:#f3f4f6;max-width:900px;width:100%;grid-column:1/-1;box-sizing:border-box}.dark .zad-push-box,[data-theme=dark] .zad-push-box{background:#132438;color:#f3f4f6}.zad-push-box h3{margin:0 0 8px}.zad-push-box p{margin:8px 0;line-height:1.7}.zad-push-box button{font:inherit;padding:8px 14px;margin:4px;border:1px solid #c9a84c;border-radius:9px;background:#e6bf62;color:#142033;cursor:pointer}.zad-push-box label{display:block;margin:12px 0;color:inherit}.zad-push-box input{accent-color:#e6bf62}.zad-push-box button:disabled{opacity:.6}.zad-push-box [data-status]{color:#f3f4f6}.zad-push-box[hidden],.zad-push-box [hidden]{display:none!important}';document.head.append(s);ui=document.createElement('section');ui.className='zad-push-box';ui.hidden=true;ui.innerHTML='<h3>🔔 إشعارات الجهاز</h3><p>استقبل تنبيهًا عند وصول إشعار جديد، حتى عند إغلاق صفحة المنصة إذا كان جهازك يدعم ذلك. تظهر التفاصيل افتراضيًا عند تسجيل جهاز جديد. يمكنك إخفاؤها على شاشة القفل بإلغاء تحديد الخيار أدناه.</p><label><input type="checkbox" data-details> عرض عنوان الإشعار ومحتواه على هذا الجهاز (قد يراه من يستخدم الجهاز)</label><button type="button" data-toggle>تفعيل الإشعارات على هذا الجهاز</button><button type="button" data-test hidden>إرسال إشعار تجريبي</button><p data-status role="status" aria-live="polite"></p>';const target=document.querySelector('main')||document.querySelector('.container')||document.body;if(document.getElementById('meetPushSettings'))document.getElementById('meetPushSettings').append(ui);else (document.getElementById('zad-admin-panel-other')||target).prepend(ui);ui.querySelector('[data-details]').onchange=async event=>{const desired=event.target.checked;await act(async()=>{const d=load();if(!d?.enabled||d.uid!==user?.uid){info('فعّل الإشعارات أولًا ثم اختر عرض التفاصيل.');return;}await api('/preferences',{id:d.id,secret:d.secret,details:desired},user);save({...d,details:desired});info(desired?'سيظهر عنوان الإشعار ومحتواه.':'تم إخفاء تفاصيل الإشعارات الجديدة.');});};ui.querySelector('[data-toggle]').onclick=()=>act(async()=>{if(load()?.enabled&&load()?.uid===user?.uid&&(!appleMeet||window.Notification?.permission==='granted')){setChoice('deny');await revoke();info('تم إيقاف الإشعارات على هذا الجهاز.');}else await enable(true);});ui.querySelector('[data-test]').onclick=()=>act(async()=>{const d=load();await api('/test',{id:d.id,secret:d.secret},user);info('قبلت خدمة الإرسال الاختبار. تحقق من ظهور التنبيه.');});}
async function applyConsent(){if(consentRunning||working||!user)return;const choice=getChoice(),d=load();consentRunning=true;try{if(choice==='deny'&&d?.uid===user.uid){await act(()=>revoke());return;}if(canSubscribe(choice,window.Notification?.permission)&&(!d?.enabled||d.uid!==user.uid)){await act(()=>enable(false));}}finally{consentRunning=false;}}
function offerConsent(){showPushConsent(async(choice,permission)=>{if(choice==='deny'){if(load())await act(()=>revoke());}else if(permission==='granted'){await applyConsent();}else if(user){info('لم يتم منح إذن المتصفح. يمكنك تغييره لاحقًا من إعدادات الجهاز.');}});}
function mountWindows(){
 const bridge=window.zadWindowsChat;mount();window.zadPushBeforeLogout=async()=>bridge.beforeLogout();
 const toggle=ui.querySelector('[data-toggle]'),test=ui.querySelector('[data-test]'),details=ui.querySelector('[data-details]');
 ui.querySelector('h3').textContent='🔔 إشعارات تطبيق ويندوز';
 ui.querySelector('p').textContent='استقبل رسائل المحادثات على سطح المكتب طالما التطبيق يعمل بجوار الساعة. يمكنك إخفاء محتوى الرسائل من هنا.';
 function refresh(){const d=bridge.status();ui.hidden=!d.uid||onHomePage;toggle.textContent=d.enabled?'إيقاف الإشعارات على هذا الجهاز':'تفعيل الإشعارات على هذا الجهاز';toggle.disabled=!d.uid;test.hidden=!d.enabled;test.disabled=!d.uid||!d.enabled;details.checked=d.details;details.disabled=!d.uid||!d.enabled;if(d.error)info('تعذر تحديث المحادثات مؤقتًا. ستتم إعادة المحاولة.');else info(d.enabled?'إشعارات رسائل ويندوز مفعّلة.':'الإشعارات متوقفة.');if(onHomePage||d.uid)showPushConsent(choice=>bridge.setEnabled(choice==='allow'));}
 toggle.onclick=()=>{bridge.setEnabled(!bridge.status().enabled);refresh();};details.onchange=e=>bridge.setDetails(e.target.checked);test.onclick=()=>{if(bridge.test())info('تم طلب إشعار تجريبي من ويندوز.');};
 window.addEventListener('zad:windows-notification-state',refresh);refresh();
}
if(window.zadWindowsChat){mountWindows();}else{
mount();if(onHomePage)offerConsent();const pushTab=new URL(location.href).searchParams.get('pushTab');if(pushTab&&['notifications','payments','overview','exam-results','students'].includes(pushTab)){const open=()=>document.querySelector('.teacher-tab[data-tab="'+pushTab+'"]')?.click();if(document.readyState==='complete')open();else window.addEventListener('load',open,{once:true});}onAuthStateChanged(auth,async u=>{user=u;render();if(u&&new URL(location.href).searchParams.get('pushFocus')==='exam-results'){document.getElementById('zad-results-heading')?.scrollIntoView({block:'center'});}const d=load();if(d&&(!u||d.uid!==u.uid)){await revoke();render();}else if(u&&d?.enabled&&getChoice()==='allow'&&window.Notification?.permission==='granted'&&Date.now()-(d.updated||0)>86400000){await act(()=>enable(false));}else if(u&&d?.enabled){try{await init();}catch{info('تعذر تهيئة الإشعارات على هذا الجهاز.');}}render();if(!appleMeet&&(onHomePage||u))offerConsent();if(u&&(!appleMeet||!appleState())){await applyConsent();}});
}

