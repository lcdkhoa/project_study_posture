// Hand-written service worker: lets the app open and run offline.
// Bump the number when the caching strategy changes so old caches are dropped.
const CACHE = 'posture-guard-v1';
const SHELL = '/'; // install fails without it
const PRECACHE_OPTIONAL = ['/manifest.webmanifest', '/icons/icon-192.png'];
const CACHE_FIRST_PREFIXES = ['/_next/static/', '/models/', '/mediapipe/', '/audio/', '/icons/'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await cache.add(SHELL);
        // Best effort: one missing file must not fail the whole install
        await Promise.all(PRECACHE_OPTIONAL.map((u) => cache.add(u).catch(() => {})));
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  // Only same-origin GET: never touch the CDN fallback or any other request
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  if (request.mode === 'navigate') {
    // Network first so a new deploy shows up; offline falls back to the cached shell.
    // A fresh 200 for '/' replaces the cached shell so offline launches never go stale.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200 && url.pathname === SHELL) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE).then((cache) => cache.put(SHELL, copy)).catch(() => {}),
            );
          }
          return response;
        })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }

  // Range requests (audio/video seeking) go straight to the network: a 206 cannot be cached
  if (request.headers.has('range')) return;

  if (CACHE_FIRST_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            // Only complete same-origin responses are stored
            if (response.status === 200 && response.type === 'basic') {
              const copy = response.clone();
              event.waitUntil(
                caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {}),
              );
            }
            return response;
          }),
      ),
    );
  }
});
