/* Works offline. The page itself is fetched fresh when online, so updates arrive on the next open. */
const CACHE = 'silver-__BUILD__';
const ranks = Array.from({ length: 14 }, (_, r) => `art/c${r}.jpg`);
const PRECACHE = ['./', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'art/back.jpg', 'art/back-sm.jpg', 'art/amulet.png', 'art/stars.svg', 'art/sky-start.webp', 'art/sky-table.webp', 'art/sky-start-wide.webp', 'art/sky-table-wide.webp', ...ranks, /* filled in by the build */ __ASSETS__];

self.addEventListener('install', event => {
  /* 'reload' skips the browser's own cache, so replaced images really arrive */
  const fresh = PRECACHE.map(url => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      /* other apps share this github.io address, so only this game's old caches may go */
      .then(keys => Promise.all(keys.filter(k => k.startsWith('silver-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const fresh = request.mode === 'navigate' || request.url.endsWith('style.css');
  if (fresh) {
    event.respondWith(
      fetch(request)
        .then(res => {
          const copy = res.clone();
          void caches.open(CACHE).then(c => c.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request).then(hit => hit ?? caches.match('./'))),
    );
    return;
  }
  event.respondWith(
    caches.match(request).then(hit => hit ?? fetch(request).then(res => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        void caches.open(CACHE).then(c => c.put(request, copy));
      }
      return res;
    })),
  );
});
