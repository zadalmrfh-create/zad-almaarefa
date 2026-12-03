(() => {
  'use strict';
  const id = 'G-B57NWNG36P';
  const key = 'zad.analytics.consent.v1';
  const production = location.hostname === 'zadalmrfh-create.github.io' &&
    ['/zad-almaarefa/', '/zad-almaarefa/index.html'].includes(location.pathname);
  if (!production) return;
  const page = 'https://zadalmrfh-create.github.io/zad-almaarefa/';
  const disabled = 'ga-disable-' + id;
  let choice = null;
  try { choice = sessionStorage.getItem(key); } catch (_) {}
  // Never interpret absence of a stored consent as an opt-in.
  const adsOff = {ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  const state = () => ({...adsOff,analytics_storage:choice === 'yes' ? 'granted':'denied'});
  window[disabled] = false;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag(){window.dataLayer.push(arguments);};
  const gtag = window.gtag;
  // Before loading Google scripts, set default denied; cookieless pings only until opt-in.
  gtag('consent','default',{...adsOff,analytics_storage:'denied'});
  if (choice === 'yes') gtag('consent','update',state());
  gtag('js',new Date());
  function safeReferrer() {
    try {
      const host = new URL(document.referrer).hostname.toLowerCase();
      for (const domain of ['facebook.com','instagram.com','youtube.com','tiktok.com','google.com','google.com.eg','t.co']) {
        if (host===domain || host.endsWith('.'+domain)) return 'https://'+domain+'/';
      }
    } catch (_) {}
    return '';
  }
  const config = {send_page_view:false,allow_google_signals:false,
    allow_ad_personalization_signals:false,page_location:page,
    page_title:'Zad Al-Maarefa | Home',page_referrer:safeReferrer(),
    cookie_expires:86400,cookie_update:false};
  const src = new URLSearchParams(location.search).get('utm_source');
  if (['facebook','instagram','tiktok','youtube','google'].includes(src)) {
    config.campaign_source=src;
    config.campaign_medium=src==='google'?'organic':'social';
  }
  gtag('config',id,config);
  gtag('event','page_view',{page_location:page,page_title:config.page_title,page_referrer:config.page_referrer});
  const s=document.createElement('script');
  s.async=true;s.referrerPolicy='no-referrer';
  s.src='https://www.googletagmanager.com/gtag/js?id='+id;
  document.head.appendChild(s);

  // No large popup; keep clear choice available to the visitor at all times.
  const control=document.createElement('button');
  control.type='button';control.textContent='الخصوصية والإحصاءات';
  control.setAttribute('aria-haspopup','dialog');
  control.style.cssText='display:block;position:relative;margin:16px auto;padding:7px 12px;max-width:95%;font:13px/1.6 Arial,sans-serif;border:1px solid #8899a8;border-radius:8px;background:#fff;color:#213747;cursor:pointer';
  const dialog=document.createElement('div');
  dialog.hidden=true;dialog.dir='rtl';dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-label','خيارات الخصوصية والإحصاءات');
  dialog.style.cssText='box-sizing:border-box;position:fixed;inset:auto 12px 70px 12px;z-index:2147483000;max-width:500px;margin:auto;padding:16px;background:#fff;color:#172033;box-shadow:0 10px 40px #0004;border:1px solid #aeb7bf;border-radius:12px;font:14px/1.8 Arial,sans-serif;text-align:right';
  const info=document.createElement('p');
  info.textContent='نستخدم قياسًا محدودًا دون ملفات تعريف ارتباط إحصائية ما لم توافق على القياس الكامل. قد تُرسل إشارات قياس بدون كوكيز إلى Google. يمكنك رفض القياس الاختياري أو تغيير اختيارك هنا. لو عمرك أقل من 18 سنة، ارجع لولي أمرك قبل الموافقة.';
  info.style.margin='0 0 10px';
  function button(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',action);b.style.cssText='padding:6px 10px;margin:3px;border:1px solid #667888;background:#f7fafc;color:#172033;border-radius:8px;font:inherit;cursor:pointer';return b;}
  function select(value){
    choice=value;
    try{sessionStorage.setItem(key,value);}catch(_){}
    gtag('consent','update',state());
    // A full opt-out also blocks further hits, while clearing previously-set analytics cookies needs separate deletion policy.
    window[disabled]=(value==='no');
    dialog.hidden=true;
  }
  dialog.append(info,button('أوافق على القياس الكامل',()=>select('yes')),button('رفض القياس',()=>select('no')),button('إغلاق',()=>{dialog.hidden=true;}));
  control.addEventListener('click',()=>{dialog.hidden=false;});
  document.body.append(control,dialog);
  if(choice==='no')window[disabled]=true;
  document.addEventListener('click',event=>{
    if(window[disabled])return;
    const a=event.target instanceof Element?event.target.closest('a[href]'):null;
    if(!a)return;
    try{const url=new URL(a.href,location.href);if(url.origin===location.origin&&url.pathname==='/zad-almaarefa/sections/booking/index.html')gtag('event','booking_link_click',{page_location:page});}catch(_){}
  });
})();
