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
// ista verzija svugdje
const f = n => fs.readFileSync(__dirname + "/" + n, "utf8"), v = f("sw.js").match(/V = "([\d.]+)"/)[1]; A.equal(f("index.html").split("?v=" + v).length, 4, "verzija u index.html i sw.js");
console.log("sve u redu");
