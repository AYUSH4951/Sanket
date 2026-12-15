const CACHE_NAME = 'sanket-app-shell-v2';

const FALLBACK_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

function isModelOrWasmAsset(pathname) {
  return pathname.startsWith('/models/') || pathname.endsWith('.wasm');
}

async function getPrecacheUrls() {
  try {
    const response = await fetch('/precache-manifest.json', {
      cache: 'no-store',
    });
    if (!response.ok) return FALLBACK_SHELL_URLS;
    const files = await response.json();
    if (!Array.isArray(files) || files.length === 0) {
      return FALLBACK_SHELL_URLS;
    }
    return Array.from(new Set([...FALLBACK_SHELL_URLS, ...files]));
  } catch {
    return FALLBACK_SHELL_URLS;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = await getPrecacheUrls();
      await Promise.all(
        urls.map(async (url) => {
          try {
            await cache.add(url);
          } catch {
            // Skip individual optional entries that fail during install
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname === '/precache-manifest.json') {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          if (networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put('/index.html', networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedIndex =
            (await caches.match('/index.html')) || (await caches.match('/'));
          return (
            cachedIndex ||
            new Response('Sanket is offline. Reopen from your cached shell.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;

      try {
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        const status = isModelOrWasmAsset(url.pathname) ? 404 : 504;
        return new Response('', { status });
      }
    })(),
  );
});
