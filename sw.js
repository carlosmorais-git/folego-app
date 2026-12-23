// Busca sempre a versão nova; sem internet, usa a última salva.
const CACHE = 'folego-v1';
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'manifest.webmanifest', 'vendor/htm-preact.js', 'fonts/bricolage.woff2', 'fonts/figtree.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Em github.io o cache é dividido com seus outros projetos: apaga só os do Fôlego.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('folego-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    try {
      const r = await fetch(e.request.url, { cache: 'no-cache' });
      if (r.ok) c.put(e.request.url, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request.url, { ignoreSearch: true })) || Response.error();
    }
  }));
});
