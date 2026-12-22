const CACHE_NAME = 'vorba-shell-v2.0.0';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './lessons.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('vorba-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isMutable = req.mode === 'navigate' ||
                    url.pathname.endsWith('.html') ||
                    url.pathname.endsWith('.json') ||
                    url.pathname.endsWith('/');

  if (isMutable) {
    // Network-first with fast 3s timeout, falling back to cache for instant offline use
    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            caches.match(req).then((cached) => {
              if (cached && !settled) {
                settled = true;
                resolve(cached);
              }
            });
          }
        }, 3000);

        fetch(req)
          .then((res) => {
            clearTimeout(timer);
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            if (!settled) {
              settled = true;
              resolve(res);
            }
          })
          .catch(() => {
            clearTimeout(timer);
            caches.match(req).then((cached) => {
              if (!settled) {
                settled = true;
                resolve(cached || caches.match('./index.html'));
              }
            });
          });
      })
    );
    return;
  }

  // Cache-first for static icons & images
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
