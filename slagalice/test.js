/* node slagalice/test.js */
const A = require("assert"), fs = require("fs"), L = require("./logika.js"), { Slagalica, mreza, rng } = L;
let m = mreza(100000, 1.6); A.equal(m.cols * m.rows, 100000);
for(const o of [.5, .75, 1, 1.333, 1.6, 2]) for(const n of [12, 100, 1000, 9999, 100000]){ const g = mreza(n, o); A(Math.abs(g.cols * g.rows - n) / n < .1, `${n} ${o}`); A(Math.abs(g.cols / g.rows / o - 1) < .35); }
// razbacani dijelovi se ne preklapaju i nisu na okviru
for(const [c, r] of [[7, 5], [40, 25], [400, 250]]){
  const s = L.mjesta(c, r, c * r); A.equal(s.length, c * r); const cell = new Map();
  for(const [x, y] of s){ A(x < -.7 || y < -.7 || x > c + .7 || y > r + .7, "na okviru"); const a = Math.floor(x / 1.5), b = Math.floor(y / 1.5);
    for(let i = -1; i < 2; i++) for(let j = -1; j < 2; j++) for(const p of cell.get(`${a + i},${b + j}`) || []) A(Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)) > 1.5, "preklop " + [x, y, p]);
    const k = `${a},${b}`; if(!cell.has(k)) cell.set(k, []); cell.get(k).push([x, y]); }
}
// spajanje sa susjedom, ne s krivim dijelom; spremanje; polaganje cijele skupine
let g = new Slagalica(10, 8, 1); g.scatter();
g.put(0, 50, 50); g.put(1, 51.2, 50.1); A.equal(g.drop(1), "spojeno"); A.equal(g.dx[0], g.dx[1]); A.equal(g.group(0).length, 2);
g.put(5, 52, 50); A.equal(g.drop(5), "");
g.put(3, 53.1, 50); A.equal(g.drop(3), ""); g.put(2, 52.1, 50); A.equal(g.drop(2), "spojeno"); A.equal(g.group(3).length, 4); A(Math.abs(g.dx[3] - g.dx[0]) < 1e-4);
let h = Slagalica.load(structuredClone(g.save())); A.deepEqual([...h.group(0)].sort(), [0, 1, 2, 3]);
h.move(h.group(2), -h.dx[2] + .2, -h.dy[2]); A.equal(h.drop(2), "slozeno"); A.equal(h.done, 4); A.equal(Slagalica.load(structuredClone(h.save())).done, 4);
// nasumično slaganje do kraja
g = new Slagalica(40, 25, 3); g.scatter(); const R = rng(5);
for(let k = 0; k < 4000; k++){ const i = R() * g.n | 0; if(g.state[i]) continue; const q = i % g.cols ? i - 1 : i + 1; const a = g.group(i); if(g.grp[q] === g.grp[i]) continue;
  if(R() < .5 || g.state[q]) g.move(a, -g.dx[i] + .1, -g.dy[i]); else g.move(a, g.dx[q] - g.dx[i] + .1, g.dy[q] - g.dy[i]); g.raise(a); A(g.drop(i));
  const o = g.group(q); for(const p of o) A(Math.abs(g.dx[p] - g.dx[o[0]]) < 1e-3); }
for(let i = 0; i < g.n; i++) if(!g.state[i]){ g.move(g.group(i), -g.dx[i], -g.dy[i]); g.drop(i); }
A.equal(g.done, g.n); A.equal(new Set(g.order).size, g.n);
// 100 000: vrijeme
g = new Slagalica(400, 250, 9); const t = (n, f) => { const a = performance.now(); f(); console.log(n.padEnd(12), (performance.now() - a).toFixed(1) + " ms"); };
t("razbacaj", () => g.scatter()); t("podigni", () => g.raise([5])); t("donesi", () => A.equal(g.nearest(200, 125, 12).length, 12)); t("po boji", () => g.arrange(g.dx.slice()));
// slaganje po dijelovima: svaka puzla u točno jednom dijelu, na platou tog dijela, ne spaja se s drugim dijelom
for(const [c, q, k] of [[20, 13, 4], [40, 25, 4], [25, 40, 9], [125, 80, 64]]){
  const p = new Slagalica(c, q, 4, k); p.scatter(); A.equal(p.sections.length, k + 1); A.equal(p.sections.reduce((a, s) => a + s.n, 0), p.n); A.equal(p.sections[0].n, 2 * (c + q) - 4);
  for(let i = 0; i < p.n; i++){ const s = p.sections[p.sec[i]], x = p.x(i), y = p.y(i); A(x > s.plato[0] + .5 && x < s.plato[2] - .5 && y > s.plato[1] + .5 && y < s.plato[3] - .5);
    A(x < s.x0 - .7 || x > s.x1 + .7 || y < s.y0 - .7 || y > s.y1 + .7); if(p.sec[i]) A(!p.edge(i) && i % c >= s.x0 && i % c < s.x1); }
  p.put(1 + c, 90, 90); p.put(1, 90, 89); A.equal(p.drop(1), ""); p.put(2 + c, 91, 90); A.equal(p.drop(2 + c), "spojeno");
  A(p.nearest(3, 3, 9, false, 1).every(i => p.sec[i] === 1)); p.arrange(p.dx.slice(), 1); const z = Slagalica.load(structuredClone(p.save())); A.equal(z.parts, k); A.deepEqual(z.sec, p.sec);
  p.lock(p.group(5)); A.equal(p.doneIn(0), 1); A.equal(p.doneIn(1), 0);
}
// hrpa: bez rupa, bez preklapanja, spojene skupine i složene puzle miruju, sprema se
for(const [parts, s] of [[1, 0], [4, 0], [4, 2]]){
  const p = new Slagalica(40, 25, 4, parts); p.scatter(); const u = []; for(let i = 0; i < p.n; i++) if(p.sec[i] === s) u.push(i);
  u.filter((_, i) => i % 3 === 0).forEach(i => p.lock([i])); const q = p.sections[s], [a, b] = u.filter(i => !p.state[i] && p.sec[i + 1] === s && !p.state[i + 1] && i % 40 < 38);
  p.put(a, (q.x0 + q.x1) / 2, q.y1 + 4); p.put(a + 1, (q.x0 + q.x1) / 2 + 1, q.y1 + 4); A.equal(p.drop(a), "spojeno"); const gx = p.x(a), t = u.find(i => !p.state[i] && p.single(i)); p.state[t] = 2;
  for(let puta = 0; puta < 2; puta++){
    const h = p.skupi(s, 9, 3); A(h); const l = u.filter(i => p.state[i] !== 1), sl = l.filter(i => p.single(i)); A.equal(p.x(a), gx); A.equal(p.group(a).length, 2);
    for(const i of l) for(const j of l) if(i < j && !(p.grp[i] === p.grp[j])) A(Math.max(Math.abs(p.x(i) - p.x(j)), Math.abs(p.y(i) - p.y(j))) > 1.45, "preklop u hrpi");
    const redovi = new Map(); for(const i of sl){ A(p.y(i) > q.y1 + 1 && p.y(i) < q.plato[3] - 1); const y = p.y(i).toFixed(1); redovi.set(y, (redovi.get(y) || 0) + 1); }
    const nepuni = [...redovi.values()].filter(v => v < 9).length; A(nepuni <= 4, "rupe " + nepuni); A.equal(Math.max(...sl.map(i => p.y(i) * 1e3 + p.x(i))), p.y(t) * 1e3 + p.x(t));
    p.lock([sl[5]]); u.splice(u.indexOf(sl[5]), 1);
  }
  A.deepEqual(Slagalica.load(structuredClone(p.save())).sections[s], p.sections[s]);
}
// ista verzija svugdje
const f = n => fs.readFileSync(__dirname + "/" + n, "utf8"), v = f("sw.js").match(/V = "([\d.]+)"/)[1]; A.equal(f("index.html").split("?v=" + v).length, 5, "verzija u index.html i sw.js");
// svaka slika iz galerije ima datoteku, sličicu i navedenu licencu
global.window = {}; require("./galerija.js"); const iz = f("slike/IZVORI.txt"); A(window.GALERIJA.length > 20);
for(const g of window.GALERIJA){ for(const d of ["", "m/"]) A(fs.existsSync(`${__dirname}/slike/${d}${g.id}.webp`), g.id); A(iz.includes(g.id + ".webp"), g.id); }
A.equal(new Set(window.GALERIJA.map(g => g.id)).size, window.GALERIJA.length);
console.log("sve u redu");
