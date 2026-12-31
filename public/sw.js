/* CHECKMATE PROTOCOL Service Worker — Cache-First Offline Shell & Engine */
const CACHE_VERSION = 'v1-dev';
const CACHE_PREFIX = 'checkmate-protocol-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

const DEFAULT_PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './engine/stockfish-19-lite-single.js',
  './engine/stockfish-19-lite-single.wasm',
];

const INJECTED_ASSETS = [];
const PRECACHE_URLS = Array.from(
  new Set([
    ...DEFAULT_PRECACHE_URLS,
    ...(Array.isArray(INJECTED_ASSETS) ? INJECTED_ASSETS : []),
  ])
);

function isCriticalUrl(url) {
  return (
    url === './' ||
    url.endsWith('/index.html') ||
    url.endsWith('.js') ||
    url.endsWith('.css') ||
    url.endsWith('.wasm')
  );
}

async function normalizeCachedResponse(url, response) {
  if (!url.endsWith('.wasm')) return response;
  const ct = response.headers.get('content-type') || '';
  if (ct.includes('application/wasm')) return response;
  const headers = new Headers(response.headers);
  headers.set('Content-Type', 'application/wasm');
  const buf = await response.arrayBuffer();
  return new Response(buf, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of PRECACHE_URLS) {
        try {
          const req = new Request(url, { cache: 'reload' });
          const res = await fetch(req);
          if (!res || !res.ok) {
            if (isCriticalUrl(url) && CACHE_VERSION !== 'v1-dev') {
              throw new Error(`Critical precache HTTP error: ${url}`);
            }
            continue;
          }
          const finalRes = await normalizeCachedResponse(url, res);
          await cache.put(url, finalRes);
        } catch (err) {
          if (isCriticalUrl(url) && CACHE_VERSION !== 'v1-dev') {
            throw err;
          }
        }
      }
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return null;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => caches.match('./index.html') || caches.match('./'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: false }).then((cached) => {
      if (cached) return cached;

      return fetch(request).then(async (response) => {
        if (response && response.ok && (response.type === 'basic' || response.type === 'default')) {
          const finalRes = await normalizeCachedResponse(url.pathname, response.clone());
          caches.open(CACHE_NAME).then((cache) => cache.put(request, finalRes));
        }
        return response;
      });
    })
  );
});
