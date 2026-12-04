/* Zad Al-Maarefa PWA: no response caching, to protect up-to-date student data. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
