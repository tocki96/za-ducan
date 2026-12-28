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
/* Zajedničko miješanje za igru na više mobitela (vidi net.js). Redoslijed karata izlazi iz brojeva koje su dali svi mobiteli, pa ga poslije svatko može ponoviti i provjeriti.
   sha256: običan SHA-256 ASCII teksta, heksadekadski. stream: niz slučajnih brojeva iz jednog sjemena. mixer.next: odakle slučajnost za iduće dijeljenje; S.mix pamti od čega je nastalo. */
const PRIMES = []; for(let n = 2; PRIMES.length < 64; n++) if(PRIMES.every(p => n % p)) PRIMES.push(n);
const frac = x => (x - Math.floor(x)) * 4294967296 | 0, SHA_H = PRIMES.slice(0, 8).map(p => frac(Math.sqrt(p))), SHA_K = PRIMES.map(p => frac(Math.cbrt(p)));
function sha256(text){
  const n = text.length, w = new Int32Array((n + 72 >> 6) * 16), H = SHA_H.slice(), k = new Int32Array(64), r = (x, s) => x >>> s | x << 32 - s;
  for(let i = 0; i < n; i++) w[i >> 2] |= (text.charCodeAt(i) & 255) << 24 - i % 4 * 8; w[n >> 2] |= 128 << 24 - n % 4 * 8; w[w.length - 1] = n * 8;
  for(let o = 0; o < w.length; o += 16){
    let [a, b, c, d, e, f, g, h] = H;
    for(let i = 0; i < 64; i++){
      if(i < 16) k[i] = w[o + i]; else { const x = k[i - 15], y = k[i - 2]; k[i] = (r(x, 7) ^ r(x, 18) ^ x >>> 3) + (r(y, 17) ^ r(y, 19) ^ y >>> 10) + k[i - 7] + k[i - 16]; }
      const t = h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + (e & f ^ ~e & g) + SHA_K[i] + k[i] | 0, u = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
      h = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((x, i) => { H[i] = H[i] + x | 0; });
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
function stream(seed){ let n = 0, i = 8, w = ""; return () => { if(i > 7){ w = sha256(seed + "/" + n++); i = 0; } return parseInt(w.substr(8 * i++, 8), 16) / 4294967296; }; }
const mixer = { next: null }, source = S => { S.mix = null; return mixer.next && mixer.next(S) || fair; };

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
  const d = shuffle(Array.from({ length: 32 }, (_, i) => i), rnd || source(S));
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
    ...(all ? { original: S.original && turned(S.original, k), asked: S.asked, counted: S.counted, mix: S.mix && { ...S.mix, o: (S.mix.o + k) & 3 } } : {}),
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
    bela: S.bela, scores: S.scores, target: S.target, said: S.decl.map(d => heard(d)), shown: S.declW < 0 ? [] : [0, 1, 2, 3].filter(q => team(q) === team(S.declW)).map(q => ({ p: q, cards: S.decl[q].flatMap(d => d.cards) })),
    declPts: S.declW < 0 ? [0, 0] : [0, 1].map(i => i === team(S.declW) ? sumDecl(S.decl, i) : 0) };
}
/* Što se od nečijih zvanja čulo: samo koliko vrijede i koje su četiri iste. */
const heard = d => d.map(x => x.k > 999 ? x.k : x.v).join();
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
function rollout(h, trick, turn, t, callerTeam, pts, won, dp, bp, gone, rnd, tally, tail = 0, again){
  let n = won[0] + won[1];
  while(n < 8){
    if(n >= 8 - tail && !trick.length) return solve(h, trick, turn, t, callerTeam, pts, won, dp, bp, tally, again);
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
   Karte su bitovi, preslikani tako da je u svakoj boji jača karta viši bit, a adut je najviša boja (24–31). Položaji do kojih se dođe različitim redom pamte se.
   again: ista zamišljena podjela kao u prošlom pozivu, pa zapamćeno još vrijedi. */
const MAPS = [0, 1, 2, 3].map(t => {
  const to = new Uint8Array(32), pt = new Uint8Array(32); let n = 0;
  for(let s = 0; s < 4; s++){ const base = s === t ? 24 : 8 * n++, up = [0, 1, 2, 3, 4, 5, 6, 7].map(r => s * 8 + r).sort((x, y) => power(x, t) - power(y, t)); up.forEach((c, i) => { to[c] = base + i; pt[base + i] = points(c, t); }); }
  return { to, pt };
});
const SH = new Int32Array(4), SEEN = 1 << 14, K1 = new Int32Array(SEEN), K2 = new Int32Array(SEEN), VAL = new Float64Array(SEEN), FLAG = new Int32Array(SEEN); let stamp = 0;      // SH: karte igrača; ostalo: zapamćeni položaji (FLAG: broj računa i je li vrijednost točna, najmanja ili najveća moguća)
function solve(h, trick, turn, t, callerTeam, pts, won, dp, bp, tally, again){
  const { to, pt } = MAPS[t], H = SH, left = 8 - won[0] - won[1], e0 = dp[0] + bp[0], sum = 162 + e0 + dp[1] + bp[1], TR = 0xff000000 | 0; if(!again) stamp = stamp + 1 & 0x7fffff;
  let all = 0; for(let p = 0; p < 4; p++){ H[p] = 0; for(const c of h[p]) H[p] |= 1 << to[c]; all |= H[p]; } if(trick.length < 4) for(const x of trick) all |= 1 << to[x.c];      // pun štih više nije u igri: inače bi zapamćeno za jednu kartu vrijedilo i za drugu
  const end = (p0, w0) => { if(w0 === 8) return sum + 90; if(w0 === 0) return -sum - 90; const r0 = p0 + e0, r1 = sum - r0; return callerTeam ? (r1 <= r0 ? sum : r0 - r1) : (r0 <= r1 ? -sum : r0 - r1); };
  /* zadnji štih: svatko ima jednu kartu */
  const final = (p, p0, w0) => { let c = 31 - Math.clz32(H[p]), w = p, b = c, tp = pt[c]; for(let i = 1, q = p; i < 4; i++){ q = q + 1 & 3; c = 31 - Math.clz32(H[q]); tp += pt[c]; if(c > b && (c >> 3 === b >> 3 || c > 23)){ b = c; w = q; } } return w & 1 ? end(p0, w0) : end(p0 + tp + 10, w0 + 1); };
  /* p je na redu, k karata je na stolu, led je tražena boja, bc i bw najjača karta i tko ju je bacio, tp bodovi i tk karte na stolu, p0 i w0 bodovi i štihovi strane 0, n preostali štihovi */
  const go = (p, k, led, bc, bw, tp, tk, p0, w0, n, a, b) => {
    let slot = -1, k1 = 0, k2 = 0, a0 = a, b0 = b;
    if(k === 4){
      if(!(bw & 1)){ p0 += tp; w0++; }
      if(n === 1) return end(bw & 1 ? p0 : p0 + 10, w0);
      p = bw; k = 0; tp = tk = 0; n--;
      if(n === 1) return final(p, p0, w0);
      { k1 = all; k2 = p | w0 << 2 | p0 << 6; let z = Math.imul(k1, 0x9E3779B1) ^ Math.imul(k2, 0x85EBCA6B); z ^= z >>> 15; slot = z & (SEEN - 1);
        const f = FLAG[slot]; if(f >> 2 === stamp && K1[slot] === k1 && K2[slot] === k2){ const v = VAL[slot], y = f & 3; if(y === 0) return v; if(y === 1){ if(v >= b) return v; if(v > a) a = v; } else { if(v <= a) return v; if(v < b) b = v; } } a0 = a; b0 = b; }
    }
    const mine = H[p]; let L = mine;
    if(k){
      const cut = bc > 23, over = ~((2 << bc) - 1), same = mine & 255 << led * 8, T = mine & TR;
      L = same ? cut && led < 3 ? same : same & over || same : cut ? T & over || T || mine : T || mine;
    }
    const max = !(p & 1), rest = all & ~mine; let v = max ? -1e9 : 1e9, d = -1;
    const hi = k ? 31 - Math.clz32(L) : 0, up = k && (bw ^ p) & 1 && !(hi > bc && (hi >> 3 === bc >> 3 || hi > 23));      // štih je protivnikov i ne mogu ga uzeti: prvo probaj najmanje karte
    while(L){
      const c = up ? 31 - Math.clz32(L & -L) : 31 - Math.clz32(L), m = 1 << c; L &= ~m;
      if(d >= 0 && c >> 3 === d >> 3 && pt[c] === pt[d] && !(rest & (up ? m - (1 << d) * 2 : (1 << d) - m * 2))){ d = c; continue; }      // između njih nema ničije karte: ishod je isti
      d = c; const win = !k || (c > bc && (c >> 3 === bc >> 3 || c > 23));
      H[p] = mine & ~m; const out = all; if(k === 3) all &= ~(tk | m);
      const x = go(p + 1 & 3, k + 1, k ? led : c >> 3, win ? c : bc, win ? p : bw, tp + pt[c], tk | m, p0, w0, n, a, b);
      H[p] = mine; all = out;
      if(max){ if(x > v) v = x; if(v > a) a = v; } else { if(x < v) v = x; if(v < b) b = v; }
      if(a >= b) break;
    }
    if(slot >= 0){ K1[slot] = k1; K2[slot] = k2; VAL[slot] = v; FLAG[slot] = stamp << 2 | (v <= a0 ? 2 : v >= b0 ? 1 : 0); }
    return v;
  };
  let bc = -1, bw = 0, tp = 0, tk = 0; if(trick.length){ const x = best(trick, t); bc = to[x.c]; bw = x.p; for(const y of trick){ tp += pt[to[y.c]]; tk |= 1 << to[y.c]; } }
  const v = trick.length === 0 && left === 1 ? final(turn, pts[0], won[0]) : go(turn, trick.length, trick.length ? to[trick[0].c] >> 3 : 0, bc, bw, tp, tk, pts[0], won[0], left, -1e9, 1e9);
  if(tally && (callerTeam ? v >= sum : v <= -sum)) tally.fell++;
  return v;
}
/* n = koliko zamišljenih podjela proba prije poteza, b = koliko prije zvanja aduta, w = od koliko podjela uzima onu koja bolje odgovara odigranom,
   e = od koliko karata u ruci završnicu računa točno, r = koliko zadnjih štihova točno računa i kad je do kraja još daleko.
   Sve razine prate odigrane karte, tko čega nema i znakove. 2.5 je izmjerena: protiv prijašnje (110 podjela, bez završnice) dobiva 55 od 100 partija.
   Razina 3 (top) još pamti kolika je zvanja tko rekao, igra prema rezultatu partije i prije zvanja procijeni što bi bilo da kaže „dalje”. ms = koliko najdulje smije razmišljati. */
/* Razine 0.5 i 1.5 su protivnici na Lako i Srednje (vidi skill u game.js): procjeni karte (slip) i boje (off) dodaju slučajnu pogrešku od otprilike toliko bodova, pa na Lako griješe često, a na Srednje rjeđe. Karte ne vide ni oni. */
const LEVEL = { 0.5: { n: 12, b: 25, w: 1, slip: 100, off: 45 }, 1: { n: 12, b: 25, w: 1 }, 1.5: { n: 60, b: 25, w: 1, slip: 30, off: 15 }, 2: { n: 60, b: 25, w: 1 }, 2.5: { n: 300, b: 150, w: 2, e: 4, r: 3 }, 3: { n: 400, b: 200, w: 4, e: 5, r: 5, ms: 700, top: true } };
/* Dogovor s partnerom je briga, a ne pravilo: poslušam ga ako me po procjeni ne stoji više od toliko bodova po dijeljenju. */
const ASK = 8, CALL = 14;                          // vratim boju koju partner traži; radije ako je u njoj bacio asa
const TELL = 8;                                    // na partnerov adut bacam tako da mu to nešto kaže
const REST = [6, 3];                               // tko je bacio asa na štih svoje strane: koliko je puta vjerojatnije da drži desetku, odnosno kralja
const TRUE = 20;                                   // asa bez pokrića ne bacam na naš štih, jer bi partner krivo shvatio
const SKIP = 8;                                    // ne vraćam boju kojom se partner rješavao viška
const RUN = 4, GRAND = 14;                         // imao sam barem tri aduta: svoje najjače vučem do kraja i gledam što partner baca; još radije kad ih protivnici više nemaju, a štiglja je moguća
const KEEP = 20;                                   // kad ih protivnici više nemaju, a štiglje neće biti, adute čuvam za kraj i igram druge boje
const ACE = 60;                                    // as iz niza do asa: na prvom potezu uvijek, a poslije dok ne vidim da bi me to skupo stajalo
const FORCE = 20;                                  // protivnik kojem je na našeg asa pala desetka nema više te boje: vodim je opet, manjom kartom, da mora potrošiti adut
const PULL = 40, LAST = 15;                        // zvač na štihu vuče adute dok ih protivnici imaju; svoj zadnji adut čuva nešto radije
const AROUND = 20;                                 // partneru koji je zvao na musu ne izbijam adute
const bell = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());      // slučajna pogreška: najčešće mala, rijetko velika
const blur = (sum, by, rnd) => { if(by) sum.forEach((x, i) => { sum[i] += by * bell(rnd); }); };
const clock = () => typeof performance !== "undefined" ? performance.now() : Date.now();

/* Koliko od tri najjača aduta (dečko, devetka, as) imam ili sam imao. Svatko gleda samo svoje karte. */
const big = V => [4, 2, 7].filter(r => { const c = V.trump * 8 + r; return V.hand.includes(c) || V.done.some(tr => tr.some(x => x.p === V.me && x.c === c)); }).length;
const led = V => V.done.some(tr => suit(tr[0].c) === V.trump);      // je li netko već izašao u adut
/* Brojim adute: koliko ih još nije izašlo, a po dosadašnjoj igri ih protivnici (foe) mogu imati. */
const foeCards = (V, D, foe, s) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => s * 8 + i).filter(c => !D.seen[c] && foe.some(p => !D.no[p][c] && (D.known[c] < 0 || D.known[c] === p))).length;
const foeTrumps = (V, D, foe) => foeCards(V, D, foe, V.trump);
/* Zvala je naša strana, protivnici još imaju aduta, a po pokazanim zvanjima i odigranom boje s kod njih ima najviše jedna karta: netko bi je od njih sigurno sjekao, i ode štiglja.
   Zato asa te boje ne vodim po dogovoru, nego po procjeni. S najjačim adutom i barem tri aduta prvo ih izbijam; bez najjačeg i s malo aduta as ipak ide odmah, jer boljeg nema. */
const wait = (V, D, foe, boss) => { const tr = V.hand.filter(c => suit(c) === V.trump); return s => !V.trick.length && s !== V.trump && team(V.me) === team(V.caller) && (tr.length > 2 || tr.some(boss)) && foeTrumps(V, D, foe) > 0 && foeCards(V, D, foe, s) < 2; };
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
/* Koliko podjela h odgovara zvanjima koja su drugi rekli. Zvanje se smije i prešutjeti, pa to nikad nije sigurno. */
function hear(V, h){
  let w = 1; for(let p = 0; p < 4; p++) if(p !== V.me && !V.shown.some(s => s.p === p)){
    const all = h[p].slice(); for(const tr of V.done.concat([V.trick])) for(const x of tr) if(x.p === p) all.push(x.c);
    if(heard(findDecl(all)) !== V.said[p]) w *= V.said[p] ? .02 : .1;
  }
  return w;
}
/* Asevi (ne u adutu) iz niza baba, kralj, as koji sam dobio u ruku: igram ih čim počinjem štih, dok ih još nitko ne može sjeći. */
function topRun(V){
  const mine = new Set(V.hand); for(const tr of V.done) for(const x of tr) if(x.p === V.me) mine.add(x.c);
  return V.hand.filter(c => rank(c) === 7 && suit(c) !== V.trump && mine.has(c - 1) && mine.has(c - 2));
}
function chooseCard(V, level = 3, ms = LEVEL[level].ms || 250, rnd = Math.random){
  const t = V.trump, D = deduce(V), ask = asks(V), foes = !V.trick.length && team(V.me) !== team(V.caller);
  const gone = new Uint8Array(32); for(const tr of V.done.concat([V.trick])) for(const x of tr) gone[x.c] = 1;
  const boss = c => { const pw = power(c, t); for(let x = t * 8; x < t * 8 + 8; x++) if(!gone[x] && !V.hand.includes(x) && power(x, t) > pw) return false; return true; };
  const foe = [next(V.me), (V.me + 3) & 3], later = wait(V, D, foe, boss), run = V.trick.length ? [] : topRun(V), aces = run.filter(c => !later(suit(c)));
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
  const X = LEVEL[level], tell = X.top && V.said, U = X.top ? worth(V.scores, V.target) : null, sum = L.map(() => 0), tally = L.map(() => ({ fell: 0 })), end = clock() + ms; let n = 0;
  for(let i = 0; i < X.n && (i < 4 || clock() < end); i++){
    let h = sample(V, D, need, rnd); if(!h) break; n++;
    const late = V.done.length + V.trick.length > 1; if(X.w > 1 && (late || tell)){                 // od više podjela uzmem jednu, radije onu koja bolje odgovara odigranom i onome što se čulo
      const like = h => (late ? fits(V, h) : 1) * (tell ? hear(V, h) : 1); let w = like(h), all = w; for(let j = 1; j < X.w; j++){ const x = sample(V, D, need, rnd); if(!x) break; w = like(x); all += w; if(rnd() * all < w) h = x; }
    }
    const bp = [0, 0];
    if(V.bela >= 0) bp[team(V.bela)] = 20;
    else for(let p = 0; p < 4; p++) if(h[p].includes(t * 8 + 5) && h[p].includes(t * 8 + 6)) bp[team(p)] = 20;
    L.forEach((c, k) => {
      const hh = h.map(x => x.slice()), g = gone.slice();
      hh[V.me].splice(hh[V.me].indexOf(c), 1); g[c] = 1;
      const tr = V.trick.concat([{ p: V.me, c }]);
      const v = V.hand.length <= (X.e || 0) ? solve(hh, tr, next(V.me), t, ct, V.pts, V.won, V.declPts, bp, tally[k], k > 0) : rollout(hh, tr, next(V.me), t, ct, V.pts.slice(), V.won.slice(), V.declPts, bp, g, rnd, tally[k], X.r, k > 0);
      sum[k] += sign * (U ? U(v, 162 + V.declPts[0] + V.declPts[1] + bp[0] + bp[1]) : v);
    });
  }
  blur(sum, n * X.slip, rnd); let k = 0; const val = i => sum[i] - points(L[i], t) * 1e-3; for(let i = 1; i < L.length; i++) if(val(i) > val(k)) k = i;
  const pick = (f, tol) => { let a = -1; L.forEach((c, i) => { if(f(c) && (a < 0 || val(i) > val(a))) a = i; }); if(a >= 0 && val(a) >= val(k) - tol * n) k = a; return a >= 0 && k === a; };
  const mate = (V.me + 2) & 3, top = c => { for(let x = c + 1, s = suit(c); x < s * 8 + 8; x++) if(!gone[x] && !V.hand.includes(x)) return false; return true; };
  if(V.trick.length && V.trick[0].p === mate && suit(V.trick[0].c) === t && suit(L[0]) !== t && V.hand.length > 2){      // partner vuče adut, a ja ga nemam: bacam tako da mu to nešto kaže
    const was = thrown(V, V.me), rest = c => V.hand.filter(x => x !== c), strong = (h, s) => h.some(x => suit(x) === s && (rank(x) === 7 || (rank(x) === 3 && (gone[s * 8 + 7] || h.filter(y => suit(y) === s).length > 1))));
    pick(c => { const h = rest(c), s = suit(c), a = told(was.concat(c)).ask; return rank(c) === 7 ? backed(h, s, gone) : a === s ? strong(h, s) : !strong(h, s); }, TELL);
  }
  if(V.trick.length && rank(L[k]) === 7 && !L.some(c => suit(c) === t || suit(c) === suit(V.trick[0].c)) && team(best(V.trick, t).p) === team(V.me)) pick(c => rank(c) !== 7 || backed(V.hand, suit(c), gone), TRUE);      // asa na naš štih bacam ako imam i desetku ili kralja, da partnera ne zavaram
  if(V.trick.length) return L[k];
  if(aces.length && pick(c => aces.includes(c), V.done.length ? ACE : 1e9)) return L[k];
  const free = !foeTrumps(V, D, foe), save = free && V.won[1 - team(V.me)] > 0, mine = run.length > aces.length && V.hand.filter(c => suit(c) === t).length < 3 ? -1 : pull(V, D, foe); if(mine >= 0 && pick(c => suit(c) === t && boss(c), mine)) return L[k];      // zvao sam: vučem adute dok ih protivnici imaju, ako se to isplati; s malo aduta uz asa kojeg bi sjekli odlučuje sama procjena
  if(foes && suit(L[k]) === t){ const ok = foeLead(V, L, D, boss, tally[k].fell > n / 2); if(!ok.includes(L[k])) pick(c => ok.includes(c) && suit(c) !== t, 1e9); else if(V.forced && big(V) < 2) pick(c => suit(c) !== t, AROUND); }
  if(mate === V.caller && V.forced && big(V) < 3 && suit(L[k]) === t && L.length > 1 && !V.shown.some(s => s.p === mate && s.cards.includes(t * 8 + 4))) pick(c => suit(c) !== t, AROUND);      // partner je zvao na musu, a dečka nije pokazao: ne izbijam mu adute, nego tražim okolo
  const sure = gave(V, mate).filter(s => ask[s]), d = thrown(V, mate), no = told(d).no, had = V.done.filter(tr => tr[0].p === V.me && suit(tr[0].c) === t).length + V.hand.filter(c => suit(c) === t).length;
  if(save && suit(L[k]) === t) pick(c => suit(c) !== t, KEEP);      // adut koji nitko ne može uzeti siguran je štih i poslije, a zadnji nosi još 10
  if(d.length && !save && had > 2 && L.some(c => suit(c) === t && boss(c)) && pick(c => suit(c) === t && boss(c), free ? GRAND : RUN)) return L[k];      // imao sam barem tri aduta i još su najjači: vučem do kraja i gledam što partner baca, pa možda složimo štiglju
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
/* Igra prema rezultatu: bod ne vrijedi uvijek jednako. odds(cilj)(a, b) su izgledi da stranka s a bodova dobije partiju protiv one s b,
   izračunati iz raspodjele ishoda jednog dijeljenja (DEALS, u deseticama). worth pretvara ishod dijeljenja u promjenu izgleda, opet izraženu u bodovima. */
const DEALS = [[0, 30], [1, 24], [0, 21], [1, 18], [1, 17], [3, 17], [3, 16], [4, 15], [5, 15], [5, 14], [5, 13], [6, 13], [6, 12], [7, 12], [7, 11], [8, 11], [8, 10], [9, 9]].flatMap(([a, b]) => [[a, b], [b, a]]), ODDS = {};
function odds(target){
  const n = Math.ceil(target / 10), M = n + 31, W = new Float32Array(M * M); if(ODDS[target]) return ODDS[target];
  const at = (a, b) => a < n && b < n ? W[a * M + b] : a === b ? .5 : +(a > b);
  for(let s = 2 * n - 2; s >= 0; s--) for(let a = Math.max(0, s - n + 1); a <= Math.min(s, n - 1); a++){ let w = 0; for(const [x, y] of DEALS) w += at(a + x, s - a + y); W[a * M + s - a] = w / DEALS.length; }
  return ODDS[target] = (a, b) => {
    a /= 10; b /= 10; if(Math.max(a, b) >= target / 10) return a === b ? .5 : +(a > b); const i = a | 0, j = b | 0, u = a - i, v = b - j;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}
function worth(scores, target){                    // funkcija (razlika bodova strane 0, zbroj) → vrijednost
  const same = v => v; if(!scores || !target) return same;
  const W = odds(target), at = (v, sum) => { const w = Math.abs(v), a = w >= sum ? w : (sum + w) / 2, b = w >= sum ? 0 : (sum - w) / 2; return v > 0 ? W(scores[0] + a, scores[1] + b) : W(scores[0] + b, scores[1] + a); };
  const lo = at(-162, 162), k = at(162, 162) - lo; return k < .02 ? same : (v, sum) => .95 * (324 * (at(v, sum) - lo) / k - 162) + .05 * v;      // kad je partija već odlučena, igram na bodove; i inače malo vrijede, da ne bacam bilo što kad su izgledi jednaki
}
/* Bi li netko s tih šest karata zvao: gruba procjena, bez zamišljanja partija. Slaže se s chooseBid u 88 od 100 slučajeva. */
const ROUGH = 66, EAGER = 8;                       // EAGER: najteža razina zove i kad je procjena za toliko bodova lošija nego da kaže „dalje”
function rough(h, t){
  let v = 0, n = 0; for(const c of h) if(suit(c) === t){ n++; v += [6, 8, 26, 12, 34, 8, 9, 17][rank(c)]; } else v += rank(c) === 7 ? 11 : rank(c) === 3 ? 4 : 0;
  return v + (n > 3 ? 14 * (n - 3) : 0) + Math.min(60, findDecl(h).reduce((a, d) => a + d.v, 0)) * .35;
}
/* game: { scores, target }, za igru prema rezultatu. */
function chooseBid(hand, me, first, mustCall, level = 3, rnd = Math.random, callAt = CALL_AT, game = {}){
  const X = LEVEL[level], N = X.b, V = { me, hand, caller: -1, trump: -1 }, seen = new Uint8Array(32), need = [8, 8, 8, 8], sum = [0, 0, 0, 0], U = X.top ? worth(game.scores, game.target) : v => v; let pass = 0; need[me] = 2;
  for(const c of hand) seen[c] = 1;
  const D = { no: Array.from({ length: 4 }, () => new Uint8Array(32)), seen, known: new Int8Array(32).fill(-1) };
  for(let i = 0; i < N; i++){
    const h = sample(V, D, need, rnd), decl = h.map(findDecl), w = declWinner(decl, first), dp = [0, 0];
    if(w >= 0) dp[team(w)] = Math.min(300, sumDecl(decl, team(w)));
    const ends = (t, caller) => {                 // kako bi to dijeljenje završilo za moju stranu
      const bp = [0, 0]; for(let p = 0; p < 4; p++) if(h[p].includes(t * 8 + 5) && h[p].includes(t * 8 + 6)) bp[team(p)] = 20;
      return (team(me) ? -1 : 1) * U(rollout(h.map(x => x.slice()), [], first, t, team(caller), [0, 0], [0, 0], dp, bp, new Uint8Array(32), rnd), 162 + dp[0] + dp[1] + bp[0] + bp[1]);
    };
    for(let t = 0; t < 4; t++) sum[t] += hand.some(c => suit(c) === t) ? ends(t, me) : -1e9;
    if(X.top && !mustCall) for(let p = next(me); ; p = next(p)){      // ako kažem „dalje”: zove tko od idućih ima s čime, a zadnji mora
      const r = [0, 1, 2, 3].map(t => rough(h[p].slice(0, 6), t)), t = r.indexOf(Math.max(...r)); if(r[t] < ROUGH && next(p) !== first) continue;
      pass += ends(t, p); break;
    }
  }
  blur(sum, N * X.off, rnd); const t = sum.indexOf(Math.max(...sum)); if(mustCall || (X.top ? sum[t] - pass > -EAGER * N : sum[t] / N > callAt)) return t;
  const good = [0, 1, 2, 3].filter(s => goodHand(hand, s)); return good.length ? good.reduce((a, b) => sum[b] > sum[a] ? b : a) : -1;
}

const api = { MAPS, sha256, stream, mixer, source, solve, rollout, FOUR, shuffle, fair, topRun, gave, backed, dry, drain, FORCE, KEEP, pull, foeTrumps, foeLead, cutLow, L, setLang: x => { lang = x; }, get SUITS(){ return L(SUITS, EN.SUITS); }, get SUITS_ACC(){ return L(SUITS_ACC, EN.SUITS_ACC); }, get RANKS(){ return L(RANKS, EN.RANKS); }, suit, rank, team, next, points, power, cardName, best, legal, whyIllegal, findDecl, declWinner, sumDecl, settle,
  newGame, nextGame, matchOver, deal, canPass, bid, declare, isBela, play, endTrick, nextDeal, turned, seatView, allowed, LEVEL, view, deduce, asks, told, chooseCard, chooseBid, goodHand, odds, worth, blur };
if(typeof module !== "undefined") module.exports = api; else root.Bela = api;
})(typeof self !== "undefined" ? self : this);
