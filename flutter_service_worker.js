// Flutter service worker stub: asal SW viloa-sw.js hai, ye 404 rokta hai.
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",(e)=>e.waitUntil(self.clients.claim()));
