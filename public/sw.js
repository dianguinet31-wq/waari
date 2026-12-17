// Mode hors connexion. VERSION et FILES sont mis à jour par « npm run preparer ».
const VERSION = 'waari-e0236a8905';
const FILES = ["./","admin.html","css/style.css","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","js/admin.js","js/app.js","js/config.js","js/context.js","js/core.js","js/demo.js","js/format.js","js/install.js","js/license.js","js/store.js","js/ui.js","js/views/debts.js","js/views/history.js","js/views/home.js","js/views/more.js","js/views/receipt.js","js/views/sell.js","js/views/stock.js","manifest.webmanifest"];

async function cacheFile(cache, url) {
  const res = await fetch(url, { cache: 'reload' });
  if (!res.ok) throw new Error(`Fichier manquant : ${url}`);
  // Certains hébergeurs redirigent « page.html » : on garde une réponse sans redirection.
  const clean = res.redirected ? new Response(await res.blob(), { headers: res.headers }) : res;
  await cache.put(url, clean);
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => Promise.all(FILES.map((f) => cacheFile(cache, f)))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    let key = request;
    if (request.mode === 'navigate') key = /\/admin(\.html)?$/.test(url.pathname) ? 'admin.html' : './';
    return (await cache.match(key, { ignoreSearch: true })) ?? fetch(request);
  })());
});
