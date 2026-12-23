// Viloa web service worker — fast repeat loads, no loading wait.
// 1) Binary assets (fonts/icons) GitHub par base64 text me hain: decode karke
//    cache-first serve karo, dobara download/decode nahi.
// 2) App bundle (main.dart.js/bootstrap/index) stale-while-revalidate:
//    cache se turant khule, peeche naya version aa jaye to agle load par lage.
// 3) version.json hamesha network se (update check fresh rahe).
const CACHE = 'viloa-v3';
const MEDIA_CACHE = 'viloa-media-v1';
const TYPES = {
  '.png': 'image/png',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.bin': 'application/octet-stream'
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Purana cache tha matlab user purane bundle par atka tha: naya SW
  // lete hi page ek baar khud reload, warna is baar bhi purana hi
  // dikhta aur update agle khulne par lagta.
  let hadOld = false;
  for (const k of await caches.keys()) {
    if (k !== CACHE && k !== MEDIA_CACHE) { hadOld = true; await caches.delete(k); }
  }
  await self.clients.claim();
  if (hadOld) {
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      if (client.url.includes('/viloa/')) client.navigate(client.url);
    }
  }
})()));

async function decodedAsset(url, ext) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url.pathname);
  if (hit) return hit;
  const res = await fetch(url.pathname + '.b64');
  if (!res.ok) return fetch(url.href);
  const b64 = (await res.text()).trim();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const out = new Response(bytes, {
    headers: { 'Content-Type': TYPES[ext], 'Cache-Control': 'public, max-age=31536000, immutable' }
  });
  cache.put(url.pathname, out.clone());
  return out;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  // Update atka rehta tha: background fetch HTTP cache (GitHub max-age
  // 600) se purana bundle le aata tha aur page ko pata hi nahi chalta
  // tha. Ab hamesha fresh check, aur naya bundle mile to page ko bolo
  // ek baar reload kare — update khud lag jayega.
  const network = fetch(request, { cache: 'no-store' }).then(async (res) => {
    if (res.ok) {
      const changed = hit && (
        res.headers.get('etag') !== hit.headers.get('etag') ||
        res.headers.get('last-modified') !== hit.headers.get('last-modified'));
      await cache.put(request, res.clone());
      if (changed) {
        for (const client of await self.clients.matchAll()) {
          client.postMessage({ type: 'viloa-update' });
        }
      }
    }
    return res;
  }).catch(() => hit);
  return hit || network;
}

// Media photo cache (user, 2026-12-23: scroll par loading/black
// screen): Supabase thumbnail/cover par Cache-Control no-cache
// hai, isliye har scroll par photo dobara download hoti thi aur
// tab tak kaali screen dikhti thi. Timestamp wale public photo
// URL kabhi badalte nahi — cache-first rakho, dobara scroll par
// turant dikhega. Video range request ko haath nahi lagaya.
function isCacheablePhoto(url, req) {
  if (req.headers.get('range')) return false;
  if (url.hostname.endsWith('.supabase.co') &&
      url.pathname.includes('/storage/v1/object/public/') &&
      /\.(jpe?g|png|webp)$/i.test(url.pathname)) return true;
  if (url.hostname === 'i.ytimg.com') return true;
  if (url.hostname.endsWith('jamendo.com') &&
      /\.(jpe?g|png|webp)$/i.test(url.pathname)) return true;
  return false;
}
async function photoCacheFirst(req) {
  const cache = await caches.open(MEDIA_CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    cache.put(req.url, res.clone()).then(async () => {
      const keys = await cache.keys();
      if (keys.length > 400) {
        for (const k of keys.slice(0, 60)) await cache.delete(k);
      }
    }).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    if (isCacheablePhoto(url, req)) {
      event.respondWith(photoCacheFirst(req).catch(() => fetch(req)));
    }
    return;
  }
  if (url.pathname.endsWith('version.json')) return; // hamesha fresh
  const ext = Object.keys(TYPES).find((x) => url.pathname.endsWith(x));
  if (ext) {
    event.respondWith(decodedAsset(url, ext));
    return;
  }
  if (/\.(js|json|html|frag)$/.test(url.pathname) || url.pathname.endsWith('/viloa/')) {
    event.respondWith(staleWhileRevalidate(req));
  }
});
