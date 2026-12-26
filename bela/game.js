/* Prikaz i tijek igre. Pravila su u engine.js, slike karata u cards.js. */
{
const VERSION = "3.5";                          // isti broj je u index.html, sw.js, verzija.json i AndroidManifest.xml (provjerava test.js)
const $ = id => document.getElementById(id), B = Bela, L = B.L, w = Tekst.w, KEY = "bela-igra-1", NETKEY = "bela-mreza-1", OPT = "bela-postavke-1";
const load = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const store = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const O = Object.assign({ level: 3, speed: 2, target: 1001, deck: "h", size: 2, vol: 70, help: 0, lang: "hr", mode: "", lesson: 0, names: ["Ti", "Joža", "Barica", "Štef"] }, load(OPT));
if(!B.LEVEL[O.level]) O.level = 3;               // težina iz neke druge verzije igre
const save = () => store(OPT, O), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const guest = () => Net.role === "guest", human = p => !p || (Net.role === "host" && !!Net.seat[p]);
/* Vrste igre: "" je u četvero u parovima (engine.js), a ostale igra svatko za sebe (solo.js). */
const KINDS = {
  get ""(){ return L(["U četvero", "Ti i partner protiv drugog para"], ["Four players", "You and a partner against another pair"]); }, get 3(){ return L(["U troje", "Svatko za sebe"], ["Three players", "Everyone for themselves"]); },
  get 2(){ return L(["U dvoje", "Deset karata u ruci"], ["Two players", "Ten cards in hand"]); }, get o(){ return L(["Otvorena bela", "U dvoje, karte su na stolu"], ["Open bela", "Two players, cards on the table"]); }
};
if(!KINDS[O.mode]) O.mode = "";
const solo = () => !!(S && S.mode), E = () => solo() ? BelaSolo : B, ps = () => S.hands.map((_, i) => i), side = p => solo() ? p : p & 1, tricksIn = () => solo() ? BelaSolo.MODE[S.mode].tricks : 8;
const at = p => solo() ? BelaSolo.MODE[S.mode].at[p] : p;                                  // mjesto za stolom: 0 dolje, 1 desno, 2 gore, 3 lijevo
const raw = p => String(p && Net.role ? Net.name(p) : at(p) || !me() ? O.names[at(p)] : L("Ti", "You")), N = p => esc(raw(p)), me = () => O.names[0] === "Ti";
let S = null, says = {}, timer = 0, fresh = -1, warn = "", showWin = false, playing = false, askBela = -1, askMeld = -1;      // karta na koju je igrač stisnuo, a pitanje o beli ili zvanju još čeka
let picks = [], tip = null, tipFor = "", tipT;         // picks: karte za odbacivanje u troje; tip: savjet za potez tipFor
let hold = null, holdId = 0, sent = false;       // hold: svi živi igrači moraju potvrditi prozor; sent: gost čeka odgovor na svoj potez
/* Preko interneta svaki potez ima rok, u sekundama. Mjeri ga domaćin, a ostali ga samo odbrojavaju. Kad istekne, računalo odigra taj potez. Ima ga i prozor koji svi moraju potvrditi, da nitko ne zakoči stol. */
const LIMIT = { bid: 30, toss: 20, declare: 20, play: 20, ok: 20, over: 60 };
let due = 0, dueFor = "", beat = 0, rang = "", info = null, shown = 0;      // due: do kada vrijedi rok, dueFor: za koji potez; info: obavijest za sve; shown: koji je prozor hold otvoren
/* Spremljeno stanje koje se može nastaviti: partija u tijeku ili nedovršen meč između dvije partije. */
const usable = s => { if(!s || !Array.isArray(s.hands) || (s.mode ? s.v !== 2 || !KINDS[s.mode] : s.v !== 1)) return null; s.match ||= [0, 0]; return s.counted && (s.mode ? BelaSolo : B).matchOver(s.match) ? null : s.mode ? BelaSolo.renew(s) : s; };
const keyOf = (m, key = KEY) => m ? key + "-" + m : key, keep = () => { if(!guest() && !Net.lent) store(keyOf(S.mode, Net.role ? NETKEY : KEY), S); };      // svaka vrsta igre ima svoju spremljenu partiju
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
const CL = () => `<button class="cl" data-close aria-label="${L("Zatvori", "Close")}">${svg("x")}</button>`;
const dock = () => { for(const [id, t] of [["menu", L("Izbornik", "Menu")], ["last", L("Štihovi", "Tricks")], ["decls", L("Zvanja", "Melds")]]) $(id).innerHTML = svg(id) + t; $("score").title = L("Kretanje partije", "Score history"); $("dock").setAttribute("aria-label", L("Gumbi", "Buttons")); $("hand").setAttribute("aria-label", L("Tvoje karte", "Your cards")); sndBtn(); };
const sndBtn = () => { $("snd").innerHTML = svg(O.vol ? "snd" : "mute") + L("Zvuk", "Sound"); $("snd").setAttribute("aria-pressed", !!O.vol); };
const bar = n => `<span class="bar"><s style="width:${Math.min(100, Math.max(0, n / S.target * 100))}%"></s></span>`;

/* ---------- stol ---------- */
/* Ruka: po bojama, a u boji 7, 8, 9, 10, dečko, baba, kralj, as, bez obzira na adut. To je i redoslijed brojeva karata. */
const sorted = h => h.slice().sort((a, b) => a - b);
/* Naši štihovi. Štihovi druge strane se ne pokazuju, a gostu se ni ne šalju. */
const ours = () => S.done.filter(t => side(B.best(t, S.trump).p) === 0);
const sides = () => solo() ? ps() : [0, 1], sideName = i => solo() ? N(i) : us(i), score = a => a.join(" : ");
const DECK = () => `<em class="dl"><span>${"<i></i>".repeat(3)}</span>${L("miješa", "dealer")}</em>`, us = i => L(["Mi", "Vi"], ["Us", "Them"])[i];
const calls = p => L(youAre(p) ? "Ti zoveš" : N(p) + " zove", N(p) + " chose"), acc = t => B.SUITS_ACC[t];      // „Štef zove bundevu”
/* Što je tko rekao zapisuje se kao podatak, da ga svaki mobitel ispiše iz svojeg kuta. */
const sayTxt = (p, x) => x.k === "pass" ? (p ? N(p) + L(": dalje", ": pass") : L("Dalje", "Pass")) : x.k === "call" ? `${calls(p)} ${acc(x.t)} ${Cards.icon(x.t)}` : x.k === "decl" ? x.d.map(d => `${meldName(d[0], d[1])}${lang() ? " " + d[1] : ""}${d[2] >= 0 ? " " + Cards.icon(d[2]) : ""}`).join("<br>") : "Bela! 20";
/* Koliko strana i ima u zvanjima u ovom dijeljenju, zajedno sa zvanom belom. */
const isOpen = () => S.mode === "o", counts = i => isOpen() || (S.declW >= 0 && side(S.declW) === i);      // u otvorenoj vrijede zvanja obojice
const declOf = i => counts(i) ? S.decl.reduce((s, d, p) => side(p) === i ? d.reduce((a, x) => a + x.v, s) : s, 0) : 0;
const called = i => declOf(i) + (S.bela >= 0 && side(S.bela) === i ? 20 : 0);
function render(){
  const live = S.phase !== "score" && S.phase !== "over", open = isOpen();
  $("app").className = solo() ? "solo m" + S.mode : "";
  $("score").innerHTML = `<div class="hd"><span>${svg("tab")}${L("Ukupno do", "Playing to")} ${S.target}</span><span>${L("Igra", "Deal")}</span></div>` + sides().map(i =>
    `<div class="tm${i ? "" : " us"}"><b>${sideName(i)}</b><b class="tot">${S.scores[i]}</b><span>${live ? S.pts[i] : 0}${live && called(i) ? ` <em>(${called(i)})</em>` : ""}</span><i class="pips" role="img" aria-label="${L("Dobivene partije", "Games won")}: ${S.match[i]}">${Array.from({ length: Math.max(3, ...S.match) }, (_, k) => `<em${k < S.match[i] ? ' class="w"' : ""}></em>`).join("")}</i>${bar(S.scores[i])}</div>`).join("");
  $("tr").innerHTML = S.trump >= 0 ? `${Cards.icon(S.trump)}<span>${calls(S.caller)} ${acc(S.trump)}</span>` : "";
  $("last").disabled = !ours().length; $("decls").disabled = !sides().some(declOf);
  sndBtn();
  const w = showWin && S.trick.length ? B.best(S.trick, S.trump).p : -1, busy = live;
  $("plane").innerHTML = (S.trump >= 0 ? `<div class="sign">${Cards.icon(S.trump)}</div>` : "")
    + (open ? `<div class="opp">${board(1)}</div>` : "")
    + ps().map(p => `<div class="pl p${at(p)}${busy && p === S.turn ? " on" : ""}"><b class="av">${esc([...raw(p)][0] || "?")}</b><div><span class="nt">${N(p)}</span>${p && !open ? `<span class="fan">${"<i></i>".repeat(S.hands[p].length + S.talon[p].length)}</span>` : ""}</div>${p === S.dealer ? DECK() : ""}${p ? clock(p) : ""}</div>`).join("")
    + S.trick.map(x => `<div class="card t${at(x.p)}${x.c === fresh ? " new" : ""}${x.p === w ? " win" : ""}">${Cards.face(x.c)}</div>`).join("");
  $("says").innerHTML = ps().map(p => says[p] ? `<div class="say s${at(p)}">${sayTxt(p, says[p])}</div>` : "").join("");
  fresh = -1;
  const my = S.phase === "play" && S.turn === 0 && !sent && !hold, melds = my ? myMelds() : [], mine = my && !melds.length, ok = mine ? B.legal(S.hands[0], S.trick, S.trump) : [];
  const tossing = S.phase === "toss" && !S.turn && !sent, help = O.help && !Net.role && advise(), h = open ? places(0).map(i => ({ c: S.up[0][i], i })) : sorted(S.hands[0]).map(c => ({ c })).concat(S.talon[0].map(() => ({ c: -1 })));
  const top = open ? 4 : h.length > 4 ? Math.ceil(h.length / 2) : 9, wide = open || !solo() ? 8 : Math.max(10, h.length); $("app").style.setProperty("--pc", wide / 2); $("app").style.setProperty("--lc", wide);
  $("hand").innerHTML = h.map((x, i) => {
    const picked = (x.c >= 0 && (x.c === askBela || x.c === askMeld || (melds.length && melds.some(d => d.cards.includes(x.c))))) || picks.includes(x.c);
    const cl = (i >= top ? "r2 " : "") + (mine ? ok.includes(x.c) ? "go" : "no" : tossing ? "go" : "") + (picked ? " pick" : "") + (help && help.cards.includes(x.c) && !picked ? " tip" : "") + (open && S.down[0][x.i] >= 0 ? " un" : "");
    if(open && x.c < 0) return (i === top ? '<i class="br"></i>' : "") + `<span class="gap${i >= top ? " r2" : ""}">${S.down[0][x.i] >= 0 ? Cards.back : ""}</span>`;
    return (i === top ? '<i class="br"></i>' : "") + (x.c < 0 ? `<button class="${cl}" disabled aria-label="${L("Neotkrivena karta", "Hidden card")}">${Cards.back}</button>` : `<button class="${cl}" data-c="${x.c}" aria-label="${B.cardName(x.c)}">${Cards.face(x.c)}</button>`);
  }).join("");
  let m = "", b = "";
  if(hold){ if(hold.ok[0]) m = L("Čeka se: ", "Waiting for: ") + ps().filter(p => p && !hold.ok[p]).map(N).join(", "); }
  else if(sent) m = "…";
  else if(S.phase === "bid"){
    if(S.turn) m = N(S.turn) + L(" razmišlja…", " is thinking…");
    else {
      m = E().canPass(S) ? L("Zoveš li adut?", "Choose trump?") : S.mode === "3" ? L("Ti zoveš. Odaberi adut.", "Your call. Choose trump.") : L("Na musu si: moraš zvati.", "You must choose trump.");
      b = [0, 1, 2, 3].map(s => `<button data-bid="${s}">${suitTxt(s)}</button>`).join("") + (E().canPass(S) ? '<button class="main" data-bid="-1">' + L("Dalje", "Pass") + "</button>" : "");
    }
  } else if(S.phase === "toss"){
    if(S.turn) m = N(S.turn) + L(" odbacuje dvije karte…", " is discarding two cards…");
    else if(!sent){ m = L("Odaberi dvije karte koje odbacuješ. Njihovi su bodovi tvoji.", "Pick two cards to discard. Their points are yours."); b = `<button class="main" data-toss="1"${picks.length === 2 ? "" : " disabled"}>${L("Odbaci", "Discard")} (${picks.length}/2)</button>`; }
  } else if(S.phase === "declare"){
    const d = S.turn || open ? [] : B.findDecl(S.hands[0]);
    if(d.length){ m = L("Imaš ", "You have a meld: ") + meldTxt(d) + L(".", ""); b = `<button class="main" data-decl="1">${L("Zovi", "Declare")}</button><button data-decl="0">${L("Prešuti", "Keep quiet")}</button>`; }
    else m = L("Zvanja…", "Melds…");
  } else if(melds.length){
    const v = melds.reduce((s, d) => s + d.v, 0); m = (askMeld < 0 ? L("Imaš ", "You have a meld: ") : L("Baciš li tu kartu, gubiš ", "That card is in a meld: ")) + meldTxt(melds) + L(".", "");
    b = `<button class="main" data-meld="1">${L("Zovi", "Declare")} (${v})</button><button data-meld="0">${askMeld < 0 ? L("Kasnije", "Later") : L("Baci bez zvanja", "Play without it")}</button>`;
  } else if(askBela >= 0){ m = L("Imaš belu. Zoveš li je?", "You have bela. Declare it?"); b = `<button class="main" data-bela="1">${L("Zovi belu", "Declare bela")} (20)</button><button data-bela="0">${L("Prešuti", "Keep quiet")}</button>`; }
  else if(S.phase === "play") m = warn || (S.turn ? N(S.turn) + L(" igra…", " is playing…") : S.trick.length ? L("Ti si na redu.", "Your turn.") : L("Ti počinješ štih.", "You lead."));
  else if(S.phase === "trick") m = w ? w > 0 ? N(w) + L(" nosi štih.", " wins the trick.") : "…" : L("Nosiš štih.", "You win the trick.");
  const say = help && !hold ? L("Savjet: ", "Hint: ") + help.text : ""; if(say && b) m += `<span class="tp">${say}</span>`;
  $("tip").textContent = b ? "" : say; $("tip").hidden = !$("tip").textContent;
  if(m && !S.turn && !sent && !hold && LIMIT[S.phase]) m = clock(0) + m;
  $("msg").innerHTML = m; $("msg").className = warn ? "bad" : ""; $("btn").innerHTML = b; $("act").className = b ? S.phase === "bid" ? "ask bid" : "ask" : warn ? "bad" : ""; $("act").hidden = !m;
}
/* Otvorena bela: osam mjesta na stolu, poredanih kao karte u ruci. Pod otkrivenom kartom može biti još jedna skrivena.
   Mjesto karte koja je upravo bačena čeka kraj štiha, a prazna mjesta idu na kraj. */
const places = p => { const x = S.trick.find(t => t.p === p), key = i => S.up[p][i] >= 0 ? S.up[p][i] : S.down[p][i] >= 0 && x ? x.c : 99; return S.up[p].map((_, i) => i).sort((a, b) => key(a) - key(b)); };
const board = p => places(p).map(i => { const c = S.up[p][i], un = S.down[p][i] >= 0; return `<span class="${c < 0 ? "gap" : un ? "un" : ""}">${c >= 0 ? Cards.face(c) : un ? Cards.back : ""}</span>`; }).join("");
/* Zvanja o kojima me sada treba pitati: nova, ili ona koja bih upravo pokvario kartom askMeld. */
const myMelds = () => isOpen() ? BelaSolo.melds(S, 0, askMeld) : [];
/* Naziv zvanja na ekranu: „20 zvanja”, „200 zvanja (četiri dečka)”. Terca, Kvarta i ostalo su samo oznake u kodu i u porukama među mobitelima, da ih razumije i starija verzija. */
const meldName = (name, v) => L(name === "Belot" ? name : `${v} zvanja${/^Četiri/.test(name) ? ` (${name.toLowerCase()})` : ""}`, w(name));
const meldTxt = a => a.map(d => lang() ? `${w(d.name).toLowerCase()} (${d.v})` : meldName(d.name, d.v).toLowerCase()).join(L(" i ", ", "));
/* Savjet za potez koji je na meni. Računa se jednom po potezu, iz istih podataka koje vidim i ja, i to tek kad se stol nacrta. */
const tipId = () => !S || S.turn || sent || hold || !playing || !["bid", "toss", "declare", "play"].includes(S.phase) ? "" : [O.lang, S.mode, S.phase, S.history.length, S.scores, S.bids.length, S.done.length, S.trick.length, S.hands[0], isOpen() && myMelds().length].join();
function advise(){
  const id = tipId(); if(!id || tipFor === id) return id ? tip : null;
  clearTimeout(tipT); tipT = setTimeout(() => { if(tipId() === id && tipFor !== id){ tipFor = id; think(); render(); } }, 80); return null;
}
function think(){
  const f = S.phase; tip = null; const V = E().view(S, 0), only = c => ({ cards: [c], text: Uci.why(V, c, side) });
  if(f === "bid"){
    const c = solo() ? BelaSolo.chooseBid(V, 3) : B.chooseBid(S.hands[0], 0, S.first, !B.canPass(S), 3);
    tip = { cards: [], text: c < 0 ? L("reci „Dalje”. Nijedna boja nije dovoljno jaka.", "pass. No suit is strong enough.") : L(`zovi ${acc(c)}. Imaš`, `choose ${acc(c)}. You have`) + ` ${Uci.how(S.hands[0], c)}.` };
  } else if(f === "toss"){ const x = BelaSolo.chooseToss(V, 3); tip = { cards: x, text: L("odbaci ", "discard the ") + x.map(c => B.cardName(c)).join(L(" i ", " and the ")) + L(". Ostale ti više trebaju.", ". You need the others more.") }; }
  else if(f === "declare"){ if(S.mode !== "o" && B.findDecl(S.hands[0]).length) tip = { cards: [], text: L("zovi. Zvanje nosi bodove, a prešuti se samo da protivnik ne zna što imaš.", "declare it. A meld is worth points; you keep quiet only to hide your cards.") }; }
  else if(myMelds().length) tip = { cards: [], text: L("zovi. Kad baciš jednu od tih karata, zvanje propada.", "declare it. Once you play one of those cards, the meld is gone.") };
  else { tip = only(E().chooseCard(V, 3)); tip.text = tip.text[0].toLowerCase() + tip.text.slice(1); }
}
/* Kratka obavijest koja ne zaustavlja igru. */
let note = "", noteT = 0;
function toast(t){ $("toast").textContent = t; $("toast").hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { $("toast").hidden = true; }, 6000); }
const noDecl = () => toast(isOpen() ? L("Zasad nema zvanja", "No melds so far") : L("Nema zvanja", "No melds"));
function show(snd){                               // prikaži ovdje i javi svima za stolom
  const f = fresh; if(snd) sound(snd); keep(); setDue(); render();
  if(Net.role === "host") Net.push(S, { says, win: showWin, fresh: f, hold, snd, note, left: hold ? 0 : left(), info });
  if(note){ note = ""; noDecl(); } if(info){ tell(info); info = null; }
}
/* Oznaka poteza na koji se čeka: rok se ne produžuje kad se stanje samo ponovno pošalje, a zakašnjeli potez ne vrijedi za neki kasniji. */
const turnId = () => [S.history.length, S.phase, S.bids.length, S.won.reduce((a, b) => a + b, 0), S.trick.length].join();
const left = () => due ? Math.max(1, due - Date.now()) : 0;
function setDue(){
  if(guest()) return;
  const id = !playing || !Net.timed() ? "" : hold ? "ok" + hold.id : LIMIT[S.phase] && human(S.turn) ? turnId() : ""; if(id === dueFor) return;
  dueFor = id; due = id ? Date.now() + 1000 * LIMIT[hold ? S.phase === "over" ? "over" : "ok" : S.phase] : 0;
}
const secs = () => Math.max(0, Math.ceil((due - Date.now()) / 1000)), clock = p => due && !hold && p === S.turn ? `<b class="cd${secs() < 6 ? " low" : ""}" aria-hidden="true">${secs()}</b>` : "";
setInterval(() => {
  const t = Date.now(), gap = t - beat; beat = t; if(!due || !playing) return;
  if(!guest() && (gap > 3000 || Net.frozen())) due += gap;                                 // mobitel je spavao ili nema vezu: ni drugima vrijeme ne teče
  if(!hold){
    document.querySelectorAll(".cd").forEach(e => { e.textContent = secs(); e.classList.toggle("low", secs() < 6); });
    if(!S.turn && !sent && secs() < 6 && rang !== turnId()){ rang = turnId(); sound("call"); }
  }
  if(!guest() && !Net.frozen() && t > due + (hold || S.turn ? 1500 : 0)) expire();          // drugima ostavi vremena da potez stigne
}, 250);
/* Rok je istekao. Adut: dalje, pa zove idući, a tko mora zvati, tome boju bira računalo. Ostalo odigra računalo. */
function expire(){
  if(hold){ ps().forEach(p => { hold.ok[p] = true; }); return agree(0); }
  const p = S.turn, V = E().view(S, p), lvl = Net.lvl || O.level; if(!human(p) || !LIMIT[S.phase]) return;
  if(isOpen() && S.phase === "play" && BelaSolo.asks(S, p).length) return doMeld(true);       // rok je i dalje prošao, pa odmah zatim ide i karta
  info = { k: S.phase === "bid" && E().canPass(S) ? "pass" : "late", p };
  if(S.phase === "bid") doBid(E().canPass(S) ? -1 : solo() ? BelaSolo.chooseBid(V, lvl) : B.chooseBid(S.hands[p], p, S.first, true, lvl));
  else if(S.phase === "toss") doToss(BelaSolo.chooseToss(V, lvl)); else if(S.phase === "declare") tellDecl(true); else doPlay(E().chooseCard(V, lvl));
}
/* Obavijest o igračima za stolom: tko je izašao, tko se vratio, kome je isteklo vrijeme. */
function tell(x){
  const n = String(x.n || "");
  if(x.k === "off") toast(L(`${n} nije za stolom. Dok se ne vrati, igra računalo.`, `${n} is away. The computer plays until they come back.`));
  else if(x.k === "on") toast(L(`${n} je za stolom.`, `${n} is at the table.`));
  else if(x.k === "pass" && !x.p) toast(L("Vrijeme je isteklo, pa zove idući.", "Your time ran out, so the next player chooses."));
  else if(x.k === "late" && !x.p) toast(L("Vrijeme je isteklo, pa je umjesto tebe igralo računalo.", "Your time ran out, so the computer played for you."));
}
function step(snd){
  clearTimeout(timer); if(!playing) return;
  if(shown && (!hold || hold.id !== shown)){ shown = 0; onClose = null; if($("dlg").open) $("dlg").close(); }      // svi su potvrdili ili je rok istekao
  if(guest()){ render(); return hold && !hold.ok[0] ? showHold() : undefined; }
  show(snd); if(hold) return showHold();
  const p = S.turn;
  if(S.phase === "score" || S.phase === "over") return pause("score", 500);
  if(S.phase === "trick") return later(() => { showWin = true; show(); later(() => { showWin = false; says = {}; E().endTrick(S); step("take"); }, wait() * 1.5); }, 350);
  if(S.phase === "declare"){
    const has = B.findDecl(S.hands[p]).length; if(has && human(p)) return;
    return later(() => tellDecl(true), has ? wait() : 120);
  }
  if(isOpen() && S.phase === "play" && (!human(p) || (p && !Net.seat[p].calls)) && BelaSolo.asks(S, p).length) return later(() => doMeld(true), wait());      // računalo zove odmah, a stara verzija na drugom mobitelu ne zna pitati
  if(!human(p)) later(() => {
    const V = E().view(S, p);
    const lvl = Net.lvl || O.level;
    if(S.phase === "bid") doBid(solo() ? BelaSolo.chooseBid(V, lvl) : B.chooseBid(S.hands[p], p, S.first, !B.canPass(S), lvl));
    else if(S.phase === "toss") doToss(BelaSolo.chooseToss(V, lvl));
    else doPlay(E().chooseCard(V, lvl));
  }, wait());
}
function doBid(t){
  if(guest()) return ask({ k: "bid", t });
  const p = S.turn; E().bid(S, t); picks = []; says = { [p]: t < 0 ? { k: "pass" } : { k: "call", t } };
  if(t < 0) return step();
  clearTimeout(timer); show("call"); later(() => { says = {}; if(isOpen() && !ps().some(p => BelaSolo.asks(S, p).length)) note = "none"; step(); }, wait() * 1.5);
}
function doToss(cs){
  if(guest()) return ask({ k: "toss", cs });
  BelaSolo.toss(S, cs); picks = []; step("card");
}
/* Otvorena: igrač na redu zove ili odgađa zvanje. c: karta zbog koje ga pitamo opet. */
function doMeld(yes, c = -1){
  if(guest()) return ask({ k: "call", y: yes, c });
  const p = S.turn, ds = BelaSolo.meld(S, yes, c); askMeld = -1; if(!ds.length) return step();
  says[p] = { k: "decl", d: ds.map(d => [d.name, d.v, d.k < 1000 ? B.suit(d.cards[0]) : -1]) }; clearTimeout(timer);
  if(human(p)) return step("call"); show("call"); later(step, wait() * 1.5);
}
const lang = () => O.lang === "en", youAre = p => !p && me(), pts = n => lang() ? `${n} point${n === 1 ? "" : "s"}` : n + (n % 10 === 1 && n % 100 !== 11 ? " bod" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? " boda" : " bodova");
const declOf_ = q => S.decl[q].map(d => `<section><h2>${N(q)}</h2><p>${meldName(d.name, d.v)}${lang() ? ", " + pts(d.v) : ""}</p><div class="row">${d.cards.map(c => Cards.face(c)).join("")}</div></section>`).join("");
function declWhy(){                               // zašto zvanje druge strane iste vrijednosti ne vrijedi
  const o = S.declO, w = S.declW; if(!o) return "";
  const has = N(o.p) + (youAre(o.p) ? " have" : " has");
  return `<p>${o.same ? L(`Jednako zvanje ${youAre(o.p) ? "imaš i ti" : "ima i " + N(o.p)}, ali ${youAre(w) ? "ti si" : N(w) + " je"} prije na redu.`, `${has} an equal meld, but ${youAre(w) ? "you are" : N(w) + " is"} earlier in turn.`) : L(`Isto toliko vrijedi i zvanje koje ${youAre(o.p) ? "imaš ti" : "ima " + N(o.p)}, ali ovo je jače.`, `${has} a meld worth the same, but this one is higher.`)}</p>`;
}
const declHtml = () => { if(isOpen()) return `<h1>${L("Zvanja u ovom dijeljenju", "Melds in this deal")}</h1><div class="dcs n${Math.min(3, S.decl.flat().length)}">${ps().map(declOf_).join("")}</div>`; const tm = side(S.declW), who = ps().filter(p => side(p) === tm); return `<h1>${solo() ? tm ? N(tm) + L(" ima najjače zvanje", " has the best meld") : L("Vrijedi tvoje zvanje", "Your meld counts") : tm ? L("Vrijedi njihovo zvanje", "Their meld counts") : L("Vrijedi naše zvanje", "Our meld counts")}: ${declOf(tm)}</h1>` + declWhy() + `<div class="dcs n${Math.min(3, who.reduce((s, q) => s + S.decl[q].length, 0))}">` + who.map(declOf_).join("") + "</div>"; };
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
  dialog(hold.k === "decl" ? declHtml() + go(L("Igraj", "Play"), ms) : result(ms), over && !Net.role ? home : () => agree(0), ms, over); shown = hold.id;      // tipka „natrag”: u igri s prijateljima ne smije zatvoriti stol
}
function agree(p){
  if(!hold) return step();
  if(guest()){ Net.act({ k: "ok", id: hold.id }); hold.ok[0] = true; return render(); }
  hold.ok[p] = true; if(!hold.ok.every(Boolean)) return show();
  const k = hold.k; hold = null; says = {};
  if(k === "score"){ if(S.phase === "over") S = E().nextGame(S, S.target); else E().nextDeal(S); }
  step();
}
function ask(a){ Net.act({ ...a, n: turnId() }); sent = true; warn = ""; askBela = askMeld = -1; render(); }        // gost ne vuče potez sam, nego ga šalje domaćinu
function doPlay(c, call = true){
  if(guest()) return ask({ k: "play", c, call });
  const p = S.turn; warn = ""; askBela = askMeld = -1; if(!S.trick.length) says = {};
  if(E().play(S, c, call)){ says[p] = { k: "bela" }; sound("call"); } else delete says[p];
  fresh = c; step("card");
}

/* ---------- prozori ---------- */
let onClose = null, autoT = 0, quiet = 0;      // quiet: kratko nakon što prozor sam nestane, zakašnjeli dodir ne smije baciti kartu
/* ms: prozor se sam zatvori nakon toliko milisekundi; dodir bilo gdje na njemu ga zatvara odmah. bare: bez znaka ×, bira se samo gumbom. */
function dialog(html, close, ms = 0, bare){
  onClose = close || null; shown = 0; clearTimeout(autoT); const d = $("dlg"); d.innerHTML = (ms || bare ? "" : CL()) + html; d.classList.toggle("auto", !!ms); if(!d.open) d.showModal(); d.scrollTop = 0;
  if(ms) autoT = setTimeout(() => { quiet = Date.now() + 500; d.close(); }, ms);
}
/* Kraj partije ili meča: igraj dalje ili natrag na početni zaslon. Završena partija je spremljena, pa se meč može nastaviti i poslije. */
const ends = done => `<div class="two stick"><button class="big alt" data-do="home">${L("Odustani", "Quit")}</button><button class="big" data-do="next">${done ? L("Novi meč", "New match") : L("Sljedeća partija", "Next game")}</button></div>`;
const go = (t, ms) => `<button class="big stick${ms ? ` tick" style="--t:${ms}ms` : ""}" data-close>${t}</button>`;
$("dlg").addEventListener("close", () => { if($("dlg").open) return; clearTimeout(autoT); const f = onClose; onClose = null; if(f) f(); });
/* Bodovi obiju strana: koliko se upisuje, od čega, i koliko je to ukupno. */
function tally(r, lost){
  const rows = [[L("Štihovi", "Tricks"), r.tricks], [L("Zvanja", "Melds"), r.decl], ["Bela", r.bela], [L("Štiglja", "Sweep"), [0, 1].map(i => r.sweep === i ? 90 : 0)]].filter(x => x[1][0] || x[1][1]);
  if(lost !== undefined) rows.push([lost ? L("Prelazi nama", "Goes to us") : L("Prelazi njima", "Goes to them"), [0, 1].map(i => (i === lost ? "–" : "+") + r.raw[lost])]);
  return `<div class="res">${[0, 1].map(i => `<section class="rc${i ? "" : " us"}"><h2>${us(i)}<b>+${r.final[i]}</b></h2><dl>${rows.map(([t, a]) => `<div><dt>${t}</dt><dd>${a[i]}</dd></div>`).join("")}</dl>${bar(S.scores[i])}<p class="sum"><span>${L("Ukupno", "Total")}</span><span>${S.scores[i]}</span></p></section>`).join("")}</div>`;
}
/* Svatko za sebe: tablica po igraču. */
function soloResult(ms){
  const over = S.phase === "over", done = over && BelaSolo.matchOver(S.match), r = S.result, w = S.winner, c = S.caller, lead = r && Math.max(...r.final); sound(over ? w ? "lose" : "win" : r.final[0] === lead ? "win" : "lose");
  const wins = L(w ? N(w) + " dobiva" : "Dobivaš", w ? N(w) + " wins" : "You win"), win = wins + (done ? L(" meč ", " the match ") + score(S.match) : L(" partiju", " the game")); let h;
  if(r){
    const cols = [[L("Štihovi", "Tricks"), r.tricks.map((x, i) => x + r.tossed[i])], [L("Zvanja", "Melds"), r.decl.map((x, i) => x + r.bela[i])], [L("Štiglja", "Sweep"), r.raw.map((_, i) => r.sweep === i ? 90 : 0)]].filter(x => x[1].some(Boolean));
    h = `<h1>${over ? win : r.sweep >= 0 ? r.sweep ? L("Štiglja, sve nosi ", "Clean sweep for ") + N(r.sweep) : L("Štiglja, sve je tvoje", "Clean sweep, all yours") : c ? N(c) + (r.fell ? L(" pada", " fails") : L(" prolazi", " makes it")) : r.fell ? L("Padaš", "You fail") : L("Prolaziš", "You make it")}</h1><p>${calls(c)} ${acc(S.trump)} ${Cards.icon(S.trump)}.${r.fell ? S.mode === "3" ? L(" Zvač mora imati više od druge dvojice zajedno. Inače piše 0, a ostali pišu svoje.", " Whoever chooses trump needs more than the other two together. Otherwise they score 0 and the others keep their own points.") : L(" Tko zove, mora imati više od polovice bodova; inače sve ide drugome.", " Whoever chooses trump needs more than half of the points; otherwise everything goes to the other player.") : ""}</p>
<table class="mv so"><thead><tr><th class="lt">${L("Igrač", "Player")}</th>${cols.map(x => `<th>${x[0]}</th>`).join("")}<th>${L("Piše", "Scores")}</th><th>${L("Ukupno", "Total")}</th></tr></thead><tbody>${ps().map(p => `<tr${p ? "" : ' class="us"'}><td class="lt">${N(p)}</td>${cols.map(x => `<td>${x[1][p]}</td>`).join("")}<td><b>+${r.final[p]}</b></td><td><b>${S.scores[p]}</b></td></tr>`).join("")}</tbody></table>${r.tossed[c] ? `<p>${L(`U štihove je ubrojeno i ${r.tossed[c]} iz karata koje je odbacio zvač.`, `Tricks include ${r.tossed[c]} from the discarded cards.`)}</p>` : ""}`;
  } else h = `<h1>Belot! ${win}</h1><p>${L("Svih osam karata iste boje odmah donosi pobjedu.", "All eight cards of one suit win at once.")}</p>`;
  if(over && !done) h += `<h2>${L("Meč", "Match")}: ${ps().map(p => `${N(p)} ${S.match[p]}`).join(", ")}</h2><p>${L("Meč dobiva tko ima tri dobivene partije i barem dvije više od ostalih.", "The match goes to whoever wins three games and at least two more than the others.")}</p>`;
  return h + (over ? ends(done) : go(L("Dalje", "Continue"), ms));
}
function result(ms){
  if(solo()) return soloResult(ms);
  const over = S.phase === "over", [a, b] = S.match, done = over && B.matchOver(S.match), won = (S.winner ? L("Oni su dobili ", "They won ") : L("Dobili smo ", "We won ")) + (done ? L("meč", "the match") + ` ${a} : ${b}` : L("partiju", "the game")) + (S.winner ? "" : "!"), r = S.result;
  const ours = r && B.team(S.caller) === 0, good = over ? !S.winner : r.final[0] > r.final[1]; sound(good ? "win" : "lose");
  let h;
  const lost = r ? [0, 1].find(i => r.raw[i] > r.final[i]) : undefined;      // strana čiji bodovi prelaze drugoj (pad ili štiglja)
  if(r) h = `<h1>${over ? won : r.fell ? ours ? L("Pali smo", "We failed") : L("Oni su pali", "They failed") : r.sweep === 0 ? L("Štiglja! Sve je naše", "Clean sweep! All ours") : r.sweep === 1 ? L("Štiglja, sve je njihovo", "Clean sweep, all theirs") : ours ? L("Prošli smo", "We made it") : L("Oni su prošli", "They made it")}</h1>
<p>${calls(S.caller)} ${acc(S.trump)} ${Cards.icon(S.trump)}.${r.fell ? L(" Tko zove, mora imati više od polovice bodova; inače sve ide drugoj strani.", " The side that chooses trump needs more than half of the points; otherwise everything goes to the other side.") : lost !== undefined && r.decl[lost] ? L(` Štiglja nosi i zvanja druge strane, pa ${lost ? `njihovih ${r.decl[1]} prelazi nama` : `naših ${r.decl[0]} prelazi njima`}.`, ` A clean sweep also takes the other side’s melds, so ${lost ? `their ${r.decl[1]} goes to us` : `our ${r.decl[0]} goes to them`}.`) : ""}</p>
${tally(r, lost)}`;
  else h = `<h1>Belot! ${won}</h1><p>${L("Svih osam karata iste boje odmah donosi pobjedu.", "All eight cards of one suit win at once.")}</p>`;
  if(over && !done) h += `<h2>${L("Meč: mi", "Match: us")} ${a}, ${L("vi", "them")} ${b}</h2><p>${a === b && a > 1 ? L("Neriješeno je, pa meč dobiva tko povede za dvije partije.", "It is a tie, so the match goes to whoever leads by two games.") : a + b > 4 ? L(`${a > b ? "Nama" : "Njima"} za meč treba još jedna dobivena partija.`, `${a > b ? "We" : "They"} need one more game to win the match.`) : L("Meč je do tri dobivene partije.", "The match is played to three games won.")}</p>`;
  return h + (over ? ends(done) : go(L("Dalje", "Continue"), ms));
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
  if(p === 100){ $("pct").textContent = L("Pokrećem novu verziju…", "Starting the new version…"); return BelaBT.use(); }
  if(p >= 0) return $("pct").textContent = `${L("Skidam", "Downloading")}: ${p} %`;
  dialog(`<h1>${L("Ažuriranje nije uspjelo", "The update failed")}</h1><p>${L("Provjeri internet pa pokušaj ponovno. Dotad ti sve radi kao prije, u verziji", "Check your internet and try again. Until then everything works as before, in version")} ${VERSION}.</p>${item("get", L("Pokušaj ponovno", "Try again")).replace(" alt", "")}<button class="big alt" data-close>${L("Kasnije", "Later")}</button>`); getting = false;
};
let fresher = false;
function home(){
  Net.stop(); playing = false; due = 0; dueFor = ""; hold = null; sent = false; clearTimeout(timer); showWin = false; $("set").hidden = true; $("home").hidden = false;
  S = usable(load(keyOf(O.mode))); $("tip").hidden = true;
  $("fan").innerHTML = [7, 23, 15, 31].map((c, i) => Cards.face(c).replace("<img", `<img style="--a:${i * 12 - 18}deg;--y:${[.16, 0, 0, .16][i]}"`)).join("");
  $("ver").textContent = `${L("Verzija", "Version")} ${VERSION}`; $("lang").textContent = L("English", "Hrvatski"); $("lang").lang = L("en", "hr");
  const back = Net.back();
  $("nav").innerHTML = (back ? item("back", L("Vrati se za stol", "Back to the table"), back.slice(0, 3) + " " + back.slice(3)) : "") + (S ? item("resume", S.counted ? L("Nastavi meč", "Continue match") : L("Nastavi igru", "Continue"), (solo() ? KINDS[S.mode][0] + " " : "") + score(S.counted ? S.match : S.scores)) : "") + item("new", L("Nova igra", "New game")) + item("net", L("Igra s prijateljima", "Play with friends")) + `<div class="two">${item("learn", L("Nauči igrati", "Learn to play"))}${item("rules", L("Pravila", "Rules"))}</div><div class="two">${item("set", L("Postavke", "Settings"))}${item("faq", L("Česta pitanja", "FAQ"))}</div>` + (onWeb && !added && !app ? item("inst", L("Instaliraj", "Install")) : "")
    + (newer ? item("upd", `${L("Nova verzija", "New version")} ${esc(newer)}`) : "");
  if(fresher) location.reload();                 // u međuvremenu je stigla nova verzija igre
  setTimeout(offer);                             // tek kad se vidi otvara li se na početnom zaslonu neki drugi prozor
}
function start(){ playing = true; due = 0; dueFor = ""; picks = []; tipFor = ""; note = ""; $("toast").hidden = true; askBela = askMeld = -1; says = {}; warn = ""; showWin = false; hold = null; sent = false; $("home").hidden = $("set").hidden = true; step(); }
/* Postavke: naziv i ponuđene vrijednosti. */
const OPTS = {
  lang: ["Jezik / Language", [["hr", "Hrvatski"], ["en", "English"]]],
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
  $("set").innerHTML = `<button class="cl" data-do="setback" aria-label="${L("Zatvori", "Close")}">${svg("x")}</button><h1>${L("Postavke", "Settings")}</h1><div class="grid">`
    + [[0, L("Tvoje ime", "Your name")], [2, "Partner"], [1, w("Desni protivnik")], [3, w("Lijevi protivnik")]].map(([p, l]) => `<label for="ime${p}">${l}<input id="ime${p}" data-n="${p}" maxlength="10" autocomplete="off" value="${esc(p || !me() ? O.names[p] : L("Ti", "You"))}"></label>`).join("")
    + Object.entries(OPTS).map(([k, [t, v]]) => `<div class="opt" role="group" aria-label="${w(t)}"><span>${w(t)}</span><div class="seg">${v.map(([x, n], i) => `<button data-set="${k}" data-v="${i}" aria-pressed="${x === O[k]}">${w(n)}</button>`).join("")}</div></div>`).join("") + `</div>`;
}
function look(){
  const st = document.documentElement.style, [z, zh] = { 1: [.7, .78], 2: [.82, .88], 3: [.82, 1] }[O.size] || [.82, .88]; st.setProperty("--z", z); st.setProperty("--zh", zh);
  Cards.use(O.deck); B.setLang(O.lang); document.documentElement.lang = O.lang; dock();
}
const DEF = ["Ti", "Joža", "Barica", "Štef"];
document.addEventListener("input", e => { const p = e.target.dataset.n; if(p !== undefined){ const v = e.target.value.trim(); O.names[p] = !v || (p === "0" && v === "You") ? DEF[p] : v; save(); } });

/* Otvoren prozor zaustavlja igru protiv računala. Kad igraju i drugi, domaćinov stol ide dalje dok on gleda. */
const halt = () => { if(Net.role !== "host"){ clearTimeout(timer); showWin = false; } };
function menu(){ dialog(`<h1>${L("Stanka", "Paused")}</h1><div class="mn"><button class="big" data-close>${L("Nastavi igru", "Continue")}</button><button class="big alt" data-do="hist">${L("Kretanje partije", "Score history")}</button><button class="big alt" data-do="rules">${L("Pravila", "Rules")}</button><button class="big alt" data-do="setgame">${L("Postavke", "Settings")}</button><button class="big alt" data-do="home">${Net.role ? L("Napusti stol", "Leave the table") : L("Početni zaslon", "Start screen")}</button></div>`, step); }
const again = () => `<button class="big" ${playing ? 'data-do="menu"' : "data-close"}>${L("Natrag", "Back")}</button>`;
const shut = f => { onClose = null; if($("dlg").open) $("dlg").close(); f(); };
/* Kretanje partije: tablica svih dijeljenja, ispod nje i završene partije istog meča. */
const games = () => (S.past || []).concat({ t: S.target, f: S.scores, h: S.history, now: true });
function soloTable(g){
  const n = g.f.length, sum = Array(n).fill(0), hs = g.h.slice(), got = g.h.reduce((a, x) => a.map((v, i) => v + x.f[i]), sum); if(got.some((v, i) => v !== g.f[i])) hs.push({ f: g.f.map((v, i) => v - got[i]), belot: true });
  if(!hs.length) return `<p>${L("Još nije završeno nijedno dijeljenje.", "No deal has been finished yet.")}</p>`;
  return `<table class="mv so"><thead><tr><th></th><th class="lt">${L("Zove", "Trump")}</th>${ps().map(p => `<th>${N(p)}</th>`).join("")}</tr></thead><tbody>${hs.map((x, i) => `<tr><td>${i + 1}.</td><td class="lt">${x.belot ? "Belot" : `${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? ` <small>${L("pad", "failed")}</small>` : ""}`}</td>${x.f.map((v, p) => `<td><small>+${v}</small> ${sum[p] += v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function table(g){
  if(solo()) return soloTable(g);
  const hs = g.h.slice(), got = [0, 0], sum = [0, 0]; for(const x of hs) x.f.forEach((v, i) => { got[i] += v; });
  if(got[0] !== g.f[0] || got[1] !== g.f[1]) hs.push({ f: g.f.map((v, i) => v - got[i]), belot: true });      // belot odmah završava partiju, bez bodovanja
  if(!hs.length) return `<p>${L("Još nije završeno nijedno dijeljenje.", "No deal has been finished yet.")}</p>`;
  return `<table class="mv"><thead><tr><th rowspan="2"></th><th rowspan="2" class="lt">${L("Zove", "Trump")}</th><th colspan="2">${L("Dijeljenje", "Deal")}</th><th colspan="2">${L("Ukupno", "Total")}</th></tr><tr>${[0, 1, 0, 1].map(i => `<th>${us(i)}</th>`).join("")}</tr></thead><tbody>${hs.map((x, i) =>
    `<tr><td>${i + 1}.</td><td class="lt">${x.belot ? "Belot" : `${N(x.caller)} ${Cards.icon(x.trump)}${x.fell ? ` <small>${L("pad", "failed")}</small>` : ""}`}</td>${x.f.map(v => `<td>${v}</td>`).join("")}${x.f.map((v, k) => `<td>${sum[k] += v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function moves(foot){
  const G = games().reverse(), last = S.match.reduce((a, b) => a + b, 0) + (S.phase === "over" ? 0 : 1);      // redni broj partije koja se upravo igra
  dialog(CL() + `<h1>${L("Kretanje partije", "Score history")}</h1>` + G.map((g, i) => `<h2>${L(`${last - i}. partija`, `Game ${last - i}`)}, ${g.now ? `${L("do", "to")} ${g.t}` : `${solo() ? L("dobiva ", "won by ") + N(g.f.indexOf(Math.max(...g.f))) : g.f[0] > g.f[1] ? L("dobili smo", "we won") : L("oni su dobili", "they won")} ${score(g.f)}`}</h2>${table(g)}`).join("") + `<p class="mt">${L("Dobivene partije u meču", "Games won in this match")}: ${solo() ? ps().map(p => `${N(p)} ${S.match[p]}`).join(", ") : [0, 1].map(i => `${us(i).toLowerCase()} ${S.match[i]}`).join(", ")}.</p>` + foot, step);
}
const pages = {
  net: () => Net.lobby(), back: () => Net.comeback(), next: () => shut(() => agree(0)),
  menu, resume(){ if(S.counted) S = E().nextGame(S, S.target); start(); }, set: () => settings(home), setback: () => { $("set").hidden = true; setBack(); },
  setgame: () => shut(() => settings(() => step())), home: () => shut(home),
  hist: () => moves(again()),
  inst(){
    const droid = `<h2>Android</h2><p>${L("Skini aplikaciju, otvori skinutu datoteku i dodirni <b>Instaliraj</b>. Ako mobitel pita, dopusti instalaciju iz tog izvora.", "Download the app, open the downloaded file and tap <b>Install</b>. If your phone asks, allow installs from that source.")}</p><a class="big" href="Bela.apk">${L("Skini za Android", "Download for Android")}</a>`;
    const apple = L(`<h2>iPhone</h2><ol class="steps"><li>Otvori ovu stranicu u Safariju i dodirni <b>Dijeli</b> (kvadrat sa strelicom prema gore). Ako ga ne vidiš, prvo dodirni <b>tri točkice</b>.</li><li>Odaberi <b>Dodaj na početni zaslon</b>, pa <b>Dodaj</b>. Ako te stavke nema, prvo dodirni <b>Više</b>.</li></ol><p>Dobiješ ikonu, a igra radi preko cijelog zaslona i bez interneta.</p>
<details><summary>Drugi načini za iPhone</summary><p><b>Aplikacija preko računala.</b> Na računalu skini <a href="Bela.ipa">Bela.ipa</a> i stavi je na iPhone programom Sideloadly. Uz besplatan Apple ID treba je obnoviti svakih 7 dana.</p><p><b>Profil.</b> Skini <a href="Bela.mobileconfig">profil</a>, pa ga u Postavkama potvrdi pod <b>Profil preuzet</b>. Ako se samo spremi, otvori ga u aplikaciji Datoteke. Stavlja samo ikonu, a iPhone upozori da nije potpisan.</p></details>`,
`<h2>iPhone</h2><ol class="steps"><li>Open this page in Safari and tap <b>Share</b> (a square with an arrow pointing up). If you do not see it, tap the <b>three dots</b> first.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>. If it is not listed, tap <b>More</b> first.</li></ol><p>You get an icon, and the game runs full screen, even without internet.</p>
<details><summary>Other ways for iPhone</summary><p><b>An app, using a computer.</b> On a computer, download <a href="Bela.ipa">Bela.ipa</a> and put it on the iPhone with Sideloadly. With a free Apple ID it has to be renewed every 7 days.</p><p><b>A profile.</b> Download the <a href="Bela.mobileconfig">profile</a>, then confirm it in Settings under <b>Profile Downloaded</b>. If it is only saved, open it in the Files app. It adds just the icon, and the iPhone warns that it is not signed.</p></details>`);
    const pc = `<h2>${L("Laptop i računalo", "Laptop and computer")}</h2><p>${L("U Chromeu ili Edgeu klikni znak za instalaciju desno u adresnoj traci, pa <b>Instaliraj</b>. Na Macu u Safariju odaberi <b>Datoteka</b>, pa <b>Dodaj u Dock</b>. Bela dobije svoju ikonu i otvara se kao program, i bez interneta.", "In Chrome or Edge, click the install icon at the right end of the address bar, then <b>Install</b>. On a Mac in Safari, choose <b>File</b>, then <b>Add to Dock</b>. Bela gets its own icon and opens like a program, even without internet.")}</p>`;
    dialog(`<h1>${L("Instaliraj Belu", "Install Bela")}</h1>${ios ? apple + droid + pc : /Android/.test(navigator.userAgent) ? droid + apple + pc : pc + droid + apple}<button class="big alt" data-close>${L("Natrag", "Back")}</button>`);
  },
  upd(){
    const h = `<h1>${L("Nova verzija", "New version")} ${esc(newer)}</h1>`, later = `<button class="big alt" data-close>${L("Kasnije", "Later")}</button>`;
    if(window.BelaBT) return dialog(h + (auto() ? `<p>${L("Želiš li je sada? Gotovo je za nekoliko sekundi, a partija i postavke ostaju.", "Do you want it now? It takes a few seconds, and your game and settings stay.")}</p>${item("get", L("Ažuriraj", "Update")).replace(" alt", "")}`
      : `<p>${L("Skini je, otvori skinutu datoteku i dodirni <b>Ažuriraj</b>. Staru aplikaciju ne briši, da ti ostanu partija i postavke.", "Download it, open the downloaded file and tap <b>Update</b>. Do not delete the old app, so your game and settings stay.")}</p><a class="big" href="${Net.apk}">${L("Skini", "Download")}</a>`) + later);
    dialog(`${h}<p>${L(`Na računalu otvori <b>${Net.site.slice(8)}</b> i skini novu Bela.ipa. Stavi je na iPhone kao i prvi put, istim Apple ID-om.`, `On a computer, open <b>${Net.site.slice(8)}</b> and download the new Bela.ipa. Put it on the iPhone the same way as before, with the same Apple ID.`)}</p><p>${L("Staru aplikaciju ne briši, da ti ostanu partija i postavke.", "Do not delete the old app, so your game and settings stay.")}</p><button class="big" data-close>${L("U redu", "OK")}</button>`);
  },
  get(){ dialog(`<h1>${L("Ažuriram…", "Updating…")}</h1><p id="pct" role="status">${L("Skidam", "Downloading")}: 0 %</p><button class="big alt" data-close>${L("Odustani", "Cancel")}</button>`, () => { getting = false; }); getting = true; BelaBT.update(newer); },
  new(){ dialog(`<h1>${L("Što igramo?", "What shall we play?")}</h1><div class="kinds">${["", "3", "2", "o"].map(k => { const s = usable(load(keyOf(k))); return `<button class="big alt" data-do="kind" data-v="${k}"><b>${KINDS[k][0]}</b><small>${s ? L("U tijeku: ", "In progress: ") + score(s.counted ? s.match : s.scores) : KINDS[k][1]}</small></button>`; }).join("")}</div><button class="big alt" data-close>${L("Natrag", "Back")}</button>`); },
  kind(k){
    kind = k; const s = usable(load(keyOf(k)));
    dialog(`<h1>${KINDS[k][0]}</h1>${s ? `<button class="big main" data-do="go">${s.counted ? L("Nastavi meč", "Continue match") : L("Nastavi partiju", "Continue game")} ${score(s.counted ? s.match : s.scores)}</button>` : ""}<h2>${L("Nova igra do", "New game to")}</h2>${s ? `<p>${L("Time se briše ", "This deletes ")}${s.counted ? "" : `${L("partija", "the game")} ${score(s.scores)} ${L("i", "and")} `}${L("meč", "the match")} ${score(s.match)}.</p>` : ""}${goals('data-do="yes"')}<button class="big alt" data-do="new">${L("Natrag", "Back")}</button>`);
  },
  go(){ O.mode = kind; save(); shut(() => { S = usable(load(keyOf(kind))); pages.resume(); }); },
  yes(n){ O.mode = kind; goal(n); shut(() => { S = kind ? BelaSolo.newGame(kind, O.target) : B.newGame(O.target); start(); }); },
  learn: () => Uci.open(),
  lang(){ O.lang = L("en", "hr"); save(); look(); home(); },
  faq(){ dialog(Tekst.faq(Net.site.slice(8, -1)) + again(), step); },
  rules(){ dialog(Tekst.rules(playing && !solo() ? ps().map(N) : O.names.map(esc)) + again(), step); }
};
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if(!b) return e.target.closest("dialog.auto") ? $("dlg").close() : undefined; const d = b.dataset;
  if(d.net) return Net.click(d.net, d.v);
  if("close" in d) return $("dlg").close();
  if(d.les) return Uci.click(d.les, d.v);
  if(d.do) return pages[d.do](d.v);
  if(b.id === "score"){ halt(); return moves(`<button class="big" data-close>${L("Natrag", "Back")}</button>`); }
  if(d.set){ O[d.set] = OPTS[d.set][1][d.v][0]; save(); look(); const y = $("set").scrollTop; settings(); $("set").scrollTop = y; if(d.set === "vol") sound("call"); $("set").querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`).focus(); return; }
  if(b.id === "snd"){ if(O.vol){ O.volWas = O.vol; O.vol = 0; } else O.vol = O.volWas || 70; save(); sndBtn(); return sound("call"); }
  if(b.id === "menu"){ halt(); return menu(); }
  if(b.id === "last"){
    halt(); const all = ours();
    return dialog(`<h1>${L(solo() ? "Tvoji štihovi" : "Naši štihovi", solo() ? "Your tricks" : "Our tricks")}: ${all.length}</h1>${S.caller === 0 && S.tossed && S.tossed.length ? `<h2>${L("Odbačeno", "Discarded")}</h2><div class="row">${S.tossed.map(c => Cards.face(c)).join("")}</div>` : ""}<div class="tricks">${all.map((t, i) => { const w = B.best(t, S.trump).p, last = i === all.length - 1 && S.won.reduce((a, b) => a + b, 0) === tricksIn() && side(S.turn) === 0 ? 10 : 0;
      return `<section><h2>${i + 1}. ${L(youAre(w) ? "nosiš ti" : "nosi " + N(w), N(w))}, ${pts(t.reduce((s, x) => s + B.points(x.c, S.trump), last))}</h2><div>${t.map(x => `<figure class="${x.p === w ? "w" : ""}">${Cards.face(x.c)}<figcaption>${N(x.p)}</figcaption></figure>`).join("")}</div></section>`; }).reverse().join("")}</div><button class="big" data-close>${L("Natrag", "Back")}</button>`, step);
  }
  if(b.id === "decls"){ halt(); return dialog(declHtml() + `<button class="big" data-close>${L("Natrag", "Back")}</button>`, step); }
  if(sent || Date.now() < quiet) return;
  if(d.bid && S.phase === "bid" && !S.turn) return doBid(+d.bid);
  if(d.bela && askBela >= 0) return doPlay(askBela, d.bela === "1");
  if(d.decl && S.phase === "declare" && !S.turn) return tellDecl(d.decl === "1");
  if(d.meld && S.phase === "play" && !S.turn && !hold && myMelds().length){ const c = askMeld; if(c < 0 || d.meld === "1") return doMeld(d.meld === "1", c); askMeld = -1; return throwCard(c); }
  if(d.toss && S.phase === "toss" && !S.turn && !sent && picks.length === 2) return doToss(picks);
  if(d.c && S.phase === "toss" && !S.turn && !sent){ const c = +d.c; picks = picks.includes(c) ? picks.filter(x => x !== c) : picks.concat(c).slice(-2); return render(); }
  if(d.c && S.phase === "play" && !S.turn && !hold){
    const c = +d.c; if(askMeld < 0 && myMelds().length) return;      // najprije odgovori na pitanje o zvanju
    if(B.legal(S.hands[0], S.trick, S.trump).includes(c)){
      if(askMeld === c){ askMeld = -1; return render(); }
      if(isOpen() && BelaSolo.melds(S, 0, c).length){ askMeld = c; askBela = -1; return render(); }      // odgođeno zvanje bi propalo
      askMeld = -1; return throwCard(c);
    }
    askBela = askMeld = -1;
    warn = B.whyIllegal(S.hands[0], S.trick, S.trump, c); render(); warn = "";
  }
});
/* Pitaj za belu; ponovni dodir na kartu odustaje. */
function throwCard(c){ if(!E().isBela(S, c)) return doPlay(c); askBela = askBela === c ? -1 : c; render(); }
/* Veza s net.js: on brine o vezi i mjestima, a ovdje se vodi igra. */
Net.init({
  opt: O, save, dialog, esc, home, goals, goal, kinds: KINDS, score, saved: k => usable(load(keyOf(k, NETKEY))),
  begin(s, k){ shut(() => { const X = k ? BelaSolo : B; S = !s ? k ? X.newGame(k, O.target) : X.newGame(O.target) : s.counted ? X.nextGame(s, s.target) : s; start(); }); },
  playing: () => playing,
  act(p, a){                                      // potez s drugog mobitela
    if(!playing) return;
    if(a.k === "ok"){ if(hold && a.id === hold.id && !hold.ok[p]) return agree(p); }
    else if(!hold && (a.n === undefined || a.n === turnId()) && E().allowed(S, p, a)) return a.k === "bid" ? doBid(a.t) : a.k === "toss" ? doToss(a.cs) : a.k === "decl" ? tellDecl(!!a.y) : a.k === "call" ? doMeld(!!a.y, a.c) : doPlay(a.c, a.call !== false);
    show();                                       // nedopušteno ili zakašnjelo: samo mu ponovno pošalji stanje
  },
  seats(p, i){ if(playing){ info = i; if(hold && !human(p)) agree(p); else step(); } },   // netko je otišao ili se vratio
  mine(s){ store(keyOf(s.mode, NETKEY), s); },       // stol koji sam ja otvorio sad vodi netko drugi: partija ostaje spremljena i kod mene
  take(m, s){                                      // domaćin je izašao, a ja preuzimam stol s mjesta na kojem je stao
    S = s; says = m.says; showWin = false; fresh = -1; hold = m.hold || null; holdId = Math.max(holdId, hold ? hold.id : 0); sent = false; picks = []; askBela = askMeld = -1; note = ""; dueFor = ""; due = 0; playing = true;
    onClose = null; shown = 0; if($("dlg").open) $("dlg").close(); $("home").hidden = $("set").hidden = true;
    info = { k: "off", n: m.names[m.host], p: m.host };
    if(hold) ps().forEach(p => { if(!human(p)) hold.ok[p] = true; }); if(hold && hold.ok.every(Boolean)) agree(0); else step();
  },
  state(m, back){                                       // gost: novo stanje stola
    S = m.S; if(S.phase !== "toss") picks = []; says = m.says; showWin = m.win; fresh = m.fresh; hold = m.hold; due = m.left ? Date.now() + m.left : 0; if(m.info) tell(m.info); sent = false; askBela = askMeld = -1;
    if(back){ playing = true; onClose = null; if($("dlg").open) $("dlg").close(); $("home").hidden = $("set").hidden = true; }
    if(m.snd) sound(m.snd); if(m.note) noDecl(); step();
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
    fetch(Net.from + "verzija.json", { cache: "no-store" }).then(r => r.json()).then(j => {
      if(!/^\d+\.\d+$/.test(j.v) || n(j.v) <= n(VERSION)) return;
      newer = j.v; need = j.n; if(state === 2){ state = 0; O.seen = newer; save(); }      // već je probana i ne radi: ostaje samo gumb
      if(!$("home").hidden && $("set").hidden && !$("dlg").open) home();
    }).catch(() => { checked = 0; });
  };
  if(state === 1) $("ver").textContent = `${L("Ažurirano na verziju", "Updated to version")} ${VERSION}`;
  if(state === 2) dialog(`<h1>${L("Nova verzija nije proradila", "The new version did not start")}</h1><p>${L(`Vraćena je verzija ${VERSION}. Partija i postavke su ostale.`, `Version ${VERSION} is back. Your game and settings are still here.`)}</p><button class="big" data-close>${L("U redu", "OK")}</button>`, home);
  check(); document.addEventListener("visibilitychange", check);
}
}
