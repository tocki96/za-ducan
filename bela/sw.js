/* Aplikacija radi i bez interneta. Stranica se uvijek prvo pokuša skinuti nova
   (da se vide popravci), a ako nema signala, otvori se spremljena kopija. */
const CACHE = "bela-v14";
const FILES = ["./", "index.html", "engine.js", "cards.js", "net.js", "game.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png",
  "fonts/z500.woff2", "fonts/z500-ext.woff2", "fonts/z700.woff2", "fonts/z700-ext.woff2",
  ...[0, 1, 2, 3].map(n => `cards/boja${n}.webp`), ...[...Array(32).keys()].flatMap(n => [`cards/${n}.webp`, `cards/h/${n}.webp`])];   // kod svake izmjene povećaj broj u CACHE

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("bela-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if(req.mode === "navigate"){
    e.respondWith((async () => {
      try{
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
        const res = await fetch(req.url, { signal: ctl.signal, cache: "no-cache" }); clearTimeout(t);   // uvijek provjeri ima li nova verzija
        if(res.ok){ const c = await caches.open(CACHE); c.put("index.html", res.clone()); }
        return res;
      }catch(_){
        return (await caches.match("index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
