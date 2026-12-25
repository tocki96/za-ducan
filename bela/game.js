/* Prikaz i tijek igre. Pravila su u engine.js, slike karata u cards.js. */
{
const $ = id => document.getElementById(id), B = Bela, KEY = "bela-igra-1", OPT = "bela-postavke-1";
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const O = Object.assign({ level: 3, speed: 2, target: 1001, deck: "h", view: 3, size: 2, vol: 70, names: ["Ti", "Joža", "Barica", "Štef"], wins: [0, 0] }, load(OPT));
const save = () => store(OPT, O), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const N = p => esc(O.names[p]), me = () => O.names[0] === "Ti";
let S = null, says = {}, timer = 0, fresh = -1, warn = "", showWin = false, playing = false, askBela = -1;
const wait = () => [0, 1500, 900, 450][O.speed], suitTxt = s => B.SUITS[s] + " " + Cards.icon(s);
const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };

/* ---------- zvuk (stvara se u pregledniku, bez datoteka) ---------- */
let ac = null;
function sound(kind){
  if(!O.vol) return;
  try{
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); if(ac.state !== "running"){ ac.resume(); }
    const t = ac.currentTime, g = ac.createGain(), v = O.vol / 100; g.connect(ac.destination);
    if(kind === "card" || kind === "take"){
      const len = kind === "card" ? .07 : .22, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
      for(let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (kind === "card" ? (1 - i / d.length) ** 3 : Math.sin(Math.PI * i / d.length) * .35);
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = kind === "card" ? 2600 : 1500; s.buffer = buf; s.connect(f); f.connect(g); g.gain.value = v * .8; s.start(t);
    } else for(const [i, hz] of (kind === "win" ? [523, 659, 784] : kind === "lose" ? [392, 311] : [660]).entries()){
      const o = ac.createOscillator(), e = ac.createGain(), at = t + i * .14; o.type = "triangle"; o.frequency.value = hz; o.connect(e); e.connect(g);
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(v * .25, at + .02); e.gain.exponentialRampToValueAtTime(.001, at + .3); o.start(at); o.stop(at + .32);
    }
  }catch(e){}
}

const P = {
  man: '<path d="M12 3c-3 0-4 2.2-4 4.5S9.5 12 9.5 13.5 4 15 4 17v4h16v-4c0-2-5.5-2-5.5-3.5S16 10 16 7.5 15 3 12 3z"/>',
  snd: '<path d="M3 9.5v5h4l5 4v-13l-5 4zM15.5 9.5a4 4 0 0 1 0 5M18 7a8 8 0 0 1 0 10"/>', mute: '<path d="M3 9.5v5h4l5 4v-13l-5 4zM16 9l5 6M21 9l-5 6"/>',
  club: '<path d="M12 3a4 4 0 0 1 3.5 6A4 4 0 1 1 13 14.5c0 3 1 5 3 6H8c2-1 3-3 3-6A4 4 0 1 1 8.5 9 4 4 0 0 1 12 3z"/>',
  gear: '<circle cx="12" cy="12" r="4"/><path d="M10 2h4l.6 3 2.2 1.2 2.800-1 2 3.5-2.2 2v2.600l2.2 2-2 3.5-2.800-1L14.600 19l-.6 3h-4l-.6-3-2.2-1.2-2.800 1-2-3.5 2.2-2v-2.600l-2.2-2 2-3.5 2.800 1L9.400 5z"/>',
  zoom: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20M7.5 10h5"/>',
  view: '<path d="M7 5h10l4 14H3z"/>', fast: '<path d="M4 6l8 6-8 6zM12 6l8 6-8 6z"/>', flag: '<path d="M6 21V4h12l-3 4 3 4H6"/>', go: '<path d="M7 4l12 8-12 8z"/>', book: '<path d="M5 4h14v16H5zM9 8h6M9 12h6"/>'
};
const svg = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
const CL = `<button class="rnd x cl" data-close aria-label="Zatvori"><svg class="i" viewBox="0 0 24 24"><path d="M7 3l10 18M17 3L7 21"/></svg></button>`;

/* ---------- stol ---------- */
function sorted(h){                               // adut prvi, unutar boje od najjače
  const o = s => s === S.trump ? -1 : s;
  return h.slice().sort((a, b) => o(B.suit(a)) - o(B.suit(b)) || B.power(b, S.trump) - B.power(a, S.trump));
}
const DECK = `<span class="dk" role="img" aria-label="miješa">${Cards.back.repeat(3)}</span>`;
const called = () => S.caller ? N(S.caller) : me() ? "ti" : N(0);
function render(){
  const live = S.phase === "bid" || S.phase === "declare" || S.phase === "play" || S.phase === "trick";
  $("score").innerHTML = ["MI", "VI"].map((n, i) => `<div><span>${n}<i style="font-style:normal">(${O.wins[i]})</i></span><b>${S.scores[i]}</b><small>igra ${live ? S.pts[i] : 0}</small></div>`).join("");
  $("tr").innerHTML = S.trump >= 0 ? `${Cards.icon(S.trump)}<span>zove ${called()}</span>` : "";
  $("deal").innerHTML = `${DECK}<span><i>miješa </i>${S.dealer || !me() ? N(S.dealer) : "ti"}</span>`;
  $("last").disabled = !S.done.length; $("decls").disabled = S.declW < 0;
  $("snd").innerHTML = svg(O.vol ? "snd" : "mute");
  const w = showWin && S.trick.length ? B.best(S.trick, S.trump).p : -1, busy = S.phase !== "score" && S.phase !== "over";
  $("plane").innerHTML = `<div id="board">${[1, 0, 3, 2].map(s => `<img class="co" src="cards/boja${s}.webp" alt="">`).join("")}<svg class="mark" viewBox="0 0 400 170" aria-hidden="true"><use href="#mark"/></svg>`
    + [0, 1, 2, 3].map(p => `<div class="nm n${p}${busy && p === S.turn ? " on" : ""}">${N(p)}${p === S.dealer ? DECK : ""}</div>`).join("") + `</div>`
    + [1, 2, 3].map(p => `<div class="bk b${p}">${Cards.back.repeat(S.hands[p].length + S.talon[p].length)}</div>`).join("")
    + S.trick.map(x => `<div class="card t${x.p}${x.c === fresh ? " new" : ""}${x.p === w ? " win" : ""}">${Cards.face(x.c)}</div>`).join("");
  $("says").innerHTML = Object.entries(says).map(([p, t]) => `<div class="say s${p}">${t}</div>`).join("");
  fresh = -1;
  const mine = S.phase === "play" && S.turn === 0, ok = mine ? B.legal(S.hands[0], S.trick, S.trump) : [];
  const h = sorted(S.hands[0]).map(c => ({ c })).concat(S.talon[0].map(() => ({ c: -1 }))), top = h.length > 4 ? Math.ceil(h.length / 2) : 9;
  $("hand").innerHTML = h.map((x, i) => {
    const cl = (i >= top ? "r2 " : "") + (mine ? ok.includes(x.c) ? "go" : "no" : "") + (x.c === askBela && x.c >= 0 ? " pick" : "");
    return (i === top ? '<i class="br"></i>' : "") + (x.c < 0 ? `<button class="${cl}" disabled aria-label="Neotkrivena karta">${Cards.back}</button>` : `<button class="${cl}" data-c="${x.c}" aria-label="${B.cardName(x.c)}">${Cards.face(x.c)}</button>`);
  }).join("");
  let m = "", b = "";
  if(S.phase === "bid"){
    if(S.turn) m = N(S.turn) + " razmišlja…";
    else {
      m = B.canPass(S) ? "Zoveš li adut?" : "Na mus si: moraš zvati.";
      b = [0, 1, 2, 3].map(s => `<button data-bid="${s}">${suitTxt(s)}</button>`).join("") + (B.canPass(S) ? '<button class="main" data-bid="-1">Dalje</button>' : "");
    }
  } else if(S.phase === "declare"){
    const d = S.turn ? [] : B.findDecl(S.hands[0]);
    if(d.length){ m = "Imaš zvanje: " + d.map(x => `${x.name.toLowerCase()} (${x.v})`).join(", "); b = '<button class="main" data-decl="1">Zovi</button><button data-decl="0">Prešuti</button>'; }
    else m = "Zvanja…";
  } else if(askBela >= 0){ m = "Imaš belu. Zoveš li je?"; b = '<button class="main" data-bela="1">Zovi belu (20)</button><button data-bela="0">Prešuti</button>'; }
  else if(S.phase === "play") m = warn || (S.turn ? N(S.turn) + " igra…" : S.trick.length ? "Ti si na redu." : "Ti počinješ štih.");
  else if(S.phase === "trick") m = w ? w > 0 ? N(w) + " nosi štih." : "…" : "Nosiš štih.";
  $("msg").innerHTML = m; $("msg").className = warn ? "bad" : ""; $("btn").innerHTML = b; $("act").className = b ? "ask" : warn ? "bad" : ""; $("act").hidden = !m;
}
function step(){
  if(!playing) return clearTimeout(timer);
  store(KEY, S); render();
  const p = S.turn;
  if(S.phase === "score" || S.phase === "over") return later(result, 500);
  if(S.phase === "trick") return later(() => { showWin = true; render(); later(() => { showWin = false; says = {}; B.endTrick(S); sound("take"); step(); }, wait() * 1.5); }, 350);
  if(S.phase === "declare"){
    if(!p && B.findDecl(S.hands[0]).length) return;
    return later(() => tellDecl(true), B.findDecl(S.hands[p]).length ? wait() : 120);
  }
  if(p) later(() => {
    if(S.phase === "bid") doBid(B.chooseBid(S.hands[p], p, S.first, !B.canPass(S), O.level));
    else doPlay(B.chooseCard(B.view(S, p), O.level));
  }, wait());
}
function doBid(t){
  const p = S.turn; B.bid(S, t); says = { [p]: t < 0 ? (p ? N(p) + ": dalje" : "Dalje") : (p ? N(p) + " zove " : "Zoveš ") + suitTxt(t) };
  if(t < 0) return step();
  sound("call"); store(KEY, S); render(); later(() => { says = {}; step(); }, wait() * 1.5);
}
const declHtml = () => { const tm = B.team(S.declW); return `<h1>${tm ? "Vrijedi njihovo" : "Vrijedi naše"} zvanje: ${B.sumDecl(S.decl, tm)}</h1>` + [tm, tm + 2].filter(q => S.decl[q].length).map(q => `<h2>${N(q)}</h2>` + S.decl[q].map(d => `<p>${d.name}, ${d.v} bodova</p><div class="row">${d.cards.map(c => Cards.face(c)).join("")}</div>`).join("")).join(""); };
function tellDecl(yes){
  const p = S.turn; B.declare(S, yes);
  if(S.decl[p].length){ says[p] = S.decl[p].map(d => d.name + " " + d.v).join("<br>"); sound("call"); }
  if(S.phase !== "play" || S.declW < 0) return step();
  store(KEY, S); render(); clearTimeout(timer);
  dialog(declHtml() + `<button class="big" data-close>Igraj</button>`, () => { says = {}; step(); });
}
function doPlay(c, call = true){
  const p = S.turn; warn = ""; askBela = -1; if(!S.trick.length) says = {};
  if(B.play(S, c, call)){ says[p] = "Bela! 20"; sound("call"); } else delete says[p];
  fresh = c; sound("card"); step();
}

/* ---------- prozori ---------- */
let onClose = null;
function dialog(html, close){ onClose = close || null; const d = $("dlg"); d.innerHTML = CL + html; if(!d.open) d.showModal(); d.scrollTop = 0; }
$("dlg").addEventListener("close", () => { if($("dlg").open) return; const f = onClose; onClose = null; if(f) f(); });
function result(){
  const over = S.phase === "over", r = S.result, row = (n, a) => a[0] || a[1] ? `<tr><td>${n}</td><td>${a[0]}</td><td>${a[1]}</td></tr>` : "";
  if(over && !S.counted){ S.counted = true; O.wins[S.winner]++; save(); store(KEY, S); render(); }
  const us = r && B.team(S.caller) === 0, good = over ? !S.winner : r.final[0] > r.final[1]; sound(good ? "win" : "lose");
  let h;
  if(r) h = `<h1>${over ? S.winner ? "Oni su dobili partiju" : "Dobili smo partiju!" : r.fell ? us ? "Pali smo" : "Oni su pali" : r.sweep === 0 ? "Štiglja! Sve je naše" : r.sweep === 1 ? "Štiglja, sve je njihovo" : us ? "Prošli smo" : "Oni su prošli"}</h1>
<p>Adut ${suitTxt(S.trump)}, zove ${called()}.${r.fell ? " Tko zove, mora imati više od polovice bodova; inače sve ide drugoj strani." : ""}</p>
<table><tr><th></th><th>Mi</th><th>Vi</th></tr>${row("Štihovi", r.tricks)}${row("Zvanja", r.decl)}${row("Bela", r.bela)}${row("Štiglja", [0, 1].map(i => r.sweep === i ? 90 : 0))}
<tr class="sum"><td>Upisano</td><td>${r.final[0]}</td><td>${r.final[1]}</td></tr><tr class="sum"><td>Stanje</td><td>${S.scores[0]}</td><td>${S.scores[1]}</td></tr></table>`;
  else h = `<h1>Belot! ${S.winner ? "Oni su dobili partiju" : "Dobili smo partiju!"}</h1><p>Svih osam karata iste boje odmah donosi pobjedu.</p>`;
  dialog(h + `<button class="big" data-close>${over ? "Nova partija" : "Dalje"}</button>`, () => { says = {}; if(over) S = B.newGame(O.target); else B.nextDeal(S); step(); });
}
const item = (k, pic, t) => `<button class="it" data-do="${k}"><span class="pic">${pic}</span><span>${t}</span></button>`;
function home(){
  playing = false; clearTimeout(timer); showWin = false; $("set").hidden = true; $("home").hidden = false;
  const s = load(KEY); S = s && s.v === 1 && Array.isArray(s.hands) && !s.counted ? s : null;
  $("nav").innerHTML = (S ? item("resume", svg("go"), `NASTAVI IGRU <small>${S.scores[0]} : ${S.scores[1]}</small>`) : "") + item(S ? "new" : "yes", svg("club"), "NOVA IGRA") + item("set", svg("gear"), "POSTAVKE") + item("rules", svg("book"), "PRAVILA");
}
function start(){ playing = true; askBela = -1; says = {}; warn = ""; showWin = false; $("home").hidden = $("set").hidden = true; step(); }
/* Postavke: dodir na redak mijenja vrijednost. */
const CYC = {
  deck: ["KARTE", () => `<img src="${Cards.SETS[O.deck].dir}20.webp" alt="">`, Object.entries(Cards.SETS).map(([k, s]) => [k, s.name.toUpperCase()])],
  view: ["POGLED", () => svg("view"), [[3, "3D"], [2, "2D"]]], size: ["STOL", () => svg("zoom"), [[1, "MALI"], [2, "SREDNJI"], [3, "VELIKI"]]], vol: ["ZVUK", () => svg(O.vol ? "snd" : "mute"), [[0, "ISKLJUČEN"], [40, "40 %"], [70, "70 %"], [100, "100 %"]]],
  level: ["TEŽINA", () => svg("club"), [[1, "LAKO"], [2, "SREDNJE"], [3, "TEŠKO"]]], speed: ["BRZINA", () => svg("fast"), [[1, "SPORO"], [2, "SREDNJE"], [3, "BRZO"]]],
  target: ["NOVA IGRA DO", () => svg("flag"), [[501, "501"], [701, "701"], [1001, "1001"]]]
};
let setBack = home;
function settings(back){
  setBack = back || setBack; $("set").hidden = false;
  $("set").innerHTML = `<button class="rnd x cl" data-do="setback" aria-label="Zatvori"><svg class="i" viewBox="0 0 24 24"><path d="M7 3l10 18M17 3L7 21"/></svg></button><div class="grid">`
    + [[0, "Tvoje ime"], [2, "Ime partnera"], [1, "Ime desnog protivnika"], [3, "Ime lijevog protivnika"]].map(([p, l]) => `<label class="it"><span class="pic">${svg("man")}</span><input id="ime${p}" data-n="${p}" maxlength="10" autocomplete="off" aria-label="${l}" value="${N(p)}"></label>`).join("")
    + Object.entries(CYC).map(([k, [t, pic, v]]) => `<button class="it" data-cyc="${k}"><span class="pic">${pic()}</span><span>${t}: ${(v.find(x => x[0] === O[k]) || v[0])[1]}</span></button>`).join("") + `</div>`;
}
function look(){
  const st = document.documentElement.style, [z, zh] = { 1: [.7, .78], 2: [.82, .88], 3: [1, 1] }[O.size] || [.82, .88]; st.setProperty("--z", z); st.setProperty("--zh", zh);
  Cards.use(O.deck); document.documentElement.classList.toggle("flat", O.view === 2);
}
const DEF = ["Ti", "Joža", "Barica", "Štef"];
document.addEventListener("input", e => { const p = e.target.dataset.n; if(p !== undefined){ O.names[p] = e.target.value.trim() || DEF[p]; save(); } });

function menu(){ dialog(`<h1>Stanka</h1><button class="big" data-close>Nastavi igru</button><button class="big alt" data-do="hist">Zapisnik partije</button><button class="big alt" data-do="rules">Pravila</button><button class="big alt" data-do="setgame">Postavke</button><button class="big alt" data-do="home">Početni zaslon</button>`, step); }
const again = () => playing ? '<button class="big" data-do="menu">Natrag</button>' : '<button class="big" data-close>Natrag</button>';
const shut = f => { onClose = null; if($("dlg").open) $("dlg").close(); f(); };
const pages = {
  menu, resume: () => start(), set: () => settings(home), setback: () => { $("set").hidden = true; setBack(); },
  setgame: () => shut(() => settings(() => step())), home: () => shut(home),
  hist(){ dialog(`<h1>Zapisnik do ${S.target}</h1>` + (S.history.length ? `<table><tr><th>Zove</th><th>Mi</th><th>Vi</th></tr>${S.history.map(x => `<tr><td>${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? " pad" : ""}</td><td>${x.f[0]}</td><td>${x.f[1]}</td></tr>`).join("")}<tr class="sum"><td>Stanje</td><td>${S.scores[0]}</td><td>${S.scores[1]}</td></tr></table>` : "<p>Još nije završeno nijedno dijeljenje.</p>") + again(), step); },
  new(){ dialog(`<h1>Započeti novu igru?</h1><p>Spremljena partija ${S.scores[0]} : ${S.scores[1]} se briše.</p><button class="big" data-do="yes">Nova igra do ${O.target}</button><button class="big alt" data-close>Ne</button>`); },
  yes(){ shut(() => { S = B.newGame(O.target); start(); }); },
  rules(){ dialog(`<h1>Pravila</h1><p>Ti i ${N(2)} igrate protiv igrača ${N(1)} i ${N(3)}. Igra ide udesno.</p>
<h2>Adut</h2><ul><li>Vidiš šest karata i biraš adut ili kažeš „Dalje”. Tko dijeli, zadnji je na redu i mora zvati.</li><li>Nakon toga svi dobiju još dvije karte.</li></ul>
<h2>Obavezno</h2><ul><li>Odgovori na traženu boju i übaj ako imaš jaču kartu.</li><li>Ako boju nemaš, sijeci adutom, jačim od već odigranog ako možeš.</li><li>Ako je štih već sječen, ne moraš übati u traženoj boji.</li></ul>
<h2>Jačina i bodovi</h2><p>Adut: dečko 20, devetka 14, as 11, desetka 10, kralj 4, baba 3, osmica i sedmica 0.</p><p>Ostale boje: as 11, desetka 10, kralj 4, baba 3, dečko 2, devetka, osmica i sedmica 0.</p><p>Zadnji štih nosi još 10.</p>
<h2>Zvanja</h2><ul><li>Terca 20, kvarta 50, pet i više u nizu 100. Svih osam: odmah pobjeda.</li><li>Četiri dečka 200, devetke 150, asa, kralja, babe ili desetke 100.</li><li>Vrijede samo zvanja strane s najjačim zvanjem. Kod istog vrijedi ono igrača koji je prije na redu.</li><li>Bela, kralj i baba u adutu: 20. Kad odigraš prvu od te dvije karte, biraš hoćeš li je zvati; poslije više ne možeš. Računalni igrači je uvijek zovu.</li></ul>
<h2>Kraj dijeljenja</h2><ul><li>Strana koja je zvala mora imati više od polovice svih bodova. Inače pada i sve ide drugima.</li><li>Štiglja, svih osam štihova: još 90 i sva zvanja.</li><li>Partija završava na kraju dijeljenja u kojem netko dođe do cilja. Ako dođu obje strane, dobiva veći zbroj.</li></ul>
<h2>Karte</h2><p>Hrvatice: snimka „Karte Hrvatice 1”, autor Art registar, Wikimedia Commons, licenca CC BY-SA 4.0; izrezano i povećano.</p><p>Njemačke i znakovi boja: XSkat German iz KDE-a (G. Gerhardt, P. Coates i drugi), prilagođeno, licenca LGPL 2.</p>` + again(), step); }
};
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if(!b) return; const d = b.dataset;
  if("close" in d) return $("dlg").close();
  if(d.do) return pages[d.do]();
  if(d.cyc){ const v = CYC[d.cyc][2], i = v.findIndex(x => x[0] === O[d.cyc]); O[d.cyc] = v[(i + 1) % v.length][0]; save(); look(); settings(); if(d.cyc === "vol") sound("call"); $("set").querySelector(`[data-cyc="${d.cyc}"]`).focus(); return; }
  if(b.id === "snd"){ if(O.vol){ O.volWas = O.vol; O.vol = 0; } else O.vol = O.volWas || 70; save(); b.innerHTML = svg(O.vol ? "snd" : "mute"); return sound("call"); }
  if(b.id === "menu"){ clearTimeout(timer); showWin = false; return menu(); }
  if(b.id === "last"){
    clearTimeout(timer); showWin = false; const t = S.done[S.done.length - 1], w = B.best(t, S.trump).p;
    return dialog(`<h1>Zadnji štih nosi ${w ? N(w) : me() ? "tvoja ruka" : N(0)}</h1><div class="row">${t.map(x => `<div>${Cards.face(x.c)}${N(x.p)}</div>`).join("")}</div><p>Štihovi: mi ${S.won[0]}, vi ${S.won[1]}</p><button class="big" data-close>Natrag</button>`, step);
  }
  if(b.id === "decls"){ clearTimeout(timer); showWin = false; return dialog(declHtml() + `<button class="big" data-close>Natrag</button>`, step); }
  if(d.bid && S.phase === "bid" && !S.turn) return doBid(+d.bid);
  if(d.bela && askBela >= 0) return doPlay(askBela, d.bela === "1");
  if(d.decl && S.phase === "declare" && !S.turn) return tellDecl(d.decl === "1");
  if(d.c && S.phase === "play" && !S.turn){
    const c = +d.c;
    if(B.legal(S.hands[0], S.trick, S.trump).includes(c)){
      if(!B.isBela(S, c)) return doPlay(c);
      askBela = askBela === c ? -1 : c; return render();      // pitaj za belu; ponovni dodir na kartu odustaje
    }
    askBela = -1;
    warn = B.whyIllegal(S.hands[0], S.trick, S.trump, c); render(); warn = "";
  }
});
look(); home();
if("serviceWorker" in navigator && (location.hostname.endsWith("github.io") || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
