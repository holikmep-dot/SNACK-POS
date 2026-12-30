const CACHE = 'snackpos-v3';
const FILES = ['./','index.html','manifest.webmanifest','css/app.css','js/app.js','js/db/db.js','js/domain/rules.js','js/ui/views.js','js/services.js','vendor/zxing.min.js','vendor/dexie.min.js','vendor/bootstrap.min.css','icons/192.png','icons/512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n))))));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))));
