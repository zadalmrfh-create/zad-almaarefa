/* Floating Zad Al-Maarefa install CTA: open the download instructions page. */
(() => {
  'use strict';
  const ROOT = '/zad-almaarefa/';
  const DOWNLOAD = ROOT + 'download/';
  const STYLE_ID = 'zad-download-cta-style';
  const BTN_ID = 'zadPwaInstallButton';
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #zadPwaInstallButton{position:fixed;left:16px;bottom:158px;z-index:9000;display:flex;gap:7px;align-items:center;border:1px solid #f0c86b;border-radius:999px;padding:11px 15px;background:#10283e;color:#fff;text-decoration:none;font:700 14px/1.4 Cairo,Tajawal,Arial,sans-serif;box-shadow:0 5px 20px #0007;cursor:pointer;direction:rtl}
      #zadPwaInstallButton:focus-visible{outline:3px solid #f0c86b;outline-offset:2px}
      @media(max-width:600px){#zadPwaInstallButton{left:10px;bottom:calc(145px + env(safe-area-inset-bottom,0px));padding:10px 12px;font-size:12px}}
    `;
    document.head.appendChild(style);
  }
  const render = () => {
    document.getElementById(BTN_ID)?.remove();
    const link = document.createElement('a');
    link.id = BTN_ID;
    link.href = DOWNLOAD;
    link.textContent = '⬇ تثبيت زاد المعرفة';
    link.setAttribute('aria-label', 'فتح صفحة تحميل تطبيق زاد المعرفة');
    document.body.appendChild(link);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render, { once: true });
  } else render();
})();
