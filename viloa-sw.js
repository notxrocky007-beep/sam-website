// Viloa web: binary assets (fonts/icons) GitHub par base64 text me rakhe hain,
// ye service worker unhe asal bytes me badal kar deta hai.
const TYPES = {
  '.png': 'image/png',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.bin': 'application/octet-stream'
};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const ext = Object.keys(TYPES).find((x) => url.pathname.endsWith(x));
  if (!ext || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const res = await fetch(url.pathname + '.b64');
    if (!res.ok) return fetch(event.request);
    const b64 = (await res.text()).trim();
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, { headers: { 'Content-Type': TYPES[ext] } });
  })());
});
