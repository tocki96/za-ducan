/* Provjera igara u kojima svatko igra za sebe (solo.js): node bela/test-solo.js [broj partija] [2 | 3 | o]. Pokreće je i test.js. */
const assert = require("assert"), B = require("./engine.js"), G = require("./solo.js"), eq = assert.deepStrictEqual;
const C = s => { const [b, r] = s.split(" "); return "HBZŽ".indexOf(b) * 8 + ["7", "8", "9", "10", "D", "Q", "K", "A"].indexOf(r); }, cs = s => s.split(",").map(x => C(x.trim()));
const [n, only] = [+process.argv[2] || 20, process.argv[3]];

// bodovanje: u troje zvač piše 0, a ostali samo svoje; u dvoje sve ide drugome; treba više od svih ostalih zajedno
const f = (tr, toss, won, decl, bela, c, all) => { const r = G.settle(tr, toss, won, decl, bela, c, all); return [r.final, r.fell]; };
eq(f([162, 0], [0, 0], [10, 0], [0, 270], [0, 0], 0, 10), [[522, 0], false]);       // tko nosi sve štihove, ne može pasti
eq(f([70, 50, 32], [10, 0, 0], [4, 3, 3], [0, 0, 0], [0, 0, 0], 0, 10), [[0, 50, 32], true]);
eq(f([72, 50, 30], [10, 0, 0], [4, 3, 3], [0, 0, 0], [0, 0, 0], 0, 10), [[82, 50, 30], false]);
eq(f([71, 50, 31], [10, 0, 0], [4, 3, 3], [0, 0, 0], [0, 0, 0], 0, 10), [[0, 50, 31], true]);                 // 81 : 81 je pad
eq(f([80, 52, 30], [0, 0, 0], [4, 3, 3], [0, 50, 0], [20, 0, 0], 0, 10), [[0, 102, 30], true]);                // zvačeva bela propada, tuđe zvanje ostaje njegovo
eq(f([60, 50], [0, 0], [5, 5], [0, 20], [0, 0], 0, 10), [[0, 130], true]); eq(f([60, 50], [0, 0], [5, 5], [0, 20], [20, 0], 0, 10), [[80, 70], false]);
eq(f([0, 162, 0], [0, 0, 0], [0, 10, 0], [20, 0, 0], [0, 0, 0], 0, 10), [[0, 272, 0], true]); eq(f([152, 0, 0], [10, 0, 0], [10, 0, 0], [0, 0, 50], [0, 0, 0], 0, 10), [[302, 0, 0], false]);
eq([[3, 0, 0], [3, 2, 0], [4, 2, 1], [2, 1, 0], [3, 1], [3, 2], [4, 2]].map(G.matchOver), [true, false, true, false, true, false, true]);

// u troje zove prvi do djelitelja i ne smije dalje; uzme šest, odbaci dvije, a štihovi i odbačeno zajedno su 162
{
  const S = G.newGame("3", 701, 2); eq([S.first, S.turn, G.canPass(S), S.talon.map(x => x.length)], [0, 0, false, [6, 4, 4]]); assert.throws(() => G.bid(S, -1));
  G.bid(S, 1); eq([S.phase, S.hands.map(x => x.length)], ["toss", [12, 10, 10]]); const h = S.hands[0].slice();
  assert.throws(() => G.toss(S, [h[0], h[0]])); assert.throws(() => G.toss(S, [h[0]])); assert.throws(() => G.toss(S, [h[0], S.hands[1][0]]));
  G.toss(S, [h[0], h[1]]); eq([S.phase, S.hands[0]], ["declare", h.slice(2)]); eq(G.view(S, 1).tossed, []); eq(G.view(S, 0).tossed, [h[0], h[1]]);   // drugi ne znaju što je odbačeno
}
// u dvoje dijele se po četiri karte nakon zvanja; djelitelj je zadnji i mora zvati
{ const S = G.newGame("2", 701, 1); eq([S.turn, G.canPass(S)], [0, true]); G.bid(S, -1); eq([S.turn, G.canPass(S)], [1, false]); assert.throws(() => G.bid(S, -1)); G.bid(S, 0); eq(S.hands.map(x => x.length), [10, 10]); }
// otvorena: igra se samo otkrivenim kartama, a karta ispod okrene se tek nakon štiha; računalo ne dobiva popis skrivenih karata
{
  const S = G.newGame("o", 701, 1); G.bid(S, 0); eq(G.view(S, 1).down, [Array(8).fill(true), Array(8).fill(true)]); while(S.phase === "declare") G.declare(S, true); if(S.phase === "play"){
    const c = B.legal(S.hands[0], [], 0)[0], i = S.up[0].indexOf(c), under = S.down[0][i]; G.play(S, c); eq([S.up[0][i], S.down[0][i], S.hands[0].length], [-1, under, 7]);
    G.play(S, B.legal(S.hands[1], S.trick, 0)[0]); G.endTrick(S); eq([S.up[0][i], S.down[0][i], S.hands[0].length], [under, -1, 8]);
  }
}
// otvorena bela: samo dok su kralj i baba aduta oba otkriveni
{
  const S = G.newGame("o", 701, 1), a = cs("H K,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 8"); Object.assign(S, { trump: 0, caller: 0, phase: "play", turn: 0 }); S.hands[0] = a.concat(C("H Q")); assert(G.isBela(S, C("H K"))); S.hands[0] = a; assert(!G.isBela(S, C("H K")));
}
// pogled s drugog mobitela: svatko je sam sebi 0, tuđe karte i odbačeno ne piše, a zvanja tek kad se zna čije vrijedi
{
  const S = G.newGame("3", 701, 0); eq([S.turn, G.allowed(S, 1, { k: "bid", t: -1 }), G.allowed(S, 2, { k: "bid", t: 1 }), G.allowed(S, 1, { k: "bid", t: 1 })], [1, false, false, true]); G.bid(S, 1); const h = S.hands[1];
  for(const cs of [[h[0]], [h[0], h[0]], [h[0], S.hands[2][0]], "ab", null]) assert(!G.allowed(S, 1, { k: "toss", cs })); assert(!G.allowed(S, 0, { k: "toss", cs: S.hands[0].slice(0, 2) }) && G.allowed(S, 1, { k: "toss", cs: h.slice(0, 2) }));
  G.toss(S, h.slice(0, 2)); const V = [0, 1, 2].map(k => G.seatView(S, k)); eq(V.map(v => v.caller), [1, 0, 2]); eq(V.map(v => v.dealer), [0, 2, 1]); eq(V.map(v => v.tossed.length), [0, 2, 0]); eq(V.map(v => v.hands[0]), S.hands);
  assert(V.every(v => v.hands.slice(1).flat().every(c => c === -1))); G.declare(S, true); assert([0, 1, 2].every(k => S.phase !== "declare" || G.seatView(S, k).decl.flat().length === 0));
  const O = G.newGame("o", 701, 0), v = G.seatView(O, 1); eq(v.up, [O.up[1], O.up[0]]); assert(v.down.flat().every(c => c === 99));
}
// na mojeg asa protivniku je pala desetka: vodim tu boju opet, manjom kartom
for(const mode of ["3", "2"]){
  const n = +mode, done = [cs(n > 2 ? "Z A,Z 10,Z 7" : "Z A,Z 10").map((c, p) => ({ p, c }))], h = cs("Z 9,Z Q,B 7,B 9,B D,Ž 8,Ž D,Ž 7,B 8"), z = () => Array(n).fill(0), pts = z(), won = z(); pts[0] = 21; won[0] = 1;
  const V = { me: 0, mode, n, first: 0, must: false, hand: h, trump: 0, caller: 1, trick: [], done, pts, won, bela: -1, shown: [], decl: z(), tossed: [], size: Array(n).fill(9), moved: [], up: null, down: null };
  const m = Array.from({ length: 20 }, (_, i) => G.chooseCard(V, i & 1 ? 1 : 2)).filter(c => c === C("Z 9")).length; assert(m > 14, `desetka na asu, ${mode}: ${m}/20`);
}
/* Potez ovisi samo o onome što igrač vidi: zamijenim skrivene karte pa mora ispasti isto. */
const R = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let swapped = 0;
function blind(S, p, seed){
  const same = v => v.phase === "play" ? G.chooseCard(G.view(v, p), 1, 1e9, R(seed)) : v.phase === "bid" ? G.chooseBid(G.view(v, p), 1, R(seed)) : 0;
  const X = JSON.parse(JSON.stringify(S)), q = [...Array(S.n).keys()].filter(x => x !== p);
  if(S.mode === "o"){ const pool = B.shuffle(S.down.flat().filter(c => c >= 0)); X.down = X.down.map(d => d.map(c => c >= 0 ? pool.pop() : -1)); }
  else {
    const seen = new Set(S.hands[p].concat(p === S.caller ? S.tossed : [], S.done.flat().map(x => x.c), S.trick.map(x => x.c))), pool = B.shuffle([...Array(32).keys()].filter(c => !seen.has(c)));
    if(S.phase === "play" && S.declW >= 0) return; for(const x of q) X.hands[x] = X.hands[x].map(() => pool.pop()); X.talon = X.talon.map(t => t.map(() => pool.pop())); if(p !== S.caller) X.tossed = X.tossed.map(() => pool.pop());
  }
  swapped++; eq(same(X), same(S)); eq(JSON.stringify(G.seatView(X, p)), JSON.stringify(G.seatView(S, p)));      // ni na drugi mobitel ne odlazi ništa što taj igrač ne smije vidjeti
}
const LV = Object.keys(B.LEVEL).map(Number), out = [];
for(const mode of only ? [only] : Object.keys(G.MODE)){
  const N = G.MODE[mode].n, wins = Array(N).fill(0); let deals = 0, fell = 0, slow = 0; swapped = 0;
  for(let g = 0; g < n; g++){
    const S = G.newGame(mode, 501, g % N), lv = p => LV[(g + p) % LV.length]; let k = 0;
    while(S.phase !== "over"){
      const p = S.turn, t0 = performance.now(); if(++k % 7 === 0 && (S.phase === "play" || S.phase === "bid")) blind(S, p, k);
      const V = G.view(S, p), t1 = performance.now();
      if(S.phase === "bid") G.bid(S, G.chooseBid(V, lv(p)));
      else if(S.phase === "toss") G.toss(S, G.chooseToss(V, lv(p)));
      else if(S.phase === "declare") G.declare(S, true);
      else if(S.phase === "score") G.nextDeal(S);
      else if(S.phase === "trick"){
        G.endTrick(S);
        if(S.result && S.phase !== "play"){
          const all = S.done.flat().map(x => x.c).concat(S.tossed), pts = all.reduce((s, c) => s + B.points(c, S.trump), 10), r = S.result; assert.strictEqual(new Set(all).size, mode === "2" ? 20 : 32); if(mode !== "2") assert.strictEqual(pts, 162);
          assert.strictEqual(r.tricks.concat(r.tossed).reduce((a, b) => a + b), pts); deals++; fell += r.fell;
        }
      } else {
        if(mode !== "o"){ const d = B.deduce(V); S.hands.forEach((h, q) => { if(q !== p) for(const c of h) assert(!d.no[q][c] && !d.seen[c] && (d.known[c] < 0 || d.known[c] === q)); }); }
        G.play(S, G.chooseCard(V, lv(p)));
      }
      slow = Math.max(slow, performance.now() - Math.max(t0, t1));
    }
    assert(S.scores[S.winner] === Math.max(...S.scores)); wins[S.winner]++;
  }
  out.push(`${{ 2: "u dvoje", 3: "u troje", o: "otvorena" }[mode]}: ${n} partija, dijeljenja ${deals}, padova ${(100 * fell / deals).toFixed(0)} %, ${swapped} poteza sa zamijenjenim skrivenim kartama, najsporiji potez ${slow.toFixed(0)} ms`);
}
console.log(out.join("\n"));
