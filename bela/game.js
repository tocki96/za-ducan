/* Prikaz i tijek igre. Pravila su u engine.js, slike karata u cards.js. */
{
const VERSION = "1.8";                          // isti broj je u index.html, sw.js, verzija.json i AndroidManifest.xml (provjerava test.js)
const $ = id => document.getElementById(id), B = Bela, KEY = "bela-igra-1", NETKEY = "bela-mreza-1", OPT = "bela-postavke-1";
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const O = Object.assign({ level: 3, speed: 2, target: 1001, deck: "h", size: 2, vol: 70, names: ["Ti", "Joža", "Barica", "Štef"] }, load(OPT));
const save = () => store(OPT, O), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const guest = () => Net.role === "guest", human = p => !p || (Net.role === "host" && !!Net.seat[p]);
const raw = p => String(p && Net.role ? Net.name(p) : O.names[p]), N = p => esc(raw(p)), me = () => O.names[0] === "Ti";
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
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', last: '<path d="M8 4h11v13H8zM5 7v13h11"/>', decls: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/>',
  snd: '<path d="M4 9v6h3l5 4V5L7 9zM16 9c1.500 2 1.500 4 0 6M19 6.500c3 3.500 3 7.500 0 11"/>', mute: '<path d="M4 9v6h3l5 4V5L7 9zM16 9.500l5 5M21 9.500l-5 5"/>', line: '<path d="M4 18l5-7 4 3 7-9"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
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
const ours = () => S.done.filter(t => B.team(B.best(t, S.trump).p) === 0);
const DECK = `<em class="dl"><span>${"<i></i>".repeat(3)}</span>miješa</em>`;
const calls = p => youAre(p) ? "Ti zoveš" : N(p) + " zove", acc = t => B.SUITS_ACC[t];      // „Štef zove bundevu”
/* Što je tko rekao zapisuje se kao podatak, da ga svaki mobitel ispiše iz svojeg kuta. */
const sayTxt = (p, x) => x.k === "pass" ? (p ? N(p) + ": dalje" : "Dalje") : x.k === "call" ? `${calls(p)} ${acc(x.t)} ${Cards.icon(x.t)}` : x.k === "decl" ? x.d.map(d => `${d[0]} ${d[1]}`).join("<br>") : "Bela! 20";
/* Koliko strana i ima u zvanjima u ovom dijeljenju, zajedno sa zvanom belom. */
const called = i => (S.declW >= 0 && B.team(S.declW) === i ? B.sumDecl(S.decl, i) : 0) + (S.bela >= 0 && B.team(S.bela) === i ? 20 : 0);
function render(){
  const live = S.phase === "bid" || S.phase === "declare" || S.phase === "play" || S.phase === "trick";
  $("score").innerHTML = `<div class="hd"><span>${svg("line")}Ukupno do ${S.target}</span><span>Igra</span></div>` + ["Mi", "Vi"].map((n, i) =>
    `<div class="tm${i ? "" : " us"}"><b>${n}</b><b class="tot">${S.scores[i]}</b><span>${live ? S.pts[i] : 0}${live && called(i) ? ` <em>(${called(i)})</em>` : ""}</span><i class="pips" role="img" aria-label="Dobivene partije: ${S.match[i]}">${Array.from({ length: Math.max(3, ...S.match) }, (_, k) => `<em${k < S.match[i] ? ' class="w"' : ""}></em>`).join("")}</i>${bar(S.scores[i])}</div>`).join("");
  $("tr").innerHTML = S.trump >= 0 ? `${Cards.icon(S.trump)}<span>${calls(S.caller)} ${acc(S.trump)}</span>` : "";
  $("last").disabled = !ours().length; $("decls").disabled = S.declW < 0;
  sndBtn();
  const w = showWin && S.trick.length ? B.best(S.trick, S.trump).p : -1, busy = S.phase !== "score" && S.phase !== "over";
  $("plane").innerHTML = (S.trump >= 0 ? `<div class="sign">${Cards.icon(S.trump)}</div>` : "")
    + [0, 1, 2, 3].map(p => `<div class="pl p${p}${busy && p === S.turn ? " on" : ""}"><b class="av">${esc([...raw(p)][0] || "?")}</b><div><span class="nt">${N(p)}</span>${p ? `<span class="fan">${"<i></i>".repeat(S.hands[p].length + S.talon[p].length)}</span>` : ""}</div>${p === S.dealer ? DECK : ""}</div>`).join("")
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
  $("msg").innerHTML = m; $("msg").className = warn ? "bad" : ""; $("btn").innerHTML = b; $("act").className = b ? S.phase === "bid" ? "ask bid" : "ask" : warn ? "bad" : ""; $("act").hidden = !m;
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
const declHtml = () => { const tm = B.team(S.declW); return `<h1>${tm ? "Vrijedi njihovo" : "Vrijedi naše"} zvanje: ${B.sumDecl(S.decl, tm)}</h1>` + declWhy() + `<div class="dcs n${Math.min(3, S.decl[tm].length + S.decl[tm + 2].length)}">` + [tm, tm + 2].map(q => S.decl[q].map(d => `<section><h2>${N(q)}</h2><p>${d.name}, ${d.v} bodova</p><div class="row">${d.cards.map(c => Cards.face(c)).join("")}</div></section>`).join("")).join("") + "</div>"; };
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
  const over = S.phase === "over", more = hold.k === "score" && S.result && (S.result.fell || S.result.sweep >= 0) ? 2500 : 0, ms = over ? 0 : [0, 8000, 5500, 4000][O.speed] + more;
  dialog(hold.k === "decl" ? declHtml() + go("Igraj", ms) : result(ms), () => agree(0), ms);
}
function agree(p){
  if(!hold) return step();
  if(guest()){ Net.act({ k: "ok", id: hold.id }); hold.ok[0] = true; return render(); }
  hold.ok[p] = true; if(!hold.ok.every(Boolean)) return show();
  const k = hold.k; hold = null; says = {};
  if(k === "score"){ if(S.phase === "over") S = B.nextGame(S, S.target); else B.nextDeal(S); }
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
function result(ms){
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
let newer = "";                                  // broj novije verzije, ako postoji
let fresher = false;
function home(){
  Net.stop(); playing = false; hold = null; sent = false; clearTimeout(timer); showWin = false; $("set").hidden = true; $("home").hidden = false;
  S = usable(load(KEY));
  $("fan").innerHTML = [7, 23, 15, 31].map((c, i) => Cards.face(c).replace("<img", `<img style="--a:${i * 12 - 18}deg;--y:${[.16, 0, 0, .16][i]}"`)).join("");
  $("ver").textContent = `Verzija ${VERSION}`;
  $("nav").innerHTML = (S ? S.counted ? item("resume", "Nastavi meč", `${S.match[0]} : ${S.match[1]}`) : item("resume", "Nastavi igru", `${S.scores[0]} : ${S.scores[1]}`) : "") + item("new", "Nova igra") + item("net", "Igra s prijateljima") + item("set", "Postavke") + item("rules", "Pravila")
    + (newer ? `<a class="big" href="${Net.apk}">Preuzmi novu verziju ${esc(newer)}</a>` : "");
  if(fresher) location.reload();                 // u međuvremenu je stigla nova verzija igre
}
function start(){ playing = true; note = ""; $("toast").hidden = true; askBela = -1; says = {}; warn = ""; showWin = false; hold = null; sent = false; $("home").hidden = $("set").hidden = true; step(); }
/* Postavke: naziv i ponuđene vrijednosti. */
const OPTS = {
  level: ["Težina", [[1, "Lako"], [2, "Srednje"], [3, "Teško"]]],
  speed: ["Brzina", [[1, "Sporo"], [2, "Srednje"], [3, "Brzo"]]], size: ["Veličina karata", [[1, "Male"], [2, "Srednje"], [3, "Velike"]]],
  deck: ["Karte", Object.entries(Cards.SETS).map(([k, s]) => [k, s.name])], vol: ["Zvuk", [[0, "Bez"], [40, "Tiho"], [70, "Srednje"], [100, "Glasno"]]]
};
/* Do koliko se igra bira se kad počinje nova igra, i vrijedi za cijeli meč. Žuto je ono što je birano zadnji put. */
const goals = x => `<div class="to">${[1001, 701, 501].map(n => `<button class="big${n === O.target ? " on" : ""}" ${x} data-v="${n}">${n}</button>`).join("")}</div>`;
const goal = n => { O.target = +n; save(); };
let setBack = home;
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
/* Kretanje partije: zbroj obiju strana nakon svakog dijeljenja. Prikazuju se i završene partije istog meča. */
let game = -1, at = 0, foot = "";
const games = () => (S.past || []).concat({ t: S.target, f: S.scores, h: S.history, now: true });
function moves(f){ foot = f; game = games().length - 1; at = 1e9; dialog("", step); drawMoves(); }
function drawMoves(){
  const G = games(), g = G[game = Math.min(game, G.length - 1)], sum = [[0, 0]], hs = g.h.slice(), got = hs.reduce((a, x) => a.map((v, i) => v + x.f[i]), [0, 0]);
  if(got[0] !== g.f[0] || got[1] !== g.f[1]) hs.push({ f: g.f.map((v, i) => v - got[i]), belot: true });      // belot odmah završava partiju, bez bodovanja
  for(const x of hs) sum.push(sum[sum.length - 1].map((v, i) => v + x.f[i]));
  const n = hs.length; at = Math.min(at, n);
  const d = $("dlg"), y0 = d.scrollTop, W = Math.max(260, d.clientWidth - 40), H = innerHeight < 420 ? 168 : 210, L = 8, R = 76, T = 14, Bt = 24, top = Math.max(g.t, ...g.f) * 1.03;
  const X = i => L + (W - L - R) * i / Math.max(n, 1), Y = v => T + (H - T - Bt) * (1 - v / top), y = [0, 1].map(k => Y(sum[n][k])), near = 19 - Math.abs(y[0] - y[1]);
  if(near > 0) for(const k of [0, 1]) y[k] += (y[k] < y[1 - k] || (y[0] === y[1] && !k) ? -near : near) / 2;
  const each = Math.ceil(n / Math.floor((W - L - R) / 26)), cell = i => hs[i - 1], who = x => x.belot ? "Belot" : `${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? " pad" : ""}`;
  d.innerHTML = CL + `<h1>Kretanje partije</h1>`
    + (G.length > 1 ? `<div class="seg gm">${G.map((x, i) => `<button data-game="${i}" aria-pressed="${i === game}">${x.now ? "Sada" : i + 1 + ". partija"}<small>${x.f[0]} : ${x.f[1]}</small></button>`).join("")}</div>` : "")
    + (n ? `<p class="now" aria-live="polite"><span class="wh">${at ? `<b>${at}. dijeljenje</b> &nbsp;${who(cell(at))}` : "<b>Početak</b>"}</span><span><i class="k0"></i>Mi <b>${sum[at][0]}</b>${at ? ` (+${cell(at).f[0]})` : ""}</span><span><i class="k1"></i>Vi <b>${sum[at][1]}</b>${at ? ` (+${cell(at).f[1]})` : ""}</span></p>
<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mi ${sum[n][0]}, Vi ${sum[n][1]} nakon ${n} dijeljenja, cilj ${g.t}">
<path class="ax" d="M${L} ${Y(0)}H${W - R}"/><path class="goal" d="M${L} ${Y(g.t)}H${W - R}"/><text x="${L}" y="${Y(g.t) + 16}">Cilj ${g.t}</text>
${sum.map((_, i) => i && (i % each === 0 || i === n) && (i === n || n - i > each / 2) ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${i}</text>` : "").join("")}<path class="cur" d="M${X(at)} ${T}V${Y(0)}"/>
${[1, 0].map(k => `<path class="l${k}" d="M${sum.map((v, i) => X(i) + " " + Y(v[k])).join("L")}"/><circle class="d${k}" cx="${X(at)}" cy="${Y(sum[at][k])}" r="5.5"/>`).join("")}
${["Mi", "Vi"].map((t, k) => `<text class="end" x="${X(n) + 11}" y="${y[k] + 5}">${t} ${sum[n][k]}</text>`).join("")}
<rect class="hit" data-n="${n}" data-a="${X(0)}" data-b="${X(n)}" width="${W}" height="${H}"/></svg>
<table><tr><th></th><th class="lt">Zove</th><th>Mi</th><th>Vi</th><th>Ukupno</th></tr>${hs.map((x, i) => `<tr data-at="${i + 1}"${i + 1 === at ? ' class="sel"' : ""}><td>${i + 1}.</td><td class="lt">${who(x)}</td><td>+${x.f[0]}</td><td>+${x.f[1]}</td><td>${sum[i + 1][0]} : ${sum[i + 1][1]}</td></tr>`).join("")}</table>`
    : `<p>Još nije završeno nijedno dijeljenje.</p>`) + `<p class="mt">Dobivene partije u meču: mi ${S.match[0]}, vi ${S.match[1]}.</p>` + foot;
  d.scrollTop = y0;
}
/* Dodir ili prelazak po grafu bira najbliže dijeljenje, dodir na redak tablice isto. */
let drag = false;
for(const type of ["pointerup", "pointercancel"]) $("dlg").addEventListener(type, () => { drag = false; });
for(const type of ["pointerdown", "pointermove"]) $("dlg").addEventListener(type, e => {
  const over = e.target.closest(".hit"), h = drag ? $("dlg").querySelector(".hit") : over; if(!h) return;
  if(over && type === "pointerdown"){ drag = true; $("dlg").setPointerCapture(e.pointerId); }      // graf se crta iznova, pa pokret prati prozor
  const b = h.getBoundingClientRect(), k = h.dataset, x = (e.clientX - b.left) / b.width * h.width.baseVal.value;
  const i = Math.max(0, Math.min(+k.n, Math.round((x - k.a) / (k.b - k.a) * k.n))); if(i !== at){ at = i; drawMoves(); }
});
const pages = {
  net: () => Net.lobby(),
  menu, resume(){ if(S.counted) S = B.nextGame(S, S.target); start(); }, set: () => settings(home), setback: () => { $("set").hidden = true; setBack(); },
  setgame: () => shut(() => settings(() => step())), home: () => shut(home),
  hist: () => moves(again()),
  new(){ dialog(`<h1>Do koliko se igra?</h1>${S ? `<p>${S.counted ? "Briše se" : `Brišu se spremljena partija ${S.scores[0]} : ${S.scores[1]} i`} meč ${S.match[0]} : ${S.match[1]}.</p>` : ""}${goals('data-do="yes"')}<button class="big alt" data-close>Natrag</button>`); },
  yes(n){ goal(n); shut(() => { S = B.newGame(O.target); start(); }); },
  rules(){ dialog(`<h1>Pravila</h1><p>Ti i ${N(2)} igrate protiv igrača ${N(1)} i ${N(3)}. Igra ide udesno.</p>
<h2>Adut</h2><ul><li>Vidiš šest karata i biraš adut ili kažeš „Dalje”. Tko dijeli, zadnji je na redu i mora zvati.</li><li>Nakon toga svi dobiju još dvije karte.</li></ul>
<h2>Obavezno</h2><ul><li>Odgovori na traženu boju, i to jačom kartom ako je imaš.</li><li>Ako boju nemaš, sijeci adutom, jačim od već odigranog ako možeš.</li><li>Ako je štih već sječen, ne moraš baciti jaču kartu tražene boje.</li></ul>
<h2>Jačina i bodovi</h2><p>Adut: dečko 20, devetka 14, as 11, desetka 10, kralj 4, baba 3, osmica i sedmica 0.</p><p>Ostale boje: as 11, desetka 10, kralj 4, baba 3, dečko 2, devetka, osmica i sedmica 0.</p><p>Zadnji štih nosi još 10.</p>
<h2>Zvanja</h2><ul><li>Terca 20, kvarta 50, pet i više u nizu 100. Svih osam: odmah pobjeda.</li><li>Četiri dečka 200, devetke 150, asa, kralja, babe ili desetke 100.</li><li>Vrijede samo zvanja strane s najjačim zvanjem. Najprije se gleda vrijednost, zatim duljina niza pa najviša karta. Ako je sve jednako, vrijedi ono igrača koji je prije na redu.</li><li>Bela, kralj i baba u adutu: 20. Kad odigraš prvu od te dvije karte, biraš hoćeš li je zvati; poslije više ne možeš. Računalni igrači je uvijek zovu.</li></ul>
<h2>Štihovi</h2><p>Gumb Štihovi pokazuje sve karte iz štihova koje je osvojila tvoja strana. Štihovi druge strane se ne vide.</p>
<h2>Kraj dijeljenja</h2><ul><li>Strana koja je zvala mora imati više od polovice svih bodova. Inače pada i sve ide drugima.</li><li>Štiglja, svih osam štihova: još 90 i sva zvanja, i ona druge strane.</li><li>Partija završava na kraju dijeljenja u kojem netko dođe do cilja. Cilj je 1001, 701 ili 501, a biraš ga kad počinješ novu igru. Ako dođu obje strane, dobiva veći zbroj.</li><li>Prozor sa zvanjima i rezultatom sam nestane za nekoliko sekundi, prema odabranoj brzini. Dodir ga zatvara odmah. Dodirni zapis bodova za kretanje partije i rezultate svih dijeljenja.</li></ul>
<h2>Meč</h2><p>Igra se do tri dobivene partije. Kod 2 : 2 treba povesti za dvije partije, dakle 4 : 2. Ako dođe do 3 : 3, igra se do 5 : 3 i tako dalje. Dobivene partije su žute točkice u zapisu, ispod Mi i Vi. U zapisu uz bodove igre u zagradi piše koliko strana ima u zvanjima, zajedno s belom.</p>
<h2>Znakovi partneru</h2><p>Računalni partner prati kako igraš i vraća ti boju koju tražiš, ako procijeni da se to isplati:</p><ul><li>povučeš asa: traži se ta boja</li><li>baciš asa druge boje na štih koji je već naš: imaš i desetku, traži se ta boja</li><li>pokazao si zvanje pa iz njega povučeš nižu kartu: traže se ostale karte te boje</li></ul><p>Kad zoveš sam od sebe, prvo ti podigra adut ili vrati traženu boju, što se više isplati. Kad si na mus, adut ne dira dok ne pokažeš zvanje s dečkom aduta, osim ako dečka ima on.</p>
<h2>Igra s prijateljima</h2><p>Do četiri mobitela s aplikacijom Bela za Android, preko Bluetootha i bez interneta. Jedan otvori stol, ostali se pridruže. Prazna mjesta igra računalo. Tko ispadne, njega zamijeni računalo dok se ne vrati.</p>
<h2>Karte</h2><p>Hrvatice: snimka „Karte Hrvatice 1”, autor Art registar, Wikimedia Commons, licenca CC BY-SA 4.0; izrezano, povećano i izoštreno računalom.</p><p>Njemačke i znakovi boja: XSkat German iz KDE-a (G. Gerhardt, P. Coates i drugi), prilagođeno, licenca LGPL 2.</p>` + again(), step); }
};
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if(!b) { const r = e.target.closest("[data-at]"); if(r){ at = +r.dataset.at; $("dlg").scrollTop = 0; return drawMoves(); } return e.target.closest("dialog.auto") ? $("dlg").close() : undefined; } const d = b.dataset;
  if(d.net) return Net.click(d.net, d.v);
  if("close" in d) return $("dlg").close();
  if(d.do) return pages[d.do](d.v);
  if(d.game){ game = +d.game; at = 1e9; drawMoves(); return $("dlg").querySelector(`[data-game="${game}"]`)?.focus(); }
  if(b.id === "score"){ halt(); return moves('<button class="big" data-close>Natrag</button>'); }
  if(d.set){ O[d.set] = OPTS[d.set][1][d.v][0]; save(); look(); const y = $("set").scrollTop; settings(); $("set").scrollTop = y; if(d.set === "vol") sound("call"); $("set").querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`).focus(); return; }
  if(b.id === "snd"){ if(O.vol){ O.volWas = O.vol; O.vol = 0; } else O.vol = O.volWas || 70; save(); sndBtn(); return sound("call"); }
  if(b.id === "menu"){ halt(); return menu(); }
  if(b.id === "last"){
    halt(); const all = ours();
    return dialog(`<h1>Naši štihovi: ${all.length}</h1><div class="tricks">${all.map((t, i) => { const w = B.best(t, S.trump).p, last = i === all.length - 1 && S.won[0] + S.won[1] === 8 && S.turn % 2 === 0 ? 10 : 0;
      return `<section><h2>${i + 1}. ${youAre(w) ? "nosiš ti" : "nosi " + N(w)}, ${pts(t.reduce((s, x) => s + B.points(x.c, S.trump), last))}</h2><div>${t.map(x => `<figure class="${x.p === w ? "w" : ""}">${Cards.face(x.c)}<figcaption>${N(x.p)}</figcaption></figure>`).join("")}</div></section>`; }).reverse().join("")}</div><button class="big" data-close>Natrag</button>`, step);
  }
  if(b.id === "decls"){ halt(); return dialog(declHtml() + `<button class="big" data-close>Natrag</button>`, step); }
  if(sent || Date.now() < quiet) return;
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
  opt: O, save, dialog, esc, home, goals, goal, saved: () => usable(load(NETKEY)),
  begin(s){ shut(() => { S = !s ? B.newGame(O.target) : s.counted ? B.nextGame(s, s.target) : s; start(); }); },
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
/* Web: kad stigne nova verzija, učitaj je odmah na početnom zaslonu, a usred igre tek kad se vratiš na njega. */
if("serviceWorker" in navigator && (location.hostname.endsWith("github.io") || location.hostname === "localhost")){
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if(!had) return; fresher = true; if(!$("home").hidden && !$("dlg").open && $("set").hidden) location.reload(); });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
/* Aplikacija: jednom pri pokretanju pita ima li novije verzije. Bez interneta se ne dogodi ništa. */
if(window.BelaBT) fetch(Net.apk.replace("Bela.apk", "verzija.json"), { cache: "no-store" }).then(r => r.json()).then(j => {
  const n = v => String(v).split(".").reduce((a, x) => a * 1000 + (+x || 0), 0);
  if(/^\d+\.\d+$/.test(j.v) && n(j.v) > n(VERSION)){ newer = j.v; if(!$("home").hidden && !$("dlg").open) home(); }
}).catch(() => {});
}
