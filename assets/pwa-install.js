/* Zad Al-Maarefa install UI - PWA installation is controlled by the browser. */
(() => {
  'use strict';
  if (!window.isSecureContext) return;
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/zad-almaarefa/sw.js', {scope:'/zad-almaarefa/'}).catch(err => {
        console.warn('Zad PWA service worker registration failed:', err);
      });
    }, {once:true});
  }
  const installed = () => window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  if (installed()) return;
  let deferredPrompt = null;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(navigator.userAgent);
  const safari = /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Chromium|Edg/i.test(navigator.userAgent);

  const css = document.createElement('style');
  css.textContent = `
    #zadPwaInstallButton{position:fixed;left:18px;bottom:18px;z-index:900;display:flex;align-items:center;gap:8px;border:1px solid #f0c86b;border-radius:999px;padding:11px 17px;background:#10283e;color:#fff;font:700 14px/1.4 Cairo,Tajawal,Arial,sans-serif;box-shadow:0 5px 20px #0007;cursor:pointer;direction:rtl}
    #zadPwaInstallButton:hover,#zadPwaInstallButton:focus-visible{background:#19485a;outline:2px solid #f0c86b;outline-offset:2px}
    #zadPwaInstallButton[hidden],#zadPwaDialog[hidden]{display:none!important}
    #zadPwaDialog{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:rgba(4,13,25,.75);font-family:Cairo,Tajawal,Arial,sans-serif;direction:rtl}
    #zadPwaPanel{background:#fff;color:#14243a;width:min(440px,100%);padding:22px;border-radius:18px;box-shadow:0 16px 45px #0006;border:2px solid #ddbd62;text-align:right}
    #zadPwaPanel h2{margin:0 0 8px;font-size:21px;font-weight:800}
    #zadPwaPanel p{margin:0 0 14px;font-size:15px;line-height:1.9}
    #zadPwaPanel button{border-radius:9px;border:1px solid #173f53;padding:9px 17px;cursor:pointer;background:#173f53;color:white;font:700 14px Cairo,Tajawal,Arial,sans-serif}
    #zadPwaPanel ol{padding-right:22px;line-height:2}
    @media(max-width:600px){#zadPwaInstallButton{left:10px;bottom:calc(12px + env(safe-area-inset-bottom,0px));padding:9px 12px;font-size:12px}}
  `;
  document.head.append(css);
  const button = document.createElement('button');
  button.id = 'zadPwaInstallButton';
  button.type = 'button';
  button.setAttribute('aria-label','تثبيت تطبيق زاد المعرفة على هذا الجهاز');
  button.textContent = '⬇ تثبيت زاد المعرفة';
  const dialog = document.createElement('div');
  dialog.id = 'zadPwaDialog';
  dialog.hidden = true;
  dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-modal','true');
  dialog.setAttribute('aria-labelledby','zadPwaTitle');
  const panel = document.createElement('section');
  panel.id = 'zadPwaPanel';
  const title = document.createElement('h2');
  title.id = 'zadPwaTitle';
  title.textContent = 'تثبيت زاد المعرفة';
  const message = document.createElement('p');
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'إغلاق';
  let previousFocus = null;
  const hide = () => {dialog.hidden=true; previousFocus?.focus?.();};
  close.addEventListener('click', hide);
  dialog.addEventListener('click', e => {if(e.target===dialog) hide();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.hidden)hide();});
  panel.append(title,message,close);
  dialog.append(panel);
  document.body.append(button,dialog);
  const show = (html) => {
    previousFocus = document.activeElement;
    message.textContent = html;
    dialog.hidden = false;
    close.focus();
  };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    button.hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    button.hidden = true;
    hide();
  });
  button.addEventListener('click',async()=>{
    if(installed()){button.hidden=true;return;}
    if(deferredPrompt){
      const prompt = deferredPrompt;
      deferredPrompt = null;
      try {
        await prompt.prompt();
        const result = await prompt.userChoice;
        if (result?.outcome !== 'accepted') show('يمكنك تثبيت زاد المعرفة لاحقًا من قائمة المتصفح.');
      } catch (_) {show('استخدم قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».');}
      return;
    }
    if(isIOS) {
      show(safari ? 'من Safari اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية» (Add to Home Screen)، وبعدها «إضافة».' : 'على iPhone أو iPad افتح الموقع في Safari أو قائمة مشاركة المتصفح، ثم اختر «إضافة إلى الشاشة الرئيسية» واضغط «إضافة».');
    } else if(isAndroid) {
      show('افتح قائمة المتصفح ⋮ ثم اختَر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إن لم يظهر الخيار، جرّب Chrome أو Samsung Internet.');
    } else {
      show('على Chrome أو Edge افتح قائمة المتصفح ⋮ ثم اختر «تثبيت زاد المعرفة» أو «تثبيت الصفحة كتطبيق». على Safari في Mac استخدم File ← Add to Dock. بعض المتصفحات لا تدعم تثبيت التطبيق.');
    }
  });
})();
