/* Aplikacija radi i bez interneta. Stranica se uvijek prvo pokuša skinuti nova
   (da se vide popravci), a ako nema signala, otvori se spremljena kopija. */
const V = "3.6", HERE = new URL("./", location).pathname, CACHE = `bela-${V}-${HERE}`;            // kod svake izmjene povećaj broj verzije
const FILES = ["./", "index.html", ...["engine", "solo", "cards", "inet", "tekst", "net", "uci", "game"].map(f => `${f}.js?v=${V}`), "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png",
  "fonts/n600.woff2", "fonts/n600-ext.woff2", "fonts/n800.woff2", "fonts/n800-ext.woff2",
  ...[0, 1, 2, 3].map(n => `cards/boja${n}.webp`), ...[...Array(32).keys()].flatMap(n => [`cards/${n}.webp`, `cards/hrv/${n}.webp`])];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k.startsWith("bela-") && (k.endsWith("-" + HERE) || (!k.includes("/") && HERE !== "/bela/"))).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET" || new URL(req.url).origin !== location.origin || /\.(apk|ipa|mobileconfig)$/.test(req.url)) return;      // instalacije uvijek ravno s interneta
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
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
