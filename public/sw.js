// Hand-written service worker: lets the app open and run offline.
// The three placeholders below are filled by scripts/finalize-sw.mjs (npm "postbuild"):
//  - CACHE: hash of every precached file, so each change to app code, audio, manifest
//    or icons gets a new cache name and the old one is deleted on activate;
//  - MODEL_CACHE: hash of the ML models and MediaPipe WASM (kept across ordinary deploys);
//  - PRECACHE_OPTIONAL: manifest, icons, every /_next/static file and every voice clip.
// Never edit the names by hand; dev never registers this file.
const CACHE = 'posture-guard-__BUILD__';
const MODEL_CACHE = 'posture-guard-models-__MODELS__';
const SHELL = '/'; // install fails without it
const PRECACHE_OPTIONAL = /* __PRECACHE__ */ ['/manifest.webmanifest', '/icons/icon-192.png'];
const CACHE_FIRST_PREFIXES = ['/_next/static/', '/models/', '/mediapipe/', '/audio/', '/icons/'];
const MODEL_PREFIXES = ['/models/', '/mediapipe/'];

// Hashed /_next/static files never change, so the HTTP cache is fine; every other URL is
// re-downloaded so a new cache never stores a stale copy from the browser's HTTP cache.
function precacheRequest(url) {
  return url.startsWith('/_next/static/') ? url : new Request(url, { cache: 'reload' });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await cache.add(precacheRequest(SHELL));
        // Best effort: one missing file must not fail the whole install
        await Promise.all(PRECACHE_OPTIONAL.map((u) => cache.add(precacheRequest(u)).catch(() => {})));
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k)),
        ),
      )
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
    const target = MODEL_PREFIXES.some((p) => url.pathname.startsWith(p)) ? MODEL_CACHE : CACHE;
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            // Only complete same-origin responses are stored
            if (response.status === 200 && response.type === 'basic') {
              const copy = response.clone();
              event.waitUntil(
                caches.open(target).then((cache) => cache.put(request, copy)).catch(() => {}),
              );
            }
            return response;
          }),
      ),
    );
  }
});
