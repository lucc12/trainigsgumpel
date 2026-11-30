/* Offline-Cache für TrainigsGumpel. Eigene Dateien: erst Netz (damit Updates ankommen), nach 2,5 s oder offline der Cache.
   Schriften von Google: einmal laden, dann aus dem Cache. Die Version setzt bauen.py automatisch. */
const CACHE = 'tg-__VERSION__';
const SHELL = ['./', 'index.html', 'app.js', 'daten.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('tg-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fromCache(req) {
  return caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./') : undefined));
}

function networkFirst(req) {
  return new Promise(resolve => {
    let settled = false;
    const finish = res => { if (!settled && res) { settled = true; resolve(res); } };
    const timer = setTimeout(() => { fromCache(req).then(finish); }, 2500);
    // no-cache: am HTTP-Zwischenspeicher vorbei bei GitHub nachfragen, damit Updates sofort ankommen
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        clearTimeout(timer);
        finish(res);
      })
      .catch(() => fromCache(req).then(hit => { clearTimeout(timer); finish(hit || Response.error()); }));
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }))
    );
  }
});
