/* Učenje za početnike: kratke lekcije sa zadacima i savjeti tijekom igre. Točne poteze određuju ista pravila kao u igri (engine.js). */
{
const B = Bela, C = s => { const [b, r] = s.split(" "); return "HBPŽ".indexOf(b) * 8 + ["7", "8", "9", "10", "D", "Q", "K", "A"].indexOf(r); }, cs = s => s.split(",").map(x => C(x.trim()));
const row = (cards, cap) => `<div class="ls${cap ? " w" : ""}">${cards.map((c, i) => `<figure>${Cards.face(c)}${cap ? `<figcaption>${cap[i]}</figcaption>` : ""}</figure>`).join("")}</div>`;
/* t: tekst, q: pitanje, pick: karte za odabir, ok: točne, yes / no: odgovor, trick: karte na stolu, trump: adut (tada točnost određuju pravila). */
const L = [
  { h: "Karte", t: () => `<p>Bela se igra s 32 karte u četiri boje:</p><p class="su">${B.SUITS.map((n, i) => `<span>${Cards.icon(i)} ${n}</span>`).join("")}</p><p>Svaka boja ima osam karata. Niz ide ovako: 7, 8, 9, 10, dečko, baba, kralj, as.</p>${row(cs("P 7,P 8,P 9,P 10,P D,P Q,P K,P A"), ["7", "8", "9", "10", "Dečko", "Baba", "Kralj", "As"])}`,
    q: "Dodirni babu.", pick: cs("Ž D,Ž Q,Ž K,Ž A"), ok: cs("Ž Q"), yes: "Točno, to je baba.", no: c => `To je ${B.RANKS[c & 7].toLowerCase()}. Pogledaj red iznad pa pokušaj ponovno.` },
  { h: "Koja je karta jača", t: () => `<p>Snaga nije ista kao redoslijed u nizu. U običnoj boji najjači je as, a odmah iza njega <b>desetka</b>. Ispod piše koliko koja karta nosi bodova.</p>${row(cs("H A,H 10,H K,H Q,H D,H 9,H 8,H 7"), ["11", "10", "4", "3", "2", "0", "0", "0"])}`,
    q: "Koja je od ovih najjača?", pick: cs("B K,B 9,B 10,B Q"), ok: cs("B 10"), yes: "Točno. Desetka je jača od kralja i nosi 10 bodova.", no: () => "Nije. Od ovih je najjača karta odmah iza asa." },
  { h: "Adut", t: () => `<p>U svakom dijeljenju jedna je boja <b>adut</b>. Svaki adut jači je od bilo koje karte druge boje. U adutu su najjači <b>dečko</b> i <b>devetka</b>.</p>${row(cs("H D,H 9,H A,H 10,H K,H Q,H 8,H 7"), ["20", "14", "11", "10", "4", "3", "0", "0"])}`,
    q: `Adut je herc. Koja je od ovih najjača?`, pick: cs("P A,H A,H 9,H K"), ok: cs("H 9"), yes: "Točno. Devetka aduta jača je i od asa aduta, a pogotovo od asa u piku.", no: c => c >> 3 ? "Pik nije adut. Svaki herc jači je od njega." : "Jače od nje su dečko i devetka aduta." },
  { h: "Štih", t: () => `<p>Svatko baci po jednu kartu. To je <b>štih</b>, a nosi ga najjača karta. Tko ga dobije, prvi igra sljedeći.</p><p>Moraš odgovoriti na boju kojom je štih počeo, i to jačom kartom ako je imaš.</p>`,
    q: "Adut je herc. Netko je počeo s kraljem u piku. Dodirni kartu koju smiješ baciti.", trick: cs("P K"), trump: 0, pick: cs("H 8,P 8,P 10,Ž A"), yes: "Točno. Moraš baciti pik, a desetka je jača od kralja, pa mora ona." },
  { h: "Sječa", t: () => `<p>Ako tražene boje nemaš, moraš baciti adut. To je <b>sječa</b>. Ako je netko već sjekao, moraš jačim adutom ako ga imaš.</p><p>Tek kad nemaš ni boju ni adut, smiješ baciti što hoćeš.</p>`,
    q: "Adut je herc. Netko je počeo s asom u žiru, a ti nemaš žir. Što smiješ baciti?", trick: cs("Ž A"), trump: 0, pick: cs("B A,P 10,H 7,P 9"), yes: "Točno. I najmanji adut jači je od asa druge boje, pa štih nosiš ti." },
  { h: "Zvanje aduta", t: () => `<p>Prije igre jedan igrač odabere adut. Kažemo da on <b>zove</b>. Njegova strana mora skupiti više od polovice bodova. Ako ne uspije, <b>pada</b> i svi bodovi idu drugoj strani.</p><p>Zato zovi boju u kojoj imaš jake adute, najbolje dečka i devetku. Ako takvu nemaš, reci „Dalje”. Tko dijeli, zadnji je na redu i mora zvati.</p>${row(cs("H 7,B K,P 8,Ž 9,Ž D,Ž A"))}`,
    q: "Ovo su tvoje karte. Koju boju je najbolje zvati?", opts: B.SUITS.map((n, i) => [Cards.icon(i) + " " + n, i === 3]), yes: "Točno. U žiru imaš dečka, devetku i asa, tri najjača aduta.", no: () => "U toj boji imaš samo jednu slabu kartu. Potraži dečka i devetku iste boje." },
  { h: "Zvanja", t: () => `<p>Neke karte u ruci same donose bodove. Tri karte u nizu iste boje su terca i nose 20, četiri su kvarta i nose 50, a pet ili više 100.</p><p>Četiri iste karte: dečki 200, devetke 150, asevi, desetke, kraljevi ili babe 100. Kralj i baba aduta zajedno su <b>bela</b> i nose 20.</p><p>Za niz vrijedi redoslijed 7, 8, 9, 10, dečko, baba, kralj, as.</p>`,
    q: "Gdje je terca?", opts: [[row(cs("B 10,B K,B A")), false], [row(cs("B 10,B D,B Q")), true]], yes: "Točno: 10, dečko, baba.", no: () => "Te tri karte nisu jedna do druge, jer između njih nedostaju dečko i baba." },
  { h: "Partner", t: () => `<p>U četvero igraš u paru s onim tko sjedi nasuprot tebi. Bodovi iz vaših štihova zbrajaju se.</p><p>Kad štih sigurno nosi partner, baci mu kartu s puno bodova. Kad ga nose protivnici, baci onu s najmanje.</p>`,
    q: "Partner je bacio asa u piku i ti si zadnji na redu. Što ćeš baciti?", trick: cs("P 7,P A,P 8"), trump: 0, pick: cs("P Q,P 10,P 9"), ok: cs("P 10"), yes: "Točno. Štih je vaš, pa tih 10 bodova ostaje kod vas.", no: () => "Smiješ, ali štih već nosi partner. Daj mu kartu koja nosi najviše bodova." }
];
let G, at = 0, said = "", good = false, hit = -1;
const last = () => at === L.length;
function draw(){
  if(last()) return G.dialog(`<h1>To je osnovno</h1><p>Ostalo ćeš najlakše naučiti kroz igru. Uz <b>savjete</b> ti igra prije svakog tvojeg poteza pokaže kartu koju bi bacila i napiše zašto. Ne moraš je poslušati.</p><p>Savjete možeš isključiti u Postavkama.</p><button class="big main" data-les="play">Igraj uz savjete</button><button class="big alt" data-les="to" data-v="0">Lekcije ispočetka</button><button class="big alt" data-close>Početni zaslon</button>`, G.home);
  const x = L[at], q = x.trick ? `<p class="no">Na stolu</p><div class="ls tk">${x.trick.map(c => `<figure>${Cards.face(c)}</figure>`).join("")}</div><p class="no">Tvoje karte</p>` : "";
  const a = x.pick ? `<div class="ls pk">${x.pick.map((c, i) => `<button data-les="card" data-v="${i}" class="${hit === i ? good ? "yes" : "no" : ""}" aria-label="${B.cardName(c)}">${Cards.face(c)}</button>`).join("")}</div>`
    : `<div class="op">${x.opts.map(([h], i) => `<button data-les="opt" data-v="${i}" class="${hit === i ? good ? "yes" : "no" : ""}">${h}</button>`).join("")}</div>`;
  G.dialog(`<p class="no">Lekcija ${at + 1} od ${L.length}</p><h1>${x.h}</h1>${x.t()}<h2>${x.q}</h2>${q}${a}<p class="fb${said ? good ? " ok" : " bad" : ""}" role="status">${said}</p><div class="two"><button class="big alt" data-les="to" data-v="${at - 1}"${at ? "" : " disabled"}>Natrag</button><button class="big${good ? " main" : " alt"}" data-les="to" data-v="${at + 1}">${good ? "Dalje" : "Preskoči"}</button></div>`, G.home);
}
/* ---------- savjeti ---------- */
/* Zašto baš ta karta: V je pogled igrača, side strana kojoj netko pripada. */
function why(V, c, side){
  const t = V.trump, n = V.n || 4, isT = B.suit(c) === t, Lg = B.legal(V.hand, V.trick, t), me = side(V.me), mate = n === 4 ? (V.me + 2) & 3 : -1;
  if(Lg.length === 1) return "Samo ovu kartu smiješ baciti.";
  const seen = new Set(V.hand); for(const tr of V.done.concat([V.trick])) for(const x of tr) seen.add(x.c);
  const top = [0, 1, 2, 3, 4, 5, 6, 7].every(r => { const x = B.suit(c) * 8 + r; return seen.has(x) || B.power(x, t) < B.power(c, t); });
  if(!V.trick.length){
    if(isT) return V.caller === V.me ? "Vuci adute: kad ih drugi potroše, više ti ne mogu sjeći." : V.caller === mate ? "Partner je zvao, pa mu podigraj adut." : "Adut je ovdje sigurniji od ostalih karata.";
    if(B.drain(V, B.deduce(V), side).includes(c)) return "Protivniku je na asa pala desetka, pa te boje vjerojatno više nema. Igraj je opet, da mora potrošiti adut.";
    return top ? "To je najjača preostala karta te boje. Može je uzeti samo adut." : B.points(c, t) ? "Po procjeni ti ova karta sada najviše donosi." : "Počni malom kartom, a jake čuvaj.";
  }
  const b = B.best(V.trick, t), end = V.trick.length === n - 1, wins = x => B.best(V.trick.concat([{ p: V.me, c: x }]), t).c === x;
  if(wins(c)) return isT && B.suit(V.trick[0].c) !== t ? "Sijeci adutom" + (end ? " i štih je tvoj." : ", da preuzmeš štih.") : end ? "Ovom kartom nosiš štih." : top ? "Preuzmi štih najjačom kartom te boje." : "Ovom kartom preuzimaš štih.";
  if(side(b.p) === me) return B.points(c, t) > 3 ? "Štih nosi partner, pa mu daj bodove." : "Štih nosi partner. Jače karte čuvaj za poslije.";
  return Lg.some(wins) ? "Ovaj štih nije vrijedan jake karte, pa baci malu." : B.points(c, t) ? "Štih ne možeš dobiti. Ova karta ti najmanje treba." : "Štih ne možeš dobiti, pa baci kartu bez bodova.";
}
const how = (h, t) => { const a = h.filter(c => B.suit(c) === t), has = r => a.includes(t * 8 + r), big = [has(4) && "dečka", has(2) && "devetku", has(7) && "asa"].filter(Boolean), n = a.length;
  return `${n} ${n === 1 ? "kartu" : n < 5 ? "karte" : "karata"} te boje${!big.length ? "" : (big.length === n ? ": " : ", a među njima ") + big.join(" i ").replace(" i ", big.length > 2 ? ", " : " i ")}`; };

self.Uci = {
  init(g){ G = g; },
  open(){ at = G.opt.lesson < L.length ? G.opt.lesson | 0 : 0; said = ""; good = false; hit = -1; draw(); },
  click(k, v){
    if(k === "to"){ at = Math.max(0, +v); G.opt.lesson = at; G.save(); said = ""; good = false; hit = -1; return draw(); }
    if(k === "play"){ G.opt.help = 1; G.save(); return G.play(); }
    const x = L[at]; hit = +v;
    if(k === "opt") good = x.opts[hit][1];
    else { const c = x.pick[hit], tr = x.trick && x.trick.map((c, p) => ({ p, c })); good = x.ok ? x.ok.includes(c) : B.legal(x.pick, tr, x.trump).includes(c);
      if(!good) said = tr && !B.legal(x.pick, tr, x.trump).includes(c) ? B.whyIllegal(x.pick, tr, x.trump, c) : x.no(c); }
    if(good) said = x.yes; else if(k === "opt") said = x.no();
    draw(); document.querySelector("#dlg .two").scrollIntoView({ block: "nearest" });
  },
  why, how
};
}
