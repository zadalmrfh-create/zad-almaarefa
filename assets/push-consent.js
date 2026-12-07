// The site's own consent dialog is mandatory to answer, not mandatory to allow.
export const CONSENT_KEY='zad-push-consent-v1';
let memoryChoice='';
export function getChoice(){try{return localStorage.getItem(CONSENT_KEY)||memoryChoice;}catch{return memoryChoice;}}
export function setChoice(value){memoryChoice=value;try{localStorage.setItem(CONSENT_KEY,value);}catch{}}
export function deviceDetails(device,uid){return !(uid&&device?.uid===uid&&device.details===false);}
export function needsChoice(choice){return choice!=='allow'&&choice!=='deny';}
export function canSubscribe(choice,permission){return choice==='allow'&&permission==='granted';}
export function showPushConsent(onDecision){
 if(!needsChoice(getChoice())||document.getElementById('zad-push-consent'))return;
 const dialog=document.createElement('dialog');dialog.id='zad-push-consent';dialog.dir='rtl';dialog.setAttribute('aria-labelledby','zad-push-consent-title');
 dialog.innerHTML=`<div class="zpc-icon" aria-hidden="true">🔔</div><h2 id="zad-push-consent-title">السماح بالإشعارات</h2><p>استقبل رسائل المحادثات ومواعيد الحصص والتحديثات المهمة من زاد المعرفة حتى عند إغلاق الصفحة، على الأجهزة المدعومة.</p><p class="zpc-note">يمكنك الرفض ومتابعة استخدام المنصة، أو تغيير اختيارك لاحقًا من إعدادات حسابك. عند السماح، يظهر عنوان الإشعار ومحتواه افتراضيًا على هذا الجهاز وقد يراه من يستخدمه. يمكنك إخفاء التفاصيل من إعدادات إشعارات الجهاز.</p><div class="zpc-actions"><button type="button" data-allow>سماح</button><button type="button" data-deny>رفض</button></div>`;
 if(window.zadWindowsChat){dialog.querySelector('p').textContent='استقبل رسائل المحادثات على سطح مكتب ويندوز طالما التطبيق يعمل بجوار الساعة. يمكنك إيقاف الإشعارات في أي وقت.';}
 const css=document.createElement('style');css.textContent=`#zad-push-consent{box-sizing:border-box;width:min(440px,calc(100% - 28px));max-height:90dvh;overflow:auto;text-align:center;background:#152337;color:#f6f2e9;border:1px solid #d5b65c;border-radius:22px;padding:28px 24px;font:inherit;box-shadow:0 20px 90px #0009;z-index:2147483647}#zad-push-consent::backdrop{background:#07111cbd}#zad-push-consent .zpc-icon{font-size:40px;margin:0 auto 12px}#zad-push-consent h2{font-size:24px;font-weight:800;color:#f1ce74;margin:0 0 12px}#zad-push-consent p{line-height:1.8;margin:8px 0 14px}#zad-push-consent .zpc-note{font-size:13px;color:#cbd5e1}#zad-push-consent .zpc-actions{display:flex;gap:12px}#zad-push-consent button{flex:1;min-height:46px;border:1px solid #d5b65c;border-radius:12px;padding:8px 14px;font:inherit;font-weight:700;cursor:pointer}#zad-push-consent [data-allow]{background:#e7c568;color:#142033}#zad-push-consent [data-deny]{background:#233449;color:#fff}#zad-push-consent button:focus-visible{outline:3px solid #fff;outline-offset:3px}`;document.head.append(css);document.body.append(dialog);
 dialog.addEventListener('cancel',e=>e.preventDefault());
 let chosen=false;
 async function decide(value){if(chosen)return;chosen=true;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);let permission='unsupported';if(value==='allow'&&window.zadWindowsChat){permission='native';}else if(value==='allow'&&'Notification'in window){try{permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;}catch{permission='denied';}}setChoice(value);dialog.close();dialog.remove();css.remove();await onDecision?.(value,permission);}
 dialog.querySelector('[data-allow]').addEventListener('click',()=>void decide('allow'));
 dialog.querySelector('[data-deny]').addEventListener('click',()=>void decide('deny'));
 dialog.showModal();
}
