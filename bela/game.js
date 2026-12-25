/* Prikaz i tijek igre. Pravila su u engine.js, slike karata u cards.js. */
{
const $ = id => document.getElementById(id), B = Bela, KEY = "bela-igra-1", NETKEY = "bela-mreza-1", OPT = "bela-postavke-1";
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const O = Object.assign({ level: 3, speed: 2, target: 1001, deck: "h", view: 3, size: 2, vol: 70, names: ["Ti", "Joža", "Barica", "Štef"] }, load(OPT));
const save = () => store(OPT, O), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const guest = () => Net.role === "guest", human = p => !p || (Net.role === "host" && !!Net.seat[p]);
const N = p => esc(p && Net.role ? Net.name(p) : O.names[p]), me = () => O.names[0] === "Ti";
let S = null, says = {}, timer = 0, fresh = -1, warn = "", showWin = false, playing = false, askBela = -1;
let hold = null, holdId = 0, sent = false;       // hold: svi živi igrači moraju potvrditi prozor; sent: gost čeka odgovor na svoj potez
/* Spremljeno stanje koje se može nastaviti: partija u tijeku ili nedovršen meč između dvije partije. */
const usable = s => { if(!s || s.v !== 1 || !Array.isArray(s.hands)) return null; s.match ||= [0, 0]; return s.counted && B.matchOver(s.match) ? null : s; };
const keep = () => { if(!guest()) store(Net.role ? NETKEY : KEY, S); };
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
  ppl: '<path d="M9 5a3 3 0 1 0 .1 0zM3 20v-2c0-3 3-4 6-4s6 1 6 4v2M16 5.5a3 3 0 0 1 0 5.5M17 14c2.5.4 4 1.6 4 4v2"/>',
  snd: '<path d="M3 9.5v5h4l5 4v-13l-5 4zM15.5 9.5a4 4 0 0 1 0 5M18 7a8 8 0 0 1 0 10"/>', mute: '<path d="M3 9.5v5h4l5 4v-13l-5 4zM16 9l5 6M21 9l-5 6"/>',
  club: '<path d="M12 3a4 4 0 0 1 3.5 6A4 4 0 1 1 13 14.5c0 3 1 5 3 6H8c2-1 3-3 3-6A4 4 0 1 1 8.5 9 4 4 0 0 1 12 3z"/>',
  gear: '<circle cx="12" cy="12" r="4"/><path d="M10 2h4l.6 3 2.2 1.2 2.800-1 2 3.5-2.2 2v2.600l2.2 2-2 3.5-2.800-1L14.600 19l-.6 3h-4l-.6-3-2.2-1.2-2.800 1-2-3.5 2.2-2v-2.600l-2.2-2 2-3.5 2.800 1L9.400 5z"/>',
  zoom: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20M7.5 10h5"/>',
  view: '<path d="M7 5h10l4 14H3z"/>', fast: '<path d="M4 6l8 6-8 6zM12 6l8 6-8 6z"/>', flag: '<path d="M6 21V4h12l-3 4 3 4H6"/>', go: '<path d="M7 4l12 8-12 8z"/>', book: '<path d="M5 4h14v16H5zM9 8h6M9 12h6"/>'
};
const svg = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
const CL = `<button class="rnd x cl" data-close aria-label="Zatvori"><svg class="i" viewBox="0 0 24 24"><path d="M7 3l10 18M17 3L7 21"/></svg></button>`;

/* ---------- stol ---------- */
/* Ruka: po bojama, a u boji 7, 8, 9, 10, dečko, baba, kralj, as, bez obzira na adut. To je i redoslijed brojeva karata. */
const sorted = h => h.slice().sort((a, b) => a - b);
/* Naši štihovi. Štihovi druge strane se ne pokazuju, a gostu se ni ne šalju. */
const ours = () => S.done.filter(t => B.team(B.best(t, S.trump).p) === 0);
const DECK = `<span class="dk" role="img" aria-label="miješa">${Cards.back.repeat(3)}</span>`;
const calls = p => youAre(p) ? "Ti zoveš" : N(p) + " zove", acc = t => B.SUITS_ACC[t];      // „Štef zove bundevu”
/* Što je tko rekao zapisuje se kao podatak, da ga svaki mobitel ispiše iz svojeg kuta. */
const sayTxt = (p, x) => x.k === "pass" ? (p ? N(p) + ": dalje" : "Dalje") : x.k === "call" ? `${calls(p)} ${acc(x.t)} ${Cards.icon(x.t)}` : x.k === "decl" ? x.d.map(d => `${d[0]} ${d[1]}`).join("<br>") : "Bela! 20";
function render(){
  const live = S.phase === "bid" || S.phase === "declare" || S.phase === "play" || S.phase === "trick";
  $("score").innerHTML = ["MI", "VI"].map((n, i) => `<div><span>${n}<i style="font-style:normal">(${S.match[i]})</i></span><b>${S.scores[i]}</b><small>igra ${live ? S.pts[i] : 0}</small></div>`).join("");
  $("tr").innerHTML = S.trump >= 0 ? `${Cards.icon(S.trump)}<span>${calls(S.caller)}<br>${acc(S.trump)}</span>` : "";
  $("deal").innerHTML = `${DECK}<span>${youAre(S.dealer) ? "ti<i> miješaš</i>" : N(S.dealer) + "<i> miješa</i>"}</span>`;
  $("last").disabled = !ours().length; $("decls").disabled = S.declW < 0;
  $("snd").innerHTML = svg(O.vol ? "snd" : "mute");
  const w = showWin && S.trick.length ? B.best(S.trick, S.trump).p : -1, busy = S.phase !== "score" && S.phase !== "over";
  $("plane").innerHTML = `<div id="board">${[1, 0, 3, 2].map(s => `<img class="co" src="cards/boja${s}.webp" alt="">`).join("")}<svg class="mark" viewBox="0 0 400 170" aria-hidden="true"><use href="#mark"/></svg>`
    + [0, 1, 2, 3].map(p => `<div class="nm n${p}${busy && p === S.turn ? " on" : ""}">${N(p)}${p === S.dealer ? DECK : ""}</div>`).join("") + `</div>`
    + [1, 2, 3].map(p => `<div class="bk b${p}">${Cards.back.repeat(S.hands[p].length + S.talon[p].length)}</div>`).join("")
    + S.trick.map(x => `<div class="card t${x.p}${x.c === fresh ? " new" : ""}${x.p === w ? " win" : ""}">${Cards.face(x.c)}</div>`).join("");
  $("says").innerHTML = [0, 1, 2, 3].map(p => says[p] ? `<div class="say s${p}">${sayTxt(p, says[p])}</div>` : "").join("");
  fresh = -1;
  const mine = S.phase === "play" && S.turn === 0 && !sent && !hold, ok = mine ? B.legal(S.hands[0], S.trick, S.trump) : [];
  const h = sorted(S.hands[0]).map(c => ({ c })).concat(S.talon[0].map(() => ({ c: -1 }))), top = h.length > 4 ? Math.ceil(h.length / 2) : 9;
  $("hand").innerHTML = h.map((x, i) => {
    const cl = (i >= top ? "r2 " : "") + (mine ? ok.includes(x.c) ? "go" : "no" : "") + (x.c === askBela && x.c >= 0 ? " pick" : "");
    return (i === top ? '<i class="br"></i>' : "") + (x.c < 0 ? `<button class="${cl}" disabled aria-label="Neotkrivena karta">${Cards.back}</button>` : `<button class="${cl}" data-c="${x.c}" aria-label="${B.cardName(x.c)}">${Cards.face(x.c)}</button>`);
  }).join("");
  let m = "", b = "";
  if(hold){ if(hold.ok[0]) m = "Čeka se: " + [1, 2, 3].filter(p => !hold.ok[p]).map(N).join(", "); }
  else if(sent) m = "…";
  else if(S.phase === "bid"){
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
/* Kratka obavijest koja ne zaustavlja igru. */
let note = "", noteT = 0;
function toast(){ $("toast").textContent = "Nema zvanja"; $("toast").hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { $("toast").hidden = true; }, 6000); }
function show(snd){                               // prikaži ovdje i javi svima za stolom
  const f = fresh; if(snd) sound(snd); keep(); render();
  if(Net.role === "host") Net.push(S, { says, win: showWin, fresh: f, hold, snd, note });
  if(note){ note = ""; toast(); }
}
function step(snd){
  clearTimeout(timer); if(!playing) return;
  if(guest()){ render(); return hold && !hold.ok[0] ? showHold() : undefined; }
  show(snd); if(hold) return showHold();
  const p = S.turn;
  if(S.phase === "score" || S.phase === "over") return pause("score", 500);
  if(S.phase === "trick") return later(() => { showWin = true; show(); later(() => { showWin = false; says = {}; B.endTrick(S); step("take"); }, wait() * 1.5); }, 350);
  if(S.phase === "declare"){
    const has = B.findDecl(S.hands[p]).length; if(has && human(p)) return;
    return later(() => tellDecl(true), has ? wait() : 120);
  }
  if(!human(p)) later(() => {
    if(S.phase === "bid") doBid(B.chooseBid(S.hands[p], p, S.first, !B.canPass(S), O.level));
    else doPlay(B.chooseCard(B.view(S, p), O.level));
  }, wait());
}
function doBid(t){
  if(guest()) return ask({ k: "bid", t });
  const p = S.turn; B.bid(S, t); says = { [p]: t < 0 ? { k: "pass" } : { k: "call", t } };
  if(t < 0) return step();
  clearTimeout(timer); show("call"); later(() => { says = {}; step(); }, wait() * 1.5);
}
const youAre = p => !p && me(), pts = n => n + (n % 10 === 1 && n % 100 !== 11 ? " bod" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? " boda" : " bodova");
function declWhy(){                               // zašto zvanje druge strane iste vrijednosti ne vrijedi
  const o = S.declO, w = S.declW; if(!o) return "";
  return `<p>${o.same ? `Jednako zvanje ${youAre(o.p) ? "imaš i ti" : "ima i " + N(o.p)}, ali ${youAre(w) ? "ti si" : N(w) + " je"} prije na redu.` : `Isto toliko vrijedi i zvanje koje ${youAre(o.p) ? "imaš ti" : "ima " + N(o.p)}, ali ovo je jače.`}</p>`;
}
const declHtml = () => { const tm = B.team(S.declW); return `<h1>${tm ? "Vrijedi njihovo" : "Vrijedi naše"} zvanje: ${B.sumDecl(S.decl, tm)}</h1>` + declWhy() + [tm, tm + 2].filter(q => S.decl[q].length).map(q => `<h2>${N(q)}</h2>` + S.decl[q].map(d => `<p>${d.name}, ${d.v} bodova</p><div class="row">${d.cards.map(c => Cards.face(c)).join("")}</div>`).join("")).join(""); };
function tellDecl(yes){
  if(guest()) return ask({ k: "decl", y: yes });
  const p = S.turn; B.declare(S, yes); let snd;
  if(S.decl[p].length){ says[p] = { k: "decl", d: S.decl[p].map(d => [d.name, d.v]) }; snd = "call"; }
  if(S.phase === "play" && S.declW < 0) note = "none";
  if(S.phase !== "play" || S.declW < 0) return step(snd);
  pause("decl", 0, snd);
}
/* Prozor koji svi za stolom moraju potvrditi prije nastavka (zvanja, kraj dijeljenja). Računalo je odmah spremno. */
function pause(k, ms, snd){
  hold = { k, id: ++holdId, ok: [0, 1, 2, 3].map(p => !human(p)) };
  if(S.phase === "over" && !S.counted){ S.counted = true; S.match[S.winner]++; }
  clearTimeout(timer); show(snd); later(showHold, ms);
}
function showHold(){
  if(!hold || hold.ok[0] || $("dlg").open) return;
  if(hold.k === "decl") return dialog(declHtml() + `<button class="big" data-close>Igraj</button>`, () => agree(0));
  dialog(result(), () => agree(0));
}
function agree(p){
  if(!hold) return step();
  if(guest()){ Net.act({ k: "ok", id: hold.id }); hold.ok[0] = true; return render(); }
  hold.ok[p] = true; if(!hold.ok.every(Boolean)) return show();
  const k = hold.k; hold = null; says = {};
  if(k === "score"){ if(S.phase === "over") S = B.nextGame(S, O.target); else B.nextDeal(S); }
  step();
}
function ask(a){ Net.act(a); sent = true; warn = ""; askBela = -1; render(); }        // gost ne vuče potez sam, nego ga šalje domaćinu
function doPlay(c, call = true){
  if(guest()) return ask({ k: "play", c, call });
  const p = S.turn; warn = ""; askBela = -1; if(!S.trick.length) says = {};
  if(B.play(S, c, call)){ says[p] = { k: "bela" }; sound("call"); } else delete says[p];
  fresh = c; step("card");
}

/* ---------- prozori ---------- */
let onClose = null;
function dialog(html, close){ onClose = close || null; const d = $("dlg"); d.innerHTML = CL + html; if(!d.open) d.showModal(); d.scrollTop = 0; }
$("dlg").addEventListener("close", () => { if($("dlg").open) return; const f = onClose; onClose = null; if(f) f(); });
function result(){
  const over = S.phase === "over", [a, b] = S.match, done = over && B.matchOver(S.match), won = (S.winner ? "Oni su dobili " : "Dobili smo ") + (done ? `meč ${a} : ${b}` : "partiju") + (S.winner ? "" : "!"), r = S.result, row = (n, a) => a[0] || a[1] ? `<tr><td>${n}</td><td>${a[0]}</td><td>${a[1]}</td></tr>` : "";
  const us = r && B.team(S.caller) === 0, good = over ? !S.winner : r.final[0] > r.final[1]; sound(good ? "win" : "lose");
  let h;
  const lost = r ? [0, 1].find(i => r.raw[i] > r.final[i]) : undefined;      // strana čiji bodovi prelaze drugoj (pad ili štiglja)
  if(r) h = `<h1>${over ? won : r.fell ? us ? "Pali smo" : "Oni su pali" : r.sweep === 0 ? "Štiglja! Sve je naše" : r.sweep === 1 ? "Štiglja, sve je njihovo" : us ? "Prošli smo" : "Oni su prošli"}</h1>
<p>${calls(S.caller)} ${acc(S.trump)} ${Cards.icon(S.trump)}.${r.fell ? " Tko zove, mora imati više od polovice bodova; inače sve ide drugoj strani." : lost !== undefined && r.decl[lost] ? ` Štiglja nosi i zvanja druge strane, pa ${lost ? `njihovih ${r.decl[1]} prelazi nama` : `naših ${r.decl[0]} prelazi njima`}.` : ""}</p>
<table><tr><th></th><th>Mi</th><th>Vi</th></tr>${row("Štihovi", r.tricks)}${row("Zvanja", r.decl)}${row("Bela", r.bela)}${row("Štiglja", [0, 1].map(i => r.sweep === i ? 90 : 0))}${lost === undefined ? "" : row(lost ? "Prelazi nama" : "Prelazi njima", [0, 1].map(i => (i === lost ? "–" : "+") + r.raw[lost]))}
<tr class="sum"><td>Upisano</td><td>${r.final[0]}</td><td>${r.final[1]}</td></tr><tr class="sum"><td>Stanje</td><td>${S.scores[0]}</td><td>${S.scores[1]}</td></tr></table>`;
  else h = `<h1>Belot! ${won}</h1><p>Svih osam karata iste boje odmah donosi pobjedu.</p>`;
  if(over && !done) h += `<h2>Meč: mi ${a}, vi ${b}</h2><p>${a === b && a > 1 ? "Neriješeno je, pa meč dobiva tko povede za dvije partije." : a + b > 4 ? `${a > b ? "Nama" : "Njima"} za meč treba još jedna dobivena partija.` : "Meč je do tri dobivene partije."}</p>`;
  return h + `<button class="big" data-close>${done ? "Novi meč" : over ? "Sljedeća partija" : "Dalje"}</button>`;
}
const item = (k, pic, t) => `<button class="it" data-do="${k}"><span class="pic">${pic}</span><span>${t}</span></button>`;
function home(){
  Net.stop(); playing = false; hold = null; sent = false; clearTimeout(timer); showWin = false; $("set").hidden = true; $("home").hidden = false;
  S = usable(load(KEY));
  $("nav").innerHTML = (S ? item("resume", svg("go"), S.counted ? `NASTAVI MEČ <small>${S.match[0]} : ${S.match[1]}</small>` : `NASTAVI IGRU <small>${S.scores[0]} : ${S.scores[1]}</small>`) : "") + item(S ? "new" : "yes", svg("club"), "NOVA IGRA") + item("net", svg("ppl"), "IGRA S PRIJATELJIMA") + item("set", svg("gear"), "POSTAVKE") + item("rules", svg("book"), "PRAVILA");
}
function start(){ playing = true; note = ""; $("toast").hidden = true; askBela = -1; says = {}; warn = ""; showWin = false; hold = null; sent = false; $("home").hidden = $("set").hidden = true; step(); }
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

function menu(){ dialog(`<h1>Stanka</h1><button class="big" data-close>Nastavi igru</button><button class="big alt" data-do="hist">Zapisnik partije</button><button class="big alt" data-do="rules">Pravila</button><button class="big alt" data-do="setgame">Postavke</button><button class="big alt" data-do="home">${Net.role ? "Napusti stol" : "Početni zaslon"}</button>`, step); }
const again = () => playing ? '<button class="big" data-do="menu">Natrag</button>' : '<button class="big" data-close>Natrag</button>';
const shut = f => { onClose = null; if($("dlg").open) $("dlg").close(); f(); };
const pages = {
  net: () => Net.lobby(),
  menu, resume(){ if(S.counted) S = B.nextGame(S, O.target); start(); }, set: () => settings(home), setback: () => { $("set").hidden = true; setBack(); },
  setgame: () => shut(() => settings(() => step())), home: () => shut(home),
  hist(){ dialog(`<h1>Zapisnik do ${S.target}</h1>` + (S.history.length ? `<table><tr><th>Zove</th><th>Mi</th><th>Vi</th></tr>${S.history.map(x => `<tr><td>${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? " pad" : ""}</td><td>${x.f[0]}</td><td>${x.f[1]}</td></tr>`).join("")}<tr class="sum"><td>Stanje</td><td>${S.scores[0]}</td><td>${S.scores[1]}</td></tr></table>` : "<p>Još nije završeno nijedno dijeljenje.</p>") + again(), step); },
  new(){ dialog(`<h1>Započeti novu igru?</h1><p>${S.counted ? "Briše" : `Spremljena partija ${S.scores[0]} : ${S.scores[1]} se briše. Briše`} se i meč ${S.match[0]} : ${S.match[1]}, kreće se od 0 : 0.</p><button class="big" data-do="yes">Nova igra do ${O.target}</button><button class="big alt" data-close>Ne</button>`); },
  yes(){ shut(() => { S = B.newGame(O.target); start(); }); },
  rules(){ dialog(`<h1>Pravila</h1><p>Ti i ${N(2)} igrate protiv igrača ${N(1)} i ${N(3)}. Igra ide udesno.</p>
<h2>Adut</h2><ul><li>Vidiš šest karata i biraš adut ili kažeš „Dalje”. Tko dijeli, zadnji je na redu i mora zvati.</li><li>Nakon toga svi dobiju još dvije karte.</li></ul>
<h2>Obavezno</h2><ul><li>Odgovori na traženu boju, i to jačom kartom ako je imaš.</li><li>Ako boju nemaš, sijeci adutom, jačim od već odigranog ako možeš.</li><li>Ako je štih već sječen, ne moraš baciti jaču kartu tražene boje.</li></ul>
<h2>Jačina i bodovi</h2><p>Adut: dečko 20, devetka 14, as 11, desetka 10, kralj 4, baba 3, osmica i sedmica 0.</p><p>Ostale boje: as 11, desetka 10, kralj 4, baba 3, dečko 2, devetka, osmica i sedmica 0.</p><p>Zadnji štih nosi još 10.</p>
<h2>Zvanja</h2><ul><li>Terca 20, kvarta 50, pet i više u nizu 100. Svih osam: odmah pobjeda.</li><li>Četiri dečka 200, devetke 150, asa, kralja, babe ili desetke 100.</li><li>Vrijede samo zvanja strane s najjačim zvanjem. Najprije se gleda vrijednost, zatim duljina niza pa najviša karta. Ako je sve jednako, vrijedi ono igrača koji je prije na redu.</li><li>Bela, kralj i baba u adutu: 20. Kad odigraš prvu od te dvije karte, biraš hoćeš li je zvati; poslije više ne možeš. Računalni igrači je uvijek zovu.</li></ul>
<h2>Štihovi</h2><p>Gumb ŠTIHOVI pokazuje sve karte iz štihova koje je osvojila tvoja strana. Štihovi druge strane se ne vide.</p>
<h2>Kraj dijeljenja</h2><ul><li>Strana koja je zvala mora imati više od polovice svih bodova. Inače pada i sve ide drugima.</li><li>Štiglja, svih osam štihova: još 90 i sva zvanja, i ona druge strane.</li><li>Partija završava na kraju dijeljenja u kojem netko dođe do cilja. Ako dođu obje strane, dobiva veći zbroj.</li></ul>
<h2>Meč</h2><p>Igra se do tri dobivene partije. Kod 2 : 2 treba povesti za dvije partije, dakle 4 : 2. Ako dođe do 3 : 3, igra se do 5 : 3 i tako dalje. Stanje u meču piše u zagradi uz MI i VI.</p>
<h2>Znakovi partneru</h2><p>Računalni partner prati kako igraš i vraća ti boju koju tražiš, ako procijeni da se to isplati:</p><ul><li>povučeš asa: traži se ta boja</li><li>baciš asa druge boje na štih koji je već naš: imaš i desetku, traži se ta boja</li><li>pokazao si zvanje pa iz njega povučeš nižu kartu: traže se ostale karte te boje</li></ul><p>Kad zoveš sam od sebe, prvo ti podigra adut ili vrati traženu boju, što se više isplati. Kad si na mus, adut ne dira dok ne pokažeš zvanje s dečkom aduta, osim ako dečka ima on.</p>
<h2>Igra s prijateljima</h2><p>Do četiri mobitela s aplikacijom Bela za Android, preko Bluetootha i bez interneta. Jedan otvori stol, ostali se pridruže. Prazna mjesta igra računalo. Tko ispadne, njega zamijeni računalo dok se ne vrati.</p>
<h2>Karte</h2><p>Hrvatice: snimka „Karte Hrvatice 1”, autor Art registar, Wikimedia Commons, licenca CC BY-SA 4.0; izrezano, povećano i izoštreno računalom.</p><p>Njemačke i znakovi boja: XSkat German iz KDE-a (G. Gerhardt, P. Coates i drugi), prilagođeno, licenca LGPL 2.</p>` + again(), step); }
};
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if(!b) return; const d = b.dataset;
  if(d.net) return Net.click(d.net, d.v);
  if("close" in d) return $("dlg").close();
  if(d.do) return pages[d.do]();
  if(d.cyc){ const v = CYC[d.cyc][2], i = v.findIndex(x => x[0] === O[d.cyc]); O[d.cyc] = v[(i + 1) % v.length][0]; save(); look(); settings(); if(d.cyc === "vol") sound("call"); $("set").querySelector(`[data-cyc="${d.cyc}"]`).focus(); return; }
  if(b.id === "snd"){ if(O.vol){ O.volWas = O.vol; O.vol = 0; } else O.vol = O.volWas || 70; save(); b.innerHTML = svg(O.vol ? "snd" : "mute"); return sound("call"); }
  if(b.id === "menu"){ clearTimeout(timer); showWin = false; return menu(); }
  if(b.id === "last"){
    clearTimeout(timer); showWin = false; const all = ours();
    return dialog(`<h1>Naši štihovi: ${all.length}</h1><div class="tricks">${all.map((t, i) => { const w = B.best(t, S.trump).p, last = i === all.length - 1 && S.won[0] + S.won[1] === 8 && S.turn % 2 === 0 ? 10 : 0;
      return `<section><h2>${i + 1}. ${youAre(w) ? "nosiš ti" : "nosi " + N(w)}, ${pts(t.reduce((s, x) => s + B.points(x.c, S.trump), last))}</h2><div>${t.map(x => `<figure class="${x.p === w ? "w" : ""}">${Cards.face(x.c)}<figcaption>${N(x.p)}</figcaption></figure>`).join("")}</div></section>`; }).reverse().join("")}</div><button class="big" data-close>Natrag</button>`, step);
  }
  if(b.id === "decls"){ clearTimeout(timer); showWin = false; return dialog(declHtml() + `<button class="big" data-close>Natrag</button>`, step); }
  if(sent) return;
  if(d.bid && S.phase === "bid" && !S.turn) return doBid(+d.bid);
  if(d.bela && askBela >= 0) return doPlay(askBela, d.bela === "1");
  if(d.decl && S.phase === "declare" && !S.turn) return tellDecl(d.decl === "1");
  if(d.c && S.phase === "play" && !S.turn && !hold){
    const c = +d.c;
    if(B.legal(S.hands[0], S.trick, S.trump).includes(c)){
      if(!B.isBela(S, c)) return doPlay(c);
      askBela = askBela === c ? -1 : c; return render();      // pitaj za belu; ponovni dodir na kartu odustaje
    }
    askBela = -1;
    warn = B.whyIllegal(S.hands[0], S.trick, S.trump, c); render(); warn = "";
  }
});
/* Veza s net.js: on brine o vezi i mjestima, a ovdje se vodi igra. */
Net.init({
  opt: O, save, dialog, esc, home, saved: () => usable(load(NETKEY)),
  begin(s){ shut(() => { S = !s ? B.newGame(O.target) : s.counted ? B.nextGame(s, O.target) : s; start(); }); },
  playing: () => playing,
  act(p, a){                                      // potez s drugog mobitela
    if(!playing) return;
    if(a.k === "ok"){ if(hold && a.id === hold.id && !hold.ok[p]) return agree(p); }
    else if(!hold && B.allowed(S, p, a)) return a.k === "bid" ? doBid(a.t) : a.k === "decl" ? tellDecl(!!a.y) : doPlay(a.c, a.call !== false);
    show();                                       // nedopušteno ili zakašnjelo: samo mu ponovno pošalji stanje
  },
  seats(p){ if(playing){ if(hold && !human(p)) agree(p); else step(); } },   // netko je otišao ili se vratio
  state(m, back){                                       // gost: novo stanje stola
    S = m.S; says = m.says; showWin = m.win; fresh = m.fresh; hold = m.hold; sent = false; askBela = -1;
    if(back){ playing = true; onClose = null; if($("dlg").open) $("dlg").close(); $("home").hidden = $("set").hidden = true; }
    if(m.snd) sound(m.snd); if(m.note) toast(); step();
  }
});
look(); home();
/* Tipka „natrag” u Android aplikaciji: zatvori prozor ili otvori izbornik; na početnom zaslonu izlazi. */
self.onBack = () => {
  if($("dlg").open) $("dlg").close(); else if(!$("set").hidden) pages.setback(); else if(playing) $("menu").click(); else return false;
  return true;
};
if("serviceWorker" in navigator && (location.hostname.endsWith("github.io") || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
