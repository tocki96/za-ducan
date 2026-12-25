/* Prikaz i tijek igre. Pravila su u engine.js, slike karata u cards.js. */
{
const $ = id => document.getElementById(id), B = Bela, KEY = "bela-igra-1", OPT = "bela-postavke-1";
const NAMES = ["Ti", "Joža", "Barica", "Štef"], ROLE = ["", "protivnik", "partner", "protivnik"];
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const O = Object.assign({ level: 3, speed: 2, target: 1001 }, load(OPT));
let S, says = {}, timer = 0, fresh = -1, warn = "", showWin = false;
const wait = () => [0, 1500, 900, 450][O.speed];
const suitTxt = s => B.SUITS[s] + " " + Cards.icon(s);
const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };

function sorted(h){                               // adut prvi, unutar boje od najjače
  const o = s => s === S.trump ? -1 : s;
  return h.slice().sort((a, b) => o(B.suit(a)) - o(B.suit(b)) || B.power(b, S.trump) - B.power(a, S.trump));
}
function player(p){
  const n = S.hands[p].length + S.talon[p].length;
  const nm = p ? `<span class="nm">${NAMES[p]}<small>${p === S.dealer ? "dijeli" : ROLE[p]}</small></span><div class="bk">${Cards.back.repeat(n)}</div>` : "";
  return `<div class="pl p${p}${p === S.turn && S.phase !== "score" && S.phase !== "over" ? " on" : ""}">${nm}${says[p] ? `<div class="say">${says[p]}</div>` : ""}</div>`;
}
function render(){
  $("s0").textContent = S.scores[0]; $("s1").textContent = S.scores[1];
  const w = showWin && S.trick.length ? B.best(S.trick, S.trump).p : -1;
  $("table").innerHTML = [1, 2, 3, 0].map(player).join("")
    + (S.trump >= 0 ? `<div id="tr"><b>${suitTxt(S.trump)}</b>${S.caller ? "zove " + NAMES[S.caller] : "zoveš ti"}</div>` : "")
    + (S.done.length ? `<button id="last">Zadnji štih</button>` : "")
    + `<div id="mid">${S.trick.map(x => `<div class="card t${x.p}${x.c === fresh ? " new" : ""}${x.p === w ? " win" : ""}">${Cards.face(x.c)}</div>`).join("")}</div>`;
  fresh = -1;
  const mine = S.phase === "play" && S.turn === 0, ok = mine ? B.legal(S.hands[0], S.trick, S.trump) : [];
  const h = sorted(S.hands[0]).map(c => ({ c })).concat(S.talon[0].map(() => ({ c: -1 }))), top = h.length > 4 ? Math.ceil(h.length / 2) : 9;
  $("hand").innerHTML = h.map((x, i) => {
    const cl = (i >= top ? "r2 " : "") + (mine ? ok.includes(x.c) ? "go" : "no" : "");
    return (i === top ? '<i class="br"></i>' : "") + (x.c < 0 ? `<button class="${cl}" disabled aria-label="Neotkrivena karta">${Cards.back}</button>` : `<button class="${cl}" data-c="${x.c}" aria-label="${B.cardName(x.c)}">${Cards.face(x.c)}</button>`);
  }).join("");
  let m = "", b = "";
  const who = NAMES[S.turn];
  if(S.phase === "bid"){
    if(S.turn) m = who + " razmišlja o adutu…";
    else {
      m = B.canPass(S) ? "Zoveš li adut?" : "Na mus si: moraš zvati adut.";
      b = [0, 1, 2, 3].map(s => `<button data-bid="${s}">${suitTxt(s)}</button>`).join("") + (B.canPass(S) ? '<button class="w main" data-bid="-1">Dalje</button>' : "");
    }
  } else if(S.phase === "declare"){
    const d = S.turn ? [] : B.findDecl(S.hands[0]);
    if(d.length){ m = "Imaš zvanje: " + d.map(x => `${x.name.toLowerCase()} (${x.v})`).join(", "); b = '<button class="main" data-decl="1">Zovi</button><button data-decl="0">Prešuti</button>'; }
    else m = "Zvanja…";
  } else if(S.phase === "play") m = warn || (S.turn ? who + " igra…" : S.trick.length ? "Ti si na redu." : "Ti počinješ štih.");
  else if(S.phase === "trick") m = w ? w > 0 ? NAMES[w] + " nosi štih." : "" : "Nosiš štih.";
  $("msg").innerHTML = m; $("msg").className = warn ? "bad" : ""; $("btn").innerHTML = b;
}
function step(){
  store(KEY, S); render();
  const p = S.turn;
  if(S.phase === "score" || S.phase === "over") return later(result, 500);
  if(S.phase === "trick") return later(() => { showWin = true; render(); later(() => { showWin = false; says = {}; B.endTrick(S); step(); }, wait() * 1.5); }, 350);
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
  const p = S.turn; B.bid(S, t); says[p] = t < 0 ? "Dalje" : "Zovem " + suitTxt(t);
  if(t < 0) return step();
  store(KEY, S); render(); later(() => { says = {}; step(); }, wait() * 1.5);
}
function tellDecl(yes){
  const p = S.turn; B.declare(S, yes);
  if(S.decl[p].length) says[p] = S.decl[p].map(d => d.name + " " + d.v).join("<br>");
  if(S.phase !== "play" || S.declW < 0) return step();
  store(KEY, S); render(); clearTimeout(timer);        // pokaži karte pobjedničkih zvanja
  const tm = B.team(S.declW);
  dialog(`<h1>${tm ? "Njihovo zvanje vrijedi" : "Naše zvanje vrijedi"}: ${B.sumDecl(S.decl, tm)}</h1>` + [tm, tm + 2].filter(q => S.decl[q].length).map(q =>
    `<h2>${NAMES[q]}</h2>` + S.decl[q].map(d => `<p>${d.name}, ${d.v} bodova</p><div class="row">${d.cards.map(Cards.face).join("")}</div>`).join("")).join("") + `<button data-close>Igraj</button>`, () => { says = {}; step(); });
}
function doPlay(c){
  const p = S.turn; warn = ""; if(!S.trick.length) says = {};
  if(B.play(S, c)) says[p] = "Bela! 20"; else delete says[p];
  fresh = c; step();
}

/* ---------- prozori ---------- */
let onClose = null;
function dialog(html, close){
  onClose = close || null; const d = $("dlg"); d.innerHTML = html; if(!d.open) d.showModal(); d.scrollTop = 0;
}
$("dlg").addEventListener("close", () => { if($("dlg").open) return; const f = onClose; onClose = null; if(f) f(); });
function result(){
  const over = S.phase === "over", r = S.result, row = (n, a) => a[0] || a[1] ? `<tr><td>${n}</td><td>${a[0]}</td><td>${a[1]}</td></tr>` : "";
  let h;
  if(r){
    const us = B.team(S.caller) === 0;
    h = `<h1>${over ? S.winner ? "Oni su dobili partiju" : "Dobili smo partiju!" : r.fell ? us ? "Pali smo" : "Oni su pali" : r.sweep === 0 ? "Štiglja! Sve je naše" : r.sweep === 1 ? "Štiglja, sve je njihovo" : us ? "Prošli smo" : "Oni su prošli"}</h1>
<p>Adut ${suitTxt(S.trump)}, ${S.caller ? "zove " + NAMES[S.caller] : "zoveš ti"}.${r.fell ? " Tko zove, mora imati više od polovice bodova; inače sve ide drugoj strani." : ""}</p>
<table><tr><th></th><th>Mi</th><th>Oni</th></tr>${row("Štihovi", r.tricks)}${row("Zvanja", r.decl)}${row("Bela", r.bela)}${row("Štiglja", [0, 1].map(i => r.sweep === i ? 90 : 0))}
<tr class="sum"><td>Upisano</td><td>${r.final[0]}</td><td>${r.final[1]}</td></tr><tr class="sum"><td>Stanje</td><td>${S.scores[0]}</td><td>${S.scores[1]}</td></tr></table>`;
  } else h = `<h1>Belot! ${S.winner ? "Oni su dobili partiju" : "Dobili smo partiju!"}</h1><p>Svih osam karata iste boje odmah donosi pobjedu.</p>`;
  dialog(h + `<button data-close>${over ? "Nova partija" : "Dalje"}</button>`, () => { says = {}; if(over) S = B.newGame(O.target); else B.nextDeal(S); step(); });
}
const seg = (k, a) => `<div class="seg">${a.map(([v, t]) => `<button data-opt="${k}" data-v="${v}" aria-pressed="${O[k] === v}">${t}</button>`).join("")}</div>`;
function menu(){
  dialog(`<h1>Bela</h1><button data-close>Natrag u igru</button><button class="alt" data-do="hist">Zapisnik partije</button><button class="alt" data-do="rules">Pravila</button>
<h2>Protivnici i partner</h2>${seg("level", [[1, "Lako"], [2, "Srednje"], [3, "Teško"]])}
<h2>Brzina</h2>${seg("speed", [[1, "Sporo"], [2, "Srednje"], [3, "Brzo"]])}
<h2>Nova partija igra se do</h2>${seg("target", [[501, "501"], [701, "701"], [1001, "1001"]])}
<button class="alt" data-do="new">Nova partija</button>`, step);
}
const back = '<button data-do="menu">Natrag</button>';
const pages = {
  menu,
  hist(){ dialog(`<h1>Zapisnik do ${S.target}</h1>` + (S.history.length ? `<table><tr><th>Zove</th><th>Mi</th><th>Oni</th></tr>${S.history.map(x => `<tr><td>${NAMES[x.caller]} ${Cards.icon(x.trump)}${x.fell ? " pad" : ""}</td><td>${x.f[0]}</td><td>${x.f[1]}</td></tr>`).join("")}<tr class="sum"><td>Stanje</td><td>${S.scores[0]}</td><td>${S.scores[1]}</td></tr></table>` : "<p>Još nije završeno nijedno dijeljenje.</p>") + back, step); },
  new(){ dialog(`<h1>Prekinuti ovu partiju?</h1><p>Stanje ${S.scores[0]} : ${S.scores[1]} se briše i počinje nova partija do ${O.target}.</p><button data-do="yes">Počni novu</button><button class="alt" data-do="menu">Ne, natrag</button>`, step); },
  yes(){ S = B.newGame(O.target); says = {}; warn = ""; showWin = false; $("dlg").close(); },
  rules(){ dialog(`<h1>Pravila</h1><p>Ti i Barica igrate protiv Jože i Štefa. Igra ide udesno.</p>
<h2>Adut</h2><ul><li>Vidiš šest karata i biraš adut ili kažeš „Dalje”. Tko dijeli, zadnji je na redu i mora zvati.</li><li>Nakon toga svi dobiju još dvije karte.</li></ul>
<h2>Obavezno</h2><ul><li>Odgovori na traženu boju i übaj ako imaš jaču kartu.</li><li>Ako boju nemaš, sijeci adutom, jačim od već odigranog ako možeš.</li><li>Ako je štih već sječen, ne moraš übati u traženoj boji.</li></ul>
<h2>Jačina i bodovi</h2><table><tr><th>Adut</th><td>D 20</td><td>9 14</td><td>A 11</td><td>10 10</td></tr><tr><th></th><td>K 4</td><td>B 3</td><td>8 0</td><td>7 0</td></tr><tr><th>Ostalo</th><td>A 11</td><td>10 10</td><td>K 4</td><td>B 3</td></tr><tr><th></th><td>D 2</td><td>9 0</td><td>8 0</td><td>7 0</td></tr></table><p>Zadnji štih nosi još 10.</p>
<h2>Zvanja</h2><ul><li>Terca 20, kvarta 50, pet i više u nizu 100. Svih osam: odmah pobjeda.</li><li>Četiri dečka 200, devetke 150, asa, kralja, babe ili desetke 100.</li><li>Vrijede samo zvanja strane s najjačim zvanjem. Kod istog vrijedi ono igrača koji je prije na redu.</li><li>Bela, kralj i baba u adutu: 20, prijavljuje se sama.</li></ul>
<h2>Kraj dijeljenja</h2><ul><li>Strana koja je zvala mora imati više od polovice svih bodova. Inače pada i sve ide drugima.</li><li>Štiglja, svih osam štihova: još 90 i sva zvanja.</li><li>Partija završava na kraju dijeljenja u kojem netko dođe do cilja. Ako dođu obje strane, dobiva veći zbroj.</li></ul>
<h2>Karte</h2><p>Špil XSkat German iz KDE-a (G. Gerhardt, P. Coates i drugi), prilagođen za belu. Licenca LGPL 2.</p>` + back, step); }
};
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if(!b) return; const d = b.dataset;
  if("close" in d) return $("dlg").close();
  if(d.do) return pages[d.do]();
  if(d.opt){ O[d.opt] = +d.v; store(OPT, O); for(const x of b.parentNode.children) x.setAttribute("aria-pressed", x === b); return; }
  if(b.id === "menu"){ clearTimeout(timer); showWin = false; return menu(); }
  if(b.id === "last"){
    clearTimeout(timer); showWin = false; const t = S.done[S.done.length - 1], w = B.best(t, S.trump).p;
    return dialog(`<h1>Zadnji štih: ${w ? NAMES[w] : "tvoj"}</h1><div class="row">${t.map(x => `<div>${Cards.face(x.c)}${NAMES[x.p]}</div>`).join("")}</div><button data-close>Natrag</button>`, step);
  }
  if(d.bid && S.phase === "bid" && !S.turn) return doBid(+d.bid);
  if(d.decl && S.phase === "declare" && !S.turn) return tellDecl(d.decl === "1");
  if(d.c && S.phase === "play" && !S.turn){
    const c = +d.c;
    if(B.legal(S.hands[0], S.trick, S.trump).includes(c)) return doPlay(c);
    warn = B.whyIllegal(S.hands[0], S.trick, S.trump, c); render(); warn = "";
  }
});
const saved = load(KEY);
S = saved && saved.v === 1 && Array.isArray(saved.hands) ? saved : B.newGame(O.target);
step();
if("serviceWorker" in navigator && (location.hostname.endsWith("github.io") || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
