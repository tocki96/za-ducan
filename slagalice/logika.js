/* Pravila slagalice, bez crtanja (provjera: node slagalice/test.js).
   Dio i ima svoje mjesto (stupac, red). dx/dy je pomak od tog mjesta, pa spojeni dijelovi imaju isti pomak, a složeni 0. */
(function(g){
"use strict";
const LOOSE = 0, LOCKED = 1, TRAY = 2, STEP = 1.6, TOL = .35;

/* Najbliža mreža zadanom broju; dijelovi su kvadratni pa omjer slike smije malo odstupiti (slika se obreže). */
function mreza(n, omjer, odst = .08){
  let best = null;
  const lo = Math.max(1, Math.floor(Math.sqrt(n * omjer * (1 - odst)))), hi = Math.ceil(Math.sqrt(n * omjer * (1 + odst)));
  for(let c = lo; c <= hi; c++){
    const r = Math.max(1, Math.round(n / c)), e = Math.abs(c * r - n) / n * 5 + Math.abs(c / r / omjer - 1);
    if(!best || e < best.e) best = { cols: c, rows: r, e };
  }
  return best;
}
function rng(s){ return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mijesaj(a, r = Math.random){ for(let i = a.length - 1; i > 0; i--){ const j = r() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

/* Plato: ploha oko okvira w×h na koju stane n razbacanih puzli. [x0, y0, x1, y1] */
function plato(w, h, n){
  for(let k = 0, s = 0;; k++){
    const o = 1.2 + k * STEP, nx = Math.ceil((w + 2 * o) / STEP), ny = Math.ceil((h + 2 * o) / STEP); s += 2 * (nx + ny);
    if(s >= n) return [-o - 1.2, -o - 1.2, nx * STEP - o + 1.2, ny * STEP - o + 1.2];
  }
}
/* Mjesta za razbacane dijelove: prstenovi oko okvira, najbliži prvi. */
function mjesta(cols, rows, n){
  const out = [];
  for(let k = 0; out.length < n; k++){
    const x0 = -1.2 - k * STEP, y0 = x0, nx = Math.ceil((cols + 2.4 + 2 * k * STEP) / STEP), ny = Math.ceil((rows + 2.4 + 2 * k * STEP) / STEP);
    const x1 = x0 + nx * STEP, y1 = y0 + ny * STEP;
    for(let i = 0; i < nx; i++) out.push([x0 + i * STEP, y0], [x1 - i * STEP, y1]);
    for(let i = 0; i < ny; i++) out.push([x1, y0 + i * STEP], [x0, y1 - i * STEP]);
  }
  return out.slice(0, n);
}

class Slagalica{
  constructor(cols, rows, seed, parts = 1){
    const n = this.n = cols * rows; this.cols = cols; this.rows = rows; this.seed = seed;
    this.dx = new Float32Array(n); this.dy = new Float32Array(n); this.grp = Int32Array.from({ length: n }, (_, i) => i);
    this.state = new Uint8Array(n); this.order = Uint32Array.from({ length: n }, (_, i) => i);
    this.members = new Map(); this.done = 0; this.podijeli(parts);
  }
  /* parts = 1: sve odjednom. Inače je odsječak 0 cijeli rub, a 1..parts polja mreže k×k bez rubnih puzli. */
  podijeli(parts){
    const k = Math.round(Math.sqrt(parts)), { cols, rows, n } = this, sec = this.sec = new Uint8Array(n); this.parts = parts;
    const a = this.sections = [{ x0: 0, y0: 0, x1: cols, y1: rows, n: 0 }], gx = i => Math.round(i * cols / k), gy = i => Math.round(i * rows / k);
    if(parts > 1) for(let r = 0; r < k; r++) for(let c = 0; c < k; c++){
      a.push({ x0: gx(c), y0: gy(r), x1: gx(c + 1), y1: gy(r + 1), n: 0 });
      for(let y = gy(r); y < gy(r + 1); y++) for(let x = gx(c); x < gx(c + 1); x++) sec[y * cols + x] = a.length - 1;
    }
    for(let i = 0; i < n; i++){ if(this.edge(i)) sec[i] = 0; a[sec[i]].n++; }
    for(const s of a){ const p = plato(s.x1 - s.x0, s.y1 - s.y0, s.n); s.plato = [p[0] + s.x0, p[1] + s.y0, p[2] + s.x0, p[3] + s.y0]; }
  }
  mjesta(s, n){ const q = this.sections[s]; return mjesta(q.x1 - q.x0, q.y1 - q.y0, n).map(p => [p[0] + q.x0, p[1] + q.y0]); }
  doneIn(s){ let k = 0; for(let i = 0; i < this.n; i++) if(this.sec[i] === s && this.state[i] === LOCKED) k++; return k; }
  static load(s){
    const g = new Slagalica(s.cols, s.rows, s.seed, s.parts || 1);
    (s.hrpe || []).forEach((h, i) => { if(h) Object.assign(g.sections[i], h); });
    g.dx.set(s.dx); g.dy.set(s.dy); g.grp.set(s.grp); g.state.set(s.state);
    for(let i = 0; i < g.n; i++){
      if(g.state[i] === LOCKED) g.done++;
      else { const r = g.grp[i]; if(r !== i){ if(!g.members.has(r)) g.members.set(r, [r]); g.members.get(r).push(i); } }
    }
    return g;
  }
  save(){ return { cols: this.cols, rows: this.rows, seed: this.seed, parts: this.parts, hrpe: this.sections.map(s => s.hrpa ? { hrpa: s.hrpa, plato: s.plato } : null), dx: this.dx, dy: this.dy, grp: this.grp, state: this.state }; }
  x(i){ return i % this.cols + .5 + this.dx[i]; }
  y(i){ return (i / this.cols | 0) + .5 + this.dy[i]; }
  put(i, x, y){ this.dx[i] = x - i % this.cols - .5; this.dy[i] = y - (i / this.cols | 0) - .5; }
  group(i){ return this.members.get(this.grp[i]) || [i]; }
  single(i){ return !this.members.has(this.grp[i]); }
  edge(i){ const c = i % this.cols, r = i / this.cols | 0; return !c || !r || c === this.cols - 1 || r === this.rows - 1; }
  scatter(){
    const r = rng(this.seed), po = this.sections.map(() => []); for(let i = 0; i < this.n; i++) po[this.sec[i]].push(i);
    po.forEach((a, s) => { const m = this.mjesta(s, a.length); mijesaj(a, r).forEach((p, k) => this.put(p, m[k][0], m[k][1])); });
  }
  /* Slobodne pojedinačne dijelove poreda oko okvira po ključu (boji): slično stoji u istom smjeru. */
  arrange(key, s = 0){
    const a = []; for(let i = 0; i < this.n; i++) if(this.sec[i] === s && this.state[i] !== LOCKED && this.single(i)) a.push(i);
    const q = this.sections[s], cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, m = this.mjesta(s, a.length).map(p => [p[0], p[1], Math.atan2(p[1] - cy, p[0] - cx)]).sort((p, q) => p[2] - q[2]);
    a.sort((p, q) => key[p] - key[q] || p - q).forEach((p, k) => this.put(p, m[k][0], m[k][1]));
  }
  /* Sve nespojene puzle odsječka zbije u jednu hrpu bez rupa ispod okvira, k u redu, oko stupca cx. Spojene skupine ostaju gdje jesu.
     key: redoslijed (boja), inače ostaje dosadašnji; prve(i): te idu na početak. Puzle iz ladice dobiju mjesta na kraju. */
  skupi(s, k, cx, key, prve){
    const q = this.sections[s], a = [], veliki = new Set(), kut = (x, y) => Math.floor(x / 1.5) + "," + Math.floor(y / 1.5), skupine = new Map();
    const P = [q.x0 - 2.4, q.y0 - 2.4, q.x1 + 2.4, q.y1 + 2.4], siri = (x, y) => { P[0] = Math.min(P[0], x - 1.2); P[1] = Math.min(P[1], y - 1.2); P[2] = Math.max(P[2], x + 1.2); P[3] = Math.max(P[3], y + 1.2); };
    for(let i = 0; i < this.n; i++) if(this.sec[i] === s && this.state[i] !== LOCKED){
      if(this.single(i)){ a.push(i); continue; }
      const x = this.x(i), y = this.y(i), c = kut(x, y); siri(x, y); if(!skupine.has(c)) skupine.set(c, []); skupine.get(c).push([x, y]);
    }
    if(!a.length) return null;
    const zauzeto = (x, y) => { for(let i = -1; i < 2; i++) for(let j = -1; j < 2; j++) for(const p of skupine.get(kut(x + i * 1.5, y + j * 1.5)) || []) if(Math.abs(p[0] - x) < 1.5 && Math.abs(p[1] - y) < 1.5) return true; return false; };
    const rang = i => (this.state[i] === TRAY ? 2 : 0) + (prve && !prve(i) ? 1 : 0), red = i => Math.round(this.y(i) / STEP * 2);
    a.sort((i, j) => rang(i) - rang(j) || (key ? key[i] - key[j] : red(i) - red(j) || this.x(i) - this.x(j)) || i - j);
    const pola = (k - 1) * STEP / 2, x0 = Math.max(q.x0 + .5, Math.min(cx - pola, q.x1 - .5 - 2 * pola)), y0 = q.y1 + 1.6, m = [];
    const lijevo = 2 * pola > q.x1 - q.x0 - 1 ? (q.x0 + q.x1) / 2 - pola : x0;
    for(let j = 0; m.length < a.length; j++) for(let i = 0; i < k && m.length < a.length; i++){ const x = lijevo + i * STEP, y = y0 + j * STEP; if(!zauzeto(x, y)) m.push([x, y]); }
    a.forEach((p, i) => { this.put(p, m[i][0], m[i][1]); siri(m[i][0], m[i][1]); });
    q.plato = P; q.hrpa = { k, cx }; return { x: lijevo + pola, y: y0, w: k * STEP };
  }
  raise(ids){
    const s = new Set(ids), o = this.order; let k = 0;
    for(let i = 0; i < o.length; i++) if(!s.has(o[i])) o[k++] = o[i];
    for(const i of ids) o[k++] = i;
  }
  move(ids, ax, ay){ for(const i of ids){ this.dx[i] += ax; this.dy[i] += ay; } }
  set(ids, dx, dy){ for(const i of ids){ this.dx[i] = dx; this.dy[i] = dy; } }
  /* Puštanje: ili sjedne na svoje mjesto, ili se spoji sa susjedima koji stoje točno uz njega. */
  drop(i, tol = TOL){
    let own = this.group(i), joined = false;
    const near = (dx, dy, j) => Math.abs(dx - this.dx[j]) < tol && Math.abs(dy - this.dy[j]) < tol;
    if(Math.abs(this.dx[i]) < tol && Math.abs(this.dy[i]) < tol) return this.lock(own);
    for(const p of own.slice()){
      const c = p % this.cols;
      for(const q of [c ? p - 1 : -1, c < this.cols - 1 ? p + 1 : -1, p - this.cols, p + this.cols]){
        if(q < 0 || q >= this.n || this.state[q] !== LOOSE || this.sec[q] !== this.sec[p] || this.grp[q] === this.grp[p] || !near(this.dx[p], this.dy[p], q)) continue;
        const other = this.group(q);
        if(!joined) this.set(own, this.dx[q], this.dy[q]); else this.set(other, this.dx[p], this.dy[p]);
        const a = this.grp[p], b = this.grp[q];
        own = own.concat(other); this.members.delete(a); this.members.delete(b);
        for(const m of own) this.grp[m] = a;
        this.members.set(a, own); joined = true;
      }
    }
    return joined ? "spojeno" : "";
  }
  lock(ids){
    this.members.delete(this.grp[ids[0]]);
    for(const i of ids){ this.dx[i] = this.dy[i] = 0; this.state[i] = LOCKED; this.grp[i] = i; }
    this.done += ids.length; return "slozeno";
  }
  /* k slobodnih dijelova kojima je mjesto najbliže točki (x, y). */
  nearest(x, y, k, onlyEdge, s = 0){
    const a = [], d = new Float32Array(this.n);
    for(let i = 0; i < this.n; i++) if(this.sec[i] === s && this.state[i] === LOOSE && this.single(i) && (!onlyEdge || this.edge(i))){
      d[i] = (i % this.cols + .5 - x) ** 2 + ((i / this.cols | 0) + .5 - y) ** 2; a.push(i);
    }
    return a.sort((p, q) => d[p] - d[q]).slice(0, k);
  }
}
g.Logika = { Slagalica, mreza, mjesta, plato, mijesaj, rng, LOOSE, LOCKED, TRAY, STEP, TOL };
if(typeof module !== "undefined") module.exports = g.Logika;
})(typeof window !== "undefined" ? window : globalThis);
