/* Provjera pravila i računalnih igrača: node bela/test.js [broj partija po usporedbi] */
const assert = require("assert"), B = require("./engine.js");
const C = s => { const [b, r] = s.split(" "); return "HBZŽ".indexOf(b) * 8 + ["7", "8", "9", "10", "D", "Q", "K", "A"].indexOf(r); };   // Q = baba
const cs = s => s.split(",").map(x => C(x.trim())), tr = s => cs(s).map((c, p) => ({ p, c }));
const leg = (h, t, a) => B.legal(cs(h), t ? tr(t) : [], a).sort((x, y) => x - y), eq = (a, s) => assert.deepStrictEqual(a, cs(s).sort((x, y) => x - y));

// poštivanje boje, übanje, sječa
eq(leg("H 7,H A,B 9", "H K", 1), "H A");
eq(leg("H 7,H Q,B 9", "H K", 1), "H 7,H Q");
eq(leg("H 7,H A,B 9", "H K,B 7", 1), "H 7,H A");            // već sječeno: ne mora jačom
eq(leg("B 7,B D,Z A", "H K", 1), "B 7,B D");                 // nema boje: mora sjeći
eq(leg("B 7,B D,Z A", "H K,B 9", 1), "B D");                 // i to jače
eq(leg("B 7,B 8,Z A", "H K,B 9", 1), "B 7,B 8");             // ne može jače: svejedno adut
eq(leg("Z 7,Z A", "H K", 1), "Z 7,Z A");
eq(leg("B 9,B A", "B 10", 1), "B 9,B A");                    // devetka i as su jači od desetke u adutu
assert.strictEqual(B.best(tr("H 10,H A,Z A,B 7"), 1).p, 3);
assert.strictEqual(B.best(tr("H 10,H A,Z A,B 7"), 2).p, 2);
assert.strictEqual(B.best(tr("H 10,H K,Z A,B 7"), 3).p, 0);
// zvanja
const d = s => B.findDecl(cs(s)).map(x => x.v);
assert.deepStrictEqual(d("H 7,H 8,H 9,Z 7,Z 8,B A,B K,Ž 7"), [20]);
assert.deepStrictEqual(d("H 7,H 8,H 9,H 10,Z D,Z Q,Z K,Ž 7"), [50, 20]);
assert.deepStrictEqual(d("H D,B D,Z D,Ž D,H 9,H 10,Z 7,Z 8"), [200, 20]);
assert.deepStrictEqual(d("H 7,H 8,H 9,H 10,H D,H Q,H K,H A"), [1001]);
const D = a => a.map(x => x ? B.findDecl(cs(x)) : []);
assert.strictEqual(B.declWinner(D(["H 7,H 8,H 9", "", "B 7,B 8,B 9", ""]), 2), 2);         // isto: prvi na redu
assert.strictEqual(B.declWinner(D(["H 7,H 8,H 9", "Z 8,Z 9,Z 10", "", ""]), 0), 1);        // viša terca
// Štef (3) i ja (0) imamo 7-8-9: vrijedi onaj koji je prije na redu; viša terca pobjeđuje bez obzira na red
const decls = (dealer, h) => { const S = B.newGame(1001, dealer); Object.assign(S, { phase: "declare", trump: 3, turn: S.first, asked: 0, hands: h.map(cs) }); for(let i = 0; i < 4; i++) B.declare(S, true); return S; };
const same = ["H 7,H 8,H 9", "Ž 7", "Ž 8", "B 7,B 8,B 9"];
let q = decls(1, same); assert.strictEqual(q.declW, 3); assert.deepStrictEqual(q.declO, { p: 0, same: true });      // miješa Joža: red je Barica, Štef, ja
q = decls(3, same); assert.strictEqual(q.declW, 0); assert.deepStrictEqual(q.declO, { p: 3, same: true });          // miješa Štef: ja sam prvi
q = decls(1, ["H 8,H 9,H 10", "Ž 7", "Ž 8", "B 7,B 8,B 9"]); assert.strictEqual(q.declW, 0); assert.deepStrictEqual(q.declO, { p: 3, same: false });
q = decls(1, ["H 7,H 8,H 9,H 10", "Ž 7", "Ž 8", "B D,B Q,B K"]); assert.strictEqual(q.declW, 0); assert.strictEqual(q.declO, null);
q = decls(1, ["H 7,H 8,H 9", "Ž 7", "B Q,B K,B A", "Z 8,Z 9,Z 10"]); assert.strictEqual(q.declW, 2); assert.strictEqual(B.sumDecl(q.decl, 0), 40);   // partnerovo najjače nosi i moje
// bodovanje
let r = B.settle([82, 80], [4, 4], [0, 0], [0, 0], 0); assert.deepStrictEqual(r.final, [82, 80]);
r = B.settle([81, 81], [4, 4], [0, 0], [0, 0], 0); assert.deepStrictEqual(r.final, [0, 162]);       // jednako = pad
r = B.settle([90, 72], [4, 4], [0, 20], [0, 0], 0); assert.deepStrictEqual(r.final, [0, 182]);
r = B.settle([162, 0], [8, 0], [0, 20], [20, 0], 0); assert.deepStrictEqual(r.final, [292, 0]);     // štiglja nosi sve
r = B.settle([0, 162], [0, 8], [200, 0], [0, 0], 0); assert.deepStrictEqual(r.final, [0, 452]);     // zvanja bez štiha ne spašavaju
r = B.settle([162, 0], [8, 0], [0, 270], [0, 0], 0); assert.deepStrictEqual([r.final, r.fell], [[522, 0], false]);      // ni najveća zvanja ne ruše onoga tko nosi sve
// Štef (3) zove i napravi štiglju, a ja (0) imam kvartu: mojih 50 upisuje se njima
{
  const S = B.newGame(1001, 2); Object.assign(S, { phase: "declare", trump: 0, caller: 3, turn: S.first, asked: 0, talon: [[], [], [], []], hands: ["B 7,B 8,B 9,B 10,Z 7,Z 8,Ž 7,Ž 8", "H 8,H Q,B K,Z D,Z Q,Z K,Ž D,Ž Q", "H 7,B D,B Q,Z 9,Z 10,Ž 9,Ž 10,Ž K", "H D,H 9,H A,H 10,H K,B A,Z A,Ž A"].map(cs) });
  while(S.phase === "declare") B.declare(S, S.turn === 0);      // Štef ima četiri asa, ali ih ne zove
  assert.strictEqual(S.declW, 0);
  while(S.phase === "play" || S.phase === "trick") if(S.phase === "trick") B.endTrick(S); else B.play(S, B.legal(S.hands[S.turn], S.trick, S.trump)[0]);
  assert.deepStrictEqual([S.won, S.result.decl, S.result.final, S.scores], [[0, 8], [50, 0], [0, 302], [0, 302]]);
}
// meč: do tri, a od 2:2 na dvije razlike
for(const [a, b, o] of [[0, 0, 0], [2, 0, 0], [2, 1, 0], [2, 2, 0], [3, 0, 1], [3, 1, 1], [1, 3, 1], [3, 2, 0], [2, 3, 0], [4, 2, 1], [2, 4, 1], [3, 3, 0], [4, 3, 0], [5, 3, 1], [4, 4, 0], [4, 6, 1]]) assert.strictEqual(B.matchOver([a, b]), !!o, `${a}:${b}`);
let g1 = B.newGame(1001, 3, [2, 2]), g2 = B.nextGame(g1, 701); assert.deepStrictEqual([g2.match, g2.dealer, g2.target, g2.scores], [[2, 2], 0, 701, [0, 0]]); g2.match[0]++; assert.deepStrictEqual(g1.match, [2, 2]);
assert.deepStrictEqual(g2.past, [{ t: 1001, f: [0, 0], h: [] }]); assert.strictEqual(B.nextGame(g2, 501).past.length, 2);   // završene partije istog meča se pamte
{ const p = { t: 1001, f: [1010, 700], h: [{ f: [100, 62], fell: false, caller: 1, trump: 2 }] }, s = B.newGame(1001, 0, [1, 0]); s.past = [p]; assert.deepStrictEqual(B.seatView(s, 1).past, [{ t: 1001, f: [700, 1010], h: [{ f: [62, 100], fell: false, caller: 0, trump: 2 }] }]); delete s.past; assert.deepStrictEqual(B.seatView(s, 1).past, []); }
g1.match = [4, 2]; assert.deepStrictEqual(B.nextGame(g1, 1001).past, []); assert.deepStrictEqual(B.nextGame(g1, 1001).match, [0, 0]);
// bodovi u špilu
for(let t = 0; t < 4; t++) assert.strictEqual([...Array(32).keys()].reduce((s, c) => s + B.points(c, t), 0), 152);

// bela: zvana ili prešućena; prešućena se ne može naknadno zvati drugom kartom
for(const call of [true, false]){
  const S = B.newGame(1001, 3); Object.assign(S, { phase: "play", trump: 0, caller: 0, turn: 0, hands: [cs("H K,H Q"), cs("Z 7,Z 8"), cs("B 7,B 8"), cs("Ž 7,Ž 8")] });
  assert(B.isBela(S, C("H K"))); assert.strictEqual(B.play(S, C("H K"), call), call); assert.strictEqual(S.bela, call ? 0 : -1);
  B.play(S, C("Z 7")); B.play(S, C("B 7")); B.play(S, C("Ž 7")); B.endTrick(S);
  assert(!B.isBela(S, C("H Q"))); assert.strictEqual(B.play(S, C("H Q")), false); assert.strictEqual(S.bela, call ? 0 : -1);
}
// mreža: svako mjesto dobiva okrenut stol, bez tuđih karata, i iz njega vidi iste dopuštene poteze
for(let g = 0; g < 12; g++){
  const S = B.newGame(301, g & 3, [2, 1]);
  for(let n = 0; n < 4000 && S.phase !== "over"; n++){
    for(let k = 0; k < 4; k++){
      const V = B.seatView(S, k), txt = JSON.stringify(V), D = p => (p + k) & 3;
      assert.deepStrictEqual(V.hands[0], S.hands[k]); assert(V.hands.slice(1).concat(V.talon).every(h => h.every(c => c === -1)));
      assert.strictEqual(V.hands[1].length, S.hands[D(1)].length); assert.strictEqual(D(V.turn), S.turn); assert.strictEqual(D(V.dealer), S.dealer);
      assert.strictEqual(V.scores[0], S.scores[k & 1]); assert.strictEqual(V.match[0], S.match[k & 1]); assert.strictEqual(V.pts[1], S.pts[1 - (k & 1)]); assert(!("original" in V) && txt.length < 12000);
      const open = new Set(V.hands[0].concat(V.trick.map(x => x.c), V.done.flat().map(x => x.c), V.decl.flat().flatMap(d => d.cards)));
      const own = S.done.filter(t => B.team(B.best(t, S.trump).p) === B.team(k)); assert.deepStrictEqual(V.done.map(t => t.map(x => x.c)), own.map(t => t.map(x => x.c)));   // samo svoji štihovi
      const hid = S.hands.flatMap((h, p) => p === k || (S.declW >= 0 && B.team(p) === B.team(S.declW)) ? [] : h); assert(hid.every(c => !open.has(c)));
      if(S.phase === "over") assert.strictEqual(V.winner, S.winner ^ (k & 1));
      if(S.phase === "play" && S.turn === k){ assert.deepStrictEqual(B.legal(V.hands[0], V.trick, V.trump).sort(), B.legal(S.hands[k], S.trick, S.trump).sort());
        for(let c = -1; c < 33; c++) assert.strictEqual(B.allowed(S, k, { k: "play", c }), B.legal(S.hands[k], S.trick, S.trump).includes(c));
        assert(!B.allowed(S, D(1), { k: "play", c: S.hands[k][0] })); }
      if(S.phase === "bid") for(const t of [-2, 4, 1.5, "1", null, undefined]) assert(!B.allowed(S, S.turn, { k: "bid", t }));
    }
    if(S.phase === "bid") B.bid(S, B.canPass(S) && Math.random() < .6 ? -1 : n & 3); else if(S.phase === "declare") B.declare(S, Math.random() < .8);
    else if(S.phase === "play"){ const L = B.legal(S.hands[S.turn], S.trick, S.trump); B.play(S, L[n % L.length], Math.random() < .5); } else if(S.phase === "trick") B.endTrick(S); else if(S.phase === "score") B.nextDeal(S);
  }
  assert.strictEqual(S.phase, "over");
}
// partner zvao na mus: ne podigrava, a devetku čuva dok je dečko vani
let suhih = 0, svih = 0;
const mus = (h, o, l = 1) => Array.from({ length: 15 }, () => B.chooseCard(Object.assign({ me: 2, hand: cs(h), trump: 0, caller: 0, forced: true, trick: [], done: [], pts: [0, 0], won: [0, 0], bela: -1, shown: [], declPts: [0, 0] }, o), l));
assert(mus("H 9,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9").every(c => c !== C("H 9")));
assert(mus("H 9,H 7,H 8,H 10,H Q,H K,H A,Ž 9").every(c => c !== C("H 9")));
assert(mus("H 8,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9").every(c => c >> 3));                                          // na mus ne podigrava ni mali adut
const jack = { shown: [{ p: 0, cards: cs("H 10,H D,H Q") }, { p: 2, cards: [] }], declPts: [20, 0] };
assert(mus("H 8,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9", jack).every(c => c >> 3 === 0));                               // osim ako je partner pokazao zvanje s dečkom aduta
assert(mus("H 8,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9", { shown: [{ p: 0, cards: cs("H Q,H K,H A") }] }).every(c => c >> 3));   // zvanje bez dečka nije dovoljno
assert(mus("H 8,H 9,B A,B 8,Z A,Z 8,Ž 7,Ž 9", { forced: false }).every(c => c === C("H 8")));                // zvao sam od sebe: podigraj, ali ne devetkom
// na mus adut podigrava samo tko ima dečka, devetku i asa aduta; vrijedi za partnera i za oba protivnika, svatko gleda svoje karte
for(const me of [1, 2, 3]){
  for(const h of ["H D,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9", "H 9,H 7,B 7,B A,Z 7,Z 8,Ž 7,Ž 9", "H A,H 8,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9", "H K,H 8,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9"]) for(const l of [1, 3]) assert(mus(h, { me }, l).every(c => c >> 3), `${me}: ${h}`);
  assert(mus("H D,H 9,H A,H 7,B A,B 10,Z A,Z 10", { me }, 2).some(c => c >> 3 === 0), "s tri najjača aduta smije: " + me);
}
// niz do asa koji nije adut: as ide odmah, i kad je zvao partner ili protivnik; ako je ta boja adut, pravilo ne vrijedi
for(const caller of [0, 1, 2, 3]) for(const h of ["Z Q,Z K,Z A,H 7,H 8,B 7,B 8,Ž 9", "Z D,Z Q,Z K,Z A,H 7,H D,B 8,Ž 9"]){
  assert(mus(h, { caller, forced: false }, 2).every(c => c === C("Z A")), caller + ": " + h);
  if(caller & 1) for(const forced of [true, false]) assert(mus(h, { caller, forced, trump: 2 }, 2).every(c => c !== C("Z A")), "adut: " + h);
}
assert.deepStrictEqual(B.topRun({ hand: cs("Z A,H 7"), trump: 0, me: 2, done: [[{ p: 2, c: C("Z K") }, { p: 2, c: C("Z Q") }]] }), [C("Z A")]);      // vrijedi i kad su baba i kralj već odigrani
assert.deepStrictEqual(B.topRun({ hand: cs("Z A,Z K,H 7"), trump: 0, me: 2, done: [] }), []);

// protivniku je na našeg asa pala desetka: te boje više nema, pa je vodim opet, najmanjom kartom, da potroši adut; vrijedi za sve igrače
const red = (p, s) => cs(s).map((c, i) => ({ p: (p + i) & 3, c })), suho = done => B.dry({ trump: 0, me: 2, trick: [], done }).map(x => [x.p, x.s, x.by, x.ace]);
assert.deepStrictEqual(suho([red(2, "Z A,Z 10,Z 7,Z 8")]), [[3, 2, 2, true]]);
assert.deepStrictEqual(suho([red(2, "Z A,Z 7,Z 10,Z 8")]), []);                                              // partner daje bodove, to ništa ne znači
assert.deepStrictEqual(suho([red(2, "Z K,Z 10,Z 7,Z 8")]), []);                                              // desetkom je morao prebiti kralja
assert.deepStrictEqual(suho([red(2, "Z K,H 7,Z 10,Z 8")]), [[0, 2, 3, false]]);                              // i na tuđi adut baca se najmanja
assert.deepStrictEqual(suho([red(2, "Z A,Z 10,Z 7,Z 8"), red(2, "Z Q,Z K,Z 9,Z D")]), []);                    // poslije je ipak imao tu boju
for(const me of [0, 1, 2, 3]) for(const by of [me, (me + 2) & 3]) for(const foe of [1, 3]) for(const caller of [(me + 1) & 3, (me + 3) & 3]){
  const done = [red(by, foe === 1 ? "Z A,Z 10,Z 7,Z 8" : "Z A,Z 7,Z 8,Z 10")]; if(by !== me) done.push(red(by, "Ž A,Ž 7,Ž 10,Ž 9"));
  const x = { me, caller, forced: false, done, pts: me & 1 ? [0, 21] : [21, 0], won: me & 1 ? [0, done.length] : [done.length, 0] }, h = "Z 9,Z Q,B 7,B 9,Ž 8,Ž D" + (by === me ? ",B D" : "");
  assert.deepStrictEqual(B.drain(Object.assign({ hand: cs(h), trump: 0, trick: [], shown: [], bela: -1 }, x), B.deduce(Object.assign({ hand: cs(h), trump: 0, trick: [], shown: [], bela: -1 }, x))), [C("Z 9")]);
  for(const l of [1, 2.5]){ const m = mus(h, x, l).filter(c => c === C("Z 9")).length; suhih += m; svih += 15; }
}
assert(suhih > svih * .8, `desetka na asu: ${suhih}/${svih}`);

// partnerovi znakovi: povučen as, as bačen na naš štih, niža karta iz pokazanog zvanja; vrijede dok mu boju ne vratim
const T4 = (first, s) => cs(s).map((c, i) => ({ p: (first + i) & 3, c }));
const V0 = o => Object.assign({ me: 2, hand: cs("Z 7,Z 8,B 7,B 8,Ž 7,Ž 8,H 7"), trump: 0, caller: 1, forced: false, trick: [], done: [], pts: [0, 0], won: [0, 0], bela: -1, shown: [], declPts: [0, 0] }, o);
const led = T4(0, "Z A,Z D,Z 9,Z Q"), gift = T4(2, "B A,B 9,Z A,B D"), theirs = T4(1, "B A,B 9,B D,Z A"), low = T4(0, "Z 8,Z 9,Z A,Z D");
assert.deepStrictEqual(B.asks(V0({ done: [led] })), { 2: 2.5 });
assert.deepStrictEqual(B.asks(V0({ done: [gift] })), { 2: 6 });
assert.deepStrictEqual(B.asks(V0({ done: [theirs] })), {});                                                   // iznuđeno bacanje nije znak
assert.deepStrictEqual(B.asks(V0({ done: [led, T4(2, "Z 7,B 7,Z 10,B 9")] })), {});
assert.deepStrictEqual(B.asks(V0({ done: [low], shown: [{ p: 0, cards: cs("Z 8,Z 9,Z 10") }] })), { 2: 1 });
assert.deepStrictEqual(B.asks(V0({ done: [low], shown: [{ p: 1, cards: cs("Z 8,Z 9,Z 10") }] })), {});
assert.deepStrictEqual(B.asks(V0({ done: [T4(0, "H A,H 8,H 9,H D")] })), {});                                     // adut nije znak
let ret = 0; for(let i = 0; i < 60; i++) ret += B.suit(B.chooseCard(V0({ done: [gift], pts: [24, 0], won: [1, 0], hand: cs("Z 7,Z 8,B 7,B 8,Ž 7,Ž 8,H 7") }), 2)) === 2;
assert(ret >= 30, "vraća boju " + ret + "/60");                                                     // izmjereno 74 %, bez čitanja znakova 8 %
// bacanje na partnerov adut: jedna karta je višak, as ili ponovljena boja se traži, šaranje ne znači ništa
const said = s => B.told(cs(s));
assert.deepStrictEqual(said("Z 7"), { ask: -1, no: [2] }); assert.deepStrictEqual(said("Z A"), { ask: 2, no: [] });
assert.deepStrictEqual(said("Z 7,B 8"), { ask: -1, no: [2, 1] }); assert.deepStrictEqual(said("B 8,Z 7,Z 9"), { ask: 2, no: [1] });
// ja (2) vučem adut, partner (0) ga više nema: prvi put baci žir, drugi put pik ili opet žir
const J1 = T4(2, "H D,H 8,H Q,H 10"), J2 = T4(2, "H 9,H K,Ž 7,H A"), J3 = T4(2, "H 7,Ž Q,Ž 9,B Q");
assert.deepStrictEqual(B.asks(V0({ done: [J1, J2] })), {}); assert.deepStrictEqual(B.asks(V0({ done: [J1, J2, J3] })), { 3: 3 });
const back = (done, h) => { let n = 0; for(let i = 0; i < 60; i++) n += B.suit(B.chooseCard(V0({ caller: 2, done, won: [done.length, 0], hand: cs(h) }), 2)) === 3; return n; };
const one = back([J1, J2], "Z 8,Z 9,B 7,B 8,Ž 8,Ž 10"), two = back([J1, J2, J3], "Z 8,Z 9,B 7,Ž 8,Ž 10"); assert(one <= 15 && two >= one + 9, `vraća žir: višak ${one}/60, traženo ${two}/60`);
// zvao je na musu i pokazao zvanje bez dečka: ni dečka mu ne podigram, a niz bez susjedne karte znači da je nema
const terca = { shown: [{ p: 0, cards: cs("H Q,H K,H A") }], declPts: [20, 0], bela: 0 };
assert(mus("H D,H 7,B 7,B 8,Z 7,Z 8,Ž 7,Ž 9", terca).filter(c => c >> 3).length >= 13);
assert(B.deduce(V0({ shown: [{ p: 0, cards: cs("Z 8,Z 9,Z 10") }] })).no[0][C("Z D")] && B.deduce(V0({ shown: [{ p: 0, cards: cs("B 9,B 10,B D") }] })).no[0][C("B 8")]);
// zove i bez dečka i devetke: aduti uz asa, zvanje ili par asova
for(const h of ["H 7,H 8,H 10,H K,B A,Z 7", "H 7,H 8,H 9,H K,B 7,Z 8", "H A,H 8,H 7,B A,Z A,Ž 7", "H 7,H 8,H 10,H Q,H K,Z 7", "H 7,H Q,H K,B 7,B 8,B 9"])
  assert([1, 2, 3].every(l => B.goodHand(cs(h), 0) === (h !== "H 7,H Q,H K,B 7,B 8,B 9") && (!B.goodHand(cs(h), 0) || B.chooseBid(cs(h), 1, 1, false, l) >= 0)), h);

// cijele partije: uvijek 162 boda, a zaključci računala o tuđim kartama nikad nisu krivi
let maxMs = 0, stats = { deals: 0, fell: 0, forced: 0 };
function match(lv, dealer, at = [10, 10]){
  const S = B.newGame(1001, dealer);
  for(;;){
    const p = S.turn, l = lv[p & 1];
    if(S.phase === "bid") B.bid(S, B.chooseBid(S.hands[p], p, S.first, !B.canPass(S), l, Math.random, at[p & 1]));
    else if(S.phase === "declare") B.declare(S, true);
    else if(S.phase === "play"){
      const V = B.view(S, p), k = B.deduce(V);
      for(let q = 0; q < 4; q++) if(q !== p) for(const c of S.hands[q]) assert(!k.no[q][c] && !k.seen[c] && (k.known[c] < 0 || k.known[c] === q));
      const t0 = performance.now(); B.play(S, B.chooseCard(V, l, 250)); maxMs = Math.max(maxMs, performance.now() - t0);
    }
    else if(S.phase === "trick"){
      B.endTrick(S);
      if(S.done.length === 8){
        assert.strictEqual(S.pts[0] + S.pts[1], 162); assert.strictEqual(new Set(S.done.flat().map(x => x.c)).size, 32);
        assert.strictEqual(S.result.final[0] + S.result.final[1], S.result.raw[0] + S.result.raw[1]);
        stats.deals++; stats.fell += S.result.fell; stats.forced += S.bids.length === 4;
      }
    }
    else if(S.phase === "score") B.nextDeal(S);
    else return S.winner;
  }
}
/* Bela: tko ju je zvao, drži i drugu kartu, i to svi za stolom znaju. */
{
  const S = B.newGame(1001, 3), all = [...Array(32).keys()], h = [5, 6, 8, 9, 16, 17, 24, 25], o = all.filter(c => !h.includes(c));
  B.bid(S, 0); while(S.phase === "declare") B.declare(S, false);
  S.hands = [h, o.slice(0, 8), o.slice(8, 16), o.slice(16)]; B.play(S, 6);
  for(const p of [1, 2, 3]) assert.strictEqual(B.deduce(B.view(S, p)).known[5], 0);
  S.bela = -1; assert.strictEqual(B.deduce(B.view(S, 1)).known[5], -1);                // prešućena bela ostaje tajna
}
/* Broj verzije mora svugdje biti isti, inače preglednik ili aplikacija ne prepoznaju novu verziju. */
{
  const f = n => require("fs").readFileSync(__dirname + "/" + n, "utf8"), { v, n: level } = JSON.parse(f("verzija.json"));
  assert.deepStrictEqual(f("index.html").match(/\?v=[\d.]+/g), Array(7).fill("?v=" + v));
  assert(f("game.js").includes(`VERSION = "${v}"`) && f("sw.js").includes(`V = "${v}"`) && f("android/AndroidManifest.xml").includes(`versionName="${v}"`));
  assert(f("android/src/hr/bela/igra/MainActivity.java").includes(`int LEVEL = ${level};`));      // inače se aplikacija ne bi znala ažurirati
}
/* Svaka težina iz postavki mora postojati, a teža mora više razmišljati. */
{
  const m = require("fs").readFileSync(__dirname + "/game.js", "utf8").match(/level: \["Težina", (\[\[.*?\]\])\]/), k = JSON.parse(m[1]).map(x => x[0]);
  assert.deepStrictEqual(k, Object.keys(B.LEVEL).map(Number).sort((a, b) => a - b));
  k.forEach((x, i) => assert(!i || (B.LEVEL[x].n > B.LEVEL[k[i - 1]].n && B.LEVEL[x].b >= B.LEVEL[k[i - 1]].b)));
}
/* Dijeljenje je pravedno: svako mjesto za stolom jednako često dobije svaku kartu (granica: šansa za lažnu uzbunu je oko 1 : 100 000). */
{
  const N = 20000, S = B.newGame(), k = new Float64Array(128); for(let i = 0; i < N; i++){ B.nextDeal(S); S.hands.forEach((h, p) => h.concat(S.talon[p]).forEach(c => k[p * 32 + c]++)); }
  const chi = k.reduce((s, x) => s + (x - N / 4) ** 2 / (N / 4), 0); assert(chi > 45 && chi < 163, "nepravedno dijeljenje: " + chi);
}
module.exports = { match };
if(require.main === module){
  const n = +process.argv[2] || 20, pairs = [[2, 1], [2.5, 2], [3, 2.5], [3, 1]], one = process.argv[3];
  if(one){                                       // jedna usporedba po procesu, da ne traje dugo
    const [a, b] = pairs[one]; let w = 0; for(let i = 0; i < n; i++) w += (i & 1 ? match([b, a], i & 3) === 1 : match([a, b], i & 3) === 0);
    console.log(`razina ${a} protiv ${b}: ${w}/${n} pobjeda | dijeljenja ${stats.deals}, padova ${(100 * stats.fell / stats.deals).toFixed(0)} %, zvano na mus ${(100 * stats.forced / stats.deals).toFixed(0)} %, najsporiji potez ${maxMs.toFixed(0)} ms`);
  } else {
    let left = pairs.length; process.exitCode = 1;
    const jobs = pairs.map((_, i) => [__filename, n, i]).concat(["2", "3", "o"].map(m => [__dirname + "/test-solo.js", n, m])); left = jobs.length;
    jobs.forEach(a => require("child_process").execFile(process.execPath, a, (e, out, err) => {
      console.log(e ? err : out.trim().split("\n").pop()); if(e) left = -1;
      if(!--left){ process.exitCode = 0; console.log("Sve provjere prošle."); }
    }));
  }
}
