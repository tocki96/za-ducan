/* Igra s prijateljima. Vezu drži inet.js (internet, svi uređaji) ili Android aplikacija (Bluetooth, window.BelaBT, vidi android/), a ovdje su mjesta za stolom i poruke.
   Domaćin vodi cijelu igru i svakome šalje samo njegov pogled na stol; gosti šalju poteze.
   Poruke su JSON: gost → hi, act; domaćin → lobby, s (stanje), no (odbijen), end (stol je zatvoren). */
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
    if(box){ G.opt.nick = box.value.replace(/[<>&"'`]/g, "").trim().slice(0, 10); G.save(); if(v !== "via" && v !== "out" && !G.opt.nick) return draw(L("Upiši ime da te ostali prepoznaju.", "Enter a name so the others know who you are.")); }
    if(v === "via"){ G.opt.via = via = x; G.save(); }
    else if(v === "host"){ Net.role = "host"; Net.seat = [null, null, null, null]; kind = WHO[G.opt.nk] ? G.opt.nk : ""; view = "wait"; if(net()){ past = table().past; bt().host(phone = table().code); awake(); } else bt().host(); }
    else if(v === "join"){ if(net()){ view = "code"; asks = false; typed = typed || G.opt.last || ""; } else return scan(), draw(); }
    else if(v === "enter"){ if(!self.Inet.valid(typed)) return draw(L("Šifra ima šest slova i brojki. Nikad nema O, I, Q, 0 ni 1.", "The code has six letters and digits. It never contains O, I, Q, 0 or 1.")); G.opt.last = addr = typed; G.save(); view = "join"; bt().join(addr); }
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
  else if(view === "scan") h = `<h1>${scanning ? L("Tražim mobitele…", "Looking for phones…") : L("Odaberi mobitel", "Choose a phone")}</h1>${e}<p>${L("Odaberi mobitel na kojem je otvoren stol.", "Choose the phone where the table is open.")}</p>${seen.map(d => `<button class="big" data-net="to" data-v="${G.esc(d.a)}">${G.esc(d.n)}</button>`).join("")}${scanning ? "" : big("again", L("Traži ponovno", "Search again"), "", seen.length)}${big("out", L("Odustani", "Cancel"), "", 1)}`;
  else if(view === "join") h = `<h1>${L("Spajam se…", "Connecting…")}</h1><p>${!net() ? L("Ovo zna potrajati desetak sekundi.", "This can take about ten seconds.") : up ? L(`Tražim stol <b>${spaced(addr)}</b>. Domaćin mora imati otvorenu Belu na zaslonu. Ako se dugo ne spaja, provjeri šifru.`, `Looking for table <b>${spaced(addr)}</b>. The host must have Bela open on the screen. If it takes long, check the code.`) : L("Čekam vezu s internetom.", "Waiting for the internet.")}</p>${big("out", L("Odustani", "Cancel"), "", 1)}`;
  else if(view === "in") h = `<h1>${L("Za stolom si", "You are at the table")}</h1><p>${L("Čeka se da", "Waiting for")} ${G.esc(Net.names[Net.host] || L("domaćin", "the host"))} ${L("počne igru", "to start")}${G.kinds[Net.kind] ? `: <b>${G.kinds[Net.kind][0].toLowerCase()}</b>` : ""}.</p>${seats(G.kinds[Net.kind] ? Net.kind : "", p => Net.names[p], p => Net.real[p])}${big("out", L("Napusti stol", "Leave the table"), "", 1)}`;
  else if(view === "lost") h = `<h1>${L("Veza je prekinuta", "Connection lost")}</h1>${e}<p>${L("Ako je stol još otvoren, umjesto tebe igra računalo. Kad se vratiš, nastavljaš na svojem mjestu.", "If the table is still open, the computer is playing for you. When you come back, you take your seat again.")}</p><button class="big" data-net="to" data-v="${G.esc(addr)}">${L("Spoji se ponovno", "Reconnect")}</button>${big("out", L("Početni zaslon", "Start screen"), "", 1)}`;
  else if(view === "hush") h = `<h1>${L("Veza je zastala", "Connection paused")}</h1><p>${up ? G.esc(Net.names[Net.host] || L("Domaćin", "The host")) + L(" vodi stol i trenutačno se ne javlja. Možda igra trenutačno nije na zaslonu.", " is hosting and is not responding right now. The game may not be on their screen.") : L("Nemaš vezu s internetom.", "You have no internet connection.")} ${L("Igra se sama nastavlja čim se veza vrati.", "The game continues by itself as soon as the connection is back.")}</p>${big("out", L("Napusti stol", "Leave the table"), "", 1)}`;
  else return;
  G.dialog(h, G.home);
}

/* Događaji iz aplikacije. */
self.btEvent = (type, id, data) => {
  if(type === "open" && !net() && Net.role !== "host" && view !== "join") return bt().drop(id);      // spojilo se tek nakon što je igrač odustao
  if(!view) return;
  if(type === "net"){ up = data === "up"; if(["wait", "join", "hush"].includes(view)) draw(); else if(view === "play" && !up && Net.role === "host") G.toast(L("Nema veze s internetom. Spajam se ponovno…", "No internet connection. Reconnecting…")); return; }
  if(type === "quiet"){ if(Net.role === "guest" && (view === "play" || view === "in")){ was = view; view = "hush"; draw(); } return; }
  if(type === "back"){ if(Net.role === "guest" && view === "hush"){ view = was; view === "play" ? G.resume() : draw(); } return; }
  if(type === "hosting"){ phone = data; return view === "wait" && draw(); }
  if(type === "seen"){ const d = JSON.parse(data), i = seen.findIndex(x => x.a === d.a); if(i < 0) seen.push(d); else seen[i] = d; return view === "scan" && draw(); }
  if(type === "scanned"){ scanning = false; return view === "scan" && draw(); }
  if(type === "fail"){
    const t = L(...(FAIL[data] || FAIL.join)); scanning = false;
    if(view === "play") return;
    if(view === "join") view = G.playing() ? "lost" : seek(); else if(view === "scan" && data !== "scan"){ view = "pick"; } else if(view === "wait"){ Net.role = ""; Net.seat = []; view = "pick"; bt().stop(); }
    return draw(t);
  }
  if(type === "open"){ if(view !== "join" && !(net() && ["in", "play", "hush"].includes(view))) return; link = id; return post(id, { t: "hi", v: VER, k: 2, name: nick(), uid: G.opt.uid }); }
  if(type === "closed") return Net.role === "host" ? left(id) : id === link && lost();
  if(type !== "msg") return;
  let m; try{ m = clean(data); }catch(e){ return; } if(!m) return;
  if(Net.role === "host") return m.t === "hi" ? hello(id, m) : m.t === "act" && m.a ? each((i, p) => i === id && G.act(p, m.a)) : undefined;
  if(id !== link) return;
  if(m.t === "no"){ link = 0; view = seek(); bt().drop(id); return draw(m.why === "ver" ? L("Nemate istu verziju Bele. Svi neka instaliraju najnoviju.", "You have different versions of Bela. Everyone should install the latest one.") : L("Stol je pun.", "The table is full.")); }
  if(m.t === "end"){ link = 0; G.home(); return G.dialog(`<h1>${L("Stol je zatvoren", "The table is closed")}</h1><p>${L("Domaćin je završio igru za ovim stolom.", "The host has ended the game at this table.")}</p><button class="big" data-close>${L("U redu", "OK")}</button>`); }
  if(m.t === "lobby"){ if(!Net.role && net()) setTimeout(awake); Net.role = "guest"; Net.names = m.names; Net.real = m.real; Net.host = m.host; Net.kind = m.kind || ""; view = "in"; return draw(); }
  if(m.t === "s"){ Net.role = "guest"; Net.names = m.names; const back = view !== "play"; view = "play"; G.state(m, back); }
};
function hello(id, m){
  const old = !m.k, uid = String(m.uid); if(m.v !== VER || (old && kind && G.playing())) return post(id, { t: "no", why: "ver" });      // k: 1 zna i za druge vrste igre, 2 zna zvati usred otvorene bele
  let p = [1, 2, 3].find(q => Net.seat[q]?.uid === uid);
  if(!p && !G.playing()){ const g = Net.seat.filter(Boolean).length + 2; if(old && kind) sit(""); else if(g > size(kind) && g < 5) sit(g > 3 ? "" : "3"); }      // stiže nas više nego što ova igra prima
  if(p){ const o = Net.seat[p].id; if(o !== id) bt().drop(o); }              // isti igrač se vratio prije nego što je stara veza pala
  else p = past[uid] < size(kind) && !Net.seat[past[uid]] ? past[uid] : free(kind).find(q => !Net.seat[q]);
  if(!p) return post(id, { t: "no", why: "full" });
  Net.seat[p] = { id, uid, old, calls: m.k > 1, name: String(m.name || L("Gost", "Guest")).slice(0, 10) }; past[uid] = p; if(net()) G.save(); changed(p);
}
function left(id){ const p = [1, 2, 3].find(q => Net.seat[q]?.id === id); if(!p) return; Net.seat[p] = null; sel = 0; changed(p); }
function changed(p){ if(G.playing()) return G.seats(p); lobby(); if(view === "wait") draw(); }
function lost(){ link = 0; if(view === "hush") view = was; if(net()) bt().stop(); if(view === "in"){ Net.role = ""; view = seek(); return draw(L("Stol je zatvoren.", "The table is closed.")); } if(view === "play" || view === "join"){ view = G.playing() ? "lost" : seek(); draw(G.playing() ? "" : net() ? L("Stol je zatvoren.", "The table is closed.") : L(...FAIL.join)); } }
}
