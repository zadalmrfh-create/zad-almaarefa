/* Zad Al-Maarefa: always-visible download-page link. */
(() => {
  'use strict';
  const ROOT = '/zad-almaarefa/';
  if (window.isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(ROOT + 'sw.js', { scope: ROOT }).catch(console.warn);
  }

  const css = document.createElement('style');
  css.textContent = `
    #zadPwaInstallButton{position:fixed;left:16px;bottom:158px;z-index:9000;display:flex;gap:7px;align-items:center;border:1px solid #f0c86b;border-radius:999px;padding:11px 15px;background:#10283e;color:#fff;text-decoration:none;font:700 14px/1.4 Cairo,Tajawal,Arial,sans-serif;box-shadow:0 5px 20px #0007;cursor:pointer;direction:rtl}
    #zadPwaInstallButton:focus-visible{outline:3px solid #f0c86b;outline-offset:2px}
    @media(max-width:600px){#zadPwaInstallButton{left:10px;bottom:calc(145px + env(safe-area-inset-bottom,0px));padding:10px 12px;font-size:12px}}
  `;
  document.head.append(css);

  const attach = () => {
    const oldButton = document.getElementById('zadPwaInstallButton');
    if (oldButton) oldButton.remove();
    const button = document.createElement('a');
    button.id = 'zadPwaInstallButton';
    button.href = ROOT + 'download/';
    button.textContent = '⬇ تثبيت زاد المعرفة';
    button.setAttribute('aria-label', 'انتقل إلى صفحة تحميل وتثبيت زاد المعرفة');
    document.body.append(button);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach, {once:true});
  else attach();
})();
