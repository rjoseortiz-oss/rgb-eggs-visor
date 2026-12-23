const shellCache = 'rgb-eggs-shell-v6';
const shell = ['/', '/styles.css?v=6', '/app.mjs?v=6', '/card-effects.mjs', '/random-join.mjs', '/app.webmanifest', '/assets/icon-180.png', '/assets/icon-192.png', '/assets/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(shellCache).then(cache => cache.addAll(shell.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('rgb-eggs-shell-') && key !== shellCache).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/')));
  } else if (shell.includes(url.pathname + url.search)) {
    event.respondWith(caches.open(shellCache).then(cache => cache.match(request)).then(cached => cached ?? fetch(request)));
  }
});
