/* Pravila bele i računalni igrači. Bez ikakvog prikaza, pa se može testirati: node test.js
   Karta je broj 0–31: boja*8 + jačina (0=7, 1=8, 2=9, 3=10, 4=dečko, 5=baba, 6=kralj, 7=as).
   Igrači: 0 = ti, 1 = desni, 2 = partner, 3 = lijevi. Igra se udesno, tj. 0→1→2→3. */
(function(root){
"use strict";
/* Jezik natpisa: L("hrvatski", "engleski"). Duži tekstovi su u tekst.js. */
let lang = "hr"; const L = (hr, en) => lang === "en" ? en : hr;
const SUITS = ["Herc", "Bundeva", "Pik", "Žir"], SUITS_ACC = ["herc", "bundevu", "pik", "žir"];   // zove koga ili što
const RANKS = ["7", "8", "9", "10", "Dečko", "Baba", "Kralj", "As"], EN = { SUITS: ["Hearts", "Bells", "Leaves", "Acorns"], SUITS_ACC: ["hearts", "bells", "leaves", "acorns"], RANKS: ["7", "8", "9", "10", "Jack", "Queen", "King", "Ace"] };
const PT_SIDE  = [0, 0, 0, 10, 2, 3, 4, 11],  PT_TRUMP  = [0, 0, 14, 10, 20, 3, 4, 11];
const POW_SIDE = [0, 1, 2, 6, 3, 4, 5, 7],    POW_TRUMP = [0, 1, 6, 4, 7, 2, 3, 5];
const suit = c => c >> 3, rank = c => c & 7, team = p => p & 1, next = p => (p + 1) & 3;
const points = (c, t) => (suit(c) === t ? PT_TRUMP : PT_SIDE)[rank(c)];
const power  = (c, t) => suit(c) === t ? 100 + POW_TRUMP[rank(c)] : POW_SIDE[rank(c)];
const cardName = c => L(SUITS[suit(c)] + " " + RANKS[rank(c)], EN.RANKS[rank(c)] + " of " + EN.SUITS[suit(c)]).toLowerCase();

/* Slučajnost za miješanje: daje je sam uređaj (kao za lozinke), pa se podjela ne može predvidjeti ni namjestiti. Mjesto za stolom na nju ne utječe. */
const box = new Uint32Array(1), fair = () => typeof crypto !== "undefined" && crypto.getRandomValues ? crypto.getRandomValues(box)[0] / 4294967296 : Math.random();
function shuffle(a, rnd = Math.random){
  for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- štih ---------- */
function best(trick, t){                       // zapis koji trenutno nosi štih
  let b = trick[0]; const led = suit(b.c);
  for(let i = 1; i < trick.length; i++){
    const x = trick[i];
    if((suit(x.c) === led || suit(x.c) === t) && power(x.c, t) > power(b.c, t)) b = x;
  }
  return b;
}
/* Poštuj boju i übaj; ako nemaš boju, sijeci; ako je već sječeno, sijeci jače ako možeš. */
function legal(hand, trick, t){
  if(!trick.length) return hand.slice();
  const led = suit(trick[0].c), b = best(trick, t).c, over = c => power(c, t) > power(b, t);
  const same = hand.filter(c => suit(c) === led);
  if(same.length){
    if(led !== t && suit(b) === t) return same;
    const up = same.filter(over); return up.length ? up : same;
  }
  const tr = hand.filter(c => suit(c) === t);
  if(tr.length){ const up = tr.filter(over); return up.length ? up : tr; }
  return hand.slice();
}
function whyIllegal(hand, trick, t, c){
  const led = suit(trick[0].c);
  if(hand.some(x => suit(x) === led)) return suit(c) !== led ? L("Moraš odgovoriti na boju: " + SUITS[led].toLowerCase(), "You must follow suit: " + EN.SUITS_ACC[led]) + "." : L("Moraš baciti jaču kartu te boje.", "You must play a higher card of that suit.");
  return suit(c) !== t ? L("Nemaš traženu boju, pa moraš sjeći adutom.", "You have none of that suit, so you must play a trump.") : L("Moraš sjeći jačim adutom.", "You must play a higher trump.");
}

/* ---------- zvanja ---------- */
const FOUR = { 4: 200, 2: 150, 7: 100, 6: 100, 5: 100, 3: 100 };
function findDecl(hand){
  const out = [], has = new Set(hand);
  for(const r of [4, 2, 7, 6, 5, 3]){
    const cs = [0, 1, 2, 3].map(s => s * 8 + r);
    if(cs.every(c => has.has(c))) out.push({ v: FOUR[r], k: 1000 + r, cards: cs, name: "Četiri " + ["", "", "devetke", "desetke", "dečka", "babe", "kralja", "asa"][r] });
  }
  for(let s = 0; s < 4; s++) for(let r = 0; r < 8;){
    let n = 0; while(r + n < 8 && has.has(s * 8 + r + n)) n++;
    if(n >= 3) out.push({ v: n === 8 ? 1001 : n >= 5 ? 100 : n === 4 ? 50 : 20, k: n * 10 + r + n - 1,
      cards: Array.from({ length: n }, (_, i) => s * 8 + r + i), name: n === 8 ? "Belot" : n >= 5 ? "Kvinta" : n === 4 ? "Kvarta" : "Terca" });
    r += n + 1;
  }
  return out.sort((a, b) => b.v - a.v || b.k - a.k);
}
/* Najjače pojedinačno zvanje odlučuje; kod istog je jači igrač koji je prvi na redu. Vraća igrača ili -1. */
function declWinner(decl, first){
  let w = -1;
  for(let i = 0, p = first; i < 4; i++, p = next(p)){
    const d = decl[p][0]; if(!d) continue;
    if(w < 0 || d.v > decl[w][0].v || (d.v === decl[w][0].v && d.k > decl[w][0].k)) w = p;
  }
  return w;
}
const sumDecl = (decl, tm) => [tm, tm + 2].reduce((s, p) => s + decl[p].reduce((a, d) => a + d.v, 0), 0);

/* ---------- bodovanje dijeljenja ---------- */
function settle(tricks, won, declPts, belaPts, callerTeam){
  const sweep = won[0] === 8 ? 0 : won[1] === 8 ? 1 : -1;
  const raw = [0, 1].map(i => tricks[i] + declPts[i] + belaPts[i] + (sweep === i ? 90 : 0));
  const all = raw[0] + raw[1], o = 1 - callerTeam;
  let final = raw.slice(), fell = false;
  if(sweep < 0 ? raw[callerTeam] <= raw[o] : sweep === o){ fell = true; final[callerTeam] = 0; final[o] = all; }
  else if(sweep === callerTeam){ final[callerTeam] = all; final[o] = 0; }
  return { tricks: tricks.slice(), decl: declPts.slice(), bela: belaPts.slice(), sweep, raw, final, fell, callerTeam };
}

/* ---------- tijek igre ---------- */
/* Meč je do tri dobivene partije. Kod 2:2 (i 3:3 itd.) treba povesti za dvije: 4:2, 5:3… */
const matchOver = ([a, b]) => Math.max(a, b) >= 3 && Math.abs(a - b) >= 2;
/* Sljedeća partija: miješa idući na redu, a stanje u meču ostaje dok netko ne dobije meč. */
function nextGame(S, target){
  const done = matchOver(S.match), N = newGame(target, next(S.dealer), done ? [0, 0] : S.match);
  if(!done) N.past = (S.past || []).concat({ t: S.target, f: S.scores.slice(), h: S.history });      // završene partije istog meča, za prikaz kretanja
  return N;
}
function newGame(target = 1001, dealer = Math.floor(fair() * 4), match = [0, 0]){
  const S = { v: 1, target, match: match.slice(), scores: [0, 0], history: [], past: [], dealer, phase: "" };
  deal(S); return S;
}
function deal(S, rnd){
  const d = shuffle(Array.from({ length: 32 }, (_, i) => i), rnd || fair);
  S.hands = [0, 1, 2, 3].map(p => d.slice(p * 6, p * 6 + 6));
  S.talon = [0, 1, 2, 3].map(p => d.slice(24 + p * 2, 26 + p * 2));
  Object.assign(S, { phase: "bid", first: next(S.dealer), turn: next(S.dealer), bids: [], trump: -1, caller: -1, trick: [], done: [],
    pts: [0, 0], won: [0, 0], decl: [[], [], [], []], declW: -1, declO: null, bela: -1, original: null, result: null, winner: -1 });
}
const canPass = S => S.turn !== S.dealer;
function bid(S, t){                            // t = boja ili -1 za "dalje"
  if(S.phase !== "bid" || (t < 0 && !canPass(S))) throw Error("nedopušteno zvanje aduta");
  S.bids.push({ p: S.turn, t });
  if(t < 0){ S.turn = next(S.turn); return; }
  S.trump = t; S.caller = S.turn;
  S.hands = S.hands.map((h, p) => h.concat(S.talon[p])); S.talon = [[], [], [], []];
  S.original = S.hands.map(h => h.slice());
  S.phase = "declare"; S.turn = S.first; S.asked = 0;
}
function declare(S, yes){
  if(S.phase !== "declare") throw Error("nije vrijeme za zvanja");
  S.decl[S.turn] = yes ? findDecl(S.hands[S.turn]) : [];
  S.turn = next(S.turn);
  if(++S.asked < 4) return;
  const w = S.declW = declWinner(S.decl, S.first);
  if(w >= 0){                                    // druga strana ima zvanje iste vrijednosti: zapamti tko i zašto nije prošlo
    const o = declWinner(S.decl.map((d, p) => team(p) === team(w) ? [] : d), S.first);
    if(o >= 0 && S.decl[o][0].v === S.decl[w][0].v) S.declO = { p: o, same: S.decl[o][0].k === S.decl[w][0].k };
  }
  S.turn = S.first; S.phase = "play";
  if(S.declW >= 0 && S.decl[S.declW][0].v === 1001){
    S.phase = "over"; S.winner = team(S.declW); S.scores[S.winner] = Math.max(S.scores[S.winner], S.target);
  }
}
/* Je li to prva karta bele (kralj ili baba aduta, a druga je još u ruci)? */
const isBela = (S, c) => S.bela < 0 && suit(c) === S.trump && (rank(c) === 5 || rank(c) === 6) && S.hands[S.turn].includes(S.trump * 8 + 11 - rank(c));
function play(S, c, call = true){                // call = false: igrač ima belu, ali je prešuti
  const p = S.turn, h = S.hands[p];
  if(S.phase !== "play" || !legal(h, S.trick, S.trump).includes(c)) throw Error("nedopuštena karta");
  const said = call && isBela(S, c); if(said) S.bela = p;
  h.splice(h.indexOf(c), 1); S.trick.push({ p, c });
  if(S.trick.length === 4) S.phase = "trick"; else S.turn = next(p);
  return said;
}
function endTrick(S){
  const w = best(S.trick, S.trump).p, tm = team(w);
  S.pts[tm] += S.trick.reduce((s, x) => s + points(x.c, S.trump), 0); S.won[tm]++;
  S.done.push(S.trick); S.trick = []; S.turn = w; S.phase = "play";
  if(S.done.length < 8) return w;
  S.pts[tm] += 10;
  const dp = [0, 0]; if(S.declW >= 0) dp[team(S.declW)] = sumDecl(S.decl, team(S.declW));
  const bp = [0, 0]; if(S.bela >= 0) bp[team(S.bela)] = 20;
  S.result = settle(S.pts, S.won, dp, bp, team(S.caller));
  S.scores = S.scores.map((s, i) => s + S.result.final[i]);
  S.history.push({ f: S.result.final, fell: S.result.fell, caller: S.caller, trump: S.trump });
  const [a, b] = S.scores;
  if(Math.max(a, b) >= S.target && a !== b){ S.phase = "over"; S.winner = a > b ? 0 : 1; } else S.phase = "score";
  return w;
}
function nextDeal(S){ S.dealer = next(S.dealer); deal(S); }

/* ---------- igra preko mreže ----------
   Stol kakav smije vidjeti igrač na mjestu k, okrenut tako da je on 0, partner 2, a prva strana njegova.
   Tuđe karte, štihovi druge strane, neotkriveni talon i zvanja koja ne vrijede ne šalju se: na njihovu mjestu je -1 ili ništa. */
const turned = (a, k) => a.map((_, i) => a[(i + k) % a.length]), sides = (a, k) => k & 1 ? [a[1], a[0]] : a.slice();
function seatView(S, k, all){
  const seat = p => p < 0 ? p : (p - k) & 3, side = t => t < 0 ? t : t ^ (k & 1), cards = tr => tr.map(x => ({ p: seat(x.p), c: x.c })), R = S.result;
  const log = x => ({ f: sides(x.f, k), fell: x.fell, caller: seat(x.caller), trump: x.trump });
  return { v: 1, target: S.target, phase: S.phase, trump: S.trump, dealer: seat(S.dealer), first: seat(S.first), turn: seat(S.turn), caller: seat(S.caller), declW: seat(S.declW), bela: seat(S.bela), winner: side(S.winner),
    match: sides(S.match, k), scores: sides(S.scores, k), pts: sides(S.pts, k), won: sides(S.won, k), bids: S.bids.map(b => ({ p: seat(b.p), t: b.t })), trick: cards(S.trick), done: S.done.filter(tr => all || team(best(tr, S.trump).p) === team(k)).map(cards),
    hands: turned(S.hands, k).map((h, i) => i && !all ? h.map(() => -1) : h.slice()), talon: turned(S.talon, k).map(h => all ? h.slice() : h.map(() => -1)),
    declO: S.declO && { p: seat(S.declO.p), same: S.declO.same }, decl: turned(S.decl.map((d, p) => all || (S.declW >= 0 && team(p) === team(S.declW)) ? d : []), k),
    ...(all ? { original: S.original && turned(S.original, k), asked: S.asked, counted: S.counted } : {}),
    history: S.history.map(log),
    past: (S.past || []).map(g => ({ t: g.t, f: sides(g.f, k), h: g.h.map(log) })),
    result: R && { tricks: sides(R.tricks, k), decl: sides(R.decl, k), bela: sides(R.bela, k), sweep: side(R.sweep), raw: sides(R.raw, k), final: sides(R.final, k), fell: R.fell, callerTeam: side(R.callerTeam) } };
}
/* Smije li igrač p sada povući potez a? Ono što stigne s drugog mobitela uvijek se provjerava. */
function allowed(S, p, a){
  if(!a || S.turn !== p) return false;
  if(a.k === "bid") return S.phase === "bid" && Number.isInteger(a.t) && a.t >= -1 && a.t < 4 && (a.t >= 0 || canPass(S));
  if(a.k === "decl") return S.phase === "declare";
  return a.k === "play" && S.phase === "play" && legal(S.hands[p], S.trick, S.trump).includes(a.c);
}

/* ---------- računalni igrač ----------
   Smije znati samo ono što zna i čovjek za stolom: svoje karte, odigrane štihove i pokazana zvanja. */
function view(S, p){
  return { me: p, hand: S.hands[p].slice(), trump: S.trump, caller: S.caller, forced: S.bids.length === 4, trick: S.trick.slice(), done: S.done, pts: S.pts.slice(), won: S.won.slice(),
    bela: S.bela, shown: S.declW < 0 ? [] : [0, 1, 2, 3].filter(q => team(q) === team(S.declW)).map(q => ({ p: q, cards: S.decl[q].flatMap(d => d.cards) })),
    declPts: S.declW < 0 ? [0, 0] : [0, 1].map(i => i === team(S.declW) ? sumDecl(S.decl, i) : 0) };
}
/* Tko što sigurno nema: tko nije odgovorio na boju, übao ili sjekao, nije ni mogao. */
function deduce(V){
  const no = Array.from({ length: 4 }, () => new Uint8Array(32)), t = V.trump, seen = new Uint8Array(32);
  for(const c of V.hand) seen[c] = 1;
  for(const tr of V.done.concat([V.trick])) for(let i = 0; i < tr.length; i++){
    const { p, c } = tr[i]; seen[c] = 1; if(!i) continue;
    const led = suit(tr[0].c), b = best(tr.slice(0, i), t).c;
    const ban = f => { for(let x = 0; x < 32; x++) if(f(x)) no[p][x] = 1; };
    const higher = s => x => suit(x) === s && power(x, t) > power(b, t);
    if(suit(c) === led){ if((led === t || suit(b) !== t) && power(c, t) < power(b, t)) ban(higher(led)); }
    else {
      ban(x => suit(x) === led);
      if(suit(c) !== t) ban(x => suit(x) === t); else if(suit(b) === t && power(c, t) < power(b, t)) ban(higher(t));
    }
  }
  const known = new Int8Array(32).fill(-1);
  for(const { p, cards } of V.shown) for(const c of cards){
    if(!seen[c]) known[c] = p;
    if(rank(c) > 1 && cards.includes(c - 1) && cards.includes(c - 2)){             // pokazan niz: karte tik do njega taj igrač nema, inače bi niz bio dulji
      if(rank(c) < 7 && !cards.includes(c + 1)) no[p][c + 1] = 1;
      let a = c - 2; while(rank(a) && cards.includes(a - 1)) a--; if(rank(a)) no[p][a - 1] = 1;
    }
  }
  if(V.bela >= 0) for(const c of [t * 8 + 5, t * 8 + 6]) if(!seen[c]) known[c] = V.bela;      // tko je zvao belu, drži i drugu kartu
  return { no, seen, known };
}
/* Bacanje na adut koji vuče partner, kad ja aduta više nemam. d: što sam bacio, redom. ask je boja koju tražim (-1: nijedna), no su boje koje mi ne treba vraćati.
   As: u toj boji imam još karata. Jedna druga karta: rješavam se viška. Više karata: tražim boju zadnje; ako je svaka druge boje, šaram i nemam ništa. */
function told(d){
  const s = d.map(suit), ace = d.filter(c => rank(c) === 7), all = [...new Set(s)];
  const ask = ace.length ? suit(ace[ace.length - 1]) : all.length < s.length ? s[s.length - 1] : -1;
  return { ask, no: all.filter(x => x !== ask) };
}
const thrown = (V, p) => V.done.concat([V.trick]).filter(tr => tr.length && suit(tr[0].c) === V.trump && tr[0].p === ((p + 2) & 3)).flatMap(tr => tr.filter(x => x.p === p && suit(x.c) !== V.trump).map(x => x.c));
/* Boje u kojima je igrač p bacio asa na štih svoje strane, u adutu ili drugoj boji. Vrlo vjerojatno ima i ostatak najjačeg: desetku, kralja ili oboje. */
const gave = (V, p) => V.done.concat([V.trick]).flatMap(tr => tr.filter(({ p: q, c }, i) => i && q === p && rank(c) === 7 && suit(c) !== V.trump && suit(c) !== suit(tr[0].c) && team(best(tr.slice(0, i), V.trump).p) === team(p)).map(x => suit(x.c)));
/* Imam li u toj boji išta najjače osim asa? Ako su desetka i kralj već izašli, vrijedi i najjača preostala. */
const backed = (h, s, gone) => h.some(c => suit(c) === s && rank(c) !== 7 && (rank(c) === 3 || rank(c) === 6 || [...Array(7).keys()].every(r => gone[s * 8 + r] || h.includes(s * 8 + r) || POW_SIDE[r] < POW_SIDE[rank(c)])));
/* Tko je na tuđeg asa ili na tuđi adut bacio desetku tražene boje: da ima manju, bacio bi nju, pa mu je to bila zadnja (osim možda asa). ace: pala je na asa. */
function dry(V, side = team){
  const out = []; V.done.concat([V.trick]).forEach((tr, n, all) => tr.forEach(({ p, c }, i) => {
    const s = suit(c); if(!i || rank(c) !== 3 || s === V.trump || s !== suit(tr[0].c)) return;
    const b = best(tr.slice(0, i), V.trump); if(side(b.p) === side(p) || (b.c !== s * 8 + 7 && suit(b.c) !== V.trump)) return;
    if(!all.slice(n + 1).some(x => x.some(y => y.p === p && suit(y.c) === s))) out.push({ p, s, by: b.p, ace: suit(b.c) === s });
  }));
  return out;
}
/* Karte kojima protivnika bez te boje tjeram da potroši adut: najmanja koju u njoj imam, dok on još može imati aduta. */
function drain(V, D, side = team){
  const has = p => [0, 1, 2, 3, 4, 5, 6, 7].some(i => { const c = V.trump * 8 + i; return !D.seen[c] && !D.no[p][c] && (D.known[c] < 0 || D.known[c] === p); });
  return dry(V, side).filter(x => x.ace && side(x.by) === side(V.me) && side(x.p) !== side(V.me) && has(x.p)).map(x => V.hand.filter(c => suit(c) === x.s).sort((a, b) => power(a, V.trump) - power(b, V.trump))[0]).filter(c => c !== undefined);
}
/* Koje boje partner traži. Znakovi: povuče asa; baci asa u drugoj boji na štih koji je naš; iz pokazanog zvanja povuče nižu kartu; bacanje na moj adut (told).
   Vrijedi dok mu tu boju jednom ne vratim. Vrijednost je koliko je puta vjerojatnije da on drži i desetku. */
function asks(V){
  const mate = (V.me + 2) & 3, t = V.trump, out = {}, d = [], sh = V.shown.find(s => s.p === mate), run = s => sh && sh.cards.filter(c => suit(c) === s).length > 2;
  for(const tr of V.done.concat([V.trick])) for(let i = 0; i < tr.length; i++){
    const { p, c } = tr[i], s = suit(c); if(p === V.me && !i) delete out[s];
    if(p !== mate || s === t) continue;
    if(rank(c) === 7){ if(!i) out[s] = 2.5; else if(s !== suit(tr[0].c) && team(best(tr.slice(0, i), t).p) === team(p)) out[s] = 6; }
    else if(!i && run(s)) out[s] = 1;
    if(i && suit(tr[0].c) === t && tr[0].p === V.me){ d.push(c); const a = told(d).ask; if(a >= 0) out[a] ||= 3; }
  }
  const see = new Set(V.hand); for(const tr of V.done.concat([V.trick])) for(const x of tr) see.add(x.c);
  for(const s of gave(V, mate)) if(see.has(s * 8 + 3) && see.has(s * 8 + 6)) delete out[s];      // desetka i kralj su izašli ili su kod mene: ondje više nema što tražiti
  return out;
}
function sample(V, D, need, rnd){             // nasumična, ali moguća podjela nevidljivih karata
  const free = [];
  for(let c = 0; c < 32; c++) if(!D.seen[c]) free.push(c);
  for(let tries = 0; tries < 60; tries++){
    const strict = tries < 50, h = [[], [], [], []], left = need.slice(); let ok = true;
    h[V.me] = V.hand.slice();
    const opts = c => D.known[c] >= 0 ? [D.known[c]] : [0, 1, 2, 3].filter(p => need[p] && !(strict && D.no[p][c]));
    const order = shuffle(free.slice(), rnd).map(c => [c, opts(c)]).sort((a, b) => a[1].length - b[1].length);
    for(const [c, o] of order){
      let sum = 0; const w = o.map(p => { const x = left[p] * (p === V.caller && suit(c) === V.trump && !V.forced ? 2 : 1) * (D.lean && D.lean[p][c] || 1); sum += x; return x; });
      if(!sum){ ok = false; break; }
      let r = rnd() * sum, i = 0; while(i < w.length - 1 && (r -= w[i]) >= 0) i++;
      if(!left[o[i]]){ ok = false; break; }
      h[o[i]].push(c); left[o[i]]--;
    }
    if(ok) return h;
  }
  return null;
}
/* Brzo pravilo za jedan potez; "gone" označava odigrane karte. */
function quick(hand, trick, t, me, callerTeam, gone){
  const L = legal(hand, trick, t); if(L.length === 1) return L[0];
  const master = c => { const s = suit(c), pw = power(c, t); for(let x = s * 8; x < s * 8 + 8; x++) if(!gone[x] && power(x, t) > pw) return false; return true; };
  const cost = c => points(c, t) * 4 + (suit(c) === t ? 30 : 0) + power(c, t) % 100 / 10;
  const low = a => a.reduce((b, c) => cost(c) < cost(b) ? c : b), fat = a => a.reduce((b, c) => points(c, t) - (suit(c) === t ? 15 : 0) > points(b, t) - (suit(b) === t ? 15 : 0) ? c : b);
  if(!trick.length){
    const mine = L.filter(c => suit(c) === t).length; let out = 0;
    for(let x = t * 8; x < t * 8 + 8; x++) if(!gone[x]) out++;
    out -= mine;
    if(out && team(me) === callerTeam){ const m = L.find(c => suit(c) === t && master(c)); if(m !== undefined) return m; }
    const m = L.filter(c => suit(c) !== t && master(c)); if(m.length) return fat(m);
    if(out && team(me) === callerTeam && mine >= 3) return low(L.filter(c => suit(c) === t));
    return low(L);
  }
  const b = best(trick, t), last = trick.length === 3;
  if(team(b.p) === team(me) && (last || master(b.c))) return fat(L);
  const win = L.filter(c => (suit(c) === suit(trick[0].c) || suit(c) === t) && power(c, t) > power(b.c, t));
  if(win.length){
    if(last) return fat(win);
    const m = win.filter(master); return m.length ? low(m) : low(win);
  }
  return low(L);
}
function rollout(h, trick, turn, t, callerTeam, pts, won, dp, bp, gone, rnd, tally, tail = 0){
  let n = won[0] + won[1];
  while(n < 8){
    if(n >= 8 - tail && !trick.length) return solve(h, trick, turn, t, callerTeam, pts, won, dp, bp, tally);
    while(trick.length < 4){
      let c;
      if(rnd() < .06){ const L = legal(h[turn], trick, t); c = L[Math.floor(rnd() * L.length)]; }
      else c = quick(h[turn], trick, t, turn, callerTeam, gone);
      h[turn].splice(h[turn].indexOf(c), 1); gone[c] = 1; trick.push({ p: turn, c }); turn = next(turn);
    }
    turn = best(trick, t).p; const tm = team(turn);
    for(const x of trick) pts[tm] += points(x.c, t);
    won[tm]++; n++; trick = []; if(n === 8) pts[tm] += 10;
  }
  const r = settle(pts, won, dp, bp, callerTeam); if(tally && r.fell) tally.fell++; return r.final[0] - r.final[1];
}
/* Završnica: zamišljenu podjelu ne odigram „otprilike”, nego do kraja izračunam najbolju igru obiju strana. Vraća isto što i rollout.
   Karte su bitovi. UP[adut][karta] su jače karte iste boje. */
const UP = [0, 1, 2, 3].map(t => Int32Array.from({ length: 32 }, (_, c) => { let m = 0; for(let x = c & 24; x < (c & 24) + 8; x++) if(power(x, t) > power(c, t)) m |= 1 << x; return m; }));
const PTS = [0, 1, 2, 3].map(t => Uint8Array.from({ length: 32 }, (_, c) => points(c, t)));
const DOWN = [0, 1, 2, 3].map(t => [...Array(32).keys()].sort((x, y) => power(y, t) - power(x, t) || x - y));      // od najjače
function solve(h, trick, turn, t, callerTeam, pts, won, dp, bp, tally){
  const H = new Int32Array(4), up = UP[t], pt = PTS[t], T = 255 << t * 8, left = 8 - won[0] - won[1], extra = [dp[0] + bp[0], dp[1] + bp[1]], sum = 162 + extra[0] + extra[1];
  let all = 0; for(let p = 0; p < 4; p++) for(const c of h[p]){ H[p] |= 1 << c; all |= 1 << c; } for(const x of trick) all |= 1 << x.c;
  const end = (p0, w0) => {
    if(w0 === 8) return sum + 90; if(w0 === 0) return -sum - 90;
    const r0 = p0 + extra[0], r1 = sum - r0; return callerTeam ? (r1 <= r0 ? sum : r0 - r1) : (r0 <= r1 ? -sum : r0 - r1);
  };
  /* p je na redu, k karata je na stolu, led je tražena boja, bc i bp najjača karta i tko ju je bacio, tp bodovi i tk karte na stolu, p0 i w0 bodovi i štihovi strane 0, n preostali štihovi */
  const go = (p, k, led, bc, bw, tp, tk, p0, w0, n, a, b) => {
    if(k === 4){
      if(!(bw & 1)){ p0 += tp; w0++; }
      if(n === 1) return end(bw & 1 ? p0 : p0 + 10, w0);
      p = bw; k = 0; tp = tk = 0; n--;
    }
    const mine = H[p]; let L = mine;
    if(k){
      const same = mine & led, cut = (1 << bc & T) !== 0;
      if(same) L = cut && led !== T ? same : same & up[bc] || same;
      else if(mine & T) L = cut ? mine & T & up[bc] || mine & T : mine & T;
    }
    const max = !(p & 1), rest = all & ~mine, ord = DOWN[t]; let v = max ? -1e9 : 1e9, d = -1;
    for(let i = 0; L; i++){
      const c = ord[i], m = 1 << c; if(!(L & m)) continue; L &= ~m;
      if(d >= 0 && c >> 3 === d >> 3 && pt[c] === pt[d] && !(up[c] & ~up[d] & rest)){ d = c; continue; }      // između njih nema ničije karte: ishod je isti
      d = c; const cut = bc >= 0 && (1 << bc & T) !== 0, win = !k || (up[bc] & m) !== 0 || ((m & T) !== 0 && !cut);
      H[p] = mine & ~m; const out = all; if(k === 3) all &= ~(tk | m);
      const x = go((p + 1) & 3, k + 1, k ? led : 255 << (c & 24), win ? c : bc, win ? p : bw, tp + pt[c], tk | m, p0, w0, n, a, b);
      H[p] = mine; all = out;
      if(max){ if(x > v) v = x; if(v > a) a = v; } else { if(x < v) v = x; if(v < b) b = v; }
      if(a >= b) break;
    }
    return v;
  };
  let bc = -1, bw = 0, tp = 0, tk = 0; if(trick.length){ const x = best(trick, t); bc = x.c; bw = x.p; for(const y of trick){ tp += pt[y.c]; tk |= 1 << y.c; } }
  const v = go(turn, trick.length, trick.length ? 255 << (trick[0].c & 24) : 0, bc, bw, tp, tk, pts[0], won[0], left, -1e9, 1e9);
  if(tally && (callerTeam ? v >= sum : v <= -sum)) tally.fell++;
  return v;
}
/* n = koliko zamišljenih podjela proba prije poteza, b = koliko prije zvanja aduta, w = od koliko podjela uzima onu koja bolje odgovara odigranom,
   e = od koliko karata u ruci završnicu računa točno, r = koliko zadnjih štihova točno računa i kad je do kraja još daleko.
   Sve razine prate odigrane karte, tko čega nema i znakove. 2.5 je izmjerena: protiv prijašnje (110 podjela, bez završnice) dobiva 55 od 100 partija. */
const LEVEL = { 1: { n: 12, b: 25, w: 1 }, 2: { n: 60, b: 25, w: 1 }, 2.5: { n: 300, b: 150, w: 2, e: 4, r: 3 }, 3: { n: 800, b: 200, w: 4, e: 4, r: 3 } };
/* Dogovor s partnerom je briga, a ne pravilo: poslušam ga ako me po procjeni ne stoji više od toliko bodova po dijeljenju. */
const ASK = 8, CALL = 14;                          // vratim boju koju partner traži; radije ako je u njoj bacio asa
const TELL = 8;                                    // na partnerov adut bacam tako da mu to nešto kaže
const REST = [6, 3];                               // tko je bacio asa na štih svoje strane: koliko je puta vjerojatnije da drži desetku, odnosno kralja
const TRUE = 20;                                   // asa bez pokrića ne bacam na naš štih, jer bi partner krivo shvatio
const SKIP = 8;                                    // ne vraćam boju kojom se partner rješavao viška
const RUN = 4;                                     // svoje najjače adute vučem do kraja
const ACE = 60;                                    // as iz niza do asa: na prvom potezu uvijek, a poslije dok ne vidim da bi me to skupo stajalo
const FORCE = 20;                                  // protivnik kojem je na našeg asa pala desetka nema više te boje: vodim je opet, manjom kartom, da mora potrošiti adut
const PULL = 40, LAST = 15;                        // zvač na štihu vuče adute dok ih protivnici imaju; svoj zadnji adut čuva nešto radije
const AROUND = 20;                                 // partneru koji je zvao na musu ne izbijam adute
const clock = () => typeof performance !== "undefined" ? performance.now() : Date.now();

/* Koliko od tri najjača aduta (dečko, devetka, as) imam ili sam imao. Svatko gleda samo svoje karte. */
const big = V => [4, 2, 7].filter(r => { const c = V.trump * 8 + r; return V.hand.includes(c) || V.done.some(tr => tr.some(x => x.p === V.me && x.c === c)); }).length;
const led = V => V.done.some(tr => suit(tr[0].c) === V.trump);      // je li netko već izašao u adut
/* Brojim adute: koliko ih još nije izašlo, a po dosadašnjoj igri ih protivnici (foe) mogu imati. */
const foeTrumps = (V, D, foe) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => V.trump * 8 + i).filter(c => !D.seen[c] && foe.some(p => !D.no[p][c] && (D.known[c] < 0 || D.known[c] === p))).length;
/* Koliko bodova smije stajati da zvač povuče svoj najjači adut. -1: ne vuče, jer nije zvač ili aduta kod protivnika više nema. */
const pull = (V, D, foe) => V.trick.length || V.me !== V.caller || !foeTrumps(V, D, foe) ? -1 : V.hand.filter(c => suit(c) === V.trump).length > 1 ? PULL : LAST;
/* Karte koje nisu adut. Vrati sve ako drugih nemam ili ako aduta više nitko nema, jer tada izlaz u adut nikome ne pomaže. */
function spare(V, L, D){
  const t = V.trump, rest = L.filter(c => suit(c) !== t), n = V.n || 4;
  return rest.length && D.no.slice(0, n).some((no, p) => p !== V.me && [0, 1, 2, 3, 4, 5, 6, 7].some(i => { const c = t * 8 + i; return !D.seen[c] && !no[c]; })) ? rest : L;
}
/* Protivnik je štih već presjekao, a ja imam traženu boju: štih je izgubljen, pa bacam najmanju kartu, a desetku i asa čuvam. */
function cutLow(V, L, foe){
  const t = V.trump, b = V.trick.length > 1 && best(V.trick, t); if(!b || suit(b.c) !== t || suit(V.trick[0].c) === t || suit(L[0]) !== suit(V.trick[0].c) || !foe(b.p)) return L;
  return [L.reduce((a, c) => power(c, t) < power(a, t) ? c : a)];
}
/* Protivnik zvača ne izlazi u adut, zvao zvač sam ili na musu i koliko god aduta protivnik imao, jer mu time pomaže. Smije:
   - s dečkom, devetkom i asom aduta,
   - s dvije od njih ako po procjeni zvač vjerojatno pada (falls),
   - kad je adut već igran, najjačim preostalim, jer je to siguran štih. */
function foeLead(V, L, D, boss, falls){
  if(big(V) > 2 || (big(V) > 1 && falls !== false)) return L;
  const rest = spare(V, L, D); return led(V) ? L.filter(c => rest.includes(c) || boss(c)) : rest;
}
/* Moj partner je zvao, ja počinjem štih, a adut još nije podigran:
   zvao je sam od sebe (ili je pokazao zvanje s dečkom aduta): podigram mu adut;
   zvao je na mus: ne diram adut dok ga netko ne podigra, osim ako imam dečka, devetku i asa. Devetku u oba slučaja čuvam dok ne znam gdje je dečko. */
function partnerLead(V, L, D, ask){
  const t = V.trump, J = t * 8 + 4, N = t * 8 + 2, isT = c => suit(c) === t;
  if(V.trick.length || V.me === V.caller || team(V.me) !== team(V.caller)) return L;
  const has = V.shown.some(s => s.p === V.caller && s.cards.includes(J)), out = !D.seen[J] && !has;     // out: ne zna se tko drži dečka
  const keep = a => { const x = out ? a.filter(c => c !== N) : a; return x.length ? x : a; };
  if(V.forced && !has) return big(V) > 2 ? L : keep(led(V) ? L : spare(V, L, D));
  if(led(V)) return V.forced ? keep(L) : L;
  const tr = L.filter(isT), rest = L.filter(c => !isT(c)); if(!tr.length) return L;
  const foe = [next(V.me), (V.me + 3) & 3].some(p => [0, 1, 2, 3, 4, 5, 6, 7].some(i => { const c = t * 8 + i; return !D.seen[c] && !D.no[p][c] && (D.known[c] < 0 || D.known[c] === p); }));
  if(!foe || (out && tr.length === 1 && tr[0] === N)) return L;          // protivnici nemaju aduta ili bih morao baciti samu devetku
  return keep(tr).concat(rest.filter(c => ask[suit(c)]));                 // ili mu vratim boju koju traži, što se više isplati
}
/* Koliko zamišljena podjela h odgovara dosadašnjoj igri: svaki potez drugih koji tim kartama ne bih očekivao, smanji joj izglede. */
function fits(V, h){
  const all = h.map(x => x.slice()), t = V.trump, ct = team(V.caller), g = new Uint8Array(32), trs = V.done.concat([V.trick]); let w = 1;
  for(const tr of trs) for(const x of tr) all[x.p].push(x.c);
  for(const tr of trs){ const now = [];
    for(const { p, c } of tr){
      if(p !== V.me && all[p].length > 1 && quick(all[p], now, t, p, ct, g) !== c) w /= 2;
      all[p].splice(all[p].indexOf(c), 1); g[c] = 1; now.push({ p, c });
    }
  }
  return w;
}
/* Asevi (ne u adutu) iz niza baba, kralj, as koji sam dobio u ruku: igram ih čim počinjem štih, dok ih još nitko ne može sjeći. */
function topRun(V){
  const mine = new Set(V.hand); for(const tr of V.done) for(const x of tr) if(x.p === V.me) mine.add(x.c);
  return V.hand.filter(c => rank(c) === 7 && suit(c) !== V.trump && mine.has(c - 1) && mine.has(c - 2));
}
function chooseCard(V, level = 3, ms = 250, rnd = Math.random){
  const t = V.trump, D = deduce(V), ask = asks(V), aces = V.trick.length ? [] : topRun(V), foes = !V.trick.length && team(V.me) !== team(V.caller);
  const gone = new Uint8Array(32); for(const tr of V.done.concat([V.trick])) for(const x of tr) gone[x.c] = 1;
  const boss = c => { const pw = power(c, t); for(let x = t * 8; x < t * 8 + 8; x++) if(!gone[x] && !V.hand.includes(x) && power(x, t) > pw) return false; return true; };
  let L = partnerLead(V, legal(V.hand, V.trick, t), D, ask); if(foes) L = foeLead(V, L, D, boss); L = cutLow(V, L, p => team(p) !== team(V.me)); for(const c of aces) if(!L.includes(c)) L.push(c);
  const A = t * 8 + 7; if(!V.trick.length && L.length > 1 && team(V.me) !== team(V.caller) && [A, A - 1, A - 2].every(c => V.hand.includes(c)) && !(D.seen[t * 8 + 4] && D.seen[t * 8 + 2])) L = L.filter(c => c !== A);      // niz do asa u boji koju su zvali protivnici: asa ne vodim dok su vani dečko ili devetka
  if(L.length === 1) return L[0];
  const ct = team(V.caller), sign = team(V.me) ? -1 : 1;
  const need = [0, 1, 2, 3].map(p => p === V.me ? 0 : 8 - V.done.length - (V.trick.some(x => x.p === p) ? 1 : 0));
  const out = dry(V); D.lean = [0, 1, 2, 3].map(p => {                                         // koliko je puta vjerojatnije da p drži kartu, prema onome što je bacao i tražio
    const w = {}; if(p === V.me) return w;
    const m = told(thrown(V, p)); for(const s of m.no) w[s * 8 + 7] = w[s * 8 + 3] = .4; if(m.ask >= 0) w[m.ask * 8 + 7] = w[m.ask * 8 + 3] = 3;
    if(p === ((V.me + 2) & 3)) for(const s in ask) w[s * 8 + 3] = ask[s];
    for(const s of gave(V, p)){ w[s * 8 + 3] = REST[0]; w[s * 8 + 6] = REST[1]; }                  // i kod partnera i kod protivnika
    for(const x of out) if(x.p === p) for(const r of [0, 1, 2, 4, 5, 6]) w[x.s * 8 + r] = .1;
    return w;
  });
  const sum = L.map(() => 0), tally = L.map(() => ({ fell: 0 })), end = clock() + ms; let n = 0;
  for(let i = 0; i < LEVEL[level].n && (i < 4 || clock() < end); i++){
    let h = sample(V, D, need, rnd); if(!h) break; n++;
    if(LEVEL[level].w > 1 && V.done.length + V.trick.length > 1){                 // od više podjela uzmem jednu, radije onu koja bolje odgovara odigranom
      let w = fits(V, h), all = w; for(let j = 1; j < LEVEL[level].w; j++){ const x = sample(V, D, need, rnd); if(!x) break; w = fits(V, x); all += w; if(rnd() * all < w) h = x; }
    }
    const bp = [0, 0];
    if(V.bela >= 0) bp[team(V.bela)] = 20;
    else for(let p = 0; p < 4; p++) if(h[p].includes(t * 8 + 5) && h[p].includes(t * 8 + 6)) bp[team(p)] = 20;
    L.forEach((c, k) => {
      const hh = h.map(x => x.slice()), g = gone.slice();
      hh[V.me].splice(hh[V.me].indexOf(c), 1); g[c] = 1;
      const tr = V.trick.concat([{ p: V.me, c }]);
      sum[k] += sign * (V.hand.length <= (LEVEL[level].e || 0) ? solve(hh, tr, next(V.me), t, ct, V.pts, V.won, V.declPts, bp, tally[k]) : rollout(hh, tr, next(V.me), t, ct, V.pts.slice(), V.won.slice(), V.declPts, bp, g, rnd, tally[k], LEVEL[level].r));
    });
  }
  let k = 0; const val = i => sum[i] - points(L[i], t) * 1e-3; for(let i = 1; i < L.length; i++) if(val(i) > val(k)) k = i;
  const pick = (f, tol) => { let a = -1; L.forEach((c, i) => { if(f(c) && (a < 0 || val(i) > val(a))) a = i; }); if(a >= 0 && val(a) >= val(k) - tol * n) k = a; return a >= 0 && k === a; };
  const mate = (V.me + 2) & 3, top = c => { for(let x = c + 1, s = suit(c); x < s * 8 + 8; x++) if(!gone[x] && !V.hand.includes(x)) return false; return true; };
  if(V.trick.length && V.trick[0].p === mate && suit(V.trick[0].c) === t && suit(L[0]) !== t && V.hand.length > 2){      // partner vuče adut, a ja ga nemam: bacam tako da mu to nešto kaže
    const was = thrown(V, V.me), rest = c => V.hand.filter(x => x !== c), strong = (h, s) => h.some(x => suit(x) === s && (rank(x) === 7 || (rank(x) === 3 && (gone[s * 8 + 7] || h.filter(y => suit(y) === s).length > 1))));
    pick(c => { const h = rest(c), s = suit(c), a = told(was.concat(c)).ask; return rank(c) === 7 ? backed(h, s, gone) : a === s ? strong(h, s) : !strong(h, s); }, TELL);
  }
  if(V.trick.length && rank(L[k]) === 7 && !L.some(c => suit(c) === t || suit(c) === suit(V.trick[0].c)) && team(best(V.trick, t).p) === team(V.me)) pick(c => rank(c) !== 7 || backed(V.hand, suit(c), gone), TRUE);      // asa na naš štih bacam ako imam i desetku ili kralja, da partnera ne zavaram
  if(V.trick.length) return L[k];
  if(aces.length && pick(c => aces.includes(c), V.done.length ? ACE : 1e9)) return L[k];
  const mine = pull(V, D, [next(V.me), (V.me + 3) & 3]); if(mine >= 0 && pick(c => suit(c) === t && boss(c), mine)) return L[k];      // zvao sam: vučem adute dok ih protivnici imaju, ako se to isplati
  if(foes && suit(L[k]) === t){ const ok = foeLead(V, L, D, boss, tally[k].fell > n / 2); if(!ok.includes(L[k])) pick(c => ok.includes(c) && suit(c) !== t, 1e9); else if(V.forced && big(V) < 2) pick(c => suit(c) !== t, AROUND); }
  if(mate === V.caller && V.forced && big(V) < 3 && suit(L[k]) === t && L.length > 1 && !V.shown.some(s => s.p === mate && s.cards.includes(t * 8 + 4))) pick(c => suit(c) !== t, AROUND);      // partner je zvao na musu, a dečka nije pokazao: ne izbijam mu adute, nego tražim okolo
  const sure = gave(V, mate).filter(s => ask[s]), d = thrown(V, mate), no = told(d).no, had = V.done.filter(tr => tr[0].p === V.me && suit(tr[0].c) === t).length + V.hand.filter(c => suit(c) === t).length;
  if(d.length && had > 2 && L.some(c => suit(c) === t && boss(c)) && pick(c => suit(c) === t && boss(c), RUN)) return L[k];      // imao sam barem tri aduta i još su najjači: vučem do kraja i gledam što partner baca
  if(suit(L[k]) !== t || ct !== team(V.me)){
    const low = drain(V, D); if(pick(c => low.includes(c), FORCE)) return L[k];
  }
  if(suit(L[k]) !== t || ct !== team(V.me)) if((sure.length && pick(c => sure.includes(suit(c)), CALL)) || pick(c => suit(c) !== t && ask[suit(c)], ASK)) return L[k];      // boji koju partner traži dajem prednost ako nije osjetno lošija
  if(suit(L[k]) !== t && no.includes(suit(L[k])) && !ask[suit(L[k])] && !top(L[k])) pick(c => !no.includes(suit(c)) || top(c), SKIP);      // boju kojom se partner rješavao viška ne vraćam, osim najjačom kartom
  return L[k];
}
/* Zvanje aduta: za svaku boju odigraj nasumična dijeljenja i vidi isplati li se. Vidi se samo prvih 6 karata. */
const CALL_AT = 10;
/* Ruka s kojom se zove i bez dečka i devetke: dosta aduta uz asa ili zvanje, ili tri aduta uz par asova. */
function goodHand(hand, t){
  const n = hand.filter(c => suit(c) === t).length, aces = hand.filter(c => rank(c) === 7 && suit(c) !== t).length;
  const top = hand.some(c => suit(c) === t && [2, 4, 7].includes(rank(c))), decl = findDecl(hand).length > 0;
  return n >= 5 || (n === 4 && (aces > 0 || decl || top)) || (n === 3 && (aces >= 2 || (decl && (aces > 0 || top))));
}
function chooseBid(hand, me, first, mustCall, level = 3, rnd = Math.random, callAt = CALL_AT){
  const N = LEVEL[level].b, V = { me, hand, caller: -1, trump: -1 }, seen = new Uint8Array(32), need = [8, 8, 8, 8], sum = [0, 0, 0, 0]; need[me] = 2;
  for(const c of hand) seen[c] = 1;
  const D = { no: Array.from({ length: 4 }, () => new Uint8Array(32)), seen, known: new Int8Array(32).fill(-1) };
  for(let i = 0; i < N; i++){
    const h = sample(V, D, need, rnd), decl = h.map(findDecl), w = declWinner(decl, first), dp = [0, 0];
    if(w >= 0) dp[team(w)] = Math.min(300, sumDecl(decl, team(w)));
    for(let t = 0; t < 4; t++){
      if(!hand.some(c => suit(c) === t)){ sum[t] = -1e9; continue; }
      const bp = [0, 0]; for(let p = 0; p < 4; p++) if(h[p].includes(t * 8 + 5) && h[p].includes(t * 8 + 6)) bp[team(p)] = 20;
      sum[t] += (team(me) ? -1 : 1) * rollout(h.map(x => x.slice()), [], first, t, team(me), [0, 0], [0, 0], dp, bp, new Uint8Array(32), rnd);
    }
  }
  const t = sum.indexOf(Math.max(...sum)); if(mustCall || sum[t] / N > callAt) return t;
  const good = [0, 1, 2, 3].filter(s => goodHand(hand, s)); return good.length ? good.reduce((a, b) => sum[b] > sum[a] ? b : a) : -1;
}

const api = { solve, rollout, FOUR, shuffle, fair, topRun, gave, backed, dry, drain, FORCE, pull, foeTrumps, foeLead, cutLow, L, setLang: x => { lang = x; }, get SUITS(){ return L(SUITS, EN.SUITS); }, get SUITS_ACC(){ return L(SUITS_ACC, EN.SUITS_ACC); }, get RANKS(){ return L(RANKS, EN.RANKS); }, suit, rank, team, next, points, power, cardName, best, legal, whyIllegal, findDecl, declWinner, sumDecl, settle,
  newGame, nextGame, matchOver, deal, canPass, bid, declare, isBela, play, endTrick, nextDeal, turned, seatView, allowed, LEVEL, view, deduce, asks, told, chooseCard, chooseBid, goodHand };
if(typeof module !== "undefined") module.exports = api; else root.Bela = api;
})(typeof self !== "undefined" ? self : this);
