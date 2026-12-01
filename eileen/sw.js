'use strict';
// A tiny bridge for existing home-screen installs. No asset downloads are
// required before this replaces the old cache-first worker.
const LEGACY_ROOT = new URL('./', self.location.href);
const CARD = new URL('card/', LEGACY_ROOT);
const CURRENT_CACHE_PREFIX = 'salia-eileen-artwork-';
function isLegacyDocument(value) {
  const url = new URL(value);
  return url.origin === LEGACY_ROOT.origin &&
    [LEGACY_ROOT.pathname, LEGACY_ROOT.pathname + 'index.html'].includes(url.pathname);
}
function destination(value) {
  const from = new URL(value), to = new URL(CARD);
  to.search = from.search; to.hash = from.hash;
  return to.href;
}
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith('salia-eileen-') && !name.startsWith(CURRENT_CACHE_PREFIX)).map(name => caches.delete(name)));
  await self.clients.claim();
  const windows = await self.clients.matchAll({type:'window'});
  for (const client of windows) if (isLegacyDocument(client.url)) {
    // Navigation must not block activation: it waits for this worker itself.
    client.navigate(destination(client.url)).catch(() => {});
  }
})()));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' || !isLegacyDocument(event.request.url)) return;
  event.respondWith(Promise.resolve(Response.redirect(destination(event.request.url),302)));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});
