(() => {
  'use strict';
  const button = document.getElementById('installBtn');
  const status = document.getElementById('installStatus');
  let promptEvent = null;
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const update = () => {
    if (standalone()) {status.textContent = '✅ تطبيق زاد المعرفة مفتوح بالفعل كوضع تطبيق.';button.hidden = true;return;}
    button.hidden = !promptEvent;
    status.textContent = promptEvent ? '✅ متصفحك يسمح بالتثبيت المباشر. اضغط الزر للتثبيت.' : 'لو زر التثبيت مش ظاهر، اتبع خطوات المتصفح الموضحة فوق.';
  };
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    update();
  });
  button.addEventListener('click', async () => {
    if (!promptEvent) return;
    const event = promptEvent;
    promptEvent = null;
    button.hidden = true;
    try { await event.prompt(); } catch (error) { console.info('Install dialog unavailable:',error); }
    update();
  });
  window.addEventListener('appinstalled', () => { promptEvent = null; update(); });
  update();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/zad-almaarefa/sw.js', {scope:'/zad-almaarefa/'}).catch(() => {});
  }
})();
