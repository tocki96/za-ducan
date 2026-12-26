/* Igra s prijateljima. Vezu drži inet.js (internet, svi uređaji) ili Android aplikacija (Bluetooth, window.BelaBT, vidi android/), a ovdje su mjesta za stolom i poruke.
   Domaćin vodi cijelu igru i svakome šalje samo njegov pogled na stol; gosti šalju poteze.
   Poruke su JSON: gost → hi, act; domaćin → lobby, s (stanje), no (odbijen), end (stol je zatvoren). */
{
/* Stol može biti u četvero, u troje, u dvoje ili otvoren (vrste su u game.js). Mjesta se broje udesno od domaćina, on je 0. */
const VER = 2, WHO = { "": ["Ti", "Desni protivnik", "Partner", "Lijevi protivnik"], 3: ["Ti", "Desni protivnik", "Lijevi protivnik"], 2: ["Ti", "Protivnik"], o: ["Ti", "Protivnik"] };
const size = k => WHO[k].length, free = k => k ? size(k) > 2 ? [1, 2] : [1] : [2, 1, 3], SITE = "https://tocki96.github.io/bela/", APK = SITE + "Bela.apk";
/* Odakle aplikacija čita ima li nove verzije. One do 2.8 smiju čitati samo staru adresu, pa na njoj ostaje kopija igre (stara-adresa.sh). */
const FROM = window.BelaBT ? window.BelaBT.site ? window.BelaBT.site() : "https://tocki96.github.io/za-ducan/bela/" : SITE;
const FAIL = { web: "Ovaj preglednik ne podržava igru preko interneta. Ažuriraj ga pa probaj opet.", none: "Ovaj mobitel nema Bluetooth.", perm: "Bez dopuštenja za uređaje u blizini ne mogu se spojiti. Uključi ga u postavkama aplikacije.", off: "Bluetooth je isključen.", host: "Stol se nije uspio otvoriti. Isključi i uključi Bluetooth pa probaj opet.", scan: "Traženje nije uspjelo. Isključi i uključi Bluetooth pa probaj opet.", join: "Spajanje nije uspjelo. Provjeri je li stol na tom mobitelu otvoren i jeste li blizu." };
let G, seen = [], scanning = false, phone = "", sel = 0, view = "", link = 0, addr = "", past = {}, ending = 0;
let kind = "", via = "net", up = false, was = "", typed = "", asks = false, lock = null;                    // up: ima li veze s posrednikom; was: što je bilo prije zastoja
const net = () => via === "net", bt = () => net() ? self.Inet : window.BelaBT, seek = () => net() ? "code" : "scan", spaced = c => c.slice(0, 3) + " " + c.slice(3);
const clean = t => JSON.parse(t, (k, v) => typeof v === "string" ? v.replace(/[<>&"'`]/g, "").slice(0, 40) : v);
const big = (v, t, x = "", alt) => `<button class="big${alt ? " alt" : ""}" data-net="${v}"${x}>${t}</button>`;
const nick = () => G.opt.nick || (G.opt.names[0] !== "Ti" ? G.opt.names[0] : "");
const post = (id, m) => bt().send(id, JSON.stringify(m));
const each = f => [1, 2, 3].forEach(p => Net.seat[p] && f(Net.seat[p].id, p));

const Net = self.Net = {
  role: "", seat: [], names: [], apk: APK, site: SITE, from: FROM,
  init(g){ G = g; if(!G.opt.uid){ G.opt.uid = Math.random().toString(36).slice(2, 12); G.save(); } via = window.BelaBT && G.opt.via === "bt" ? "bt" : "net"; },
  invited(){ const m = /^#stol=(.+)/.exec(location.hash); if(m && !view && !G.playing()){ typed = self.Inet.tidy(decodeURIComponent(m[1])); via = "net"; view = "code"; asks = true; draw(); } },
  name: p => Net.role === "guest" ? Net.names[p] || "?" : Net.seat[p] ? Net.seat[p].name : G.opt.names[kind ? BelaSolo.MODE[kind].at[p] : p],
  stop(){                                          // domaćin prvo javi gostima da je stol zatvoren, pa tek onda prekine veze
    if(Net.role === "host" && Net.seat.some(Boolean)){ each(id => post(id, { t: "end" })); ending = setTimeout(cut, 500); }
    else if(Net.role || view) cut();
    if(view && location.hash) history.replaceState(null, "", location.pathname + location.search);
    if(lock){ lock.release(); lock = null; }
    Net.role = ""; Net.seat = []; Net.names = []; past = {}; view = ""; link = 0; sel = 0; scanning = up = false; },
  act: a => post(link, { t: "act", a }),
  push(S, m){ each((id, k) => post(id, { t: "s", S: (S.mode ? BelaSolo : Bela).seatView(S, k), says: Bela.turned(S.hands.map((_, p) => m.says[p] || null), k), win: m.win, fresh: m.fresh, snd: m.snd || "", note: m.note || "",
    hold: m.hold && { k: m.hold.k, id: m.hold.id, ok: Bela.turned(m.hold.ok, k) }, names: names(k) })); },
  lobby(){ view = "pick"; draw(); },
  click(v, x){
    if(ending) cut();
    const box = document.getElementById("nick"), code = document.getElementById("code"); if(code) typed = self.Inet.tidy(code.value);
    if(box){ G.opt.nick = box.value.replace(/[<>&"'`]/g, "").trim().slice(0, 10); G.save(); if(v !== "via" && v !== "out" && !G.opt.nick) return draw("Upiši ime da te ostali prepoznaju."); }
    if(v === "via"){ G.opt.via = via = x; G.save(); }
    else if(v === "host"){ Net.role = "host"; Net.seat = [null, null, null, null]; kind = WHO[G.opt.nk] ? G.opt.nk : ""; view = "wait"; if(net()){ past = table().past; bt().host(phone = table().code); awake(); } else bt().host(); }
    else if(v === "join"){ if(net()){ view = "code"; asks = false; typed = typed || G.opt.last || ""; } else return scan(), draw(); }
    else if(v === "enter"){ if(!self.Inet.valid(typed)) return draw("Šifra ima šest slova i brojki. Nikad nema O, I, Q, 0 ni 1."); G.opt.last = addr = typed; G.save(); view = "join"; bt().join(addr); }
    else if(v === "share") return share();
    else if(v === "again") scan();
    else if(v === "more") return bt().host();
    else if(v === "kind"){ if(tight(x)) return draw(tight(x)); sit(x); lobby(); }
    else if(v === "seat"){ x = +x; if(!sel) sel = x; else { [Net.seat[sel], Net.seat[x]] = [Net.seat[x], Net.seat[sel]]; for(const p of [sel, x]) if(Net.seat[p]) past[Net.seat[p].uid] = p; sel = 0; G.save(); lobby(); } }      // i nakon prekida veze svatko se vraća na novo mjesto
    else if(v === "go" || v === "old"){ view = "play"; sel = 0; if(v === "go") G.goal(x); return G.begin(v === "old" ? G.saved(kind) : null, kind); }
    else if(v === "to"){ addr = x; view = "join"; scanning = false; bt().join(addr); }
    else if(v === "out") return document.getElementById("dlg").close();
    draw();
  }
};
function cut(){ clearTimeout(ending); ending = 0; bt()?.stop(); }
const all = f => WHO[kind].map((_, p) => f(p)), names = k => Bela.turned(all(p => p ? Net.name(p) : nick()), k);
const lobby = () => each((id, k) => post(id, { t: "lobby", kind, host: size(kind) - k, names: names(k), real: Bela.turned(all(p => !p || !!Net.seat[p]), k) }));
/* Zašto se za ovim stolom ne može igrati vrsta k: previše ljudi ili nečija stara verzija. */
function tight(k){
  const g = Net.seat.filter(Boolean), old = g.find(s => s.old); if(k && old) return `${old.name} ima staru verziju Bele i može igrati samo u četvero.`;
  return g.length < size(k) ? "" : `Za stolom vas je ${g.length + 1}, a to je igra za ${size(k)}.`;
}
/* Promijeni vrstu igre i posjedni goste na nova mjesta, istim redom oko stola. Vrsta se pamti, da se poslije na istom mjestu nastavi ista partija. */
function sit(k){
  const g = Net.seat.filter(Boolean), to = free(k).slice(0, g.length).sort(); kind = G.opt.nk = k; sel = 0; Net.seat = [null, null, null, null]; for(const u in past) delete past[u];
  g.forEach((s, i) => { Net.seat[to[i]] = s; past[s.uid] = to[i]; }); G.save();
}
/* Šifra stola vrijedi pola dana, pa ista poveznica radi i kad domaćin zatvori i ponovno otvori igru. Uz nju se pamti tko je gdje sjedio. */
function table(){ const o = G.opt; if(!o.table || !self.Inet.valid(o.table.code) || Date.now() - o.table.t > 432e5) o.table = { code: self.Inet.code(), t: Date.now(), past: {} }; G.save(); return o.table; }
function share(){
  const t = `Dođi na belu! Šifra stola: ${spaced(phone)}`, url = SITE + "#stol=" + phone;
  if(window.BelaBT) return window.BelaBT.share(t + "\n" + url);
  if(navigator.share) return navigator.share({ text: t, url }).catch(() => {});
  navigator.clipboard.writeText(t + "\n" + url).then(() => draw("Poveznica je kopirana. Zalijepi je u poruku."), () => draw(url));
}
/* Dok igraš preko interneta zaslon se ne gasi, jer bi se s njim prekinula i veza. U Android aplikaciji to ionako vrijedi stalno. */
function awake(){ if(Net.role && document.visibilityState === "visible" && navigator.wakeLock) navigator.wakeLock.request("screen").then(l => { if(lock) lock.release(); lock = l; if(!Net.role){ l.release(); lock = null; } }).catch(() => {}); }
document.addEventListener("visibilitychange", awake); addEventListener("hashchange", () => Net.invited());
function scan(){ view = "scan"; seen = []; scanning = true; bt().scan(); }
const seats = (k, nm, real, btn) => `<div class="seats">${(k ? WHO[k].map((_, p) => p) : [2, 0, 3, 1]).map(p => { const t = `<small>${WHO[k][p]}</small>${G.esc(p ? nm(p) : nick())}${real(p) ? "" : " (računalo)"}`; return btn && p && size(k) > 2 ? `<button data-net="seat" data-v="${p}"${sel === p ? ' class="sel"' : ""}>${t}</button>` : `<div>${t}</div>`; }).join("")}</div>`;

function draw(err){
  const e = err ? `<p style="color:var(--gold)">${G.esc(err)}</p>` : ""; let h;
  const name = `<p><label for="nick">Tvoje ime</label></p><input id="nick" maxlength="10" autocomplete="off" value="${G.esc(nick())}">`;
  if(net() && !G.web && !window.BelaBT) h = `<h1>Igra s prijateljima</h1><p>Na ovoj stranici to ne radi. Otvori Belu ovdje:</p><p><a href="${SITE}" target="_blank" rel="noopener">${SITE.slice(8)}</a></p><button class="big" data-close>Natrag</button>`;
  else if(view === "pick") h = `<h1>Igra s prijateljima</h1>${e}${name}${window.BelaBT ? `<div class="seg via">${[["net", "Internet"], ["bt", "Bluetooth"]].map(([k, n]) => `<button data-net="via" data-v="${k}" aria-pressed="${via === k}">${n}</button>`).join("")}</div>` : ""}
<p class="gap">${net() ? "iPhone, Android i računalo igraju zajedno, s bilo kojeg mjesta." : `Samo Android aplikacije, blizu jedna drugoj. Internet ne treba.${bt().sdk() < 31 ? " Na ovom mobitelu za traženje uključi i lokaciju." : ""}`} Jedan otvori stol, ostali se pridruže.</p>${big("host", "Otvori stol")}${big("join", "Pridruži se stolu")}`;
  else if(view === "code") h = `<h1>Pridruži se stolu</h1>${e}${asks || !nick() ? name : ""}<p class="gap"><label for="code">Šifra stola</label></p><input id="code" class="code" maxlength="8" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${G.esc(typed.length > 3 ? spaced(typed) : typed)}">${big("enter", "Pridruži se")}${big("out", "Odustani", "", 1)}`;
  else if(view === "wait"){
    const s = G.saved(kind), n = Net.seat.filter(Boolean).length;
    h = `<h1>${n ? `Za stolom: ${n + 1}` : "Čekam igrače"}</h1>${e}${net() ? `<p>Šifra stola: <b class="code">${spaced(phone)}</b></p>${up ? "" : '<p style="color:var(--gold)">Spajam se… Ako ovo ne nestane, provjeri internet.</p>'}${big("share", "Pošalji poveznicu")}<p style="margin-top:12px">Ostali otvore poveznicu ili u igri upišu šifru. Kad je pošalješ, vrati se u igru: dok nisi u njoj, ostali čekaju.</p>`
      : `<p>Ostali neka odaberu „Pridruži se stolu” i zatim <b>${G.esc(phone || "ovaj mobitel")}</b>.</p>`}<div class="seg kd">${Object.keys(WHO).sort((a, b) => size(b) - size(a) || (a > b ? 1 : -1)).map(k => `<button data-net="kind" data-v="${k}" aria-pressed="${kind === k}"${tight(k) ? ' class="off"' : ""}>${G.kinds[k][0].replace(" bela", "")}</button>`).join("")}</div>${seats(kind, Net.name, p => !p || Net.seat[p], true)}
${size(kind) < 3 ? "" : `<p>${n ? "Za zamjenu mjesta dodirni dva mjesta." : "Prazna mjesta igra računalo."}</p>`}<h2>Nova igra do</h2>${G.goals(`data-net="go"${n ? "" : " disabled"}`)}${s ? big("old", s.counted ? `Nastavi meč ${G.score(s.match)}` : `Nastavi partiju ${G.score(s.scores)}`, n ? "" : " disabled", 1) : ""}${net() ? "" : big("more", "Ne vide me: produži vidljivost", "", 1)}${big("out", "Zatvori stol", "", 1)}`;
  }
  else if(view === "scan") h = `<h1>${scanning ? "Tražim mobitele…" : "Odaberi mobitel"}</h1>${e}<p>Odaberi mobitel na kojem je otvoren stol.</p>${seen.map(d => `<button class="big" data-net="to" data-v="${G.esc(d.a)}">${G.esc(d.n)}</button>`).join("")}${scanning ? "" : big("again", "Traži ponovno", "", seen.length)}${big("out", "Odustani", "", 1)}`;
  else if(view === "join") h = `<h1>Spajam se…</h1><p>${!net() ? "Ovo zna potrajati desetak sekundi." : up ? `Tražim stol <b>${spaced(addr)}</b>. Domaćin mora imati otvorenu Belu na zaslonu. Ako se dugo ne spaja, provjeri šifru.` : "Čekam vezu s internetom."}</p>${big("out", "Odustani", "", 1)}`;
  else if(view === "in") h = `<h1>Za stolom si</h1><p>Čeka se da ${G.esc(Net.names[Net.host] || "domaćin")} počne igru${G.kinds[Net.kind] ? `: <b>${G.kinds[Net.kind][0].toLowerCase()}</b>` : ""}.</p>${seats(G.kinds[Net.kind] ? Net.kind : "", p => Net.names[p], p => Net.real[p])}${big("out", "Napusti stol", "", 1)}`;
  else if(view === "lost") h = `<h1>Veza je prekinuta</h1>${e}<p>Ako je stol još otvoren, umjesto tebe igra računalo. Kad se vratiš, nastavljaš na svojem mjestu.</p><button class="big" data-net="to" data-v="${G.esc(addr)}">Spoji se ponovno</button>${big("out", "Početni zaslon", "", 1)}`;
  else if(view === "hush") h = `<h1>Veza je zastala</h1><p>${up ? `${G.esc(Net.names[Net.host] || "Domaćin")} vodi stol i trenutačno se ne javlja. Možda igra trenutačno nije na zaslonu.` : "Nemaš vezu s internetom."} Igra se sama nastavlja čim se veza vrati.</p>${big("out", "Napusti stol", "", 1)}`;
  else return;
  G.dialog(h, G.home);
}

/* Događaji iz aplikacije. */
self.btEvent = (type, id, data) => {
  if(type === "open" && !net() && Net.role !== "host" && view !== "join") return bt().drop(id);      // spojilo se tek nakon što je igrač odustao
  if(!view) return;
  if(type === "net"){ up = data === "up"; if(["wait", "join", "hush"].includes(view)) draw(); else if(view === "play" && !up && Net.role === "host") G.toast("Nema veze s internetom. Spajam se ponovno…"); return; }
  if(type === "quiet"){ if(Net.role === "guest" && (view === "play" || view === "in")){ was = view; view = "hush"; draw(); } return; }
  if(type === "back"){ if(Net.role === "guest" && view === "hush"){ view = was; view === "play" ? G.resume() : draw(); } return; }
  if(type === "hosting"){ phone = data; return view === "wait" && draw(); }
  if(type === "seen"){ const d = JSON.parse(data), i = seen.findIndex(x => x.a === d.a); if(i < 0) seen.push(d); else seen[i] = d; return view === "scan" && draw(); }
  if(type === "scanned"){ scanning = false; return view === "scan" && draw(); }
  if(type === "fail"){
    const t = FAIL[data] || FAIL.join; scanning = false;
    if(view === "play") return;
    if(view === "join") view = G.playing() ? "lost" : seek(); else if(view === "scan" && data !== "scan"){ view = "pick"; } else if(view === "wait"){ Net.role = ""; Net.seat = []; view = "pick"; bt().stop(); }
    return draw(t);
  }
  if(type === "open"){ if(view !== "join" && !(net() && ["in", "play", "hush"].includes(view))) return; link = id; return post(id, { t: "hi", v: VER, k: 1, name: nick(), uid: G.opt.uid }); }
  if(type === "closed") return Net.role === "host" ? left(id) : id === link && lost();
  if(type !== "msg") return;
  let m; try{ m = clean(data); }catch(e){ return; } if(!m) return;
  if(Net.role === "host") return m.t === "hi" ? hello(id, m) : m.t === "act" && m.a ? each((i, p) => i === id && G.act(p, m.a)) : undefined;
  if(id !== link) return;
  if(m.t === "no"){ link = 0; view = seek(); bt().drop(id); return draw(m.why === "ver" ? "Nemate istu verziju Bele. Svi neka instaliraju najnoviju." : "Stol je pun."); }
  if(m.t === "end"){ link = 0; G.home(); return G.dialog(`<h1>Stol je zatvoren</h1><p>Domaćin je završio igru za ovim stolom.</p><button class="big" data-close>U redu</button>`); }
  if(m.t === "lobby"){ if(!Net.role && net()) setTimeout(awake); Net.role = "guest"; Net.names = m.names; Net.real = m.real; Net.host = m.host; Net.kind = m.kind || ""; view = "in"; return draw(); }
  if(m.t === "s"){ Net.role = "guest"; Net.names = m.names; const back = view !== "play"; view = "play"; G.state(m, back); }
};
function hello(id, m){
  const old = !m.k, uid = String(m.uid); if(m.v !== VER || (old && kind && G.playing())) return post(id, { t: "no", why: "ver" });      // k: zna i za druge vrste igre
  let p = [1, 2, 3].find(q => Net.seat[q]?.uid === uid);
  if(!p && !G.playing()){ const g = Net.seat.filter(Boolean).length + 2; if(old && kind) sit(""); else if(g > size(kind) && g < 5) sit(g > 3 ? "" : "3"); }      // stiže nas više nego što ova igra prima
  if(p){ const o = Net.seat[p].id; if(o !== id) bt().drop(o); }              // isti igrač se vratio prije nego što je stara veza pala
  else p = past[uid] < size(kind) && !Net.seat[past[uid]] ? past[uid] : free(kind).find(q => !Net.seat[q]);
  if(!p) return post(id, { t: "no", why: "full" });
  Net.seat[p] = { id, uid, old, name: String(m.name || "Gost").slice(0, 10) }; past[uid] = p; if(net()) G.save(); changed(p);
}
function left(id){ const p = [1, 2, 3].find(q => Net.seat[q]?.id === id); if(!p) return; Net.seat[p] = null; sel = 0; changed(p); }
function changed(p){ if(G.playing()) return G.seats(p); lobby(); if(view === "wait") draw(); }
function lost(){ link = 0; if(view === "hush") view = was; if(net()) bt().stop(); if(view === "in"){ Net.role = ""; view = seek(); return draw("Stol je zatvoren."); } if(view === "play" || view === "join"){ view = G.playing() ? "lost" : seek(); draw(G.playing() ? "" : net() ? "Stol je zatvoren." : FAIL.join); } }
}
