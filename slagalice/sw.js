/* Slagalice su preseljene na /slagalice/. Ovaj radnik samo ukloni staru spremljenu kopiju i sebe. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for(const k of await caches.keys()) if(k.startsWith("slagalice-")) await caches.delete(k);
  await self.registration.unregister();
})()));
