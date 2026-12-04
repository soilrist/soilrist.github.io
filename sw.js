// Ghost Teletext service worker.
// Caches the shell and language bundles on install; serves bundle requests
// stale-while-revalidate; cleans old caches on activate.
// Cache name is bumped only on backward-incompatible bundle format changes
// (the record-separator convention). Incremental content updates are handled
// by the stale-while-revalidate mechanism.
'use strict';

const CACHE_NAME = 'gt-v1';
const SHELL_URLS = ['/index.html', '/sw.js'];
const bundleUrl = (lang) => `/bundle.${lang}.txt`;

// Install: pre-cache the shell and both language bundles.
// skipWaiting() activates the new SW immediately without waiting for open
// tabs to close.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll([...SHELL_URLS, bundleUrl('en'), bundleUrl('ko')])
    )
  );
  self.skipWaiting();
});

// Activate: delete any cache whose key is not CACHE_NAME (old versions).
// clients.claim() takes control of open pages immediately.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Fetch: apply stale-while-revalidate for bundle requests; all other requests
// fall through to the network (index.html is pre-cached by install and served
// by the browser's normal HTTP mechanism for navigation requests).
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const isBundle = url.pathname.startsWith('/bundle.');
  if (isBundle) {
    event.respondWith(staleWhileRevalidate(event.request));
  }
  // Non-bundle requests fall through; no respondWith() means default network.
});

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  // Start a background network fetch regardless of cache state.
  const networkFetch = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => {
      // Silently swallow network errors during background revalidation.
    });
  // Return cached immediately if available; otherwise await the network.
  return cached ?? await networkFetch;
}
