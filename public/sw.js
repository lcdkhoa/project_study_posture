// Hand-written service worker: lets the app open and run offline.
// Bump the number when the caching strategy changes so old caches are dropped.
const CACHE = 'posture-guard-v1';
const PRECACHE = ['/', '/manifest.webmanifest', '/icons/icon-192.png'];
const CACHE_FIRST_PREFIXES = ['/_next/static/', '/models/', '/mediapipe/', '/audio/', '/icons/'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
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
    // Network first so a new deploy shows up; offline falls back to the cached shell
    event.respondWith(fetch(request).catch(() => caches.match('/')));
    return;
  }

  if (CACHE_FIRST_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
