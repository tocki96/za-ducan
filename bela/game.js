/* Prikaz i tijek igre. Pravila su u engine.js, slike karata u cards.js. */
{
const VERSION = "2.8";                          // isti broj je u index.html, sw.js, verzija.json i AndroidManifest.xml (provjerava test.js)
const $ = id => document.getElementById(id), B = Bela, KEY = "bela-igra-1", NETKEY = "bela-mreza-1", OPT = "bela-postavke-1";
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const O = Object.assign({ level: 3, speed: 2, target: 1001, deck: "h", size: 2, vol: 70, help: 0, mode: "", lesson: 0, names: ["Ti", "Joža", "Barica", "Štef"] }, load(OPT));
if(!B.LEVEL[O.level]) O.level = 3;               // težina iz neke druge verzije igre
const save = () => store(OPT, O), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const guest = () => Net.role === "guest", human = p => !p || (Net.role === "host" && !!Net.seat[p]);
/* Vrste igre: "" je u četvero u parovima (engine.js), a ostale igra svatko za sebe (solo.js). */
const KINDS = { "": ["U četvero", "Ti i partner protiv drugog para"], 3: ["U troje", "Svatko za sebe"], 2: ["U dvoje", "Deset karata u ruci"], o: ["Otvorena bela", "U dvoje, karte su na stolu"] };
if(!KINDS[O.mode]) O.mode = "";
const solo = () => !!(S && S.mode), E = () => solo() ? BelaSolo : B, ps = () => S.hands.map((_, i) => i), side = p => solo() ? p : p & 1, tricksIn = () => solo() ? BelaSolo.MODE[S.mode].tricks : 8;
const at = p => solo() ? BelaSolo.MODE[S.mode].at[p] : p;                                  // mjesto za stolom: 0 dolje, 1 desno, 2 gore, 3 lijevo
const raw = p => String(p && Net.role ? Net.name(p) : O.names[at(p)]), N = p => esc(raw(p)), me = () => O.names[0] === "Ti";
let S = null, says = {}, timer = 0, fresh = -1, warn = "", showWin = false, playing = false, askBela = -1;
let picks = [], tip = null, tipFor = "", tipT;         // picks: karte za odbacivanje u troje; tip: savjet za potez tipFor
let hold = null, holdId = 0, sent = false;       // hold: svi živi igrači moraju potvrditi prozor; sent: gost čeka odgovor na svoj potez
/* Spremljeno stanje koje se može nastaviti: partija u tijeku ili nedovršen meč između dvije partije. */
const usable = s => { if(!s || !Array.isArray(s.hands) || (s.mode ? s.v !== 2 || !KINDS[s.mode] : s.v !== 1)) return null; s.match ||= [0, 0]; return s.counted && (s.mode ? BelaSolo : B).matchOver(s.match) ? null : s; };
const keyOf = (m, key = KEY) => m ? key + "-" + m : key, keep = () => { if(!guest()) store(keyOf(S.mode, Net.role ? NETKEY : KEY), S); };      // svaka vrsta igre ima svoju spremljenu partiju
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
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', last: '<path d="M8 4h11v13H8zM5 7v13h11"/>', decls: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/>',
  snd: '<path d="M4 9v6h3l5 4V5L7 9zM16 9c1.500 2 1.500 4 0 6M19 6.500c3 3.500 3 7.500 0 11"/>', mute: '<path d="M4 9v6h3l5 4V5L7 9zM16 9.500l5 5M21 9.500l-5 5"/>', tab: '<path d="M4 5h16v14H4zM4 10h16M10 5v14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
};
const svg = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
const CL = `<button class="cl" data-close aria-label="Zatvori">${svg("x")}</button>`;
for(const [id, t] of [["menu", "Izbornik"], ["last", "Štihovi"], ["decls", "Zvanja"]]) $(id).innerHTML = svg(id) + t;
const sndBtn = () => { $("snd").innerHTML = svg(O.vol ? "snd" : "mute") + "Zvuk"; $("snd").setAttribute("aria-pressed", !!O.vol); };
const bar = n => `<span class="bar"><s style="width:${Math.min(100, Math.max(0, n / S.target * 100))}%"></s></span>`;

/* ---------- stol ---------- */
/* Ruka: po bojama, a u boji 7, 8, 9, 10, dečko, baba, kralj, as, bez obzira na adut. To je i redoslijed brojeva karata. */
const sorted = h => h.slice().sort((a, b) => a - b);
/* Naši štihovi. Štihovi druge strane se ne pokazuju, a gostu se ni ne šalju. */
const ours = () => S.done.filter(t => side(B.best(t, S.trump).p) === 0);
const sides = () => solo() ? ps() : [0, 1], sideName = i => solo() ? N(i) : ["Mi", "Vi"][i], score = a => a.join(" : ");
const DECK = `<em class="dl"><span>${"<i></i>".repeat(3)}</span>miješa</em>`;
const calls = p => youAre(p) ? "Ti zoveš" : N(p) + " zove", acc = t => B.SUITS_ACC[t];      // „Štef zove bundevu”
/* Što je tko rekao zapisuje se kao podatak, da ga svaki mobitel ispiše iz svojeg kuta. */
const sayTxt = (p, x) => x.k === "pass" ? (p ? N(p) + ": dalje" : "Dalje") : x.k === "call" ? `${calls(p)} ${acc(x.t)} ${Cards.icon(x.t)}` : x.k === "decl" ? x.d.map(d => `${d[0]} ${d[1]}`).join("<br>") : "Bela! 20";
/* Koliko strana i ima u zvanjima u ovom dijeljenju, zajedno sa zvanom belom. */
const declOf = i => S.declW >= 0 && side(S.declW) === i ? S.decl.reduce((s, d, p) => side(p) === i ? d.reduce((a, x) => a + x.v, s) : s, 0) : 0;
const called = i => declOf(i) + (S.bela >= 0 && side(S.bela) === i ? 20 : 0);
function render(){
  const live = S.phase !== "score" && S.phase !== "over", open = S.mode === "o";
  $("app").className = solo() ? "solo m" + S.mode : "";
  $("score").innerHTML = `<div class="hd"><span>${svg("tab")}Ukupno do ${S.target}</span><span>Igra</span></div>` + sides().map(i =>
    `<div class="tm${i ? "" : " us"}"><b>${sideName(i)}</b><b class="tot">${S.scores[i]}</b><span>${live ? S.pts[i] : 0}${live && called(i) ? ` <em>(${called(i)})</em>` : ""}</span><i class="pips" role="img" aria-label="Dobivene partije: ${S.match[i]}">${Array.from({ length: Math.max(3, ...S.match) }, (_, k) => `<em${k < S.match[i] ? ' class="w"' : ""}></em>`).join("")}</i>${bar(S.scores[i])}</div>`).join("");
  $("tr").innerHTML = S.trump >= 0 ? `${Cards.icon(S.trump)}<span>${calls(S.caller)} ${acc(S.trump)}</span>` : "";
  $("last").disabled = !ours().length; $("decls").disabled = S.declW < 0;
  sndBtn();
  const w = showWin && S.trick.length ? B.best(S.trick, S.trump).p : -1, busy = live;
  $("plane").innerHTML = (S.trump >= 0 ? `<div class="sign">${Cards.icon(S.trump)}</div>` : "")
    + (open ? `<div class="opp">${board(1)}</div>` : "")
    + ps().map(p => `<div class="pl p${at(p)}${busy && p === S.turn ? " on" : ""}"><b class="av">${esc([...raw(p)][0] || "?")}</b><div><span class="nt">${N(p)}</span>${p && !open ? `<span class="fan">${"<i></i>".repeat(S.hands[p].length + S.talon[p].length)}</span>` : ""}</div>${p === S.dealer ? DECK : ""}</div>`).join("")
    + S.trick.map(x => `<div class="card t${at(x.p)}${x.c === fresh ? " new" : ""}${x.p === w ? " win" : ""}">${Cards.face(x.c)}</div>`).join("");
  $("says").innerHTML = ps().map(p => says[p] ? `<div class="say s${at(p)}">${sayTxt(p, says[p])}</div>` : "").join("");
  fresh = -1;
  const mine = S.phase === "play" && S.turn === 0 && !sent && !hold, ok = mine ? B.legal(S.hands[0], S.trick, S.trump) : [];
  const tossing = S.phase === "toss" && !S.turn && !sent, help = O.help && !Net.role && advise(), h = open ? S.up[0].map((c, i) => ({ c, i })) : sorted(S.hands[0]).map(c => ({ c })).concat(S.talon[0].map(() => ({ c: -1 })));
  const top = open ? 4 : h.length > 4 ? Math.ceil(h.length / 2) : 9, wide = open || !solo() ? 8 : Math.max(10, h.length); $("app").style.setProperty("--pc", wide / 2); $("app").style.setProperty("--lc", wide);
  $("hand").innerHTML = h.map((x, i) => {
    const picked = (x.c === askBela && x.c >= 0) || picks.includes(x.c);
    const cl = (i >= top ? "r2 " : "") + (mine ? ok.includes(x.c) ? "go" : "no" : tossing ? "go" : "") + (picked ? " pick" : "") + (help && help.cards.includes(x.c) && !picked ? " tip" : "") + (open && S.down[0][i] >= 0 ? " un" : "");
    if(open && x.c < 0) return (i === top ? '<i class="br"></i>' : "") + '<span class="gap"></span>';
    return (i === top ? '<i class="br"></i>' : "") + (x.c < 0 ? `<button class="${cl}" disabled aria-label="Neotkrivena karta">${Cards.back}</button>` : `<button class="${cl}" data-c="${x.c}" aria-label="${B.cardName(x.c)}">${Cards.face(x.c)}</button>`);
  }).join("");
  let m = "", b = "";
  if(hold){ if(hold.ok[0]) m = "Čeka se: " + ps().filter(p => p && !hold.ok[p]).map(N).join(", "); }
  else if(sent) m = "…";
  else if(S.phase === "bid"){
    if(S.turn) m = N(S.turn) + " razmišlja…";
    else {
      m = E().canPass(S) ? "Zoveš li adut?" : S.mode === "3" ? "Ti zoveš. Odaberi adut." : "Na mus si: moraš zvati.";
      b = [0, 1, 2, 3].map(s => `<button data-bid="${s}">${suitTxt(s)}</button>`).join("") + (E().canPass(S) ? '<button class="main" data-bid="-1">Dalje</button>' : "");
    }
  } else if(S.phase === "toss"){
    if(S.turn) m = N(S.turn) + " odbacuje dvije karte…";
    else if(!sent){ m = "Odaberi dvije karte koje odbacuješ. Njihovi su bodovi tvoji."; b = `<button class="main" data-toss="1"${picks.length === 2 ? "" : " disabled"}>Odbaci (${picks.length}/2)</button>`; }
  } else if(S.phase === "declare"){
    const d = S.turn || open ? [] : B.findDecl(S.hands[0]);
    if(d.length){ m = "Imaš zvanje: " + d.map(x => `${x.name.toLowerCase()} (${x.v})`).join(", "); b = '<button class="main" data-decl="1">Zovi</button><button data-decl="0">Prešuti</button>'; }
    else m = "Zvanja…";
  } else if(askBela >= 0){ m = "Imaš belu. Zoveš li je?"; b = '<button class="main" data-bela="1">Zovi belu (20)</button><button data-bela="0">Prešuti</button>'; }
  else if(S.phase === "play") m = warn || (S.turn ? N(S.turn) + " igra…" : S.trick.length ? "Ti si na redu." : "Ti počinješ štih.");
  else if(S.phase === "trick") m = w ? w > 0 ? N(w) + " nosi štih." : "…" : "Nosiš štih.";
  const say = help && !hold ? "Savjet: " + help.text : ""; if(say && b) m += `<span class="tp">${say}</span>`;
  $("tip").textContent = b ? "" : say; $("tip").hidden = !$("tip").textContent;
  $("msg").innerHTML = m; $("msg").className = warn ? "bad" : ""; $("btn").innerHTML = b; $("act").className = b ? S.phase === "bid" ? "ask bid" : "ask" : warn ? "bad" : ""; $("act").hidden = !m;
}
/* Otvorena bela: osam mjesta na stolu. Pod otkrivenom kartom može biti još jedna skrivena. */
const board = p => S.up[p].map((c, i) => `<span class="${c < 0 ? "gap" : S.down[p][i] >= 0 ? "un" : ""}">${c < 0 ? "" : Cards.face(c)}</span>`).join("");
/* Savjet za potez koji je na meni. Računa se jednom po potezu, iz istih podataka koje vidim i ja, i to tek kad se stol nacrta. */
const tipId = () => !S || S.turn || sent || hold || !playing || !["bid", "toss", "declare", "play"].includes(S.phase) ? "" : [S.mode, S.phase, S.history.length, S.scores, S.bids.length, S.done.length, S.trick.length, S.hands[0]].join();
function advise(){
  const id = tipId(); if(!id || tipFor === id) return id ? tip : null;
  clearTimeout(tipT); tipT = setTimeout(() => { if(tipId() === id && tipFor !== id){ tipFor = id; think(); render(); } }, 80); return null;
}
function think(){
  const f = S.phase; tip = null; const V = E().view(S, 0), only = c => ({ cards: [c], text: Uci.why(V, c, side) });
  if(f === "bid"){
    const c = solo() ? BelaSolo.chooseBid(V, 3) : B.chooseBid(S.hands[0], 0, S.first, !B.canPass(S), 3);
    tip = { cards: [], text: c < 0 ? "reci „Dalje”. Nijedna boja nije dovoljno jaka." : `zovi ${acc(c)}. Imaš ${Uci.how(S.hands[0], c)}.` };
  } else if(f === "toss"){ const x = BelaSolo.chooseToss(V, 3); tip = { cards: x, text: `odbaci ${x.map(c => B.cardName(c)).join(" i ")}. Ostale ti više trebaju.` }; }
  else if(f === "declare"){ if(S.mode !== "o" && B.findDecl(S.hands[0]).length) tip = { cards: [], text: "zovi. Zvanje nosi bodove, a prešuti se samo da protivnik ne zna što imaš." }; }
  else { tip = only(E().chooseCard(V, 3)); tip.text = tip.text[0].toLowerCase() + tip.text.slice(1); }
}
/* Kratka obavijest koja ne zaustavlja igru. */
let note = "", noteT = 0;
function toast(t){ $("toast").textContent = t; $("toast").hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { $("toast").hidden = true; }, 6000); }
function show(snd){                               // prikaži ovdje i javi svima za stolom
  const f = fresh; if(snd) sound(snd); keep(); render();
  if(Net.role === "host") Net.push(S, { says, win: showWin, fresh: f, hold, snd, note });
  if(note){ note = ""; toast("Nema zvanja"); }
}
function step(snd){
  clearTimeout(timer); if(!playing) return;
  if(guest()){ render(); return hold && !hold.ok[0] ? showHold() : undefined; }
  show(snd); if(hold) return showHold();
  const p = S.turn;
  if(S.phase === "score" || S.phase === "over") return pause("score", 500);
  if(S.phase === "trick") return later(() => { showWin = true; show(); later(() => { showWin = false; says = {}; E().endTrick(S); step("take"); }, wait() * 1.5); }, 350);
  if(S.phase === "declare"){
    const has = B.findDecl(S.hands[p]).length; if(has && human(p) && S.mode !== "o") return;      // u otvorenoj svi vide karte, pa se nema što prešutjeti
    return later(() => tellDecl(true), has ? wait() : 120);
  }
  if(!human(p)) later(() => {
    const V = E().view(S, p);
    if(S.phase === "bid") doBid(solo() ? BelaSolo.chooseBid(V, O.level) : B.chooseBid(S.hands[p], p, S.first, !B.canPass(S), O.level));
    else if(S.phase === "toss") doToss(BelaSolo.chooseToss(V, O.level));
    else doPlay(E().chooseCard(V, O.level));
  }, wait());
}
function doBid(t){
  if(guest()) return ask({ k: "bid", t });
  const p = S.turn; E().bid(S, t); picks = []; says = { [p]: t < 0 ? { k: "pass" } : { k: "call", t } };
  if(t < 0) return step();
  clearTimeout(timer); show("call"); later(() => { says = {}; step(); }, wait() * 1.5);
}
function doToss(cs){
  if(guest()) return ask({ k: "toss", cs });
  BelaSolo.toss(S, cs); picks = []; step("card");
}
const youAre = p => !p && me(), pts = n => n + (n % 10 === 1 && n % 100 !== 11 ? " bod" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? " boda" : " bodova");
function declWhy(){                               // zašto zvanje druge strane iste vrijednosti ne vrijedi
  const o = S.declO, w = S.declW; if(!o) return "";
  return `<p>${o.same ? `Jednako zvanje ${youAre(o.p) ? "imaš i ti" : "ima i " + N(o.p)}, ali ${youAre(w) ? "ti si" : N(w) + " je"} prije na redu.` : `Isto toliko vrijedi i zvanje koje ${youAre(o.p) ? "imaš ti" : "ima " + N(o.p)}, ali ovo je jače.`}</p>`;
}
const declHtml = () => { const tm = side(S.declW), who = ps().filter(p => side(p) === tm); return `<h1>${solo() ? tm ? N(tm) + " ima najjače zvanje" : "Vrijedi tvoje zvanje" : tm ? "Vrijedi njihovo zvanje" : "Vrijedi naše zvanje"}: ${declOf(tm)}</h1>` + declWhy() + `<div class="dcs n${Math.min(3, who.reduce((s, q) => s + S.decl[q].length, 0))}">` + who.map(q => S.decl[q].map(d => `<section><h2>${N(q)}</h2><p>${d.name}, ${d.v} bodova</p><div class="row">${d.cards.map(c => Cards.face(c)).join("")}</div></section>`).join("")).join("") + "</div>"; };
function tellDecl(yes){
  if(guest()) return ask({ k: "decl", y: yes });
  const p = S.turn; E().declare(S, yes); let snd;
  if(S.decl[p].length){ says[p] = { k: "decl", d: S.decl[p].map(d => [d.name, d.v]) }; snd = "call"; }
  if(S.phase === "play" && S.declW < 0) note = "none";
  if(S.phase !== "play" || S.declW < 0) return step(snd);
  pause("decl", 0, snd);
}
/* Prozor koji svi za stolom moraju potvrditi prije nastavka (zvanja, kraj dijeljenja). Računalo je odmah spremno. */
function pause(k, ms, snd){
  hold = { k, id: ++holdId, ok: ps().map(p => !human(p)) };
  if(S.phase === "over" && !S.counted){ S.counted = true; S.match[S.winner]++; }
  clearTimeout(timer); show(snd); later(showHold, ms);
}
function showHold(){
  if(!hold || hold.ok[0] || $("dlg").open) return;
  const over = S.phase === "over", more = hold.k === "score" && S.result && (S.result.fell || S.result.sweep >= 0) ? 2500 : 0, ms = over ? 0 : [0, 8000, 5500, 4000][O.speed] + more;
  dialog(hold.k === "decl" ? declHtml() + go("Igraj", ms) : result(ms), () => agree(0), ms);
}
function agree(p){
  if(!hold) return step();
  if(guest()){ Net.act({ k: "ok", id: hold.id }); hold.ok[0] = true; return render(); }
  hold.ok[p] = true; if(!hold.ok.every(Boolean)) return show();
  const k = hold.k; hold = null; says = {};
  if(k === "score"){ if(S.phase === "over") S = E().nextGame(S, S.target); else E().nextDeal(S); }
  step();
}
function ask(a){ Net.act(a); sent = true; warn = ""; askBela = -1; render(); }        // gost ne vuče potez sam, nego ga šalje domaćinu
function doPlay(c, call = true){
  if(guest()) return ask({ k: "play", c, call });
  const p = S.turn; warn = ""; askBela = -1; if(!S.trick.length) says = {};
  if(E().play(S, c, call)){ says[p] = { k: "bela" }; sound("call"); } else delete says[p];
  fresh = c; step("card");
}

/* ---------- prozori ---------- */
let onClose = null, autoT = 0, quiet = 0;      // quiet: kratko nakon što prozor sam nestane, zakašnjeli dodir ne smije baciti kartu
/* ms: prozor se sam zatvori nakon toliko milisekundi; dodir bilo gdje na njemu ga zatvara odmah. */
function dialog(html, close, ms = 0){
  onClose = close || null; clearTimeout(autoT); const d = $("dlg"); d.innerHTML = (ms ? "" : CL) + html; d.classList.toggle("auto", !!ms); if(!d.open) d.showModal(); d.scrollTop = 0;
  if(ms) autoT = setTimeout(() => { quiet = Date.now() + 500; d.close(); }, ms);
}
const go = (t, ms) => `<button class="big stick${ms ? ` tick" style="--t:${ms}ms` : ""}" data-close>${t}</button>`;
$("dlg").addEventListener("close", () => { if($("dlg").open) return; clearTimeout(autoT); const f = onClose; onClose = null; if(f) f(); });
/* Bodovi obiju strana: koliko se upisuje, od čega, i koliko je to ukupno. */
function tally(r, lost){
  const rows = [["Štihovi", r.tricks], ["Zvanja", r.decl], ["Bela", r.bela], ["Štiglja", [0, 1].map(i => r.sweep === i ? 90 : 0)]].filter(x => x[1][0] || x[1][1]);
  if(lost !== undefined) rows.push([lost ? "Prelazi nama" : "Prelazi njima", [0, 1].map(i => (i === lost ? "–" : "+") + r.raw[lost])]);
  return `<div class="res">${["Mi", "Vi"].map((n, i) => `<section class="rc${i ? "" : " us"}"><h2>${n}<b>+${r.final[i]}</b></h2><dl>${rows.map(([t, a]) => `<div><dt>${t}</dt><dd>${a[i]}</dd></div>`).join("")}</dl>${bar(S.scores[i])}<p class="sum"><span>Ukupno</span><span>${S.scores[i]}</span></p></section>`).join("")}</div>`;
}
/* Svatko za sebe: tablica po igraču. */
function soloResult(ms){
  const over = S.phase === "over", done = over && BelaSolo.matchOver(S.match), r = S.result, w = S.winner, c = S.caller, lead = r && Math.max(...r.final); sound(over ? w ? "lose" : "win" : r.final[0] === lead ? "win" : "lose");
  const win = done ? `${w ? N(w) + " dobiva" : "Dobivaš"} meč ${score(S.match)}` : `${w ? N(w) + " dobiva" : "Dobivaš"} partiju`; let h;
  if(r){
    const cols = [["Štihovi", r.tricks.map((x, i) => x + r.tossed[i])], ["Zvanja", r.decl.map((x, i) => x + r.bela[i])], ["Štiglja", r.raw.map((_, i) => r.sweep === i ? 90 : 0)]].filter(x => x[1].some(Boolean));
    h = `<h1>${over ? win : r.sweep >= 0 ? r.sweep ? `Štiglja, sve nosi ${N(r.sweep)}` : "Štiglja, sve je tvoje" : `${c ? N(c) + (r.fell ? " pada" : " prolazi") : r.fell ? "Padaš" : "Prolaziš"}`}</h1><p>${calls(c)} ${acc(S.trump)} ${Cards.icon(S.trump)}.${r.fell ? S.mode === "3" ? " Zvač mora imati više od druge dvojice zajedno. Inače piše 0, a ostali pišu svoje." : " Tko zove, mora imati više od polovice bodova; inače sve ide drugome." : ""}</p>
<table class="mv so"><thead><tr><th class="lt">Igrač</th>${cols.map(x => `<th>${x[0]}</th>`).join("")}<th>Piše</th><th>Ukupno</th></tr></thead><tbody>${ps().map(p => `<tr${p ? "" : ' class="us"'}><td class="lt">${N(p)}</td>${cols.map(x => `<td>${x[1][p]}</td>`).join("")}<td><b>+${r.final[p]}</b></td><td><b>${S.scores[p]}</b></td></tr>`).join("")}</tbody></table>${r.tossed[c] ? `<p>U štihove je ubrojeno i ${r.tossed[c]} iz karata koje je odbacio zvač.</p>` : ""}`;
  } else h = `<h1>Belot! ${win}</h1><p>Svih osam karata iste boje odmah donosi pobjedu.</p>`;
  if(over && !done) h += `<h2>Meč: ${ps().map(p => `${N(p)} ${S.match[p]}`).join(", ")}</h2><p>Meč dobiva tko ima tri dobivene partije i barem dvije više od ostalih.</p>`;
  return h + go(done ? "Novi meč" : over ? "Sljedeća partija" : "Dalje", ms);
}
function result(ms){
  if(solo()) return soloResult(ms);
  const over = S.phase === "over", [a, b] = S.match, done = over && B.matchOver(S.match), won = (S.winner ? "Oni su dobili " : "Dobili smo ") + (done ? `meč ${a} : ${b}` : "partiju") + (S.winner ? "" : "!"), r = S.result;
  const us = r && B.team(S.caller) === 0, good = over ? !S.winner : r.final[0] > r.final[1]; sound(good ? "win" : "lose");
  let h;
  const lost = r ? [0, 1].find(i => r.raw[i] > r.final[i]) : undefined;      // strana čiji bodovi prelaze drugoj (pad ili štiglja)
  if(r) h = `<h1>${over ? won : r.fell ? us ? "Pali smo" : "Oni su pali" : r.sweep === 0 ? "Štiglja! Sve je naše" : r.sweep === 1 ? "Štiglja, sve je njihovo" : us ? "Prošli smo" : "Oni su prošli"}</h1>
<p>${calls(S.caller)} ${acc(S.trump)} ${Cards.icon(S.trump)}.${r.fell ? " Tko zove, mora imati više od polovice bodova; inače sve ide drugoj strani." : lost !== undefined && r.decl[lost] ? ` Štiglja nosi i zvanja druge strane, pa ${lost ? `njihovih ${r.decl[1]} prelazi nama` : `naših ${r.decl[0]} prelazi njima`}.` : ""}</p>
${tally(r, lost)}`;
  else h = `<h1>Belot! ${won}</h1><p>Svih osam karata iste boje odmah donosi pobjedu.</p>`;
  if(over && !done) h += `<h2>Meč: mi ${a}, vi ${b}</h2><p>${a === b && a > 1 ? "Neriješeno je, pa meč dobiva tko povede za dvije partije." : a + b > 4 ? `${a > b ? "Nama" : "Njima"} za meč treba još jedna dobivena partija.` : "Meč je do tri dobivene partije."}</p>`;
  return h + go(done ? "Novi meč" : over ? "Sljedeća partija" : "Dalje", ms);
}
const item = (k, t, x = "") => `<button class="big alt" data-do="${k}">${t}${x && `<small>${x}</small>`}</button>`;
/* Web nudi obje instalacije: APK za Android, a na iPhoneu ikonu na početnom zaslonu. Aplikacije (BelaBT je Android, BelaIOS iPhone) to ne trebaju. */
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const onWeb = location.hostname.endsWith("github.io") || location.hostname === "localhost", added = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const app = window.BelaBT || window.BelaIOS;
/* Nova verzija: Android je skine i pokrene sam. Ako igra treba i noviju aplikaciju (need, n u verzija.json), nudi se cijeli APK. O.seen: verzija za koju više ne pitaj sam. */
let newer = "", need = NaN, asked = false, getting = false, checked = 0;
const auto = () => !!(window.BelaBT && BelaBT.update && need <= BelaBT.level());
function offer(){
  if(!newer || asked || O.seen === newer || $("home").hidden || !$("set").hidden || $("dlg").open) return;
  asked = true; if(window.BelaIOS){ O.seen = newer; save(); } pages.upd();
}
self.updEvent = p => {
  if(!getting || !$("dlg").open) return;
  if(p === 100){ $("pct").textContent = "Pokrećem novu verziju…"; return BelaBT.use(); }
  if(p >= 0) return $("pct").textContent = `Skidam: ${p} %`;
  dialog(`<h1>Ažuriranje nije uspjelo</h1><p>Provjeri internet pa pokušaj ponovno. Dotad ti sve radi kao prije, u verziji ${VERSION}.</p>${item("get", "Pokušaj ponovno").replace(" alt", "")}<button class="big alt" data-close>Kasnije</button>`); getting = false;
};
let fresher = false;
function home(){
  Net.stop(); playing = false; hold = null; sent = false; clearTimeout(timer); showWin = false; $("set").hidden = true; $("home").hidden = false;
  S = usable(load(keyOf(O.mode))); $("tip").hidden = true;
  $("fan").innerHTML = [7, 23, 15, 31].map((c, i) => Cards.face(c).replace("<img", `<img style="--a:${i * 12 - 18}deg;--y:${[.16, 0, 0, .16][i]}"`)).join("");
  $("ver").textContent = `Verzija ${VERSION}`;
  $("nav").innerHTML = (S ? item("resume", S.counted ? "Nastavi meč" : "Nastavi igru", (solo() ? KINDS[S.mode][0] + " " : "") + score(S.counted ? S.match : S.scores)) : "") + item("new", "Nova igra") + item("net", "Igra s prijateljima") + item("learn", "Nauči igrati") + `<div class="two">${item("set", "Postavke")}${item("rules", "Pravila")}</div>` + (onWeb && !added && !app ? item("inst", "Instaliraj") : "")
    + (newer ? item("upd", `Nova verzija ${esc(newer)}`) : "");
  if(fresher) location.reload();                 // u međuvremenu je stigla nova verzija igre
  setTimeout(offer);                             // tek kad se vidi otvara li se na početnom zaslonu neki drugi prozor
}
function start(){ playing = true; picks = []; tipFor = ""; note = ""; $("toast").hidden = true; askBela = -1; says = {}; warn = ""; showWin = false; hold = null; sent = false; $("home").hidden = $("set").hidden = true; step(); }
/* Postavke: naziv i ponuđene vrijednosti. */
const OPTS = {
  level: ["Težina", [[1, "Lako"], [2, "Srednje"], [2.5, "Jače"], [3, "Teško"]]],
  help: ["Savjeti za početnike", [[0, "Bez"], [1, "Pokaži"]]],
  speed: ["Brzina", [[1, "Sporo"], [2, "Srednje"], [3, "Brzo"]]], size: ["Veličina karata", [[1, "Male"], [2, "Srednje"], [3, "Velike"]]],
  deck: ["Karte", Object.entries(Cards.SETS).map(([k, s]) => [k, s.name])], vol: ["Zvuk", [[0, "Bez"], [40, "Tiho"], [70, "Srednje"], [100, "Glasno"]]]
};
/* Do koliko se igra bira se kad počinje nova igra, i vrijedi za cijeli meč. Žuto je ono što je birano zadnji put. */
const goals = x => `<div class="to">${[1001, 701, 501].map(n => `<button class="big${n === O.target ? " on" : ""}" ${x} data-v="${n}">${n}</button>`).join("")}</div>`;
const goal = n => { O.target = +n; save(); };
let setBack = home, kind = "";                   // kind: vrsta igre odabrana u prozoru „Nova igra”
function settings(back){
  setBack = back || setBack; $("set").hidden = false;
  $("set").innerHTML = `<button class="cl" data-do="setback" aria-label="Zatvori">${svg("x")}</button><h1>Postavke</h1><div class="grid">`
    + [[0, "Tvoje ime"], [2, "Partner"], [1, "Desni protivnik"], [3, "Lijevi protivnik"]].map(([p, l]) => `<label for="ime${p}">${l}<input id="ime${p}" data-n="${p}" maxlength="10" autocomplete="off" value="${esc(O.names[p])}"></label>`).join("")
    + Object.entries(OPTS).map(([k, [t, v]]) => `<div class="opt" role="group" aria-label="${t}"><span>${t}</span><div class="seg">${v.map(([x, n], i) => `<button data-set="${k}" data-v="${i}" aria-pressed="${x === O[k]}">${n}</button>`).join("")}</div></div>`).join("") + `</div>`;
}
function look(){
  const st = document.documentElement.style, [z, zh] = { 1: [.7, .78], 2: [.82, .88], 3: [.82, 1] }[O.size] || [.82, .88]; st.setProperty("--z", z); st.setProperty("--zh", zh);
  Cards.use(O.deck);
}
const DEF = ["Ti", "Joža", "Barica", "Štef"];
document.addEventListener("input", e => { const p = e.target.dataset.n; if(p !== undefined){ O.names[p] = e.target.value.trim() || DEF[p]; save(); } });

/* Otvoren prozor zaustavlja igru protiv računala. Kad igraju i drugi, domaćinov stol ide dalje dok on gleda. */
const halt = () => { if(Net.role !== "host"){ clearTimeout(timer); showWin = false; } };
function menu(){ dialog(`<h1>Stanka</h1><div class="mn"><button class="big" data-close>Nastavi igru</button><button class="big alt" data-do="hist">Kretanje partije</button><button class="big alt" data-do="rules">Pravila</button><button class="big alt" data-do="setgame">Postavke</button><button class="big alt" data-do="home">${Net.role ? "Napusti stol" : "Početni zaslon"}</button></div>`, step); }
const again = () => playing ? '<button class="big" data-do="menu">Natrag</button>' : '<button class="big" data-close>Natrag</button>';
const shut = f => { onClose = null; if($("dlg").open) $("dlg").close(); f(); };
/* Kretanje partije: tablica svih dijeljenja, ispod nje i završene partije istog meča. */
const games = () => (S.past || []).concat({ t: S.target, f: S.scores, h: S.history, now: true });
function soloTable(g){
  const n = g.f.length, sum = Array(n).fill(0), hs = g.h.slice(), got = g.h.reduce((a, x) => a.map((v, i) => v + x.f[i]), sum); if(got.some((v, i) => v !== g.f[i])) hs.push({ f: g.f.map((v, i) => v - got[i]), belot: true });
  if(!hs.length) return "<p>Još nije završeno nijedno dijeljenje.</p>";
  return `<table class="mv so"><thead><tr><th></th><th class="lt">Zove</th>${ps().map(p => `<th>${N(p)}</th>`).join("")}</tr></thead><tbody>${hs.map((x, i) => `<tr><td>${i + 1}.</td><td class="lt">${x.belot ? "Belot" : `${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? " <small>pad</small>" : ""}`}</td>${x.f.map((v, p) => `<td><small>+${v}</small> ${sum[p] += v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function table(g){
  if(solo()) return soloTable(g);
  const hs = g.h.slice(), got = [0, 0], sum = [0, 0]; for(const x of hs) x.f.forEach((v, i) => { got[i] += v; });
  if(got[0] !== g.f[0] || got[1] !== g.f[1]) hs.push({ f: g.f.map((v, i) => v - got[i]), belot: true });      // belot odmah završava partiju, bez bodovanja
  if(!hs.length) return "<p>Još nije završeno nijedno dijeljenje.</p>";
  return `<table class="mv"><thead><tr><th rowspan="2"></th><th rowspan="2" class="lt">Zove</th><th colspan="2">Dijeljenje</th><th colspan="2">Ukupno</th></tr><tr><th>Mi</th><th>Vi</th><th>Mi</th><th>Vi</th></tr></thead><tbody>${hs.map((x, i) =>
    `<tr><td>${i + 1}.</td><td class="lt">${x.belot ? "Belot" : `${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? " <small>pad</small>" : ""}`}</td>${x.f.map(v => `<td>${v}</td>`).join("")}${x.f.map((v, k) => `<td>${sum[k] += v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function moves(foot){
  const G = games().reverse(), last = S.match.reduce((a, b) => a + b, 0) + (S.phase === "over" ? 0 : 1);      // redni broj partije koja se upravo igra
  dialog(CL + "<h1>Kretanje partije</h1>" + G.map((g, i) => `<h2>${last - i}. partija, ${g.now ? `do ${g.t}` : `${solo() ? "dobiva " + N(g.f.indexOf(Math.max(...g.f))) : g.f[0] > g.f[1] ? "dobili smo" : "oni su dobili"} ${score(g.f)}`}</h2>${table(g)}`).join("") + `<p class="mt">Dobivene partije u meču: ${solo() ? ps().map(p => `${N(p)} ${S.match[p]}`).join(", ") : `mi ${S.match[0]}, vi ${S.match[1]}`}.</p>` + foot, step);
}
const pages = {
  net: () => Net.lobby(),
  menu, resume(){ if(S.counted) S = E().nextGame(S, S.target); start(); }, set: () => settings(home), setback: () => { $("set").hidden = true; setBack(); },
  setgame: () => shut(() => settings(() => step())), home: () => shut(home),
  hist: () => moves(again()),
  inst(){
    const droid = `<h2>Android</h2><p>Skini aplikaciju, otvori skinutu datoteku i dodirni <b>Instaliraj</b>. Ako mobitel pita, dopusti instalaciju iz tog izvora.</p><a class="big" href="Bela.apk">Skini za Android</a>`;
    const apple = `<h2>iPhone</h2><ol class="steps"><li>Otvori ovu stranicu u Safariju i dodirni <b>Dijeli</b> (kvadrat sa strelicom prema gore). Ako ga ne vidiš, prvo dodirni <b>tri točkice</b>.</li><li>Odaberi <b>Dodaj na početni zaslon</b>, pa <b>Dodaj</b>. Ako te stavke nema, prvo dodirni <b>Više</b>.</li></ol><p>Dobiješ ikonu, a igra radi preko cijelog zaslona i bez interneta.</p>
<details><summary>Drugi načini za iPhone</summary><p><b>Aplikacija preko računala.</b> Na računalu skini <a href="Bela.ipa">Bela.ipa</a> i stavi je na iPhone programom Sideloadly. Uz besplatan Apple ID treba je obnoviti svakih 7 dana.</p><p><b>Profil.</b> Skini <a href="Bela.mobileconfig">profil</a>, pa ga u Postavkama potvrdi pod <b>Profil preuzet</b>. Ako se samo spremi, otvori ga u aplikaciji Datoteke. Stavlja samo ikonu, a iPhone upozori da nije potpisan.</p></details>`;
    dialog(`<h1>Instaliraj Belu</h1>${ios ? apple + droid : droid + apple}<button class="big alt" data-close>Natrag</button>`);
  },
  upd(){
    const h = `<h1>Nova verzija ${esc(newer)}</h1>`, later = `<button class="big alt" data-close>Kasnije</button>`;
    if(window.BelaBT) return dialog(h + (auto() ? `<p>Želiš li je sada? Gotovo je za nekoliko sekundi, a partija i postavke ostaju.</p>${item("get", "Ažuriraj").replace(" alt", "")}`
      : `<p>Skini je, otvori skinutu datoteku i dodirni <b>Ažuriraj</b>. Staru aplikaciju ne briši, da ti ostanu partija i postavke.</p><a class="big" href="${Net.apk}">Skini</a>`) + later);
    dialog(`${h}<p>Na računalu otvori <b>${Net.site.slice(8)}</b> i skini novu Bela.ipa. Stavi je na iPhone kao i prvi put, istim Apple ID-om.</p><p>Staru aplikaciju ne briši, da ti ostanu partija i postavke.</p><button class="big" data-close>U redu</button>`);
  },
  get(){ dialog(`<h1>Ažuriram…</h1><p id="pct" role="status">Skidam: 0 %</p><button class="big alt" data-close>Odustani</button>`, () => { getting = false; }); getting = true; BelaBT.update(newer); },
  new(){ dialog(`<h1>Što igramo?</h1><div class="kinds">${["", "3", "2", "o"].map(k => { const s = usable(load(keyOf(k))); return `<button class="big alt" data-do="kind" data-v="${k}"><b>${KINDS[k][0]}</b><small>${s ? "U tijeku: " + score(s.counted ? s.match : s.scores) : KINDS[k][1]}</small></button>`; }).join("")}</div><button class="big alt" data-close>Natrag</button>`); },
  kind(k){
    kind = k; const s = usable(load(keyOf(k)));
    dialog(`<h1>${KINDS[k][0]}</h1>${s ? `<button class="big main" data-do="go">${s.counted ? "Nastavi meč" : "Nastavi partiju"} ${score(s.counted ? s.match : s.scores)}</button>` : ""}<h2>Nova igra do</h2>${s ? `<p>Time se briše ${s.counted ? "" : `partija ${score(s.scores)} i `}meč ${score(s.match)}.</p>` : ""}${goals('data-do="yes"')}<button class="big alt" data-do="new">Natrag</button>`);
  },
  go(){ O.mode = kind; save(); shut(() => { S = usable(load(keyOf(kind))); pages.resume(); }); },
  yes(n){ O.mode = kind; goal(n); shut(() => { S = kind ? BelaSolo.newGame(kind, O.target) : B.newGame(O.target); start(); }); },
  learn: () => Uci.open(),
  rules(){ dialog(`<h1>Pravila</h1><p>U četvero ti i ${esc(O.names[2])} igrate protiv para ${esc(O.names[1])} i ${esc(O.names[3])}. Igra ide udesno. Pravila za dvoje i troje su niže.</p>
<h2>Adut</h2><ul><li>Vidiš šest karata i biraš adut ili kažeš „Dalje”. Tko dijeli, zadnji je na redu i mora zvati.</li><li>Nakon toga svi dobiju još dvije karte.</li></ul>
<h2>Obavezno</h2><ul><li>Odgovori na traženu boju, i to jačom kartom ako je imaš.</li><li>Ako boju nemaš, sijeci adutom, jačim od već odigranog ako možeš.</li><li>Ako je štih već sječen, ne moraš baciti jaču kartu tražene boje.</li></ul>
<h2>Jačina i bodovi</h2><p>Adut: dečko 20, devetka 14, as 11, desetka 10, kralj 4, baba 3, osmica i sedmica 0.</p><p>Ostale boje: as 11, desetka 10, kralj 4, baba 3, dečko 2, devetka, osmica i sedmica 0.</p><p>Zadnji štih nosi još 10.</p>
<h2>Zvanja</h2><ul><li>Terca 20, kvarta 50, pet i više u nizu 100. Svih osam: odmah pobjeda.</li><li>Četiri dečka 200, devetke 150, asa, kralja, babe ili desetke 100.</li><li>Vrijede samo zvanja strane s najjačim zvanjem. Najprije se gleda vrijednost, zatim duljina niza pa najviša karta. Ako je sve jednako, vrijedi ono igrača koji je prije na redu.</li><li>Bela, kralj i baba u adutu: 20. Kad odigraš prvu od te dvije karte, biraš hoćeš li je zvati; poslije više ne možeš. Računalni igrači je uvijek zovu.</li></ul>
<h2>Štihovi</h2><p>Gumb Štihovi pokazuje sve karte iz štihova koje je osvojila tvoja strana. Štihovi druge strane se ne vide.</p>
<h2>Kraj dijeljenja</h2><ul><li>Strana koja je zvala mora imati više od polovice svih bodova. Inače pada i sve ide drugima.</li><li>Štiglja, svih osam štihova: još 90 i sva zvanja, i ona druge strane.</li><li>Partija završava na kraju dijeljenja u kojem netko dođe do cilja. Cilj je 1001, 701 ili 501, a biraš ga kad počinješ novu igru. Ako dođu obje strane, dobiva veći zbroj.</li><li>Prozor sa zvanjima i rezultatom sam nestane za nekoliko sekundi, prema odabranoj brzini. Dodir ga zatvara odmah. Dodirni zapis bodova za kretanje partije i rezultate svih dijeljenja.</li></ul>
<h2>Meč</h2><p>Igra se do tri dobivene partije. Kod 2 : 2 treba povesti za dvije partije, dakle 4 : 2. Ako dođe do 3 : 3, igra se do 5 : 3 i tako dalje. Dobivene partije su žute točkice u zapisu, ispod Mi i Vi. U zapisu uz bodove igre u zagradi piše koliko strana ima u zvanjima, zajedno s belom.</p>
<h2>U troje</h2><ul><li>Svatko igra za sebe i ima 10 karata. Zove prvi do djelitelja i ne smije reći „Dalje”.</li><li>Zvač uzme šest karata, ostali po četiri. Zatim odbaci dvije, a njihovi bodovi su njegovi.</li><li>Zvač mora imati više od druge dvojice zajedno. Ako padne, piše 0, a ostali pišu samo svoje.</li><li>Vrijede samo zvanja igrača s najjačim zvanjem.</li></ul>
<h2>U dvoje</h2><ul><li>Dobiješ šest karata, zove se adut, pa svatko uzme još četiri. Preostalih 12 karata ne igra.</li><li>Tko dijeli, zadnji je na redu i mora zvati. Ako zvač padne, sve ide drugome.</li></ul>
<h2>Otvorena bela</h2><ul><li>Igra se u dvoje. Svatko pred sobom ima osam skrivenih karata, a na njima osam otkrivenih koje oba vide.</li><li>Igraš samo otkrivenim kartama. Kad štih prođe, okrene se karta ispod one koju si bacio. Štihova je 16.</li><li>Zvanja se računaju iz karata koje su otkrivene na početku. Bela vrijedi ako su kralj i baba aduta otkriveni u isto vrijeme.</li></ul>
<h2>Znakovi partneru</h2><p>Računalni partner prati kako igraš i vraća ti boju koju tražiš, ako procijeni da se to isplati:</p><ul><li>povučeš asa: traži se ta boja</li><li>baciš asa druge boje na štih koji je već naš: imaš i desetku, traži se ta boja</li><li>pokazao si zvanje pa iz njega povučeš nižu kartu: traže se ostale karte te boje</li></ul><p>Kad partner vuče adut, a ti ga više nemaš, i karta koju baciš nešto znači:</p><ul><li>jedna karta: rješavaš se viška, tu ti boju ne vraća</li><li>as: imaš još karata te boje, traži se ta boja</li><li>više karata, a boja se ponovi: traži se ona koju si bacio zadnju</li><li>svaki put druga boja: nemaš ništa posebno</li></ul><p>Tako bacaju i računalni partner i protivnici, na svim razinama. To je dogovor, a ne pravilo: računalo ga ne posluša ako bi ga previše stajalo.</p><p>Kad protivniku na asa padne desetka, manju kartu te boje nema. Zato računalo tu boju igra opet, manjom kartom, da protivnik mora potrošiti adut.</p><p>Kad zoveš sam od sebe, prvo ti podigra adut ili vrati traženu boju, što se više isplati. Kad si na musu, ne izbija ti adute, nego traži okolo. Podigra ih ako pokažeš zvanje s dečkom aduta ili ako on ima dečka, devetku i asa aduta.</p><p>Ista tri aduta traži i protivnik prije nego što podigra adut da sruši onoga tko je zvao na mus. Tko ima najviše jedan od njih, ne podigrava.</p><p>Tko u ruci ima niz do asa (terca, kvarta…) u boji koja nije adut, tog asa igra čim počinje štih.</p>
<h2>Igra s prijateljima</h2><ul><li>Preko interneta igraju zajedno iPhone, Android i računalo. Jedan otvori stol i ostalima pošalje poveznicu ili šifru. Poruke su šifrirane.</li><li>Preko Bluetootha igraju samo Android aplikacije koje su blizu, ali internet ne treba.</li><li>Prazna mjesta igra računalo. Tko ispadne, njega zamijeni računalo dok se ne vrati. Kad domaćin izađe iz igre, ostali ga čekaju.</li></ul>
<h2>Karte</h2><p>Hrvatice: snimka „Karte Hrvatice 1”, autor Art registar, Wikimedia Commons, licenca CC BY-SA 4.0; izrezano, povećano i izoštreno računalom.</p><p>Njemačke i znakovi boja: XSkat German iz KDE-a (G. Gerhardt, P. Coates i drugi), prilagođeno, licenca LGPL 2.</p>` + again(), step); }
};
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if(!b) return e.target.closest("dialog.auto") ? $("dlg").close() : undefined; const d = b.dataset;
  if(d.net) return Net.click(d.net, d.v);
  if("close" in d) return $("dlg").close();
  if(d.les) return Uci.click(d.les, d.v);
  if(d.do) return pages[d.do](d.v);
  if(b.id === "score"){ halt(); return moves('<button class="big" data-close>Natrag</button>'); }
  if(d.set){ O[d.set] = OPTS[d.set][1][d.v][0]; save(); look(); const y = $("set").scrollTop; settings(); $("set").scrollTop = y; if(d.set === "vol") sound("call"); $("set").querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`).focus(); return; }
  if(b.id === "snd"){ if(O.vol){ O.volWas = O.vol; O.vol = 0; } else O.vol = O.volWas || 70; save(); sndBtn(); return sound("call"); }
  if(b.id === "menu"){ halt(); return menu(); }
  if(b.id === "last"){
    halt(); const all = ours();
    return dialog(`<h1>${solo() ? "Tvoji" : "Naši"} štihovi: ${all.length}</h1>${S.caller === 0 && S.tossed && S.tossed.length ? `<h2>Odbačeno</h2><div class="row">${S.tossed.map(c => Cards.face(c)).join("")}</div>` : ""}<div class="tricks">${all.map((t, i) => { const w = B.best(t, S.trump).p, last = i === all.length - 1 && S.won.reduce((a, b) => a + b, 0) === tricksIn() && side(S.turn) === 0 ? 10 : 0;
      return `<section><h2>${i + 1}. ${youAre(w) ? "nosiš ti" : "nosi " + N(w)}, ${pts(t.reduce((s, x) => s + B.points(x.c, S.trump), last))}</h2><div>${t.map(x => `<figure class="${x.p === w ? "w" : ""}">${Cards.face(x.c)}<figcaption>${N(x.p)}</figcaption></figure>`).join("")}</div></section>`; }).reverse().join("")}</div><button class="big" data-close>Natrag</button>`, step);
  }
  if(b.id === "decls"){ halt(); return dialog(declHtml() + `<button class="big" data-close>Natrag</button>`, step); }
  if(sent || Date.now() < quiet) return;
  if(d.bid && S.phase === "bid" && !S.turn) return doBid(+d.bid);
  if(d.bela && askBela >= 0) return doPlay(askBela, d.bela === "1");
  if(d.decl && S.phase === "declare" && !S.turn) return tellDecl(d.decl === "1");
  if(d.toss && S.phase === "toss" && !S.turn && !sent && picks.length === 2) return doToss(picks);
  if(d.c && S.phase === "toss" && !S.turn && !sent){ const c = +d.c; picks = picks.includes(c) ? picks.filter(x => x !== c) : picks.concat(c).slice(-2); return render(); }
  if(d.c && S.phase === "play" && !S.turn && !hold){
    const c = +d.c;
    if(B.legal(S.hands[0], S.trick, S.trump).includes(c)){
      if(!E().isBela(S, c)) return doPlay(c);
      askBela = askBela === c ? -1 : c; return render();      // pitaj za belu; ponovni dodir na kartu odustaje
    }
    askBela = -1;
    warn = B.whyIllegal(S.hands[0], S.trick, S.trump, c); render(); warn = "";
  }
});
/* Veza s net.js: on brine o vezi i mjestima, a ovdje se vodi igra. */
Net.init({
  opt: O, save, dialog, esc, home, goals, goal, kinds: KINDS, score, saved: k => usable(load(keyOf(k, NETKEY))),
  begin(s, k){ shut(() => { const X = k ? BelaSolo : B; S = !s ? k ? X.newGame(k, O.target) : X.newGame(O.target) : s.counted ? X.nextGame(s, s.target) : s; start(); }); },
  playing: () => playing,
  act(p, a){                                      // potez s drugog mobitela
    if(!playing) return;
    if(a.k === "ok"){ if(hold && a.id === hold.id && !hold.ok[p]) return agree(p); }
    else if(!hold && E().allowed(S, p, a)) return a.k === "bid" ? doBid(a.t) : a.k === "toss" ? doToss(a.cs) : a.k === "decl" ? tellDecl(!!a.y) : doPlay(a.c, a.call !== false);
    show();                                       // nedopušteno ili zakašnjelo: samo mu ponovno pošalji stanje
  },
  seats(p){ if(playing){ if(hold && !human(p)) agree(p); else step(); } },   // netko je otišao ili se vratio
  state(m, back){                                       // gost: novo stanje stola
    S = m.S; if(S.phase !== "toss") picks = []; says = m.says; showWin = m.win; fresh = m.fresh; hold = m.hold; sent = false; askBela = -1;
    if(back){ playing = true; onClose = null; if($("dlg").open) $("dlg").close(); $("home").hidden = $("set").hidden = true; }
    if(m.snd) sound(m.snd); if(m.note) toast("Nema zvanja"); step();
  },
  toast, web: onWeb,
  resume(){ onClose = null; if($("dlg").open) $("dlg").close(); step(); }      // gost: veza se vratila, a stanje je isto
});
Uci.init({ opt: O, save, dialog, home, play: () => pages.new() });
look(); home(); Net.invited();
/* Tipka „natrag” u Android aplikaciji: zatvori prozor ili otvori izbornik; na početnom zaslonu izlazi. */
self.onBack = () => {
  if($("dlg").open) $("dlg").close(); else if(!$("set").hidden) pages.setback(); else if(playing) $("menu").click(); else return false;
  return true;
};
/* Web: kad stigne nova verzija, učitaj je odmah na početnom zaslonu, a usred igre tek kad se vratiš na njega. */
if("serviceWorker" in navigator && onWeb){
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if(!had) return; fresher = true; if(!$("home").hidden && !$("dlg").open && $("set").hidden) location.reload(); });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
/* Aplikacije: pri otvaranju pita ima li novije verzije. Bez interneta se ne dogodi ništa. */
if(app){
  let state = window.BelaBT && BelaBT.ready ? BelaBT.ready(VERSION) : 0;
  const n = v => String(v).split(".").reduce((a, x) => a * 1000 + (+x || 0), 0);
  const check = () => {
    if(document.visibilityState !== "visible" || Date.now() - checked < 6e5) return; checked = Date.now(); asked = false;
    fetch(Net.apk.replace("Bela.apk", "verzija.json"), { cache: "no-store" }).then(r => r.json()).then(j => {
      if(!/^\d+\.\d+$/.test(j.v) || n(j.v) <= n(VERSION)) return;
      newer = j.v; need = j.n; if(state === 2){ state = 0; O.seen = newer; save(); }      // već je probana i ne radi: ostaje samo gumb
      if(!$("home").hidden && $("set").hidden && !$("dlg").open) home();
    }).catch(() => { checked = 0; });
  };
  if(state === 1) $("ver").textContent = `Ažurirano na verziju ${VERSION}`;
  if(state === 2) dialog(`<h1>Nova verzija nije proradila</h1><p>Vraćena je verzija ${VERSION}. Partija i postavke su ostale.</p><button class="big" data-close>U redu</button>`, home);
  check(); document.addEventListener("visibilitychange", check);
}
}
