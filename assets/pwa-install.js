/* Zad Al-Maarefa PWA: show direct-install CTA only when the browser can prompt. */
(() => {
  'use strict';
  if (!window.isSecureContext) return;
  const ROOT = '/zad-almaarefa/';
  const installed = () => window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(ROOT + 'sw.js', {scope: ROOT}).catch(console.warn);
  }
  if (installed()) return;

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let readyPrompt = null;
  const css = document.createElement('style');
  css.textContent = `
    #zadPwaInstallButton{position:fixed;left:16px;bottom:158px;z-index:9000;display:flex;gap:7px;align-items:center;border:1px solid #f0c86b;border-radius:999px;padding:11px 15px;background:#10283e;color:#fff;font:700 14px/1.4 Cairo,Tajawal,Arial,sans-serif;box-shadow:0 5px 20px #0007;cursor:pointer;direction:rtl}
    #zadPwaInstallButton[hidden],#zadPwaDialog[hidden]{display:none!important}
    #zadPwaInstallButton:focus-visible{outline:3px solid #f0c86b;outline-offset:2px}
    #zadPwaDialog{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:16px;background:#071726b8;direction:rtl;font-family:Cairo,Tajawal,Arial,sans-serif}
    #zadPwaPanel{width:min(440px,100%);background:white;color:#12263b;border:2px solid #edc05a;border-radius:18px;padding:22px;box-shadow:0 14px 42px #0006}
    #zadPwaPanel h2{margin:0 0 12px;font-size:21px}#zadPwaPanel p{line-height:2;font-size:15px}
    #zadPwaPanel button{padding:9px 20px;background:#14384b;color:white;border:0;border-radius:10px;cursor:pointer}
    @media(max-width:600px){#zadPwaInstallButton{left:10px;bottom:calc(145px + env(safe-area-inset-bottom,0px));padding:10px 12px;font-size:12px}}
  `;
  document.head.append(css);

  const button = document.createElement('button');
  button.id = 'zadPwaInstallButton';
  button.type = 'button';
  button.hidden = true;
  button.textContent = '⬇ تثبيت زاد المعرفة';
  button.setAttribute('aria-label', 'تثبيت تطبيق زاد المعرفة');

  const dialog = document.createElement('div');
  dialog.id = 'zadPwaDialog';
  dialog.hidden = true;
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.innerHTML = '<div id="zadPwaPanel"><h2>إضافة زاد المعرفة للشاشة الرئيسية</h2><p>على iPhone وiPad، اضغط مشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية» ثم «إضافة». لا يسمح iOS بإظهار نافذة التثبيت مباشرة من زر داخل الصفحة.</p><button type="button">إغلاق</button></div>';
  dialog.querySelector('button').addEventListener('click', () => { dialog.hidden = true; button.focus(); });
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') dialog.hidden = true; });

  const attach = () => {
    if (document.getElementById(button.id)) return;
    document.body.append(button, dialog);
    if (isIOS) button.hidden = false;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach, {once: true});
  else attach();

  // Chrome and Edge dispatch this only when the app is installable.
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    readyPrompt = event;
    button.hidden = false;
  });
  button.addEventListener('click', async () => {
    if (isIOS) { dialog.hidden = false; return; }
    if (!readyPrompt) { button.hidden = true; return; }
    const event = readyPrompt;
    readyPrompt = null;
    button.hidden = true;
    try {
      // This must run as part of the user's click; do not await before prompt().
      const choice = await event.prompt();
      if (choice && choice.outcome === 'dismissed') {
        // Browser may offer installation again after a later visit.
      }
    } catch (error) { console.warn('PWA install prompt not available:', error); }
  });
  window.addEventListener('appinstalled', () => { readyPrompt = null; button.hidden = true; dialog.hidden = true; });
})();
