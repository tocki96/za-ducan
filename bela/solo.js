/* Bela u kojoj svatko igra za sebe: u dvoje ("2"), u troje ("3") i otvorena u dvoje ("o"). Pravila karata, štiha i zvanja su u engine.js.
   Igrači: 0 = ti, dalje udesno. Stanje je isto kao u engine.js, samo su bodovi po igraču, a ne po strani.
   U dvoje:   6 karata, zove se adut, pa još 4. Dvanaest karata ne igra.
   U troje:   zove prvi do djelitelja i ne smije dalje; uzme 6 karata, ostali 4, pa dvije odbaci među svoje štihove.
   Otvorena:  osam skrivenih karata, na njima osam otkrivenih. Kad štih prođe, okrene se karta ispod odigrane.
              Zvanja se zovu cijelo dijeljenje, čim su karte otkrivene: kad je igrač na redu, prije nego što baci kartu. Vrijede obojici i zbrajaju se. */
(function(root){
"use strict";
const B = typeof module === "object" && module.exports ? require("./engine.js") : root.Bela;
const { suit, rank, points, power, best, legal, findDecl, shuffle, LEVEL, FOUR } = B;
const MODE = { 2: { n: 2, tricks: 10, at: [0, 2] }, 3: { n: 3, tricks: 10, at: [0, 1, 3] }, o: { n: 2, tricks: 16, at: [0, 2] } };      // at: mjesto za stolom (0 dolje, 1 desno, 2 gore, 3 lijevo)
const ACE = 60;
const zeros = n => Array(n).fill(0), lists = n => Array.from({ length: n }, () => []), next = (S, p) => (p + 1) % S.n;
const total = d => d.reduce((s, x) => s + x.v, 0);

/* ---------- tijek igre ---------- */
/* Meč je do tri dobivene partije, uz dvije više od drugoga. */
const matchOver = m => { const [a, b] = m.slice().sort((x, y) => y - x); return a >= 3 && a - b >= 2; };
function newGame(mode, target = 701, dealer = Math.floor(B.fair() * MODE[mode].n), match){
  const n = MODE[mode].n, S = { v: 2, mode, n, target, match: match ? match.slice() : zeros(n), scores: zeros(n), history: [], past: [], dealer, phase: "" };
  deal(S); return S;
}
function nextGame(S, target){
  const done = matchOver(S.match), N = newGame(S.mode, target, next(S, S.dealer), done ? null : S.match);
  if(!done) N.past = (S.past || []).concat({ t: S.target, f: S.scores.slice(), h: S.history });
  return N;
}
function deal(S, rnd){
  const n = S.n, d = shuffle(Array.from({ length: 32 }, (_, i) => i), rnd || B.fair), cut = k => d.splice(0, k), first = next(S, S.dealer);
  if(S.mode === "o"){ S.down = [cut(8), cut(8)]; S.up = [cut(8), cut(8)]; S.hands = S.up.map(h => h.slice()); S.talon = lists(n); }
  else { S.hands = lists(n).map(() => cut(6)); S.talon = lists(n).map((_, p) => cut(S.mode === "3" && p === first ? 6 : 4)); }
  if(S.mode === "o") S.skip = lists(n);                    // zvanja koja je igrač odlučio još ne zvati
  Object.assign(S, { phase: "bid", first, turn: first, bids: [], trump: -1, caller: -1, tossed: [], trick: [], done: [], moved: [],
    pts: zeros(n), won: zeros(n), decl: lists(n), declW: -1, declO: null, bela: -1, original: null, result: null, winner: -1 });
}
const nextDeal = S => { S.dealer = next(S, S.dealer); deal(S); };
const canPass = S => S.mode !== "3" && S.turn !== S.dealer;
function bid(S, t){                              // t = boja ili -1 za "dalje"
  if(S.phase !== "bid" || (t < 0 && !canPass(S))) throw Error("nedopušteno zvanje aduta");
  S.bids.push({ p: S.turn, t });
  if(t < 0){ S.turn = next(S, S.turn); return; }
  S.trump = t; S.caller = S.turn; S.hands = S.hands.map((h, p) => h.concat(S.talon[p])); S.talon = lists(S.n);
  if(S.mode === "3") S.phase = "toss"; else ready(S);
}
function ready(S){ S.original = S.hands.map(h => h.slice()); S.phase = S.mode === "o" ? "play" : "declare"; S.turn = S.first; S.asked = 0; }
/* Zvanja u otvorenoj. Ista karta ne može u dva niza, ali smije u niz i u četiri iste, kao i inače. d.k: 1000 i više je četiri iste. */
const inRun = decl => decl.filter(d => d.k < 1000).flatMap(d => d.cards), fresh = (hand, decl) => {
  const used = inRun(decl);
  return findDecl(hand).filter(d => d.k > 999 && !decl.some(x => x.k === d.k)).concat(findDecl(hand.filter(c => !used.includes(c))).filter(d => d.k < 1000)).sort((a, b) => b.v - a.v || b.k - a.k);
};
const tag = d => d.cards.join();
/* offers: sve što igrač p sada može zvati; asks: samo ono što još nije odgodio. Domaćin sa starijom verzijom ne šalje skip, pa se tamo ne nudi ništa. */
const offers = (S, p) => S.mode === "o" && S.phase === "play" && S.skip ? fresh(S.hands[p], S.decl[p]) : [];
const asks = (S, p) => offers(S, p).filter(d => !S.skip[p].includes(tag(d)));
/* Igrač na redu zove (yes) ili odgađa. c: samo zvanja s tom kartom, i ona odgođena. Vraća što je zvao. */
const melds = (S, p, c) => c >= 0 ? offers(S, p).filter(d => d.cards.includes(c)) : asks(S, p);
function meld(S, yes, c = -1){
  const p = S.turn, ds = melds(S, p, c); if(!ds.length) throw Error("nema zvanja");
  if(!yes){ S.skip[p] = S.skip[p].concat(ds.map(tag)); return []; }
  S.decl[p] = S.decl[p].concat(ds);
  if(ds.some(d => d.v === 1001)){ S.declW = p; S.phase = "over"; S.winner = p; S.scores[p] = Math.max(S.scores[p], S.target); }
  return ds;
}
/* Partija spremljena u verziji do 2.9, dok su se zvanja u otvorenoj gledala samo na početku. */
function renew(S){ if(S.mode === "o" && !S.skip){ S.skip = lists(S.n); if(S.phase === "declare"){ S.decl = lists(S.n); S.phase = "play"; S.turn = S.first; } } return S; }
function toss(S, cs){                            // u troje: zvač odbacuje dvije karte, a njihovi bodovi su njegovi
  const h = S.hands[S.turn];
  if(S.phase !== "toss" || cs.length !== 2 || cs[0] === cs[1] || !cs.every(c => h.includes(c))) throw Error("nedopušteno odbacivanje");
  S.tossed = cs.slice(); S.hands[S.turn] = h.filter(c => !cs.includes(c)); ready(S);
}
/* Najjače zvanje odlučuje, a vrijede samo zvanja tog igrača. Kod jednakog je jači onaj koji je prije na redu. */
function declWinner(S, decl, first){
  let w = -1;
  for(let i = 0, p = first; i < S.n; i++, p = next(S, p)){ const d = decl[p][0], b = w < 0 ? null : decl[w][0]; if(d && (!b || d.v > b.v || (d.v === b.v && d.k > b.k))) w = p; }
  return w;
}
function declare(S, yes){
  if(S.phase !== "declare") throw Error("nije vrijeme za zvanja");
  S.decl[S.turn] = yes ? findDecl(S.hands[S.turn]) : []; S.turn = next(S, S.turn);
  if(++S.asked < S.n) return;
  const w = S.declW = declWinner(S, S.decl, S.first);
  if(w >= 0){
    const o = declWinner(S, S.decl.map((d, p) => p === w ? [] : d), S.first);
    if(o >= 0 && S.decl[o][0].v === S.decl[w][0].v) S.declO = { p: o, same: S.decl[o][0].k === S.decl[w][0].k };
  }
  S.turn = S.first; S.phase = "play";
  if(w >= 0 && S.decl[w][0].v === 1001){ S.phase = "over"; S.winner = w; S.scores[w] = Math.max(S.scores[w], S.target); }
}
const isBela = (S, c) => S.bela < 0 && suit(c) === S.trump && (rank(c) === 5 || rank(c) === 6) && S.hands[S.turn].includes(S.trump * 8 + 11 - rank(c));
function play(S, c, call = true){
  const p = S.turn, h = S.hands[p];
  if(S.phase !== "play" || !legal(h, S.trick, S.trump).includes(c)) throw Error("nedopuštena karta");
  const said = call && isBela(S, c); if(said) S.bela = p;
  h.splice(h.indexOf(c), 1); S.trick.push({ p, c });
  if(S.mode === "o"){ const i = S.up[p].indexOf(c); S.up[p][i] = -1; S.moved.push({ p, i }); }
  if(S.trick.length === S.n) S.phase = "trick"; else S.turn = next(S, p);
  return said;
}
function endTrick(S){
  const w = best(S.trick, S.trump).p, M = MODE[S.mode];
  S.pts[w] += S.trick.reduce((s, x) => s + points(x.c, S.trump), 0); S.won[w]++; S.done.push(S.trick); S.trick = []; S.turn = w; S.phase = "play";
  for(const { p, i } of S.moved){ const c = S.down[p][i]; if(c >= 0){ S.up[p][i] = c; S.down[p][i] = -1; S.hands[p].push(c); } }
  S.moved = [];
  if(S.done.length < M.tricks) return w;
  S.pts[w] += 10;
  const own = f => zeros(S.n).map((_, p) => f(p)), r = S.result = settle(S.pts, own(p => p === S.caller ? S.tossed.reduce((s, c) => s + points(c, S.trump), 0) : 0), S.won,
    own(p => S.mode === "o" || p === S.declW ? total(S.decl[p]) : 0), own(p => p === S.bela ? 20 : 0), S.caller, M.tricks);
  S.scores = S.scores.map((s, i) => s + r.final[i]); S.history.push({ f: r.final, fell: r.fell, caller: S.caller, trump: S.trump });
  const top = Math.max(...S.scores);
  if(top >= S.target && S.scores.filter(x => x === top).length === 1){ S.phase = "over"; S.winner = S.scores.indexOf(top); } else S.phase = "score";
  return w;
}
/* Zvač mora imati više od svih ostalih zajedno. Kad padne, piše 0: u dvoje sve ide drugome, a u troje ostali pišu samo svoje.
   Štiglja (svi štihovi) nosi još 90 i sve što su drugi imali u zvanjima. */
function settle(tricks, tossed, won, decl, bela, caller, all){
  const n = tricks.length, sweep = won.indexOf(all), raw = tricks.map((x, i) => x + tossed[i] + decl[i] + bela[i] + (sweep === i ? 90 : 0)), sum = raw.reduce((a, b) => a + b, 0);
  const fell = sweep >= 0 ? sweep !== caller : raw[caller] <= sum - raw[caller];
  let final = raw.slice(); if(sweep >= 0) final = raw.map((_, i) => i === sweep ? sum : 0); else if(fell) final = raw.map((x, i) => i === caller ? 0 : n === 2 ? sum : x);
  return { tricks: tricks.slice(), tossed: tossed.slice(), decl: decl.slice(), bela: bela.slice(), sweep, raw, final, fell, caller };
}

/* ---------- igra na više mobitela ----------
   Stol kako ga vidi igrač k (on je tada 0): tuđe karte, neotkrivene karte i ono što je zvač odbacio ne šalju se, nego samo koliko ih je. */
function seatView(S, k, all){
  const n = S.n, seat = p => p < 0 ? p : (p - k + n) % n, rot = a => B.turned(a, k), cards = tr => tr.map(x => ({ p: seat(x.p), c: x.c })), R = S.result, open = S.mode === "o";
  const log = x => ({ f: rot(x.f), fell: x.fell, caller: seat(x.caller), trump: x.trump });
  return { v: 2, mode: S.mode, n, target: S.target, phase: S.phase, trump: S.trump, dealer: seat(S.dealer), first: seat(S.first), turn: seat(S.turn), caller: seat(S.caller), declW: seat(S.declW), bela: seat(S.bela), winner: seat(S.winner),
    match: rot(S.match), scores: rot(S.scores), pts: rot(S.pts), won: rot(S.won), bids: S.bids.map(b => ({ p: seat(b.p), t: b.t })), trick: cards(S.trick), done: S.done.filter(tr => all || best(tr, S.trump).p === k).map(cards),
    hands: rot(S.hands).map((h, i) => i && !open && !all ? h.map(() => -1) : h.slice()), talon: rot(S.talon).map(h => all ? h.slice() : h.map(() => -1)), tossed: all || S.caller === k ? S.tossed.slice() : [],
    up: open ? rot(S.up).map(h => h.slice()) : undefined, down: open ? rot(S.down).map(h => h.map(c => all || c < 0 ? c : 99)) : undefined,             // 99: ispod je karta, ali ne piše koja
    declO: S.declO && { p: seat(S.declO.p), same: S.declO.same }, decl: rot(S.decl.map((d, p) => all || open || p === S.declW ? d : [])), skip: open ? lists(n).map((x, i) => i && !all ? x : S.skip[(i + k) % n].slice()) : undefined,
    ...(all ? { original: S.original && rot(S.original), asked: S.asked, counted: S.counted, moved: S.moved.map(x => ({ p: seat(x.p), i: x.i })) } : {}), history: S.history.map(log), past: (S.past || []).map(g => ({ t: g.t, f: rot(g.f), h: g.h.map(log) })),
    result: R && { tricks: rot(R.tricks), tossed: rot(R.tossed), decl: rot(R.decl), bela: rot(R.bela), raw: rot(R.raw), final: rot(R.final), sweep: seat(R.sweep), fell: R.fell, caller: seat(R.caller) } };
}
/* Smije li igrač p sada povući potez a? */
function allowed(S, p, a){
  if(!a || S.turn !== p) return false;
  if(a.k === "bid") return S.phase === "bid" && Number.isInteger(a.t) && a.t >= -1 && a.t < 4 && (a.t >= 0 || canPass(S));
  if(a.k === "toss") return S.phase === "toss" && Array.isArray(a.cs) && a.cs.length === 2 && a.cs[0] !== a.cs[1] && a.cs.every(c => S.hands[p].includes(c));
  if(a.k === "decl") return S.phase === "declare";
  if(a.k === "call") return melds(S, p, Number.isInteger(a.c) ? a.c : -1).length > 0;
  return a.k === "play" && S.phase === "play" && legal(S.hands[p], S.trick, S.trump).includes(a.c);
}

/* ---------- računalni igrač ----------
   Kao i u četvero, zna samo ono što zna i čovjek: svoje karte, odigrane štihove, pokazana zvanja, a u otvorenoj i sve otkrivene karte. */
function view(S, p){
  return { me: p, mode: S.mode, n: S.n, first: S.first, must: !canPass(S), hand: S.hands[p].slice(), trump: S.trump, caller: S.caller, trick: S.trick.slice(), done: S.done, pts: S.pts.slice(), won: S.won.slice(), bela: S.bela,
    shown: S.declW < 0 ? [] : [{ p: S.declW, cards: S.decl[S.declW].flatMap(d => d.cards) }], decl: zeros(S.n).map((_, q) => S.mode === "o" || q === S.declW ? total(S.decl[q]) : 0), called: S.mode === "o" ? S.decl.map(d => d.slice()) : null, tossed: S.caller === p ? S.tossed.slice() : [],
    size: S.hands.map(h => h.length), moved: S.moved.slice(), up: S.mode === "o" ? S.up.map(h => h.slice()) : null, down: S.mode === "o" ? S.down.map(h => h.map(c => c >= 0)) : null };
}
/* Vrijednost karte koje se rješavam: manje je bolje. */
const cost = (c, t) => points(c, t) * 4 + (suit(c) === t ? 30 : 0) + power(c, t) % 100 / 10;
const least = (a, f) => a.reduce((b, c) => f(c) < f(b) ? c : b);
/* Brzo pravilo za jedan potez u zatvorenoj igri; gone označava karte koje više nitko nema. */
function quick(hand, trick, t, me, caller, n, gone){
  const L = legal(hand, trick, t); if(L.length === 1) return L[0];
  const master = c => { const s = suit(c), pw = power(c, t); for(let x = s * 8; x < s * 8 + 8; x++) if(!gone[x] && power(x, t) > pw) return false; return true; };
  const low = a => least(a, c => cost(c, t)), fat = a => least(a, c => (suit(c) === t ? 15 : 0) - points(c, t));
  if(!trick.length){
    const mine = L.filter(c => suit(c) === t); let out = -mine.length; for(let x = t * 8; x < t * 8 + 8; x++) if(!gone[x]) out++;
    if(out > 0 && me === caller){ const m = mine.find(master); if(m !== undefined) return m; }
    const m = L.filter(c => suit(c) !== t && master(c)); if(m.length) return fat(m);
    return out > 0 && me === caller && mine.length > 2 ? low(mine) : low(L);
  }
  const b = best(trick, t), win = L.filter(c => (suit(c) === suit(trick[0].c) || suit(c) === t) && power(c, t) > power(b.c, t));
  if(!win.length) return low(L);
  if(trick.length === n - 1) return fat(win);
  const m = win.filter(master); return low(m.length ? m : win);
}
/* Isto za otvorenu igru: vidi se što drugi ima otkriveno, pa se gleda njegov najbolji odgovor. Vrijednost je iz kuta onoga tko igra. */
const hold = (c, t) => suit(c) === t ? 4 + points(c, t) * .5 : rank(c) === 7 ? 5 : rank(c) === 3 ? 3 : power(c, t) * .2;
function answer(hand, c, t){                     // najbolji odgovor na kartu c: [karta, vrijednost]
  let k = -1, v = -1e9;
  for(const r of legal(hand, [{ c }], t)){ const s = points(c, t) + points(r, t), x = ((suit(r) === suit(c) || suit(r) === t) && power(r, t) > power(c, t) ? s : -s) - hold(r, t); if(x > v){ v = x; k = r; } }
  return [k, v];
}
function openQuick(h, me, trick, t){
  if(trick.length) return answer(h[me], trick[0].c, t)[0];
  return least(h[me], c => answer(h[1 - me], c, t)[1] + hold(c, t));
}
/* Otvorena: koliko u zvanju donosi upravo otkrivena karta c. used su karte koje su već u nekom nizu. */
function gain(h, used, c){
  const s = suit(c) * 8, free = x => !used[x] && h.includes(x); let a = c, b = c, v = 0; while(a > s && free(a - 1)) a--; while(b < s + 7 && free(b + 1)) b++;
  if(b - a > 1){ v = [20, 50, 100][Math.min(b - a, 4) - 2]; for(let x = a; x <= b; x++) used[x] = 1; }
  return v + (FOUR[rank(c)] && [0, 8, 16, 24].every(x => h.includes(x + rank(c))) ? FOUR[rank(c)] : 0);
}
/* Odigra dijeljenje do kraja brzim pravilom i vrati koliko je igrač me bolji od prosjeka ostalih. W: h, down (samo otvorena), up, trick, turn, pts, won, gone. */
function rollout(V, W, t, caller, dp, bp, tossed, rnd, tally){
  const { n, me, mode } = V, all = MODE[mode].tricks, open = mode === "o", used = open ? W.used.slice() : null; if(open){ dp = dp.slice(); bp = bp.slice(); } let { trick, turn } = W, done = W.won.reduce((a, b) => a + b, 0), moved = W.moved || [];
  while(done < all){
    while(trick.length < n){
      let c;
      if(rnd() < .06){ const L = legal(W.h[turn], trick, t); c = L[Math.floor(rnd() * L.length)]; }
      else c = open ? openQuick(W.h, turn, trick, t) : quick(W.h[turn], trick, t, turn, caller, n, W.gone);
      W.h[turn].splice(W.h[turn].indexOf(c), 1); W.gone[c] = 1; trick.push({ p: turn, c });
      if(open){ const i = W.up[turn].indexOf(c); W.up[turn][i] = -1; moved.push({ p: turn, i }); }
      turn = (turn + 1) % n;
    }
    turn = best(trick, t).p; for(const x of trick) W.pts[turn] += points(x.c, t);
    for(const { p, i } of moved){ const c = W.down[p][i]; if(c >= 0){ W.up[p][i] = c; W.down[p][i] = -1; W.h[p].push(c); dp[p] += gain(W.h[p], used, c); if(suit(c) === t && (rank(c) === 5 || rank(c) === 6) && W.h[p].includes(t * 8 + 11 - rank(c))) bp[p] = 20; } }
    W.won[turn]++; done++; trick = []; moved = []; if(done === all) W.pts[turn] += 10;
  }
  const r = settle(W.pts, tossed, W.won, dp, bp, caller, all), f = r.final; if(tally && r.fell) tally.fell++; return f[me] * (1 + 1 / (n - 1)) - f.reduce((a, b) => a + b, 0) / (n - 1);
}
/* Nasumična, ali moguća podjela karata koje ne vidim. need: koliko koji igrač treba; ostatak ne igra ili ga je odbacio zvač. */
function sample(V, D, need, rnd){
  const free = []; for(let c = 0; c < 32; c++) if(!D.seen[c]) free.push(c);
  const n = V.n, out = free.length - need.reduce((a, b) => a + b, 0);
  for(let tries = 0; tries < 60; tries++){
    const strict = tries < 50, h = lists(n + 1), left = need.concat(out); let ok = true;
    const opts = c => D.known[c] >= 0 ? [D.known[c]] : left.map((_, p) => p).filter(p => need[p] || p === n ? left[p] && !(strict && p < n && D.no[p][c]) : false);
    for(const [c, o] of shuffle(free.slice(), rnd).map(c => [c, opts(c)]).sort((a, b) => a[1].length - b[1].length)){
      let sum = 0; const w = o.map(p => { let x = left[p]; if(V.caller >= 0){ if(p === V.caller && suit(c) === V.trump) x *= 2; if(D.dry && D.dry.some(d => d.p === p && d.s === suit(c) && rank(c) !== 7)) x *= .1; if(p === n && V.mode === "3") x *= suit(c) === V.trump ? .05 : rank(c) === 7 ? .1 : 1; } sum += x; return x; });
      if(!(sum > 0)){ ok = false; break; }
      let r = rnd() * sum, i = 0; while(i < w.length - 1 && (r -= w[i]) >= 0) i++;
      if(!left[o[i]]){ ok = false; break; }
      h[o[i]].push(c); left[o[i]]--;
    }
    if(ok) return h;
  }
  return null;
}
/* Otvorena: skrivene karte su sve koje se još nisu vidjele, u nasumičnom rasporedu. */
function hidden(V, rnd){
  const seen = new Uint8Array(32); for(const h of V.up) for(const c of h) if(c >= 0) seen[c] = 1; for(const tr of V.done.concat([V.trick])) for(const x of tr) seen[x.c] = 1;
  const free = []; for(let c = 0; c < 32; c++) if(!seen[c]) free.push(c); shuffle(free, rnd);
  return V.down.map(d => d.map(x => x ? free.pop() : -1));
}
const none = () => ({ no: Array.from({ length: 4 }, () => new Uint8Array(32)), seen: new Uint8Array(32), known: new Int8Array(32).fill(-1) });
const clock = () => typeof performance !== "undefined" ? performance.now() : Date.now();
const copy = a => a.map(x => x.slice()), alone = p => p;

function chooseCard(V, level = 3, ms = 250, rnd = Math.random){
  const t = V.trump, n = V.n, open = V.mode === "o", D = open ? null : B.deduce(V), gone = new Uint8Array(32), foe = !open && !V.trick.length && V.me !== V.caller; let L = legal(V.hand, V.trick, t);
  for(const tr of V.done.concat([V.trick])) for(const x of tr) gone[x.c] = 1;
  const boss = c => { for(let x = t * 8; x < t * 8 + 8; x++) if(!gone[x] && !V.hand.includes(x) && power(x, t) > power(c, t)) return false; return true; };
  if(foe) L = B.foeLead(V, L, D, boss);                 // zvaču ne podigravam adut, isto pravilo kao u četvero; u otvorenoj se karte vide, pa odlučuje procjena
  if(!open) L = B.cutLow(V, L, p => V.me === V.caller || p === V.caller);      // u troje suigraču protiv zvača smijem dati bodove
  if(L.length === 1) return L[0];
  if(D){ for(const c of V.tossed) D.seen[c] = gone[c] = 1; D.dry = B.dry(V, alone); }
  const sum = L.map(() => 0), tally = L.map(() => ({ fell: 0 })), end = clock() + ms; let runs = 0;
  const need = V.size.map((x, p) => p === V.me ? 0 : x), decl = V.decl.slice(), used = new Uint8Array(32);
  if(open) V.up.forEach((u, p) => { const x = fresh(u.filter(c => c >= 0), V.called[p]); decl[p] += Math.min(300, total(x)); for(const c of inRun(V.called[p].concat(x))) used[c] = 1; });      // i ono što se vidi, a još nije zvano
  for(let i = 0; i < LEVEL[level].n && (i < 4 || clock() < end); i++){
    let h, down; if(open){ h = V.up.map(u => u.filter(c => c >= 0)); down = hidden(V, rnd); } else { h = sample(V, D, need, rnd); if(!h) break; h[V.me] = V.hand.slice(); }
    runs++; const bp = zeros(n); if(V.bela >= 0) bp[V.bela] = 20; else for(let p = 0; p < n; p++) if(h[p].includes(t * 8 + 5) && h[p].includes(t * 8 + 6)) bp[p] = 20;
    const tossed = zeros(n); if(V.mode === "3") tossed[V.caller] = (V.caller === V.me ? V.tossed : h[n]).reduce((s, c) => s + points(c, t), 0);
    L.forEach((c, k) => {
      const W = { h: copy(h), trick: V.trick.concat([{ p: V.me, c }]), turn: (V.me + 1) % n, pts: V.pts.slice(), won: V.won.slice(), gone: gone.slice() };
      W.h[V.me].splice(W.h[V.me].indexOf(c), 1); W.gone[c] = 1;
      if(open){ W.used = used; W.up = copy(V.up); W.down = copy(down); const i = V.up[V.me].indexOf(c); W.up[V.me][i] = -1; W.moved = V.moved.concat({ p: V.me, i }); }
      sum[k] += rollout(V, W, t, V.caller, decl, bp, tossed, rnd, tally[k]);
    });
  }
  let k = 0; const val = i => sum[i] - points(L[i], t) * 1e-3; for(let i = 1; i < L.length; i++) if(val(i) > val(k)) k = i;
  if(foe && suit(L[k]) === t){ const ok = B.foeLead(V, L, D, boss, tally[k].fell > runs / 2); if(!ok.includes(L[k])) k = L.map((_, i) => i).filter(i => ok.includes(L[i])).reduce((a, b) => val(b) > val(a) ? b : a); }
  if(!open && !V.trick.length) for(const c of B.topRun(V)){ const a = L.indexOf(c); if(!V.done.length || val(a) >= val(k) - ACE * runs) return c; }      // niz do asa: as ide odmah
  if(!open){                                            // zvao sam: vučem adute dok ih protivnici imaju, ako se to isplati; u otvorenoj se karte vide, pa odlučuje procjena
    const tol = B.pull(V, D, zeros(n).map((_, p) => p).filter(p => p !== V.me)), a = tol < 0 ? [] : L.map((_, i) => i).filter(i => suit(L[i]) === t && boss(L[i])); if(a.length){ const x = a.reduce((i, j) => val(j) > val(i) ? j : i); if(val(x) >= val(k) - tol * runs) return L[x]; }
  }
  if(!open && !V.trick.length && (suit(L[k]) !== t || V.caller !== V.me)){       // kome je na mojeg asa pala desetka, nema više te boje: neka troši adut
    const low = B.drain(V, D, alone).map(c => L.indexOf(c)).filter(a => a >= 0); if(low.length){ const a = low.reduce((x, y) => val(y) > val(x) ? y : x); if(val(a) >= val(k) - B.FORCE * runs) return L[a]; }
  }
  return L[k];
}
/* Koje bih dvije karte odbacio: aduti i asevi ostaju, a nezaštićena desetka radije ide u moje bodove. */
function dump(hand, t){
  const w = c => { const k = hand.filter(x => suit(x) === suit(c)).length; return suit(c) === t ? 100 + power(c, t) : rank(c) === 7 ? 60 : rank(c) === 3 ? (k === 1 ? -5 : 8) : points(c, t) + power(c, t) * .1 - (k < 3 ? 2 : 0); };
  return hand.slice().sort((a, b) => w(a) - w(b)).slice(0, 2);
}
const start = V => ({ pts: zeros(V.n), won: zeros(V.n), trick: [], turn: V.first, gone: new Uint8Array(32) });
function extras(V, h, t){                        // zvanja i bela koje bi takva podjela donijela
  const decl = h.slice(0, V.n).map(findDecl), w = declWinner(V, decl, V.first);
  return [zeros(V.n).map((_, p) => p === w || V.mode === "o" ? Math.min(300, total(decl[p])) : 0), zeros(V.n).map((_, p) => h[p].includes(t * 8 + 5) && h[p].includes(t * 8 + 6) ? 20 : 0)];
}
const CALL_AT = { 2: 10 };                        // u dvoje zovem ako procjena kaže da sam bolji barem za toliko
function chooseBid(V, level = 3, rnd = Math.random, callAt = CALL_AT[V.mode]){
  const N = LEVEL[level].b, { me, n } = V, mine = zeros(4), his = zeros(4), D = none(); for(const c of V.hand) D.seen[c] = 1;
  const has = (h, t) => h.some(c => suit(c) === t);
  for(let i = 0; i < N; i++){
    if(V.mode === "o"){
      const down = hidden(V, rnd), h = V.up, used = new Uint8Array(32); for(const c of inRun(h.flatMap(findDecl))) used[c] = 1;
      for(let t = 0; t < 4; t++) for(const who of V.must ? [me] : [me, 1 - me]){
        const [dp, bp] = extras(V, h, t), W = Object.assign(start(V), { h: copy(h), up: copy(h), down: copy(down), used }), x = rollout(V, W, t, who, dp, bp, zeros(n), rnd); if(who === me) mine[t] += x; else his[t] -= x;
      }
      continue;
    }
    const got = V.mode === "3" ? 6 : 4, need = zeros(n).map((_, p) => p === me ? got : 10), h = sample(V, D, need, rnd); if(!h) break;
    h[me] = V.hand.concat(h[me]);
    for(let t = 0; t < 4; t++){
      if(!has(V.hand, t)){ mine[t] = -1e9; continue; }
      const g = copy(h), tossed = zeros(n); if(V.mode === "3"){ const x = dump(g[me], t); g[me] = g[me].filter(c => !x.includes(c)); tossed[me] = x.reduce((s, c) => s + points(c, t), 0); }
      const [dp, bp] = extras(V, g, t); mine[t] += rollout(V, Object.assign(start(V), { h: g.slice(0, n) }), t, me, dp, bp, tossed, rnd);
    }
  }
  const t = mine.indexOf(Math.max(...mine)); if(V.must) return t;
  return V.mode === "o" ? mine[t] >= -Math.max(...his) ? t : -1 : mine[t] / N > callAt ? t : -1;      // otvorena: vidim i što bi zvao on
}
function chooseToss(V, level = 3, ms = 400, rnd = Math.random){
  const t = V.trump, D = none(); for(const c of V.hand) D.seen[c] = 1;
  const cand = V.hand.filter(c => suit(c) !== t && rank(c) !== 7); if(cand.length < 2) return dump(V.hand, t);
  const pairs = cand.flatMap((a, i) => cand.slice(i + 1).map(b => [a, b])), sum = pairs.map(() => 0), need = zeros(V.n).map((_, p) => p === V.me ? 0 : 10), end = clock() + ms;
  for(let i = 0; i < LEVEL[level].b && (i < 4 || clock() < end); i++){
    const h = sample(V, D, need, rnd); if(!h) break;
    pairs.forEach((x, k) => { const g = copy(h); g[V.me] = V.hand.filter(c => !x.includes(c)); const [dp, bp] = extras(V, g, t), z = zeros(V.n); z[V.me] = points(x[0], t) + points(x[1], t);
      sum[k] += rollout(V, Object.assign(start(V), { h: g.slice(0, V.n) }), t, V.me, dp, bp, z, rnd); });
  }
  return pairs[sum.indexOf(Math.max(...sum))];
}

const api = { MODE, newGame, nextGame, matchOver, deal, nextDeal, canPass, bid, toss, declare, isBela, offers, asks, melds, meld, renew, play, endTrick, settle, seatView, allowed, view, chooseCard, chooseBid, chooseToss };
if(typeof module === "object" && module.exports) module.exports = api; else root.BelaSolo = api;
})(typeof self === "undefined" ? this : self);
