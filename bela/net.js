/* Igra s prijateljima. Vezu drži Android aplikacija (window.BelaBT, vidi android/), a ovdje su mjesta za stolom i poruke.
   Domaćin vodi cijelu igru i svakome šalje samo njegov pogled na stol; gosti šalju poteze.
   Poruke su JSON: gost → hi, act; domaćin → lobby, s (stanje), no (odbijen), end (stol je zatvoren). */
{
const VER = 2, FREE = [2, 1, 3], WHO = ["Ti", "Desni protivnik", "Partner", "Lijevi protivnik"], APK = "https://tocki96.github.io/za-ducan/bela/Bela.apk";
const FAIL = { none: "Ovaj mobitel nema Bluetooth.", perm: "Bez dopuštenja za uređaje u blizini ne mogu se spojiti. Uključi ga u postavkama aplikacije.", off: "Bluetooth je isključen.", host: "Stol se nije uspio otvoriti. Isključi i uključi Bluetooth pa probaj opet.", scan: "Traženje nije uspjelo. Isključi i uključi Bluetooth pa probaj opet.", join: "Spajanje nije uspjelo. Provjeri je li stol na tom mobitelu otvoren i jeste li blizu." };
let G, seen = [], scanning = false, phone = "", sel = 0, view = "", link = 0, addr = "", past = {}, ending = 0;
const bt = () => window.BelaBT, clean = t => JSON.parse(t, (k, v) => typeof v === "string" ? v.replace(/[<>&"'`]/g, "").slice(0, 40) : v);
const big = (v, t, x = "", alt) => `<button class="big${alt ? " alt" : ""}" data-net="${v}"${x}>${t}</button>`;
const nick = () => G.opt.nick || (G.opt.names[0] !== "Ti" ? G.opt.names[0] : "");
const post = (id, m) => bt().send(id, JSON.stringify(m));
const each = f => [1, 2, 3].forEach(p => Net.seat[p] && f(Net.seat[p].id, p));

const Net = self.Net = {
  role: "", seat: [], names: [], apk: APK,
  init(g){ G = g; if(!G.opt.uid){ G.opt.uid = Math.random().toString(36).slice(2, 12); G.save(); } },
  name: p => Net.role === "guest" ? Net.names[p] || "?" : Net.seat[p] ? Net.seat[p].name : G.opt.names[p],
  stop(){                                          // domaćin prvo javi gostima da je stol zatvoren, pa tek onda prekine veze
    if(Net.role === "host" && Net.seat.some(Boolean)){ each(id => post(id, { t: "end" })); ending = setTimeout(cut, 500); }
    else if(Net.role || view) cut();
    Net.role = ""; Net.seat = []; Net.names = []; past = {}; view = ""; link = 0; sel = 0; scanning = false; },
  act: a => post(link, { t: "act", a }),
  push(S, m){ each((id, k) => post(id, { t: "s", S: Bela.seatView(S, k), says: Bela.turned([0, 1, 2, 3].map(p => m.says[p] || null), k), win: m.win, fresh: m.fresh, snd: m.snd || "", note: m.note || "",
    hold: m.hold && { k: m.hold.k, id: m.hold.id, ok: Bela.turned(m.hold.ok, k) }, names: names(k) })); },
  lobby(){ view = "pick"; draw(); },
  click(v, x){
    if(ending) cut();
    if(v === "host" || v === "join"){
      const n = document.getElementById("nick").value.replace(/[<>&"'`]/g, "").trim().slice(0, 10); if(!n) return draw("Upiši ime da te ostali prepoznaju.");
      G.opt.nick = n; G.save(); if(v === "host"){ Net.role = "host"; Net.seat = [null, null, null, null]; view = "wait"; bt().host(); } else scan();
    }
    else if(v === "again") scan();
    else if(v === "more") return bt().host();
    else if(v === "seat"){ x = +x; if(!sel) sel = x; else { [Net.seat[sel], Net.seat[x]] = [Net.seat[x], Net.seat[sel]]; sel = 0; lobby(); } }
    else if(v === "go" || v === "old"){ view = "play"; sel = 0; if(v === "go") G.goal(x); return G.begin(v === "old" ? G.saved() : null); }
    else if(v === "to"){ addr = x; view = "join"; scanning = false; bt().join(addr); }
    else if(v === "out") return document.getElementById("dlg").close();
    draw();
  }
};
function cut(){ clearTimeout(ending); ending = 0; bt()?.stop(); }
const names = k => Bela.turned([nick(), ...[1, 2, 3].map(Net.name)], k);
const lobby = () => each((id, k) => post(id, { t: "lobby", host: 4 - k, names: names(k), real: Bela.turned([true, ...[1, 2, 3].map(p => !!Net.seat[p])], k) }));
function scan(){ view = "scan"; seen = []; scanning = true; bt().scan(); }
const seats = (nm, real, btn) => `<div class="seats">${[2, 0, 3, 1].map(p => { const t = `<small>${WHO[p]}</small>${G.esc(p ? nm(p) : nick())}${real(p) ? "" : " (računalo)"}`; return btn && p ? `<button data-net="seat" data-v="${p}"${sel === p ? ' class="sel"' : ""}>${t}</button>` : `<div>${t}</div>`; }).join("")}</div>`;

function draw(err){
  const e = err ? `<p style="color:var(--gold)">${G.esc(err)}</p>` : ""; let h;
  if(!bt() && G.ios) h = `<h1>Igra s prijateljima</h1><p>Na iPhoneu to ne radi. Mobiteli se spajaju Bluetoothom kroz Android aplikaciju, a iPhone takvu vezu ne dopušta.</p><p>Protiv računala igra radi normalno, i bez interneta.</p><button class="big" data-close>Natrag</button>`;
  else if(!bt()) h = `<h1>Igra s prijateljima</h1><p>Za igru preko Bluetootha svatko treba Android aplikaciju Bela. Preglednik ne može spojiti dva mobitela Bluetoothom, a iPhone nije podržan.</p><p>Aplikacija: <a href="${APK}">${APK.slice(8)}</a></p><button class="big" data-close>Natrag</button>`;
  else if(view === "pick") h = `<h1>Igra s prijateljima</h1>${e}<p><label for="nick">Tvoje ime</label></p><input id="nick" maxlength="10" autocomplete="off" value="${G.esc(nick())}">${big("host", "Otvori stol")}${big("join", "Pridruži se stolu")}<p style="margin-top:12px">Jedan otvori stol, ostali se pridruže. Internet ne treba.${bt().sdk() < 31 ? " Na ovom mobitelu za traženje uključi i lokaciju." : ""}</p>`;
  else if(view === "wait"){
    const s = G.saved(), n = Net.seat.filter(Boolean).length;
    h = `<h1>${n ? `Za stolom: ${n + 1}` : "Čekam igrače"}</h1>${e}<p>Ostali neka odaberu „Pridruži se stolu” i zatim <b>${G.esc(phone || "ovaj mobitel")}</b>.</p>${seats(Net.name, p => !p || Net.seat[p], true)}
<p>${n ? "Za zamjenu mjesta dodirni dva mjesta." : "Prazna mjesta igra računalo."}</p><h2>Nova igra do</h2>${G.goals(`data-net="go"${n ? "" : " disabled"}`)}${s ? big("old", s.counted ? `Nastavi meč ${s.match[0]} : ${s.match[1]}` : `Nastavi partiju ${s.scores[0]} : ${s.scores[1]}`, n ? "" : " disabled", 1) : ""}${big("more", "Ne vide me: produži vidljivost", "", 1)}${big("out", "Zatvori stol", "", 1)}`;
  }
  else if(view === "scan") h = `<h1>${scanning ? "Tražim mobitele…" : "Odaberi mobitel"}</h1>${e}<p>Odaberi mobitel na kojem je otvoren stol.</p>${seen.map(d => `<button class="big" data-net="to" data-v="${G.esc(d.a)}">${G.esc(d.n)}</button>`).join("")}${scanning ? "" : big("again", "Traži ponovno", "", seen.length)}${big("out", "Odustani", "", 1)}`;
  else if(view === "join") h = `<h1>Spajam se…</h1><p>Ovo zna potrajati desetak sekundi.</p>${big("out", "Odustani", "", 1)}`;
  else if(view === "in") h = `<h1>Za stolom si</h1><p>Čeka se da ${G.esc(Net.names[Net.host] || "domaćin")} počne igru.</p>${seats(p => Net.names[p], p => Net.real[p])}${big("out", "Napusti stol", "", 1)}`;
  else if(view === "lost") h = `<h1>Veza je prekinuta</h1>${e}<p>Ako je stol još otvoren, umjesto tebe igra računalo. Kad se vratiš, nastavljaš na svojem mjestu.</p><button class="big" data-net="to" data-v="${G.esc(addr)}">Spoji se ponovno</button>${big("out", "Početni zaslon", "", 1)}`;
  else return;
  G.dialog(h, G.home);
}

/* Događaji iz aplikacije. */
self.btEvent = (type, id, data) => {
  if(!view) return;
  if(type === "hosting"){ phone = data; return view === "wait" && draw(); }
  if(type === "seen"){ const d = JSON.parse(data), i = seen.findIndex(x => x.a === d.a); if(i < 0) seen.push(d); else seen[i] = d; return view === "scan" && draw(); }
  if(type === "scanned"){ scanning = false; return view === "scan" && draw(); }
  if(type === "fail"){
    const t = FAIL[data] || FAIL.join; scanning = false;
    if(view === "play") return;
    if(view === "join") view = G.playing() ? "lost" : "scan"; else if(view === "scan" && data !== "scan"){ view = "pick"; } else if(view === "wait"){ Net.role = ""; Net.seat = []; view = "pick"; bt().stop(); }
    return draw(t);
  }
  if(type === "open"){ if(view !== "join") return; link = id; return post(id, { t: "hi", v: VER, name: nick(), uid: G.opt.uid }); }
  if(type === "closed") return Net.role === "host" ? left(id) : id === link && lost();
  if(type !== "msg") return;
  let m; try{ m = clean(data); }catch(e){ return; } if(!m) return;
  if(Net.role === "host") return m.t === "hi" ? hello(id, m) : m.t === "act" && m.a ? each((i, p) => i === id && G.act(p, m.a)) : undefined;
  if(id !== link) return;
  if(m.t === "no"){ link = 0; view = "scan"; bt().drop(id); return draw(m.why === "ver" ? "Nemate istu verziju Bele. Svi neka instaliraju najnoviju." : "Stol je pun."); }
  if(m.t === "end"){ link = 0; G.home(); return G.dialog(`<h1>Stol je zatvoren</h1><p>Domaćin je završio igru za ovim stolom.</p><button class="big" data-close>U redu</button>`); }
  if(m.t === "lobby"){ Net.role = "guest"; Net.names = m.names; Net.real = m.real; Net.host = m.host; view = "in"; return draw(); }
  if(m.t === "s"){ Net.role = "guest"; Net.names = m.names; const back = view !== "play"; view = "play"; G.state(m, back); }
};
function hello(id, m){
  if(m.v !== VER){ post(id, { t: "no", why: "ver" }); return; }
  const uid = String(m.uid); let p = [1, 2, 3].find(q => Net.seat[q]?.uid === uid);
  if(p){ const o = Net.seat[p].id; if(o !== id) bt().drop(o); }              // isti igrač se vratio prije nego što je stara veza pala
  else p = past[uid] && !Net.seat[past[uid]] ? past[uid] : FREE.find(q => !Net.seat[q]);
  if(!p) return post(id, { t: "no", why: "full" });
  Net.seat[p] = { id, uid, name: String(m.name || "Gost").slice(0, 10) }; past[uid] = p; changed(p);
}
function left(id){ const p = [1, 2, 3].find(q => Net.seat[q]?.id === id); if(!p) return; Net.seat[p] = null; sel = 0; changed(p); }
function changed(p){ if(G.playing()) return G.seats(p); lobby(); if(view === "wait") draw(); }
function lost(){ link = 0; if(view === "in"){ Net.role = ""; view = "scan"; return draw("Stol je zatvoren."); } if(view === "play" || view === "join"){ view = G.playing() ? "lost" : "scan"; draw(G.playing() ? "" : FAIL.join); } }
}
