/* Veza preko interneta, da zajedno igraju iPhone, Android i računalo. Isto sučelje kao BelaBT u Android aplikaciji (vidi net.js).
   Poruke idu preko javnih MQTT posrednika. Posrednik vidi samo šifrirano: ključ se računa iz šifre stola, a svaki gost s domaćinom ima još i svoj.
   Posrednici ne jamče isporuku, a mobitel u pozadini gubi vezu. Zato svaka poruka ima broj i ponavlja se dok je druga strana ne potvrdi. */
{
const RELAYS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt", "wss://mqtt.eclipseprojects.io/mqtt", "wss://test.mosquitto.org:8081/mqtt"];
const LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ23456789";              // bez I, O, Q, 0 i 1, da se šifra ne krivo pročita
const QUIET = 12000, GONE = 40000;                              // nakon toliko tišine: obavijest, odnosno umjesto gosta igra računalo
const LOST = 25000, NAP = 15000, PROBE = 3000, CLAIM = 10000;   // tišina domaćina nakon koje stol preuzima gost; stanka nakon koje domaćin prvo pita vodi li stol već netko drugi, koliko čeka odgovor i koliko se često javlja
const now = () => Date.now(), sub = self.crypto && crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n)), hex = a => Array.from(a, x => x.toString(16).padStart(2, "0")).join(""), unhex = s => Uint8Array.from(String(s).match(/../g) || [], x => parseInt(x, 16));
const cat = (...a) => { const r = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for(const x of a){ r.set(x, i); i += x.length; } return r; };
const emit = (type, id = 0, data = "") => self.btEvent(type, id, data);
let R = null, ids = 0, timer = 0;                               // R je trenutačni stol: posrednici, ključ i veze

/* ---------- MQTT 3.1.1, samo ono što treba ---------- */
const str = s => { const b = enc.encode(s); return cat([b.length >> 8, b.length & 255], b); };
const packet = (h, ...parts) => { const b = cat(...parts), l = []; let n = b.length; do{ l.push(n % 128 | (n > 127 ? 128 : 0)); n >>= 7; }while(n); return cat([h], l, b); };
function relay(url, topic, got, changed){
  const r = { up: false }; let ws = null, buf, since, rx, tx, ping = 0, next = 0, wait = 500;
  const close = r.close = () => { if(ws){ ws.onopen = ws.onmessage = ws.onclose = null; try{ ws.close(); }catch(e){ /* već zatvoreno */ } ws = null; } if(r.up){ r.up = false; changed(); } };
  const fail = () => { close(); next = now() + wait; wait = Math.min(wait * 2, 15000); };
  const read = (h, p) => {
    if(h >> 4 === 2) p[1] ? fail() : ws.send(packet(0x82, [0, 1], str(topic), [0]));
    else if(h >> 4 === 9){ if(p[2] > 2) return fail(); r.up = true; wait = 500; changed(); }
    else if(h >> 4 === 3) got(p.slice(2 + (p[0] << 8 | p[1])), r);
  };
  r.open = () => {
    close(); buf = new Uint8Array(0); since = rx = tx = now(); ping = 0;
    try{ ws = new WebSocket(url, "mqtt"); }catch(e){ return fail(); }
    ws.binaryType = "arraybuffer"; ws.onclose = fail;
    ws.onopen = () => ws.send(packet(0x10, str("MQTT"), [4, 2, 0, 60], str("b" + hex(rnd(8)))));
    ws.onmessage = e => {
      rx = now(); ping = 0; buf = cat(buf, new Uint8Array(e.data)); const mine = ws; let i = 0;
      while(ws === mine){
        let k = i + 1, n = 0, s = 0, x = 128; while(x & 128 && k < buf.length && s < 28){ x = buf[k++]; n |= (x & 127) << s; s += 7; }
        if(x & 128 || k + n > buf.length) break;
        const h = buf[i], p = buf.slice(k, k + n); i = k + n; read(h, p);
      }
      if(ws === mine){ buf = buf.slice(i); if(buf.length > 65536) fail(); }
    };
  };
  r.send = (to, data) => { if(r.up){ ws.send(packet(0x30, str(to), data)); tx = now(); } };
  r.tick = () => {
    const t = now(); if(!ws) return t >= next && r.open();
    if(!r.up) return t - since > 8000 && fail();
    if(ping) return t - ping > 6000 && fail();
    if(t - Math.min(rx, tx) > 15000){ ping = tx = t; ws.send(new Uint8Array([0xc0, 0])); }
  };
  return r;
}

/* ---------- šifriranje ----------
   Okvir: vrsta (0 ključ stola, 1 ključ veze), broj pokušaja, oznaka gosta (8), IV (12), sadržaj. */
const TO_HOST = 1, TO_GUEST = 2, aes = raw => sub.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
async function seal(key, head, dir, m){ const iv = rnd(12); return cat(head, iv, new Uint8Array(await sub.encrypt({ name: "AES-GCM", iv, additionalData: cat(head, [dir]) }, key, enc.encode(JSON.stringify(m))))); }
async function unseal(key, f, dir){ try{ return JSON.parse(dec.decode(await sub.decrypt({ name: "AES-GCM", iv: f.slice(10, 22), additionalData: cat(f.slice(0, 10), [dir]) }, key, f.slice(22)))); }catch(e){ return null; } }
const CURVE = { name: "ECDH", namedCurve: "P-256" };
async function pair(){ const k = await sub.generateKey(CURVE, false, ["deriveBits"]); return { own: k.privateKey, pub: hex(new Uint8Array(await sub.exportKey("raw", k.publicKey))) }; }
async function shared(room, own, pub){
  const bits = await sub.deriveBits({ name: "ECDH", public: await sub.importKey("raw", unhex(pub), CURVE, false, []) }, own, 256);
  return aes(await sub.digest("SHA-256", cat(new Uint8Array(bits), room.raw)));
}

/* ---------- stol ---------- */
async function start(code, host, term = 0, sure = false){
  stop(); if(!sub || !self.WebSocket) return emit("fail", 0, "web");
  const room = R = { code, host, cid: rnd(8), ep: 0, links: new Map(), relays: [], up: 0, woke: 0, last: now(), asked: 0, gone: 0,
    id: hex(rnd(6)), term, probe: host && !sure, said: 0, down: 0, mute: false };
  const base = await sub.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await sub.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("bela-stol-1"), iterations: 150000 }, base, 512));
  room.raw = bits.slice(32); room.key = await aes(room.raw); room.pair = await pair(); if(R !== room) return;
  room.topic = "b1/" + hex(bits.slice(0, 16)) + "/";
  const changed = () => { const up = room.relays.some(r => r.up); if(up === !!room.up || R !== room) return; room.up = up ? now() : 0; if(!up) room.down = now(); else if(host && room.down && now() - room.down > NAP) doubt(room); emit("net", 0, up ? "up" : "down"); };
  room.relays = RELAYS.map(u => relay(u, room.topic + (host ? "h" : hex(room.cid)), (f, r) => got(room, f, r), changed));
  room.relays.forEach(r => r.open()); clearInterval(timer); timer = setInterval(tick, 250);
}
function stop(silent){
  const room = R; if(!room) return; R = null; clearInterval(timer);
  if(!silent) for(const L of room.links.values()) if(L.key) tx(L, { b: 1 }, true);
  setTimeout(() => room.relays.forEach(r => r.close()), 400);
}
/* Šalje onim putem kojim se druga strana zadnji put javila; ponavljanja i pozdravi idu svima. */
const publish = (room, cid, f, path) => (path && path.up ? [path] : room.relays).forEach(r => r.send(room.topic + (room.host ? hex(cid) : "h"), f));
const say = (room, cid, ep, m) => seal(room.key, cat([0, ep], cid), room.host ? TO_GUEST : TO_HOST, m).then(f => publish(room, cid, f));
const link = (room, cid, ep) => ({ room, cid, ep, id: ++ids, key: null, out: [], sn: 0, rn: 0, buf: new Map(), seen: now(), pinged: 0, rto: 1500, ack: false, quiet: false, dead: false, path: null });
function tx(L, m, all){
  L.ack = false;
  return seal(L.key, cat([1, L.ep], L.cid), L.room.host ? TO_GUEST : TO_HOST, { ...m, a: L.rn }).then(f => publish(L.room, L.cid, f, all ? null : L.path));
}
function forget(L){ L.dead = true; for(const [k, x] of L.room.links) if(x === L) L.room.links.delete(k); }
function ask(room){ room.asked = now(); say(room, room.cid, room.ep, { k: "o", p: room.pair.pub }); }

/* Stol smije voditi samo jedan uređaj. Tko ga otvara, preuzima ili se vraća nakon stanke, prvo pita (q) ima li već domaćina, a domaćin se javlja (c) i sam, svakih deset sekundi.
   Ako se dvojica ipak nađu, ostaje onaj s više spojenih gostiju, zatim onaj koji je stol preuzeo kasnije (term). Drugi postaje gost. */
const guests = room => room.probe ? 0 : [...room.links.values()].filter(L => L.key && now() - L.seen < NAP).length;
function claim(room, k){ if(room.mute) return; room.said = now(); seal(room.key, cat([0, 0], room.cid), TO_HOST, { k, i: room.id, t: room.term, n: guests(room) }).then(f => room.relays.forEach(r => r.send(room.topic + "h", f))); }
function doubt(room){ if(!room.probe){ room.probe = true; emit("doubt"); } room.asked = 0; }
function rival(room, m){
  if(m.i === room.id || room.mute) return;
  const a = [+m.n || 0, +m.t || 0, String(m.i)], b = [guests(room), room.term, room.id], i = [0, 1, 2].find(j => a[j] !== b[j]);
  if(a[i] > b[i]){ stop(true); return emit("usurped"); }
  if(now() - room.said > 800) claim(room, "c");
}

async function got(room, f, r){
  if(R !== room || f.length < 39) return;
  if(room.host && now() - room.last > NAP) doubt(room);         // mobitel se upravo probudio, a sat još nije otkucao
  const ep = f[1], cid = f.slice(2, 10), k = hex(f.slice(1, 10)), dir = room.host ? TO_HOST : TO_GUEST;
  if(f[0] === 1){
    const L = room.links.get(k);
    if(!L){ if(room.host && !room.probe && !room.mute && now() - room.gone > 300){ room.gone = now(); say(room, cid, ep, { k: "x" }); } return; }      // veza više ne postoji: gost neka se javi ispočetka
    const m = L.key && await unseal(L.key, f, dir); if(m && R === room && !L.dead) receive(L, m, r);
    return;
  }
  const m = await unseal(room.key, f, dir); if(!m || R !== room) return;
  if(room.host){
    if(m.k === "q" || m.k === "c") return rival(room, m);
    if(m.k !== "o" || room.probe || room.mute) return;
    let L = room.links.get(k);
    if(L){ if(L.key && now() - L.hello > 1000){ L.hello = now(); say(room, cid, ep, { k: "w", p: room.pair.pub }); } return; }
    if(room.links.size >= 12) return;
    L = link(room, cid, ep); L.hello = now(); room.links.set(k, L);
    try{ L.key = await shared(room, room.pair.own, m.p); }catch(e){ return forget(L); }
    return void say(room, cid, ep, { k: "w", p: room.pair.pub });
  }
  if(ep !== room.ep) return;
  const L = room.links.get(k);
  if(m.k === "w" && !L){
    const N = link(room, room.cid, ep); room.links.set(k, N);
    try{ N.key = await shared(room, room.pair.own, m.p); }catch(e){ return forget(N); }
    if(R === room && !N.dead){ N.path = r; emit("open", N.id); }
  }
  else if(m.k === "x" && L){ forget(L); room.ep = room.ep + 1 & 255; emit("quiet", L.id, "x"); const p = await pair(); if(R === room){ room.pair = p; ask(room); } }
}
function receive(L, m, r){
  L.seen = now(); L.path = r; L.gone = false; if(L.quiet){ L.quiet = false; emit("back", L.id); }
  if(m.b){ forget(L); return emit("closed", L.id); }
  if(L.out.length && L.out[0].n <= m.a){ L.out = L.out.filter(x => x.n > m.a); L.rto = 1500; }
  if(m.n > L.rn && m.n < L.rn + 200) L.buf.set(m.n, m.d); else if(m.n || m.p) return void tx(L, {});
  while(!L.dead && L.buf.has(L.rn + 1)){ const d = L.buf.get(++L.rn); L.buf.delete(L.rn); L.ack = true; emit("msg", L.id, d); }
}
function tick(){
  const room = R, t = now(); if(!room) return;
  if(room.host && t - room.last > NAP) doubt(room);
  if(t - room.last > 4000){ room.woke = t; if(document.visibilityState === "visible") room.relays.forEach(r => r.open()); }      // mobitel je spavao: stare veze su mrtve i kad izgledaju otvorene
  room.last = t; room.relays.forEach(r => r.tick());
  if(!room.host && !room.links.size && room.up && t - room.asked > 1500) ask(room);
  if(room.host && room.up){
    if(!room.probe){ if(t - room.said > CLAIM) claim(room, "c"); }
    else if(!room.asked){ room.asked = t; claim(room, "q"); }
    else if(t - room.asked > PROBE){ room.probe = false; emit("sure"); claim(room, "c"); }
    else if(t - room.said > 1000) claim(room, "q");
  }
  for(const L of [...room.links.values()]){
    if(!L.key) continue;
    const silent = t - Math.max(L.seen, room.up || t, room.woke);
    if(L.out.length && t - L.out[0].t > L.rto){ L.out.slice(0, silent > 6000 ? 1 : 4).forEach(x => { x.t = t; tx(L, { n: x.n, d: x.d }, true); }); L.rto = Math.min(L.rto * 1.5, 5000); }
    else if(t - L.seen > 5000 && t - L.pinged > 4000){ L.pinged = t; tx(L, { p: 1 }, true); }
    else if(L.ack) tx(L, {});
    if(!L.quiet && t - L.seen > QUIET){ L.quiet = true; emit("quiet", L.id); }
    if(!room.host && !L.gone && silent > LOST){ L.gone = true; emit("gone", L.id); }
    if(room.host && silent > GONE){ forget(L); emit("closed", L.id); }
  }
}
document.addEventListener("visibilitychange", () => { if(R && document.visibilityState === "visible") tick(); });

/* Zaključani podatak: AES-GCM s ključem u heksadekadskom zapisu. unlock vraća null ako ključ ne odgovara. */
const b64 = a => { let s = ""; for(const x of a) s += String.fromCharCode(x); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function lock(key, text){ const iv = rnd(12); return b64(cat(iv, new Uint8Array(await sub.encrypt({ name: "AES-GCM", iv }, await aes(unhex(key)), enc.encode(text))))); }
async function unlock(key, s){ try{ const f = un64(s); return dec.decode(await sub.decrypt({ name: "AES-GCM", iv: f.slice(0, 12) }, await aes(unhex(key)), f.slice(12))); }catch(e){ return null; } }
const xor = (a, b) => { const x = unhex(a), y = unhex(b); return hex(x.map((v, i) => v ^ y[i])); };

self.Inet = {
  lock, unlock, xor,
  code: () => Array.from(crypto.getRandomValues(new Uint32Array(6)), x => LETTERS[x % LETTERS.length]).join(""),
  tidy: s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6),
  valid: s => s.length === 6 && [...s].every(c => LETTERS.includes(c)),
  host: (code, term, sure) => start(code, true, term, sure), join: code => start(code, false), stop: () => stop(),
  leave(){ if(R) R.mute = true; }, idle: () => !R || [...R.links.values()].every(L => !L.out.length),      // domaćin odlazi: više se ne javlja kao domaćin, a čeka samo da mu stignu zadnje poruke
  send(id, text){ for(const L of R ? R.links.values() : []) if(L.id === id && L.key){ const x = { n: ++L.sn, d: text, t: now() }; L.out.push(x); tx(L, { n: x.n, d: x.d }); } },
  drop(id){ for(const L of R ? [...R.links.values()] : []) if(L.id === id){ if(L.key) tx(L, { b: 1 }, true); forget(L); } if(R && !R.host) stop(); }
};
}
