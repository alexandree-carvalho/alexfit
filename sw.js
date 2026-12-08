const CACHE = 'alexfit-v23';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icon.svg'
];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  const updateOnLoad = event.request.mode === 'navigate' || /\/(?:app\.js|index\.html)$/.test(url.pathname);
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    try {
      if (!updateOnLoad && cached) return cached;
      const response = await fetch(event.request, updateOnLoad ? { cache: 'no-store' } : {});
      if (response.ok) caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
      return response
    } catch {
      return cached || caches.match('./index.html')
    }
  })())
});
