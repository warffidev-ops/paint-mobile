/* Карманный Paint: offline cache.
   Bump V whenever any app file changes, so phones pick up the new version. */
const V = 'paint-v1';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(V)
      .then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === location.origin) { e.respondWith(page(r)); return; }
  if (u.origin === location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(asset(e, r));
});

/* The page itself: network first (fresh version when online), cache when offline or slow. */
async function page(r) {
  const c = await caches.open(V);
  try {
    const res = await Promise.race([
      fetch(r),
      new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3500))
    ]);
    if (res.ok && !res.redirected) c.put('index.html', res.clone());
    return res;
  } catch (_) {
    return (await c.match('index.html')) || (await c.match('./')) || Response.error();
  }
}

/* Icons, manifest, fonts: answer from cache at once, refresh it in the background. */
async function asset(e, r) {
  const c = await caches.open(V);
  const hit = await c.match(r);
  const net = fetch(r).then(res => {
    if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
    return res;
  }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
}
