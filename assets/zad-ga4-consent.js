(() => {
  'use strict';
  const id = 'G-B57NWNG36P';
  const key = 'zad.analytics.consent.v1';
  const production = location.hostname === 'zadalmrfh-create.github.io' &&
    ['/zad-almaarefa/', '/zad-almaarefa/index.html'].includes(location.pathname);
  if (!production) return;
  const page = 'https://zadalmrfh-create.github.io/zad-almaarefa/';
  const disabled = 'ga-disable-' + id;
  let choice = null, loaded = false;
  try { choice = sessionStorage.getItem(key); } catch (_) {}
  window[disabled] = true;
  function gtag() { window.dataLayer.push(arguments); }
  const adsOff = {ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  function safeReferrer() {
    try {
      const host = new URL(document.referrer).hostname.toLowerCase();
      for (const domain of ['facebook.com','instagram.com','youtube.com','google.com','google.com.eg','t.co']) {
        if (host === domain || host.endsWith('.' + domain)) return 'https://' + domain + '/';
      }
    } catch (_) {}
    return '';
  }
  function enable() {
    if (choice !== 'yes') return;
    window[disabled] = false;
    if (loaded) {
      gtag('consent','update',{...adsOff,analytics_storage:'granted'});
      return;
    }
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || gtag;
    gtag('consent','default',{...adsOff,analytics_storage:'denied'});
    gtag('consent','update',{...adsOff,analytics_storage:'granted'});
    gtag('js',new Date());
    const config = {send_page_view:false,allow_google_signals:false,
      allow_ad_personalization_signals:false,page_location:page,
      page_title:'Zad Al-Maarefa | Home',page_referrer:safeReferrer(),cookie_expires:86400,cookie_update:false};
    const src = new URLSearchParams(location.search).get('utm_source');
    if (['facebook','instagram','youtube','google'].includes(src)) {
      config.campaign_source=src;
      config.campaign_medium=src==='google'?'organic':'social';
    }
    gtag('config',id,config);
    gtag('event','page_view',{page_location:page,page_title:config.page_title,page_referrer:config.page_referrer});
    const s = document.createElement('script');
    s.async = true;
    s.referrerPolicy = 'no-referrer';
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(s);
  }
  const box = document.createElement('aside');
  box.setAttribute('aria-label','خيارات إحصاءات الموقع');
  box.dir = 'rtl';
  box.style.cssText = 'box-sizing:border-box;margin:12px auto;padding:12px 16px;max-width:900px;border:1px solid #d9dee5;border-radius:10px;background:#fff;color:#172033;font:14px/1.7 Arial,sans-serif;text-align:right;';
  const msg = document.createElement('p');
  msg.style.margin = '0 0 8px';
  msg.textContent = 'هل تسمح بإحصاءات Google Analytics الاختيارية لقياس زيارات الصفحة العامة؟ قد تُستخدم ملفات تعريف الارتباط ومعرّفات المتصفح. لا يتغير استخدامك للموقع إذا رفضت. للطلاب دون 18 عامًا: يرجى الرجوع إلى ولي الأمر قبل الموافقة.';
  function button(label) {
    const b = document.createElement('button');
    b.type='button'; b.textContent=label;
    b.style.cssText='padding:7px 12px;border:1px solid #5b6675;border-radius:7px;background:#fff;color:#172033;margin:3px;font:inherit;cursor:pointer';
    return b;
  }
  const yes = button('أوافق على الإحصاءات');
  const no = button('رفض الإحصاءات');
  const settings = button('إعدادات الخصوصية والإحصاءات');
  settings.style.display='block'; settings.style.margin='12px auto';
  function setChoice(value) {
    choice=value;
    try { sessionStorage.setItem(key,value); } catch (_) {}
    if (value==='yes') enable();
    else {
      window[disabled]=true;
      if (loaded) gtag('consent','update',{...adsOff,analytics_storage:'denied'});
    }
    box.hidden=true;
  }
  yes.addEventListener('click',()=>setChoice('yes'));
  no.addEventListener('click',()=>setChoice('no'));
  settings.addEventListener('click',()=>{box.hidden=false;box.scrollIntoView({block:'nearest'});yes.focus();});
  box.append(msg,yes,no);
  document.body.prepend(box);
  document.body.append(settings);
  if (choice==='yes') {box.hidden=true; enable();}
  else if (choice==='no') box.hidden=true;
  document.addEventListener('click',event=>{
    if (choice!=='yes'||!loaded) return;
    const a=event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!a) return;
    try {
      const url=new URL(a.href,location.href);
      if (url.origin===location.origin&&url.pathname==='/zad-almaarefa/sections/booking/index.html') {
        gtag('event','booking_link_click',{page_location:page});
      }
    } catch (_) {}
  });
})();
