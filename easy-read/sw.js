/* Easy Read service worker: caches the app shell so it opens instantly and works offline */
const V = 'easyread-v3', FILES = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'logo.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/util.js', 'js/db.js', 'js/pdfreader.js', 'js/epubreader.js', 'js/main.js', 'js/extras.js',
  'lib/jszip.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'lib/epub.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // dictionary/translate calls go straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
