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
// Push V1: data-only FCM messages, visible in foreground and background.
// Payload text is deliberately ignored: no names, grades or payment details on a lock screen.
self.addEventListener('push',event=>{let data;try{data=event.data?.json()?.data;}catch{return;}if(data?.zad!=='1')return;const role=['student','teacher','admin'].includes(data.role)?data.role:'student';const tag=/^zad-[a-z0-9-]{1,64}$/.test(data.tag||'')?data.tag:'zad-notice';event.waitUntil(self.registration.showNotification('أكاديمية زاد المعرفة',{body:data.kind==='reminder'?'اقترب موعد حصة. افتح جدولك للاطلاع على التفاصيل.':'لديك إشعار جديد. افتح حسابك لعرض التفاصيل.',icon:new URL('images/favicon-192.png',self.registration.scope).href,tag,data:{zad:true,role}}));});
self.addEventListener('notificationclick',event=>{if(!event.notification.data?.zad)return;event.notification.close();const role=['student','teacher','admin'].includes(event.notification.data.role)?event.notification.data.role:'student';const url=new URL('dashboard/'+role+'/index.html',self.registration.scope).href;event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{const existing=clients.find(c=>c.url===url);if(existing)return existing.focus();return self.clients.openWindow(url);}));});
try {
  importScripts('https://www.gstatic.com/firebasejs/12.18.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/12.18.0/firebase-messaging-compat.js');
  firebase.initializeApp({apiKey:'AIzaSyB0RRPsezMpT1t7SPKAGC2nD7e5JI46Epo',authDomain:'zad-elmarefa.firebaseapp.com',projectId:'zad-elmarefa',storageBucket:'zad-elmarefa.firebasestorage.app',messagingSenderId:'838252439998',appId:'1:838252439998:web:76a1d6e22a057fdd99b1ef'});
  firebase.messaging();
} catch(error) { console.warn('Zad push service unavailable'); }
