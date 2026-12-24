/* Zad Al-Maarefa: cache only a public offline notice, never private student content. */
const OFFLINE_CACHE = 'zad-offline-page-v1';
const OFFLINE_URL = '/zad-almaarefa/offline.html';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then(cache => cache.add(OFFLINE_URL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('zad-offline-page-') && key !== OFFLINE_CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/zad-almaarefa/')) return;
  event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
});
// Data-only FCM notifications. Details are included only with device opt-in.
const routes={student:{notifications:'notifications',bookings:'bookings',payments:'payments',schedule:'schedule',exams:'notifications',library:'notifications',users:'notifications',chat:'chat'},teacher:{notifications:'notifications',bookings:'notifications',payments:'payments',schedule:'overview',exams:'exam-results',library:'notifications',users:'students',chat:'chat'},admin:{notifications:'other',bookings:'bookings',payments:'payments',schedule:'content',exams:'exams',library:'library',users:'users',chat:'chat'}};
const roleFor=x=>Object.hasOwn(routes,x)?x:'student';
const sectionFor=(role,section)=>section==='meet'?'meet':Object.hasOwn(routes[role],section)?section:'notifications';
self.addEventListener('push',event=>{let data;try{data=event.data?.json()?.data;}catch{return;}if(data?.zad!=='1')return;const role=roleFor(data.role);const tag=/^zad-[a-z0-9-]{1,64}$/.test(data.tag||'')?data.tag:'zad-notice';const show=data.details==='1';const title=show&&typeof data.title==='string'?data.title.slice(0,100):'أكاديمية زاد المعرفة';const body=show&&typeof data.body==='string'?data.body.slice(0,500):data.kind==='meet'?'لديك حصة في زاد ميت. افتح التطبيق للاطلاع على الموعد.':data.kind==='reminder'?'اقترب موعد حصة. افتح جدولك للاطلاع على التفاصيل.':'لديك إشعار جديد. افتح حسابك لعرض التفاصيل.';const call=data.kind==='meet'&&/^zad-call-[a-f0-9-]{36}$/.test(tag);
const options={body:call&&!show?'بدأ موعد الحصة. اضغط لفتح زاد ميت.':body,icon:new URL(data.kind==='meet'?'dashboard/meet/apple-touch-icon.png':'images/favicon-192.png',self.registration.scope).href,tag,data:{zad:true,role,section:sectionFor(role,data.section)}};
if(call)Object.assign(options,{silent:false,renotify:true,requireInteraction:true});
event.waitUntil(self.registration.showNotification(call&&!show?'زاد ميت':title,options));});
self.addEventListener('notificationclick',event=>{if(!event.notification.data?.zad)return;event.notification.close();const role=roleFor(event.notification.data.role),section=sectionFor(role,event.notification.data.section);const url=new URL('dashboard/'+role+'/index.html',self.registration.scope);const tab=routes[role][section];if(section==='meet')url.href=new URL('dashboard/meet/',self.registration.scope).href;else if(section==='chat')url.searchParams.set('chat','1');else if(role==='admin')url.hash='panel-'+tab;else if(section==='library')url.href=new URL('sections/library.html',self.registration.scope).href;else if(role==='student'){url.searchParams.set('tab',tab);if(section==='exams')url.searchParams.set('pushFocus','exam-results');}else url.searchParams.set('pushTab',tab);event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{const existing=clients.find(c=>c.url===url.href);if(existing)return existing.focus();return self.clients.openWindow(url.href);}));});
try {
  importScripts('https://www.gstatic.com/firebasejs/12.18.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/12.18.0/firebase-messaging-compat.js');
  firebase.initializeApp({apiKey:'AIzaSyB0RRPsezMpT1t7SPKAGC2nD7e5JI46Epo',authDomain:'zad-elmarefa.firebaseapp.com',projectId:'zad-elmarefa',storageBucket:'zad-elmarefa.firebasestorage.app',messagingSenderId:'838252439998',appId:'1:838252439998:web:76a1d6e22a057fdd99b1ef'});
  firebase.messaging();
} catch(error) { console.warn('Zad push service unavailable'); }

