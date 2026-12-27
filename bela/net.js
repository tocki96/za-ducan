/* Igra s prijateljima. Vezu drži inet.js (internet, svi uređaji) ili Android aplikacija (Bluetooth, window.BelaBT, vidi android/), a ovdje su mjesta za stolom i poruke.
   Domaćin vodi cijelu igru i svakome šalje njegov pogled na stol; gosti šalju poteze.
   Poruke su JSON: gost → hi, act, mix; domaćin → lobby, s (stanje), no (odbijen), end (stol je zatvoren), bye (domaćin odlazi, a stol ide dalje).
   Preko interneta uz stanje ide i rezervna kopija partije (x). Kad domaćin izađe ili se ne javlja, stol preuzme prvi gost po redu, a domaćinovo mjesto igra računalo dok se on ne vrati kao gost.
   Tuđe karte u kopiji su zaključane. Ključ vrijedi jedno dijeljenje i podijeljen je tako da ga mogu složiti samo dva gosta zajedno, a svoj dio gost daje tek novom domaćinu.
   Ako ključa nema (drugih gostiju nema ili su i oni otišli), karte se dijele ponovno, a bodovi ostaju.

   Miješanje: domaćin smisli broj h i unaprijed objavi samo njegov sažetak c. Svaki gost smisli svoj broj i pošalje sažetak.
   Kad dijeljenje završi, domaćin zaključa popis sažetaka i tek tada gosti otkriju brojeve. Redoslijed karata računa se iz svih brojeva zajedno, pa ga nitko sam ne može namjestiti.
   Na kraju dijeljenja domaćin objavi h i sve brojeve, a svaki mobitel ponovi miješanje i provjeri jesu li karte koje je vidio baš te. */
{
/* Stol može biti u četvero, u troje, u dvoje ili otvoren (vrste su u game.js). Mjesta se broje udesno od domaćina, on je 0. */
const L = Bela.L, w = Tekst.w, VER = 2, WHO = { "": ["Ti", "Desni protivnik", "Partner", "Lijevi protivnik"], 3: ["Ti", "Desni protivnik", "Lijevi protivnik"], 2: ["Ti", "Protivnik"], o: ["Ti", "Protivnik"] };
const size = k => WHO[k].length, free = k => k ? size(k) > 2 ? [1, 2] : [1] : [2, 1, 3], SITE = "https://tocki96.github.io/bela/", APK = SITE + "Bela.apk";
/* Odakle aplikacija čita ima li nove verzije. One do 2.8 smiju čitati samo staru adresu, pa na njoj ostaje kopija igre (stara-adresa.sh). */
const FROM = window.BelaBT ? window.BelaBT.site ? window.BelaBT.site() : "https://tocki96.github.io/za-ducan/bela/" : SITE;
const FAIL = {
  web: ["Ovaj preglednik ne podržava igru preko interneta. Ažuriraj ga pa probaj opet.", "This browser does not support online play. Update it and try again."], none: ["Ovaj mobitel nema Bluetooth.", "This phone has no Bluetooth."],
  perm: ["Bez dopuštenja za uređaje u blizini ne mogu se spojiti. Uključi ga u postavkama aplikacije.", "Without the nearby devices permission there is no way to connect. Turn it on in the app settings."], off: ["Bluetooth je isključen.", "Bluetooth is off."],
  host: ["Stol se nije uspio otvoriti. Isključi i uključi Bluetooth pa probaj opet.", "The table could not be opened. Turn Bluetooth off and on, then try again."], scan: ["Traženje nije uspjelo. Isključi i uključi Bluetooth pa probaj opet.", "The search failed. Turn Bluetooth off and on, then try again."],
  join: ["Spajanje nije uspjelo. Provjeri je li stol na tom mobitelu otvoren i jeste li blizu.", "Could not connect. Check that the table is open on that phone and that you are close to it."]
};
let G, seen = [], scanning = false, phone = "", sel = 0, view = "", link = 0, addr = "", past = {}, ending = 0;
let kind = "", via = "net", up = false, was = "", typed = "", asks = false, lock = null;                    // up: ima li veze s posrednikom; was: što je bilo prije zastoja
let sat = new Set();                                                 // tko je sjedio za stolom u ovoj igri; past pamti i one koji su bili ranije istog dana, da opet dobiju svoje mjesto
let spare = null, term = 0, heirT = 0, ghostT = 0, moved = false, still = false;      // still: domaćin je šutio i prije nego što se veza prekinula; spare: zadnja kopija partije; term: koliko je puta stol promijenio domaćina; moved: tražim novog domaćina
const TURN = 12000, BACK = 72e5;                                      // koliko idući gost čeka prethodnog da preuzme stol; koliko se dugo nudi povratak za stol
const net = () => via === "net", bt = () => net() ? self.Inet : window.BelaBT, seek = () => net() ? "code" : "scan", spaced = c => c.slice(0, 3) + " " + c.slice(3);
const clean = t => JSON.parse(t, (k, v) => typeof v !== "string" ? v : k[0] === "$" ? /^[\w+/=]*$/.test(v) ? v : "" : v.replace(/[<>&"'`]/g, "").slice(0, 40));      // $…: ključevi, sažeci i zaključani podaci, nikad se ne prikazuju
const big = (v, t, x = "", alt) => `<button class="big${alt ? " alt" : ""}" data-net="${v}"${x}>${t}</button>`;
const nick = () => G.opt.nick || (G.opt.names[0] !== "Ti" ? G.opt.names[0] : "");
/* secret: sadržaj koji treba zaključati prije slanja. Sve ide istim redom, da poruka koja čeka zaključavanje ne zaostane za kasnijima. */
let line = Promise.resolve();
const post = (id, m, secret) => {
  const text = JSON.stringify(m); if(!net()) return bt().send(id, text);
  const box = self.Inet, inner = secret && JSON.stringify(secret.d);
  line = line.then(async () => box.send(id, secret ? text.replace('"$d":""', `"$d":"${await box.lock(secret.key, inner)}"`) : text)).catch(() => {});
};
/* Uz igru se ne šalje uid drugih igrača, nego samo njegov sažetak: tko zna uid, mogao bi sjesti na tuđe mjesto. */
const tag = uid => Bela.sha256("bela" + uid).slice(0, 16), mine = () => tag(G.opt.uid);
const each = f => [1, 2, 3].forEach(p => Net.seat[p] && f(Net.seat[p].id, p)), heirs = () => net() ? [1, 2, 3].filter(p => Net.seat[p] && Net.seat[p].heir && Net.seat[p].id) : [];

const Net = self.Net = {
  role: "", seat: [], names: [], bots: [], lvl: 0, lent: false, stall: false, apk: APK, site: SITE, from: FROM,
  init(g){ G = g; if(!G.opt.uid){ G.opt.uid = Math.random().toString(36).slice(2, 12); G.save(); } via = window.BelaBT && G.opt.via === "bt" ? "bt" : "net"; },
  invited(){ const m = /^#stol=(.+)/.exec(location.hash); if(m && !view && !G.playing()){ typed = self.Inet.tidy(decodeURIComponent(m[1])); via = "net"; view = "code"; asks = true; draw(); } },
  name: p => Net.role === "guest" ? Net.names[p] || "?" : Net.seat[p] ? Net.seat[p].name : Net.bots[p] || G.opt.names[kind ? BelaSolo.MODE[kind].at[p] : p],
  kept: p => Net.role === "host" && [...sat].some(u => past[u] === p),      // mjesto čuva igrač koji je izašao, a može se vratiti
  timed: () => net() && (Net.role === "guest" || (Net.role === "host" && Net.seat.some(Boolean))),
  frozen: () => Net.stall || !up,                    // domaćin nema vezu ili tek provjerava vodi li stol već netko drugi: vrijeme za potez stoji
  back: () => { const b = G.opt.back; return b && self.Inet.valid(b.code) && Date.now() - b.t < BACK && (G.web || window.BelaBT) ? b.code : ""; },
  comeback(){ const c = Net.back(); if(!c) return; via = "net"; addr = c; moved = false; view = "join"; bt().join(c); draw(); },
  stop(){                                          // domaćin prvo javi gostima da odlazi ili da je stol zatvoren, pa tek onda prekine veze
    if(Net.role && view && G.playing()) mark(true);
    if(Net.role === "host" && Net.seat.some(Boolean)){
      const on = G.playing() && heirs().length > 0, till = Date.now() + 3000, wait = () => { ending = setTimeout(() => net() && !self.Inet.idle() && Date.now() < till ? wait() : cut(), 500); };
      each((id, k) => { if(!on || Net.seat[k].heir) post(id, { t: on ? "bye" : "end" }); }); if(net()) self.Inet.leave(); wait();      // tko ima stariju verziju, vidi da je veza prekinuta i može se spojiti ponovno
    }
    else if(Net.role || view) cut();
    if(view && location.hash) history.replaceState(null, "", location.pathname + location.search);
    if(lock){ lock.release(); lock = null; }
    clearTimeout(heirT); clearTimeout(ghostT); clearTimeout(pendT); clearTimeout(readyT); spare = pend = pot = vault = ready = null; still = false; proof = none(); term = 0; moved = false; Net.bots = []; Net.lvl = 0; Net.lent = Net.stall = false; Net.own = "";
    Net.role = ""; Net.seat = []; Net.names = []; past = {}; sat = new Set(); view = ""; link = 0; sel = 0; scanning = up = false; },
  act: a => post(link, { t: "act", a }),
  mixed: () => Net.role === "host" ? !Net.seat.some(Boolean) ? "" : Net.seat.some(s => s && !s.heir) ? L("Netko za stolom ima stariju Belu, pa njegov mobitel ne sudjeluje u miješanju. Neka je ažurira.", "Someone at the table has an older Bela, so their phone does not take part in the shuffle. They should update it.") : L("Karte miješaju svi mobiteli za stolom zajedno.", "All phones at the table shuffle the cards together.") : proof.bad ? L("Pažnja: karte nisu podijeljene onako kako su promiješane. Netko je mijenjao igru.", "Warning: the cards were not dealt the way they were shuffled. Someone has altered the game.") : proof.all ? L(`Pošteno miješanje potvrđeno: ${proof.ok} od ${proof.all} dijeljenja.`, `Fair shuffle confirmed: ${proof.ok} of ${proof.all} deals.`) : "",
  push(S, m){ mark(); const end = S.phase === "score" || S.phase === "over", x = S.mix; if(end) shutPot(); each((id, k) => { if(!id) return; const c = net() && Net.seat[k].heir ? copy(S, k) : {}; post(id, { mix: { ...offer(), ...(x ? { $c: x.$c, o: (x.o + k) % S.hands.length } : {}), ...(x && end ? { $h: x.$h, g: x.g } : {}) }, left: m.left || 0, info: m.info && { ...m.info, p: (m.info.p - k + S.hands.length) % S.hands.length }, host: S.hands.length - k, x: c.x, t: "s", S: (S.mode ? BelaSolo : Bela).seatView(S, k), says: Bela.turned(S.hands.map((_, p) => m.says[p] || null), k), win: m.win, fresh: m.fresh, snd: m.snd || "", note: m.note || "",
    hold: m.hold && { k: m.hold.k, id: m.hold.id, ok: Bela.turned(m.hold.ok, k) }, names: names(k) }, c.secret); }); },
  lobby(){ view = "pick"; draw(); },
  click(v, x){
    if(ending) cut();
    const box = document.getElementById("nick"), code = document.getElementById("code"); if(code) typed = self.Inet.tidy(code.value);
    if(box){ G.opt.nick = box.value.replace(/[<>&"'`]/g, "").trim().slice(0, 10); G.save(); if(v !== "via" && v !== "out" && !G.opt.nick) return draw(L("Upiši ime da te ostali prepoznaju.", "Enter a name so the others know who you are.")); }
    if(v === "via"){ G.opt.via = via = x; G.save(); }
    else if(v === "host"){ Net.role = "host"; Net.own = mine(); Net.seat = [null, null, null, null]; kind = WHO[G.opt.nk] ? G.opt.nk : ""; view = "wait"; if(net()){ past = table().past; bt().host(phone = table().code); awake(); } else bt().host(); }
    else if(v === "join"){ if(net()){ view = "code"; asks = false; typed = typed || G.opt.last || ""; } else return scan(), draw(); }
    else if(v === "enter"){ if(!self.Inet.valid(typed)) return draw(L("Šifra ima šest slova i brojki. Nikad nema O, I, Q, 0 ni 1.", "The code has six letters and digits. It never contains O, I, Q, 0 or 1.")); G.opt.last = addr = typed; G.save(); view = "join"; bt().join(addr); }
    else if(v === "share") return share();
    else if(v === "again") scan();
    else if(v === "more") return bt().host();
    else if(v === "kind"){ if(tight(x)) return draw(tight(x)); sit(x); lobby(); }
    else if(v === "seat"){ x = +x; if(!sel) sel = x; else { [Net.seat[sel], Net.seat[x]] = [Net.seat[x], Net.seat[sel]]; for(const p of [sel, x]) if(Net.seat[p]) past[Net.seat[p].uid] = p; sel = 0; G.save(); lobby(); } }      // i nakon prekida veze svatko se vraća na novo mjesto
    else if(v === "go" || v === "old"){ const s = v === "old" ? G.saved(kind) : null, f = () => { view = "play"; G.begin(s, kind); }; sel = 0; sat = new Set(Net.seat.filter(Boolean).map(q => q.uid)); if(v === "go") G.goal(x); return !s || ["score", "over"].includes(s.phase) ? soon(f) : f(); }
    else if(v === "to"){ addr = x; view = "join"; scanning = false; bt().join(addr); }
    else if(v === "out"){ if(view === "join" && !G.playing()) forgetBack(); return document.getElementById("dlg").close(); }
    draw();
  }
};
function cut(){ clearTimeout(ending); ending = 0; bt()?.stop(); }
/* Za koji se stol mogu vratiti, i nakon što se igra zatvori. Pamti se dok igram, i još jednom kad izađem. */
function mark(now){ const o = G.opt, c = Net.role === "host" ? heirs().length ? phone : "" : addr; if(!net()) return; if(!c) return forgetBack(); if(now || !o.back || o.back.code !== c || Date.now() - o.back.t > 6e4){ o.back = { code: c, t: Date.now() }; G.save(); } }
function forgetBack(){ if(G.opt.back){ G.opt.back = null; G.save(); } }
/* ---------- zajedničko miješanje ---------- */
const dice = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, "0")).join(""), sha = Bela.sha256;
let pot = null, vault = null, whim = "", ready = null, readyT = 0;      // pot: brojevi za iduće dijeljenje; vault: ključ kopije za ovo dijeljenje; whim: moja tajna, iz koje izlaze moji brojevi; ready: igra koja čeka da stignu brojevi
const brew = () => pot ||= (h => ({ $h: h, $c: sha(h), g: [], open: false }))(dice()), gift = c => sha((whim ||= dice()) + c), seed = (h, g) => sha(h + g.map(y => y.$).join(""));
/* Domaćin zaključa popis sažetaka. Tek tada gosti otkrivaju brojeve, pa im više nitko ne može prilagoditi svoj. */
function shutPot(){ const m = brew(); if(m.open) return; m.open = true; m.g = m.g.filter(y => y.u === mine() || there(q => q.id && q.uid === y.u)); m.g.forEach(y => { if(y.u === mine()) y.$ = gift(m.$c); }); }
const there = f => Net.seat.some(q => q && f(q)), full = () => pot.g.every(y => y.$);
function mixIn(u, m){                              // gost je poslao sažetak ($k) ili broj ($g)
  if(!pot || m.$c !== pot.$c) return; const y = pot.g.find(y => y.u === u), hex = /^[0-9a-f]{64}$/;
  if(!pot.open && hex.test(m.$k)){ if(y) y.$k = m.$k; else pot.g.push({ u, $k: m.$k, $: "" }); }
  if(pot.open && y && hex.test(m.$g) && sha(m.$g) === y.$k) y.$ = m.$g;
  if(ready && full()) start();
}
/* Prvo dijeljenje: pričekaj da svi pošalju svoje brojeve, ali ne dulje od tri sekunde. */
function soon(f){ shutPot(); ready = f; if(full()) return start(); view = "mix"; lobby(); draw(); readyT = setTimeout(start, 3000); }
function start(){ const f = ready; ready = null; clearTimeout(readyT); if(f) f(); }
Bela.mixer.next = S => { if(Net.role !== "host") return null; const m = brew(); pot = vault = null; S.mix = { $h: m.$h, $c: m.$c, g: m.g.map(y => ({ $k: y.$k, $: y.$ })), o: 0 }; return Bela.stream(seed(m.$h, m.g)); };
const offer = () => { const m = brew(); return { $n: m.$c, l: m.open ? m.g.map(y => ({ $: y.$k })) : undefined }; };
/* Gost provjerava. c: miješanje za koje dajem broj; list: popis uz koji sam ga otkrio; redo: domaćin je tražio još jedan broj, a prvi nije potrošio, ili je promijenio popis;
   now: ovo dijeljenje; saw: karte koje sam vidio u čijoj ruci; skip: dijeljenja koja su počela dok nisam bio za stolom, pa se ne broje. */
const none = () => ({ c: "", list: null, redo: false, sent: "", told: "", first: true, skip: [], now: "", clean: false, done: true, was: "", saw: [], ok: 0, all: 0, bad: false }); let proof = none();
function watch(m){
  const x = m.mix, S = m.S, q = proof; if(!x) return;
  const own = x.$n ? sha(gift(x.$n)) : "", list = Array.isArray(x.l) ? x.l.map(y => String(y && y.$)) : null, inside = list && list.includes(own);
  if(q.first){ q.first = false; q.skip = [x.$c, list && !inside ? x.$n : ""]; }
  if(S && x.$c && x.$c !== q.now){ q.clean = x.$c === q.c && q.list !== null && !q.redo; q.was = q.list; q.now = x.$c; q.redo = q.done = false; q.saw = S.hands.map(() => new Set()); }
  if(S && x.$c){ const see = (p, c) => { if(c >= 0 && c < 32) q.saw[p].add(c); }; (S.up || [S.hands[0]]).forEach((h, p) => h.forEach(c => see(p, c))); S.trick.forEach(y => see(y.p, y.c)); }
  if(S && x.$h && !q.done){ q.done = true; const v = verify(x, S); if(q.clean || !q.skip.includes(x.$c)) q.all++; if(v > 0) q.ok++; if(v < 0){ q.bad = true; G.toast(Net.mixed()); } }
  if(!x.$n) return;
  if(x.$n !== q.c){ if(q.list !== null && q.c !== q.now) q.redo = true; q.c = x.$n; q.list = null; }
  if(!list){ if(q.sent !== x.$n){ q.sent = x.$n; post(link, { t: "mix", $c: x.$n, $k: own }); } }
  else if(inside){ q.list ??= list.join(); if(q.list !== list.join()) q.redo = true; else if(q.told !== x.$n){ q.told = x.$n; post(link, { t: "mix", $c: x.$n, $g: gift(x.$n) }); } }
}
/* 1: karte su baš te; 0: ne mogu potvrditi (mog broja nema u miješanju ili nečiji nije stigao); -1: ne slaže se. */
function verify(x, S){
  const g = Array.isArray(x.g) ? x.g : []; if(sha(x.$h) !== x.$c) return -1; if(!proof.clean || g.map(y => y.$k).join() !== proof.was || !g.every(y => y.$ && sha(y.$) === y.$k)) return 0;
  const n = S.hands.length, o = +x.o || 0, T = { mode: S.mode, n, dealer: (S.dealer + o) % n }; (S.mode ? BelaSolo : Bela).deal(T, Bela.stream(seed(x.$h, g)));
  return proof.saw.every((s, p) => { const k = (p + o) % n, all = [T.hands, T.talon, T.up, T.down].flatMap(a => a ? a[k] : []); return [...s].every(c => all.includes(c)); }) ? 1 : -1;
}
/* Rezervna kopija za gosta k, okrenuta tako da je on na mjestu 0: tko gdje sjedi i, zaključano, ono čega nema u njegovom pogledu na stol. */
function copy(S, k){
  const E = S.mode ? BelaSolo : Bela, n = S.hands.length, full = E.seatView(S, k, true), his = E.seatView(S, k), d = {}, was = {}, at = p => (p - k + n) % n;
  for(const f in full) if(JSON.stringify(full[f]) !== JSON.stringify(his[f])) d[f] = full[f];
  for(const u in past) if(past[u] < n && past[u] !== k) was[u] = at(past[u]); was[mine()] = at(0);      // mjesto gosta k više nije ničije staro mjesto
  const V = vault ||= { id: dice().slice(0, 16), key: dice(), pairs: {} }, me = Net.seat[k].uid, others = heirs().filter(p => p !== k).map(p => Net.seat[p].uid);
  const parts = others.map(u => { const [a, b] = [me, u].sort(), r = V.pairs[a + b] ||= dice(); return { u, $: a === me ? r : self.Inet.xor(V.key, r) }; });      // svaki par gostiju ima svoje dvije polovice ključa
  return { secret: others.length ? { key: V.key, d: { d, pot: brew() } } : undefined, x: { v: 4, id: V.id, parts, $d: others.length ? "" : undefined, counted: S.counted, term, kind, own: Net.own, lvl: Net.lvl || G.opt.level, past: was, sat: [...sat, mine()], heirs: heirs().map(p => Net.seat[p].uid), bots: Bela.turned(all(bot), k),
    seats: Bela.turned(all(p => p && Net.seat[p] ? { uid: Net.seat[p].uid, name: Net.seat[p].name, old: Net.seat[p].old, calls: Net.seat[p].calls, heir: Net.seat[p].heir } : null), k) } };
}
/* Ime računala na mjestu p. I domaćinovo mjesto ga treba, za slučaj da izađe. */
const bot = p => Net.bots[p] || (p ? G.opt.names[kind ? BelaSolo.MODE[kind].at[p] : p] : ["Mara", "Joža", "Barica", "Štef"].find(n => ![nick(), ...G.opt.names, ...Net.seat.map(s => s && s.name)].includes(n)) || "Mara");
/* Domaćina više nema (now: sam je javio da odlazi). Prvi gost po redu preuzima stol, a ostali traže njega; ako se ni on ne javi, na redu je idući. */
function orphan(now){
  if(!spare || pend || !net() || Net.role !== "guest" || !["play", "hush"].includes(view)) return;
  const i = JSON.parse(spare).x.heirs.indexOf(mine()); if(i < 0) return; clearTimeout(heirT);
  if(now && !i) return take(true);
  moved = true; if(now){ link = 0; was = "play"; view = "hush"; bt().join(addr); draw(); }
  const go = () => { if(Net.role !== "guest" || view !== "hush" || !moved) return; up ? take(false) : heirT = setTimeout(go, 4000); };
  heirT = setTimeout(go, i * TURN);
}
/* Preuzimam stol. Dok ne stigne drugi dio ključa (pend), za igru sam još gost, a ostali se već mogu spojiti. */
let pend = null, pendT = 0;
function take(sure){
  const m = clean(spare), x = m.x; clearTimeout(heirT); moved = true; link = 0; sel = 0; up = false; pend = { m, x, left: x.heirs.filter(u => u !== mine()) };
  Net.lent = true; Net.own = x.own; Net.bots = x.bots; Net.lvl = x.lvl; Net.stall = !sure; kind = x.kind; term = x.term + 1; past = x.past; sat = new Set(Array.isArray(x.sat) ? x.sat : Object.keys(past)); phone = addr; was = "play"; view = "hush";
  Net.seat = [0, 1, 2, 3].map(p => p && p !== m.host && x.seats[p] ? { ...x.seats[p], id: 0 } : null);      // ostali su još na putu: mjesto ih čeka
  bt().host(phone, term, sure); clearTimeout(pendT);
  if(!x.$d || !pend.left.length) settle(); else { draw(); pendT = setTimeout(settle, sure ? 15000 : 22000); }
  clearTimeout(ghostT); ghostT = setTimeout(() => { if(Net.role === "host") each((id, p) => { if(!id){ const n = Net.seat[p].name; Net.seat[p] = null; changed(p, { k: "off", n, p }); } }); }, 35000);
}
/* Gost je donio svoj dio ključa, ili nije. Kad više nema koga čekati, dijelim ponovno. */
async function piece(uid, part){
  const P = pend, a = P.x.parts.find(y => y.u === uid), b = part && part.id === P.x.id && Array.isArray(part.parts) && part.parts.find(y => y.u === mine());
  const t = a && b && await self.Inet.unlock(self.Inet.xor(a.$, b.$), P.x.$d); if(pend !== P) return;
  if(t) return settle(clean(t)); P.left = P.left.filter(u => u !== uid); if(!P.left.length) settle();
}
function settle(r){
  const { m, x } = pend; pend = spare = null; clearTimeout(pendT); moved = still = false; Net.role = "host"; view = "play"; m.S.counted = x.counted;
  if(r){ pot = r.pot; pot.g.forEach(y => { if(pot.open && y.u === mine()) y.$ = gift(pot.$c); }); return G.take(m, { ...m.S, ...r.d }, "off"); }
  const S = anew(m.S), same = S === m.S; G.take(same ? m : { ...m, says: {}, hold: null }, S, same ? "off" : "anew");
}
/* Stanje bez tuđih karata: između dijeljenja je potpuno, a usred dijeljenja se dijeli ponovno. */
function anew(S){ if(["score", "over"].includes(S.phase)) return S; const N = { ...S }; (S.mode ? BelaSolo : Bela).deal(N); return N; }
const all = f => WHO[kind].map((_, p) => f(p)), names = k => Bela.turned(all(p => p ? Net.name(p) : nick()), k);
const lobby = () => each((id, k) => post(id, { t: "lobby", mix: offer(), kind, host: size(kind) - k, names: names(k), real: Bela.turned(all(p => !p || !!Net.seat[p]), k) }));
/* Zašto se za ovim stolom ne može igrati vrsta k: previše ljudi ili nečija stara verzija. */
function tight(k){
  const g = Net.seat.filter(Boolean), old = g.find(s => s.old); if(k && old) return L(`${old.name} ima staru verziju Bele i može igrati samo u četvero.`, `${old.name} has an old version of Bela and can only play with four players.`);
  return g.length < size(k) ? "" : L(`Za stolom vas je ${g.length + 1}, a to je igra za ${size(k)}.`, `There are ${g.length + 1} of you at the table, and that game is for ${size(k)}.`);
}
/* Promijeni vrstu igre i posjedni goste na nova mjesta, istim redom oko stola. Vrsta se pamti, da se poslije na istom mjestu nastavi ista partija. */
function sit(k){
  const g = Net.seat.filter(Boolean), to = free(k).slice(0, g.length).sort(); kind = G.opt.nk = k; sel = 0; Net.seat = [null, null, null, null]; for(const u in past) delete past[u];
  g.forEach((s, i) => { Net.seat[to[i]] = s; past[s.uid] = to[i]; }); G.save();
}
/* Šifra stola vrijedi pola dana, pa ista poveznica radi i kad domaćin zatvori i ponovno otvori igru. Uz nju se pamti tko je gdje sjedio. */
function table(){ const o = G.opt; if(!o.table || !self.Inet.valid(o.table.code) || Date.now() - o.table.t > 432e5) o.table = { code: self.Inet.code(), t: Date.now(), past: {} }; G.save(); return o.table; }
function share(){
  const t = `${L("Dođi na belu! Šifra stola:", "Come and play Bela! Table code:")} ${spaced(phone)}`, url = SITE + "#stol=" + phone;
  if(window.BelaBT) return window.BelaBT.share(t + "\n" + url);
  if(navigator.share) return navigator.share({ text: t, url }).catch(() => {});
  navigator.clipboard.writeText(t + "\n" + url).then(() => draw(L("Poveznica je kopirana. Zalijepi je u poruku.", "The link is copied. Paste it into a message.")), () => draw(url));
}
/* Dok igraš preko interneta zaslon se ne gasi, jer bi se s njim prekinula i veza. U Android aplikaciji to ionako vrijedi stalno. */
function awake(){ if(Net.role && document.visibilityState === "visible" && navigator.wakeLock) navigator.wakeLock.request("screen").then(l => { if(lock) lock.release(); lock = l; if(!Net.role){ l.release(); lock = null; } }).catch(() => {}); }
document.addEventListener("visibilitychange", awake); addEventListener("hashchange", () => Net.invited());
function scan(){ view = "scan"; seen = []; scanning = true; bt().scan(); }
const seats = (k, nm, real, btn) => `<div class="seats">${(k ? WHO[k].map((_, p) => p) : [2, 0, 3, 1]).map(p => { const t = `<small>${w(WHO[k][p])}</small>${G.esc(p ? nm(p) : nick())}${real(p) ? "" : L(" (računalo)", " (computer)")}`; return btn && p && size(k) > 2 ? `<button data-net="seat" data-v="${p}"${sel === p ? ' class="sel"' : ""}>${t}</button>` : `<div>${t}</div>`; }).join("")}</div>`;

function draw(err){
  const e = err ? `<p style="color:var(--gold)">${G.esc(err)}</p>` : ""; let h;
  const name = `<p><label for="nick">${L("Tvoje ime", "Your name")}</label></p><input id="nick" maxlength="10" autocomplete="off" value="${G.esc(nick())}">`;
  if(net() && !G.web && !window.BelaBT) h = `<h1>${L("Igra s prijateljima", "Play with friends")}</h1><p>${L("Na ovoj stranici to ne radi. Otvori Belu ovdje:", "It does not work on this page. Open Bela here:")}</p><p><a href="${SITE}" target="_blank" rel="noopener">${SITE.slice(8)}</a></p><button class="big" data-close>${L("Natrag", "Back")}</button>`;
  else if(view === "pick") h = `<h1>${L("Igra s prijateljima", "Play with friends")}</h1>${e}${name}${window.BelaBT ? `<div class="seg via">${[["net", "Internet"], ["bt", "Bluetooth"]].map(([k, n]) => `<button data-net="via" data-v="${k}" aria-pressed="${via === k}">${n}</button>`).join("")}</div>` : ""}
<p class="gap">${net() ? L("iPhone, Android i računalo igraju zajedno, s bilo kojeg mjesta.", "iPhone, Android and computers play together, from anywhere.") : L("Samo Android aplikacije, blizu jedna drugoj. Internet ne treba.", "Android apps only, close to each other. No internet needed.") + (bt().sdk() < 31 ? L(" Na ovom mobitelu za traženje uključi i lokaciju.", " On this phone, also turn on location to search.") : "")} ${L("Jedan otvori stol, ostali se pridruže.", "One opens a table, the others join.")}</p>${big("host", L("Otvori stol", "Open a table"))}${big("join", L("Pridruži se stolu", "Join a table"))}`;
  else if(view === "code") h = `<h1>${L("Pridruži se stolu", "Join a table")}</h1>${e}${asks || !nick() ? name : ""}<p class="gap"><label for="code">${L("Šifra stola", "Table code")}</label></p><input id="code" class="code" maxlength="8" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${G.esc(typed.length > 3 ? spaced(typed) : typed)}">${big("enter", L("Pridruži se", "Join"))}${big("out", L("Odustani", "Cancel"), "", 1)}`;
  else if(view === "wait"){
    const s = G.saved(kind), n = Net.seat.filter(Boolean).length;
    h = `<h1>${n ? `${L("Za stolom", "At the table")}: ${n + 1}` : L("Čekam igrače", "Waiting for players")}</h1>${e}${net() ? `<p>${L("Šifra stola", "Table code")}: <b class="code">${spaced(phone)}</b></p>${up ? "" : `<p style="color:var(--gold)">${L("Spajam se… Ako ovo ne nestane, provjeri internet.", "Connecting… If this does not go away, check your internet.")}</p>`}${big("share", L("Pošalji poveznicu", "Send the link"))}<p style="margin-top:12px">${L("Ostali otvore poveznicu ili u igri upišu šifru. Kad je pošalješ, vrati se u igru: dok nisi u njoj, ostali čekaju.", "The others open the link or type the code in the game. After sending it, come back to the game: while you are away, the others wait.")}</p>`
      : `<p>${L("Ostali neka odaberu „Pridruži se stolu” i zatim", "The others should choose “Join a table” and then")} <b>${G.esc(phone || L("ovaj mobitel", "this phone"))}</b>.</p>`}<div class="seg kd">${Object.keys(WHO).sort((a, b) => size(b) - size(a) || (a > b ? 1 : -1)).map(k => `<button data-net="kind" data-v="${k}" aria-pressed="${kind === k}"${tight(k) ? ' class="off"' : ""}>${G.kinds[k][0].replace(" bela", "")}</button>`).join("")}</div>${seats(kind, Net.name, p => !p || Net.seat[p], true)}
${size(kind) < 3 ? "" : `<p>${n ? L("Za zamjenu mjesta dodirni dva mjesta.", "To swap seats, tap two seats.") : L("Prazna mjesta igra računalo.", "The computer plays the empty seats.")}</p>`}<h2>${L("Nova igra do", "New game to")}</h2>${G.goals(`data-net="go"${n ? "" : " disabled"}`)}${s ? big("old", s.counted ? `${L("Nastavi meč", "Continue match")} ${G.score(s.match)}` : `${L("Nastavi partiju", "Continue game")} ${G.score(s.scores)}`, n ? "" : " disabled", 1) : ""}${net() ? "" : big("more", L("Ne vide me: produži vidljivost", "They cannot see me: stay visible longer"), "", 1)}${big("out", L("Zatvori stol", "Close the table"), "", 1)}`;
  }
  else if(view === "mix") h = `<h1>${L("Miješam karte…", "Shuffling…")}</h1><p>${L("Svi mobiteli za stolom miješaju zajedno.", "All phones at the table shuffle together.")}</p>${big("out", L("Zatvori stol", "Close the table"), "", 1)}`;
  else if(view === "scan") h = `<h1>${scanning ? L("Tražim mobitele…", "Looking for phones…") : L("Odaberi mobitel", "Choose a phone")}</h1>${e}<p>${L("Odaberi mobitel na kojem je otvoren stol.", "Choose the phone where the table is open.")}</p>${seen.map(d => `<button class="big" data-net="to" data-v="${G.esc(d.a)}">${G.esc(d.n)}</button>`).join("")}${scanning ? "" : big("again", L("Traži ponovno", "Search again"), "", seen.length)}${big("out", L("Odustani", "Cancel"), "", 1)}`;
  else if(view === "join" && net() && (moved || Net.back() === addr)) h = `<h1>${L("Vraćam te za stol…", "Taking you back to the table…")}</h1><p>${up ? moved ? L("Dok te nije bilo, stol je preuzeo mobitel drugog igrača.", "While you were away, another player’s phone took over the table.") : L("Ako se dugo ne spaja, ostali su vjerojatno završili igru.", "If it takes long, the others have probably finished.") : L("Čekam vezu s internetom.", "Waiting for the internet.")}</p>${big("out", L("Odustani", "Cancel"), "", 1)}`;
  else if(view === "join") h = `<h1>${L("Spajam se…", "Connecting…")}</h1><p>${!net() ? L("Ovo zna potrajati desetak sekundi.", "This can take about ten seconds.") : up ? L(`Tražim stol <b>${spaced(addr)}</b>. Domaćin mora imati otvorenu Belu na zaslonu. Ako se dugo ne spaja, provjeri šifru.`, `Looking for table <b>${spaced(addr)}</b>. The host must have Bela open on the screen. If it takes long, check the code.`) : L("Čekam vezu s internetom.", "Waiting for the internet.")}</p>${big("out", L("Odustani", "Cancel"), "", 1)}`;
  else if(view === "in") h = `<h1>${L("Za stolom si", "You are at the table")}</h1><p>${L("Čeka se da", "Waiting for")} ${G.esc(Net.names[Net.host] || L("domaćin", "the host"))} ${L("počne igru", "to start")}${G.kinds[Net.kind] ? `: <b>${G.kinds[Net.kind][0].toLowerCase()}</b>` : ""}.</p>${seats(G.kinds[Net.kind] ? Net.kind : "", p => Net.names[p], p => Net.real[p])}${big("out", L("Napusti stol", "Leave the table"), "", 1)}`;
  else if(view === "lost") h = `<h1>${L("Veza je prekinuta", "Connection lost")}</h1>${e}<p>${L("Ako je stol još otvoren, umjesto tebe igra računalo. Kad se vratiš, nastavljaš na svojem mjestu.", "If the table is still open, the computer is playing for you. When you come back, you take your seat again.")}</p><button class="big" data-net="to" data-v="${G.esc(addr)}">${L("Spoji se ponovno", "Reconnect")}</button>${big("out", L("Početni zaslon", "Start screen"), "", 1)}`;
  else if(view === "hush" && moved) h = `<h1>${L("Stol mijenja domaćina", "The table is changing hosts")}</h1><p>${L("Domaćin je izašao. Igra se sama nastavlja za nekoliko sekundi, a na tom mjestu dotad igra računalo.", "The host has left. The game continues by itself in a few seconds, and the computer plays that seat for now.")}</p>${big("out", L("Napusti stol", "Leave the table"), "", 1)}`;
  else if(view === "hush") h = `<h1>${L("Veza je zastala", "Connection paused")}</h1><p>${up ? G.esc(Net.names[Net.host] || L("Domaćin", "The host")) + L(" vodi stol i trenutačno se ne javlja. Možda igra trenutačno nije na zaslonu.", " is hosting and is not responding right now. The game may not be on their screen.") : L("Nemaš vezu s internetom.", "You have no internet connection.")} ${up && spare ? L("Ako se ne vrati, stol preuzima drugi mobitel, a na tom mjestu igra računalo. Ne moraš ništa raditi.", "If they do not come back, another phone takes over the table and the computer plays that seat. You do not have to do anything.") : L("Igra se sama nastavlja čim se veza vrati.", "The game continues by itself as soon as the connection is back.")}</p>${big("out", L("Napusti stol", "Leave the table"), "", 1)}`;
  else return;
  G.dialog(h, G.home);
}

/* Događaji iz aplikacije. */
self.btEvent = (type, id, data) => {
  if(type === "open" && !net() && Net.role !== "host" && view !== "join") return bt().drop(id);      // spojilo se tek nakon što je igrač odustao
  if(!view) return;
  if(type === "net"){ up = data === "up"; if(["wait", "join", "hush"].includes(view)) draw(); else if(view === "play" && !up && Net.role === "host") G.toast(L("Nema veze s internetom. Spajam se ponovno…", "No internet connection. Reconnecting…")); return; }
  if(type === "gone") return orphan(false);
  if(type === "doubt"){ Net.stall = true; return; }
  if(type === "sure"){ Net.stall = false; return; }
  if(type === "usurped"){                              // stol već vodi netko drugi: vraćam se kao gost
    if(Net.role !== "host" && !pend) return; pend = null; clearTimeout(pendT); clearTimeout(ghostT); addr = phone; link = 0; sel = 0; moved = true; Net.seat = []; Net.stall = Net.lent = false; Net.bots = []; Net.lvl = 0; Net.role = G.playing() ? "guest" : ""; view = "join"; bt().join(addr); return draw();
  }
  if(type === "quiet"){ if(data !== "x") still = true; if(pend) return; if(Net.role === "guest" && (view === "play" || view === "in")){ was = view; view = "hush"; draw(); } return; }
  if(type === "back"){ still = false; if(pend) return; if(Net.role === "guest" && view === "hush"){ moved = false; clearTimeout(heirT); view = was; view === "play" ? G.resume() : draw(); } return; }
  if(type === "hosting"){ phone = data; return view === "wait" && draw(); }
  if(type === "seen"){ const d = JSON.parse(data), i = seen.findIndex(x => x.a === d.a); if(i < 0) seen.push(d); else seen[i] = d; return view === "scan" && draw(); }
  if(type === "scanned"){ scanning = false; return view === "scan" && draw(); }
  if(type === "fail"){
    const t = L(...(FAIL[data] || FAIL.join)); scanning = false;
    if(view === "play") return;
    if(view === "join") view = G.playing() ? "lost" : seek(); else if(view === "scan" && data !== "scan"){ view = "pick"; } else if(view === "wait"){ Net.role = ""; Net.seat = []; view = "pick"; bt().stop(); }
    return draw(t);
  }
  if(type === "open"){ if(view !== "join" && !(net() && ["in", "play", "hush"].includes(view))) return; link = id; proof.first = true; proof.sent = proof.told = "";
    if(!moved && !still) spare = null;                 // stari domaćin je još živ: svoj dio ključa ne dam nikome
    const x = net() && spare && JSON.parse(spare).x; return post(id, { t: "hi", v: VER, k: 4, name: nick(), uid: G.opt.uid, part: x ? { id: x.id, parts: x.parts } : undefined });
  }
  if(type === "closed") return Net.role === "host" || pend ? left(id) : id === link && lost();
  if(type !== "msg") return;
  let m; try{ m = clean(data); }catch(e){ return; } if(!m) return;
  if(Net.role === "host" || pend) return m.t === "hi" ? hello(id, m) : m.t === "mix" ? each((i, p) => i === id && mixIn(Net.seat[p].uid, m)) : m.t === "act" && m.a && !pend ? each((i, p) => i === id && G.act(p, m.a)) : undefined;
  if(id !== link) return; still = false;
  if(m.t === "bye") return spare ? orphan(true) : undefined;
  if(m.t === "no"){ forgetBack(); link = 0; view = seek(); bt().drop(id); return draw(m.why === "ver" ? L("Nemate istu verziju Bele. Svi neka instaliraju najnoviju.", "You have different versions of Bela. Everyone should install the latest one.") : L("Stol je pun.", "The table is full.")); }
  if(m.t === "end"){ link = 0; addr = ""; G.home(); return G.dialog(`<h1>${L("Stol je zatvoren", "The table is closed")}</h1><p>${L("Domaćin je završio igru za ovim stolom.", "The host has ended the game at this table.")}</p><button class="big" data-close>${L("U redu", "OK")}</button>`); }
  if(m.t === "lobby"){ spare = null; moved = false; clearTimeout(heirT); if(!Net.role && net()) setTimeout(awake); Net.role = "guest"; Net.names = m.names; Net.real = m.real; Net.host = m.host; Net.kind = m.kind || ""; view = "in"; watch(m); return draw(); }
  if(m.t === "s"){
    if(!Net.role && net()) setTimeout(awake); Net.role = "guest"; Net.names = m.names; if(m.host) Net.host = m.host; const back = view !== "play"; view = "play"; moved = false; clearTimeout(heirT);
    const x = m.x && m.x.v === 4 ? m.x : null; spare = x ? data : null; watch(m);
    if(x && x.own === mine()) G.mine(anew({ ...m.S, counted: x.counted })); mark(); G.state(m, back);
  }
};
function hello(id, m){
  const old = !m.k, uid = tag(String(m.uid)); if(m.v !== VER || (old && kind && G.playing())) return post(id, { t: "no", why: "ver" });      // k: 1 zna i za druge vrste igre, 2 zna zvati usred otvorene bele
  let p = [1, 2, 3].find(q => Net.seat[q]?.uid === uid);
  if(!p && !G.playing()){ const g = Net.seat.filter(Boolean).length + 2; if(old && kind) sit(""); else if(g > size(kind) && g < 5) sit(g > 3 ? "" : "3"); }      // stiže nas više nego što ova igra prima
  if(p){ const o = Net.seat[p].id; if(o !== id) bt().drop(o); }              // isti igrač se vratio prije nego što je stara veza pala
  else p = past[uid] > 0 && past[uid] < size(kind) && !Net.seat[past[uid]] ? past[uid] : free(kind).find(q => !Net.seat[q]);
  if(!p) return post(id, { t: "no", why: "full" });
  const n = String(m.name || L("Gost", "Guest")).slice(0, 10), fresh = !Net.seat[p];
  Net.seat[p] = { id, uid, old, calls: m.k > 1, heir: m.k > 3, name: n }; past[uid] = p; sat.add(uid); if(net()) G.save(); changed(p, fresh && { k: "on", n, p }); if(pend) piece(uid, m.part);
}
function left(id){ const p = [1, 2, 3].find(q => Net.seat[q]?.id === id); if(!p) return; const n = Net.seat[p].name; Net.seat[p] = null; sel = 0; changed(p, { k: "off", n, p }); }
function changed(p, info){ if(pend) return; if(G.playing()) return G.seats(p, info || null); lobby(); if(view === "wait") draw(); }
function lost(){ link = 0; if(view === "hush") view = was; if(net()) bt().stop(); if(view === "in"){ Net.role = ""; view = seek(); return draw(L("Stol je zatvoren.", "The table is closed.")); } if(view === "play" || view === "join"){ view = G.playing() ? "lost" : seek(); draw(G.playing() ? "" : net() ? L("Stol je zatvoren.", "The table is closed.") : L(...FAIL.join)); } }
}
