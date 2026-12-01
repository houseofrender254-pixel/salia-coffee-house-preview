'use strict';
const CACHE_PREFIX = 'salia-eileen-artwork-';
const CACHE = CACHE_PREFIX + 'install-v9-20261109';
const ROOT = new URL('./', self.location.href);
const FILES = [
  './', 'index.html', 'styles.css', 'app.js', 'pwa.js', 'pwa.css', 'manifest.webmanifest',
  'eileen-mbugua.vcf', 'assets/salia-logo.svg',
  'assets/sans.ttf', 'assets/serif.ttf', 'assets/salia-artwork-1024.webp', 'assets/salia-artwork-640.webp',
  'assets/qr-card.svg', 'assets/qr-card.png', 'assets/qr-contact.svg', 'assets/qr-contact.png',
  'assets/qr-website.svg', 'assets/qr-website.png', 'assets/app-icon-192.png',
  'assets/app-icon-512.png', 'assets/app-icon-maskable.png', 'assets/apple-touch-icon.png'
];
const URLS = FILES.map(file => new URL(file, ROOT).href);
const ALLOWED = new Set(URLS);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(URLS.map(url => new Request(url, {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE);
    for (const key of previous) await caches.delete(key);
    await self.clients.claim();
    // Older cards do not reload on controllerchange. Refresh only card documents,
    // once per successful upgrade; never touch the storefront or first installs.
    if (previous.length) {
      const windows = await self.clients.matchAll({type:'window'});
      windows.filter(client => {
        const url = new URL(client.url);
        return url.origin === ROOT.origin && [ROOT.pathname, ROOT.pathname + 'index.html'].includes(url.pathname);
      }).forEach(client => {
        // Navigation can wait for activation. Do not make activation wait for it.
        client.navigate(client.url).catch(() => {});
      });
    }
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
  if (event.data?.type === 'CHECK_OFFLINE') event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const ready = (await Promise.all(URLS.map(url => cache.match(url)))).every(Boolean);
    event.source?.postMessage({type:'OFFLINE_STATUS', ready});
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  url.search = ''; url.hash = '';
  if (!ALLOWED.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(event.request, {cache:'no-store',signal:controller.signal});
      if (response.ok) {
        await cache.put(url.href, response.clone());
        return response;
      }
      return (await cache.match(url.href)) || response;
    } catch {
      return (await cache.match(url.href)) || Response.error();
    } finally { clearTimeout(timer); }
  })());
});
