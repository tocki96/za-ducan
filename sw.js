/* Aplikacija radi i bez interneta. Stranica se uvijek prvo pokuša skinuti nova
   (da se vide popravci), a ako nema signala, otvori se spremljena kopija. */
const CACHE = "za-ducan-v6";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("za-ducan-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if(["bela/", "slagalice/"].some(d => req.url.startsWith(new URL(d, self.registration.scope).href))) return;   // Bela ima svoj sw.js, a slagalice/ samo preusmjerava
  if(req.mode === "navigate"){
    e.respondWith((async () => {
      try{
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
        const res = await fetch(req.url, { signal: ctl.signal, cache: "no-cache" }); clearTimeout(t);   // uvijek provjeri ima li nova verzija
        // kao stranicu spremi samo samu aplikaciju (…/za-ducan/ ili index.html, HTML); npr. za-ducan.apk otvoren u pregledniku NE
        const page = /\/(index\.html)?$/.test(new URL(req.url).pathname) && (res.headers.get("content-type") || "").includes("text/html");
        if(res.ok && page){ const c = await caches.open(CACHE); c.put("index.html", res.clone()); }
        return res;
      }catch(_){
        return (await caches.match("index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
