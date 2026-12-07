import fs from 'node:fs';
import path from 'node:path';
const edits=new Map();
const get=f=>fs.readFileSync(f,'utf8');
function replace(s,a,b){if(s.includes(b))return s;if(!s.includes(a))throw Error('Expected V2.4 snippet not found: '+a.slice(0,100));return s.replace(a,b);}
const consent='assets/push-consent.js';let c=get(consent);
c=replace(c,"if(value==='allow'&&'Notification'in window)","if(value==='allow'&&window.zadWindowsChat){permission='native';}else if(value==='allow'&&'Notification'in window)");
c=replace(c,"const css=document.createElement('style');css.textContent=", "if(window.zadWindowsChat){dialog.querySelector('p').textContent='استقبل رسائل المحادثات على سطح مكتب ويندوز طالما التطبيق يعمل بجوار الساعة. يمكنك إيقاف الإشعارات في أي وقت.';}\n const css=document.createElement('style');css.textContent=");edits.set(consent,c);
const settings='assets/push-settings.js';let s=get(settings);
s=replace(s,"./push-consent.js?v=2.4","./push-consent.js?v=2.5");
const anchor="mount();if(onHomePage)offerConsent();";
const native=`function mountWindows(){
 const bridge=window.zadWindowsChat;mount();window.zadPushBeforeLogout=async()=>bridge.beforeLogout();
 const toggle=ui.querySelector('[data-toggle]'),test=ui.querySelector('[data-test]'),details=ui.querySelector('[data-details]');
 ui.querySelector('h3').textContent='🔔 إشعارات تطبيق ويندوز';
 ui.querySelector('p').textContent='استقبل رسائل المحادثات على سطح المكتب طالما التطبيق يعمل بجوار الساعة. يمكنك إخفاء محتوى الرسائل من هنا.';
 function refresh(){const d=bridge.status();ui.hidden=!d.uid||onHomePage;toggle.textContent=d.enabled?'إيقاف الإشعارات على هذا الجهاز':'تفعيل الإشعارات على هذا الجهاز';toggle.disabled=!d.uid;test.hidden=!d.enabled;test.disabled=!d.uid||!d.enabled;details.checked=d.details;details.disabled=!d.uid||!d.enabled;if(d.error)info('تعذر تحديث المحادثات مؤقتًا. ستتم إعادة المحاولة.');else info(d.enabled?'إشعارات رسائل ويندوز مفعّلة.':'الإشعارات متوقفة.');if(onHomePage||d.uid)showPushConsent(choice=>bridge.setEnabled(choice==='allow'));}
 toggle.onclick=()=>{bridge.setEnabled(!bridge.status().enabled);refresh();};details.onchange=e=>bridge.setDetails(e.target.checked);test.onclick=()=>{if(bridge.test())info('تم طلب إشعار تجريبي من ويندوز.');};
 window.addEventListener('zad:windows-notification-state',refresh);refresh();
}
if(window.zadWindowsChat){mountWindows();}else{
mount();if(onHomePage)offerConsent();`;
s=replace(s,anchor,native);if(!s.endsWith('\n}\n'))s=s.trimEnd()+'\n}\n';edits.set(settings,s);
const chat='assets/chat-panel.js';let h=get(chat);
h=replace(h,'async function sync(force=false)',"let nativeChatTarget=new URL(location.href).searchParams.get('chatThread');\nasync function sync(force=false)");
h=replace(h,'threads=j.threads;drawThreads();if(id&&current?.id===id&&j.conversation)',"threads=j.threads;drawThreads();window.zadWindowsChat?.observe(threads,user?.uid);if(nativeChatTarget&&dialog.open){const target=threads.find(t=>t.id===nativeChatTarget);nativeChatTarget=null;const clean=new URL(location.href);clean.searchParams.delete('chatThread');history.replaceState(null,'',clean);if(target){await select(target);return;}}if(id&&current?.id===id&&j.conversation)");edits.set(chat,h);
for(const f of ['index.html','dashboard/admin/index.html','dashboard/student/index.html','dashboard/teacher/index.html']){let a=get(f);a=replace(a,'push-settings.js?v=2.4-preview','push-settings.js?v=2.5-windows');a=replace(a,'chat-panel.js?v=2.3-home','chat-panel.js?v=2.5-windows');edits.set(f,a);}
const backup='.zad-windows-v25-backup';for(const [f,v] of edits){if(get(f)===v)continue;const target=path.join(backup,f);fs.mkdirSync(path.dirname(target),{recursive:true});if(!fs.existsSync(target))fs.copyFileSync(f,target);fs.writeFileSync(f,v);}
console.log('Windows notifications V2.5 website integration installed. Browser FCM unchanged.');
