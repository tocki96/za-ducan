/* Aplikacija radi i bez interneta. Stranica se uvijek prvo pokuša skinuti nova
   (da se vide popravci), a ako nema signala, otvori se spremljena kopija. */
const V = "1.4", CACHE = "slagalice-" + V;       // kod svake izmjene povećaj broj verzije
const FILES = ["./", "index.html", ...["logika", "slike", "galerija", "igra"].map(f => `${f}.js?v=${V}`), "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("slagalice-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  if(req.mode === "navigate"){
    e.respondWith((async () => {
      try{
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
        const res = await fetch(req.url, { signal: ctl.signal, cache: "no-cache" }); clearTimeout(t);   // uvijek provjeri ima li nova verzija
        if(res.ok) return res; throw 0;            // greška poslužitelja: bolje spremljena kopija
      }catch(_){
        return (await caches.match("index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(async hit => {
    if(hit) return hit; const res = await fetch(req);
    if(res.ok && req.url.includes("/slike/m/")){ const c = await caches.open(CACHE); c.put(req, res.clone()).catch(() => {}); }      // sličice ostaju i bez interneta
    return res;
  }));
});
