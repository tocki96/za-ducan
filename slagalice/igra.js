"use strict";
const $ = id => document.getElementById(id), { Slagalica, mreza, mijesaj, LOOSE, LOCKED, TRAY } = Logika;
const SLIKE = [["Livada", 1], ["Planine", 2], ["Vitraž", 3], ["Mramor", 4]], BROJEVI = [100, 500, 1000, 5000, 10000, 25000, 50000, 100000], REZ = [1024, 2048, 4096, 8192];
const LADICA = 88, LS = 46, LSTEP = 1.7;         // visina ladice, veličina dijela u njoj, razmak
const fmt = n => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0");
const cv = $("gl"), gl = cv.getContext("webgl2", { alpha: false, antialias: false });
let G = null, kind = 1, foto = null, tray = [], trayX = 0, cam = { x: 0, y: 0, s: 20 }, drag = null, ghost = true, edges = false, panOnly = false, ms = 0, keys = null;

/* ---------- crtanje ---------- */
let progs = {}, vaoA, bufA, vaoD, bufD, vaoT, bufT, nA = 0, nD = 0, nT = 0, tex = null, data = new Float32Array(0), dirty = true, raf = 0;
function prog(k){
  if(progs[k]) return progs[k];
  const p = gl.createProgram();
  for(const [t, s] of [[gl.VERTEX_SHADER, Sjencila.VS], [gl.FRAGMENT_SHADER, Sjencila.FS(k)]]){
    const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
    if(!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.linkProgram(p); const u = {};
  for(const n of ["uCam", "uView", "uOff", "uS", "uN", "uMode", "uGhost", "uShadow", "uSeed", "uT"]) u[n] = gl.getUniformLocation(p, n);
  return progs[k] = { p, u };
}
function initGL(){
  progs = {}; tex = null;
  const mk = () => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for(const i of [0, 1]){ gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 16, i * 8); gl.vertexAttribDivisor(i, 1); } return [v, b]; };
  [vaoA, bufA] = mk(); [vaoD, bufD] = mk(); [vaoT, bufT] = mk();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}
function upload(buf, ids, n, tray){
  if(data.length < n * 4) data = new Float32Array(n * 4);
  for(let k = 0, j = 0; k < n; k++){ const i = ids[k]; data[j++] = i % G.cols; data[j++] = i / G.cols | 0; data[j++] = tray ? (k + .5) * LSTEP : G.x(i); data[j++] = tray ? 0 : G.y(i); }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 4), gl.DYNAMIC_DRAW);
}
const visible = i => G.state[i] === LOOSE && (!edges || !G.single(i) || G.edge(i));
let list = new Uint32Array(0);
/* Složeni idu ispod, pa slobodni redom kojim su podizani. Dio koji se vuče ima svoj spremnik i samo mu se mijenja pomak. */
function rebuild(){
  if(!G) return; if(list.length < G.n) list = new Uint32Array(G.n);
  const o = G.order, held = drag && drag.ids ? new Set(drag.ids) : null; let k = 0;
  for(let i = 0; i < G.n; i++) if(G.state[i] === LOCKED) list[k++] = i;
  for(let j = 0; j < G.n; j++){ const i = o[j]; if(visible(i) && !(held && held.has(i))) list[k++] = i; }
  upload(bufA, list, nA = k); upload(bufD, held ? drag.ids : [], nD = held ? drag.ids.length : 0); upload(bufT, tray, nT = tray.length, true);
  $("prazna").hidden = !!tray.length; draw();
}
const dpr = () => Math.min(devicePixelRatio || 1, 2);
const W = () => cv.clientWidth, H = () => cv.clientHeight - LADICA;      // vidljivi dio stola bez ladice
function draw(){ dirty = true; if(!raf) raf = requestAnimationFrame(frame); }
function frame(){
  raf = 0; if(!G || gl.isContextLost()) return;
  if(drag && drag.ids) edgePan();
  if(!dirty) return; dirty = false;
  const r = dpr(), w = Math.round(W() * r), h = Math.round(cv.clientHeight * r), t = Math.round(LADICA * r);
  if(cv.width !== w || cv.height !== h){ cv.width = w; cv.height = h; }
  gl.disable(gl.SCISSOR_TEST); gl.clearColor(.114, .122, .137, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  const { p, u } = prog(kind); gl.useProgram(p);
  gl.uniform2f(u.uN, G.cols, G.rows); gl.uniform1ui(u.uSeed, G.seed); gl.uniform1i(u.uT, 0); gl.uniform1f(u.uShadow, 0); gl.uniform2f(u.uOff, 0, 0);
  if(kind === 0) gl.bindTexture(gl.TEXTURE_2D, tex);
  const view = () => { gl.viewport(0, t, w, h - t); gl.uniform2f(u.uCam, cam.x, cam.y); gl.uniform2f(u.uView, w, h - t); gl.uniform1f(u.uS, cam.s * r); };
  view(); gl.uniform1i(u.uMode, 1); gl.uniform1f(u.uGhost, ghost ? .3 : 0); gl.bindVertexArray(vaoA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.uniform1i(u.uMode, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nA);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, t); gl.clearColor(.17, .18, .205, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.viewport(0, 0, w, t); gl.uniform2f(u.uCam, (trayX + W() / 2) / LS, 0); gl.uniform2f(u.uView, w, t); gl.uniform1f(u.uS, LS * r);
  gl.bindVertexArray(vaoT); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nT); gl.disable(gl.SCISSOR_TEST);
  if(nD){                                         // vuče se preko svega, i preko ladice
    view(); gl.viewport(0, 0, w, h); gl.uniform2f(u.uView, w, h); gl.uniform2f(u.uCam, cam.x, cam.y + LADICA / 2 / cam.s); gl.bindVertexArray(vaoD);
    gl.uniform1f(u.uShadow, .4); gl.uniform2f(u.uOff, drag.ox + .06, drag.oy + .09); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nD);
    gl.uniform1f(u.uShadow, 0); gl.uniform2f(u.uOff, drag.ox, drag.oy); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nD);
  }
}
/* Cijela slika u w×h točaka (sličice u izborniku i boje dijelova). */
function snimi(k, w, h, cols, rows, seed){
  const t = gl.createTexture(), f = gl.createFramebuffer(), px = new Uint8Array(w * h * 4), { p, u } = prog(k);
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.bindTexture(gl.TEXTURE_2D, k === 0 ? tex : null); gl.useProgram(p); gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST);
  gl.uniform2f(u.uN, cols, rows); gl.uniform1i(u.uMode, 2); gl.uniform1f(u.uS, w / cols); gl.uniform1ui(u.uSeed, seed); gl.uniform1i(u.uT, 0);
  gl.bindVertexArray(vaoA); gl.bindBuffer(gl.ARRAY_BUFFER, bufA); if(!G) gl.bufferData(gl.ARRAY_BUFFER, 64, gl.DYNAMIC_DRAW);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); draw(); return px;
}
const maxTex = () => gl.getParameter(gl.MAX_TEXTURE_SIZE);
/* Izrez fotografije na omjer mreže i veličina nakon smanjenja; slika se nikad ne povećava. */
function izrez(w, h, cols, rows, rez){
  const a = cols / rows, sw = Math.min(w, h * a), sh = sw / a, k = Math.min(1, Math.min(rez, maxTex()) / Math.max(sw, sh));
  return { x: (w - sw) / 2, y: (h - sh) / 2, sw, sh, w: Math.max(1, Math.round(sw * k)), h: Math.max(1, Math.round(sh * k)) };
}
/* Vraća rezoluciju koja je stala u memoriju: ako grafička kartica odbije, proba upola manju. */
async function setTex(blob, cols, rows, rez){
  const bmp = await createImageBitmap(blob);
  try{ for(;; rez /= 2){ if(await teksture(bmp, izrez(bmp.width, bmp.height, cols, rows, rez))) return rez; if(rez <= 1024) throw Error("slika ne stane u memoriju."); } }
  finally{ bmp.close(); }
}
async function teksture(bmp, z){
  let c;
  try{ c = await createImageBitmap(bmp, Math.round(z.x), Math.round(z.y), Math.floor(z.sw), Math.floor(z.sh), { resizeWidth: z.w, resizeHeight: z.h, resizeQuality: "high" }); if(c.width !== z.w || c.height !== z.h) throw 0; }
  catch(_){ c = document.createElement("canvas"); c.width = z.w; c.height = z.h; c.getContext("2d").drawImage(bmp, z.x, z.y, z.sw, z.sh, 0, 0, z.w, z.h); }
  while(!gl.isContextLost() && gl.getError());    // stare greške ne računaj
  if(tex) gl.deleteTexture(tex); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for(const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
  if(c.close) c.close(); return !gl.getError();
}
cv.addEventListener("webglcontextlost", e => e.preventDefault());
cv.addEventListener("webglcontextrestored", async () => { initGL(); try{ if(kind === 0 && G && foto) await setTex(foto.blob, G.cols, G.rows, foto.rez); }catch(e){ console.error(e); say("Slika se ne može ponovno učitati. Zatvori i otvori slagalicu."); } rebuild(); });

/* ---------- kamera ---------- */
const wx = x => (x - W() / 2) / cam.s + cam.x, wy = y => (y - H() / 2) / cam.s + cam.y;
function clamp(){
  const m = Math.sqrt(G.n) * .46 + 5;
  cam.s = Math.max(Math.min(W() / (G.cols + m * 2), H() / (G.rows + m * 2)) * .95, Math.min(180, cam.s));
  cam.x = Math.max(-m, Math.min(G.cols + m, cam.x)); cam.y = Math.max(-m, Math.min(G.rows + m, cam.y));
}
function zoom(x, y, k){ const a = wx(x), b = wy(y); cam.s *= k; clamp(); cam.x += a - wx(x); cam.y += b - wy(y); clamp(); draw(); save(); }
function fit(){ cam = { x: G.cols / 2, y: G.rows / 2, s: Math.min(W() / (G.cols + 1), H() / (G.rows + 1)) }; clamp(); draw(); }

/* ---------- dodir ---------- */
const pts = new Map(); let lastPinch = null, act = null;
function pick(x, y){
  if(cam.s < 12) return -1;                       // presitno za prst: samo pomicanje
  const a = wx(x), b = wy(y), o = G.order;
  for(let j = G.n - 1; j >= 0; j--){ const i = o[j]; if(visible(i) && Math.abs(G.x(i) - a) < .56 && Math.abs(G.y(i) - b) < .56) return i; }
  return -1;
}
const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
function lift(ids, p, i, dx, dy){ drag = { ids, i, ox: 0, oy: 0, gx: dx, gy: dy, p, inside: false }; G.raise(ids); rebuild(); }
function follow(){ drag.ox = wx(drag.p.x) + drag.gx - G.x(drag.i); drag.oy = wy(drag.p.y) + drag.gy - G.y(drag.i); draw(); }
function edgePan(){
  const { x, y } = drag.p, z = 34, v = 9 / cam.s; if(x > z && x < W() - z && y > z && y < H() - z) drag.inside = true;
  if(!drag.inside || y > H()) return;
  const ax = x < z ? -v : x > W() - z ? v : 0, ay = y < z ? -v : y > H() - z ? v : 0;
  if(ax || ay){ cam.x += ax; cam.y += ay; clamp(); follow(); }
}
function release(){
  const d = drag; if(!d) return; drag = null;
  if(d.p.y > H() && d.ids.length === 1){ toTray(d.i); return; }
  G.move(d.ids, d.ox, d.oy); const r = G.drop(d.i);
  if(r && navigator.vibrate) navigator.vibrate(12);
  rebuild(); progress(); save();
  if(G.done === G.n) say(`Složeno! ${fmt(G.n)} dijelova za ${trajanje(vrijeme())}.`, 12000);
}
function toTray(i){ G.state[i] = TRAY; tray.push(i); rebuild(); save(); }
cv.addEventListener("pointerdown", e => {
  if(!G) return; cv.setPointerCapture(e.pointerId); const p = pos(e); pts.set(e.pointerId, p);
  if(pts.size > 1){ if(drag) release(); act = null; lastPinch = null; return; }
  if(p.y > H()) act = { t: "ladica", sx: p.x, sy: p.y, x0: trayX, touch: e.pointerType !== "mouse" };
  else act = { t: "stol", sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, i: panOnly ? -1 : pick(p.x, p.y) };
});
cv.addEventListener("pointermove", e => {
  if(!pts.has(e.pointerId)) return; const p = pos(e); pts.set(e.pointerId, p);
  if(pts.size === 2){
    const [a, b] = [...pts.values()], c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    if(lastPinch){ cam.x -= (c.x - lastPinch.x) / cam.s; cam.y -= (c.y - lastPinch.y) / cam.s; zoom(c.x, c.y, c.d / lastPinch.d); } lastPinch = c; return;
  }
  if(drag){ drag.p = p; follow(); return; }
  if(!act) return; const mx = p.x - act.sx, my = p.y - act.sy;
  if(!act.on && Math.hypot(mx, my) < 7) return;
  if(act.t === "ladica"){
    if(!act.on && my < -6 && -my > Math.abs(mx) * .7){
      const k = Math.floor((act.sx + trayX) / LS / LSTEP), i = tray[k];
      if(i !== undefined){ tray.splice(k, 1); trayClamp(); G.state[i] = LOOSE; lift([i], p, i, 0, act.touch ? -Math.min(46, cam.s * .7 + 16) / cam.s : 0); follow(); act = null; return; }
    }
    act.on = true; trayX = act.x0 - mx; trayClamp(); draw(); return;
  }
  act.on = true;
  if(act.i >= 0){ lift(G.group(act.i), p, act.i, G.x(act.i) - wx(act.sx), G.y(act.i) - wy(act.sy)); follow(); act = null; return; }
  cam.x = act.cx - mx / cam.s; cam.y = act.cy - my / cam.s; clamp(); draw();
});
const trayClamp = () => { trayX = Math.max(0, Math.min(trayX, tray.length * LSTEP * LS - W())); };
function up(e){
  if(!pts.delete(e.pointerId)) return; lastPinch = null;
  if(drag){ if(e.type === "pointerup") drag.p = pos(e); release(); }
  else if(act && !act.on && e.type === "pointerup" && act.t === "stol"){
    if(act.i >= 0 && G.single(act.i)) toTray(act.i); else if(cam.s < 12) zoom(act.sx, act.sy, 34 / cam.s);
  } else if(act && act.on) save();
  act = null;
}
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
cv.addEventListener("wheel", e => { e.preventDefault(); if(G){ const p = pos(e); if(p.y > H()){ trayX += e.deltaY + e.deltaX; trayClamp(); draw(); } else zoom(p.x, p.y, Math.exp(-e.deltaY * .0015)); } }, { passive: false });
new ResizeObserver(() => { if(G){ clamp(); trayClamp(); draw(); } }).observe(cv);

/* ---------- gumbi ---------- */
let sayT; function say(t, d = 3500){ $("poruka").textContent = t; $("poruka").hidden = false; clearTimeout(sayT); sayT = setTimeout(() => $("poruka").hidden = true, d); }
function progress(){ $("stanje").textContent = `${fmt(G.done)} / ${fmt(G.n)}  (${(G.done / G.n * 100).toFixed(G.n > 5000 ? 2 : 0).replace(".", ",")} %)`; }
const press = (b, v) => { $(b).setAttribute("aria-pressed", v); return v; };
$("bDonesi").onclick = () => {
  const a = G.nearest(cam.x, cam.y, 12, edges);
  if(!a.length) return say(edges ? "Nema više slobodnih rubnih dijelova." : "Nema više slobodnih dijelova na stolu.");
  mijesaj(a); for(const i of a) G.state[i] = TRAY; tray = a.concat(tray); trayX = 0; rebuild(); save();
  if(cam.s < 26) zoom(W() / 2, H() / 2, 34 / cam.s);
  say(`U ladici je ${a.length} dijelova koji idu na mjesto u sredini ekrana.`);
};
$("bSlika").onclick = () => { ghost = press("bSlika", !ghost); draw(); };
$("bRubovi").onclick = () => { edges = press("bRubovi", !edges); rebuild(); say(edges ? "Na stolu se vide samo rubni dijelovi." : "Vide se svi dijelovi."); };
$("bPomak").onclick = () => { panOnly = press("bPomak", !panOnly); say(panOnly ? "Prst pomiče stol, dijelovi miruju." : "Prst pomiče dijelove."); };
$("bCijela").onclick = fit;
$("bBoje").onclick = () => {
  if(!keys){
    const px = snimi(kind, G.cols, G.rows, G.cols, G.rows, G.seed); keys = new Float32Array(G.n);
    for(let i = 0; i < G.n; i++){ const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
      const h = d < 1 ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
      keys[i] = (d < M * .16 ? 0 : 1 + Math.floor(h * 4)) * 256 + M; }
  }
  G.arrange(keys); rebuild(); fit(); cam.s = 0; clamp(); draw(); save(); say("Slobodni dijelovi poredani su po boji oko okvira.");
};

/* ---------- spremanje (IndexedDB, samo na ovom uređaju) ---------- */
const db = new Promise((ok, no) => { const r = indexedDB.open("slagalice", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
db.catch(() => {});
const dbDo = async (mode, f) => { const t = (await db).transaction("s", mode), r = f(t.objectStore("s")); return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
let saveT = 0, since = Date.now(), saveBad = false;
const vrijeme = () => ms + (document.hidden || !$("nova").hidden ? 0 : Date.now() - since);
const trajanje = m => { const s = Math.round(m / 60000); return s < 60 ? `${s} min` : `${fmt(Math.floor(s / 60))} h ${s % 60} min`; };
function save(){ if(!saveT) saveT = setTimeout(saveNow, 1500); }
async function saveNow(){
  clearTimeout(saveT); saveT = 0; if(!G) return;
  try{ await dbDo("readwrite", s => s.put({ ...G.save(), kind, rez: foto && foto.rez, tray, cam, ms: vrijeme() }, "igra")); }
  catch(_){ if(!saveBad){ saveBad = true; say("Napredak se ne može spremiti: preglednik ne da prostor.", 9000); } }
}
const pauza = () => { ms = vrijeme(); since = Date.now(); };
document.addEventListener("visibilitychange", () => { if(document.hidden){ if($("nova").hidden) ms += Date.now() - since; if(drag) release(); saveNow(); } else since = Date.now(); });

/* ---------- izbornik ---------- */
let izbor = 1, broj = 1000, rez = 4096, novaFoto = null, spremljeno = null, sigurno = false;
const omjer = () => izbor === 0 && novaFoto ? novaFoto.w / novaFoto.h : 1.6;
const mr = () => mreza(broj, omjer());
function opis(){
  document.querySelectorAll("#slike button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.k === izbor));
  document.querySelectorAll("#brojevi button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.n === broj));
  const m = mr(), n = m.cols * m.rows, sati = n * 10 / 3600; let t = `${fmt(m.cols)} × ${fmt(m.rows)} = ${fmt(n)} puzli. Uz 10 sekundi po komadu to je ${sati < 1 ? Math.round(sati * 60) + " min" : fmt(Math.round(sati)) + " h"} slaganja.`; const f = izbor === 0 && novaFoto;
  $("opis").textContent = t;
  $("rezolucija").hidden = !f;
  if(f){
    const naj = Math.max(f.w, f.h), z = izrez(f.w, f.h, m.cols, m.rows, rez), px = Math.floor(z.w / m.cols);
    document.querySelectorAll("#rezovi button").forEach((b, i) => { const R = REZ[i], v = izrez(f.w, f.h, m.cols, m.rows, R);
      b.disabled = i > 0 && (REZ[i - 1] >= naj || REZ[i - 1] >= maxTex()); b.setAttribute("aria-pressed", R === rez);
      b.lastChild.textContent = b.disabled ? REZ[i - 1] >= naj ? "slika je manja" : "uređaj ne može" : `${v.w} × ${v.h}`; });
    if(px < 30){ const b = document.createElement("b"); b.textContent = ` Svaka puzla ima samo ${px} × ${px} točaka i izbliza će biti mutna. Za oštre puzle uz ovu rezoluciju uzmi najviše ${fmt(Math.max(12, Math.floor(z.w * z.h / 900 / 10) * 10))}.`; $("opis").append(b); }
  }
  sigurno = false; $("bPocni").textContent = "Počni";
}
function izbornik(){
  if(G){ pauza(); saveNow(); } $("nova").hidden = false;
  const s = G ? { done: G.done, n: G.n } : spremljeno && { n: spremljeno.cols * spremljeno.rows, done: spremljeno.state.reduce((a, v) => a + (v === LOCKED), 0) };
  $("bNastavi").hidden = !s; if(s) $("bNastavi").textContent = `Nastavi (${fmt(s.done)} od ${fmt(s.n)})`; opis();
}
function otvori(){ $("nova").hidden = true; since = Date.now(); rebuild(); progress(); }
function greska(e){ console.error(e); $("opis").textContent = "Slagalica se ne može otvoriti: " + e.message; }
$("bIzbornik").onclick = izbornik;
$("bNastavi").onclick = async () => { try{
  if(!G){
    const s = spremljeno; kind = s.kind;
    if(kind === 0){ const f = await dbDo("readonly", o => o.get("foto")); if(!f) throw Error("fotografija nije spremljena."); foto = { blob: f, rez: await setTex(f, s.cols, s.rows, s.rez || 4096) }; }
    G = Slagalica.load(s); tray = s.tray; cam = s.cam; ms = s.ms;
  }
  otvori(); clamp();
}catch(e){ G = null; greska(e); } };
$("bPocni").onclick = async () => { try{
  if(!$("bNastavi").hidden && !sigurno){ sigurno = true; $("bPocni").textContent = "Stara slagalica se briše. Pritisni još jednom."; return; }
  const m = mr(), g = new Slagalica(m.cols, m.rows, Math.random() * 1e9 | 0);
  if(izbor === 0){ await dbDo("readwrite", s => s.put(novaFoto.blob, "foto")).catch(() => say("Fotografija se ne može spremiti; slagalica će nestati kad zatvoriš stranicu.", 9000)); foto = { blob: novaFoto.blob, rez: await setTex(novaFoto.blob, m.cols, m.rows, rez) }; } else foto = null;
  kind = izbor; prog(kind); g.scatter(); G = g; tray = []; trayX = 0; keys = null; drag = null; ms = 0; edges = press("bRubovi", false); panOnly = press("bPomak", false);
  otvori(); fit(); cam.s *= .72; clamp(); draw(); save(); if(foto && foto.rez < rez) say(`Uređaj nema memorije za tu rezoluciju, pa je slika smanjena na ${foto.rez}.`, 7000);
  if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}catch(e){ greska(e); } };
$("broj").oninput = e => { const v = Math.round(+e.target.value); if(v >= 12 && v <= 100000){ broj = v; opis(); } else $("opis").textContent = "Upiši broj od 12 do 100\u00a0000."; };
$("broj").onchange = e => { if(e.target.value){ broj = Math.max(12, Math.min(100000, Math.round(+e.target.value) || 1000)); e.target.value = broj; opis(); } };
$("datoteka").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return; let b;
  try{ b = await createImageBitmap(f); }catch(_){ $("opis").textContent = "Preglednik ne može otvoriti tu sliku. Probaj JPG ili PNG."; return; }
  const c = document.querySelector('#slike [data-k="0"] canvas'), k = Math.max(c.width / b.width, c.height / b.height);
  c.getContext("2d").drawImage(b, (c.width - b.width * k) / 2, (c.height - b.height * k) / 2, b.width * k, b.height * k);
  novaFoto = { blob: f, w: b.width, h: b.height }; b.close(); izbor = 0; const R = Math.max(novaFoto.w, novaFoto.h); rez = REZ.find(r => r >= Math.min(R, 4096, maxTex()));
  natpis("Moja slika", `${novaFoto.w} × ${novaFoto.h} točaka. Dodirni za drugu.`); opis();
};
function natpis(a, b){ const s = document.querySelector('#slike [data-k="0"] span'), m = document.createElement("small"); m.textContent = b; s.replaceChildren(a, m); }
function start(){
  if(!gl){ $("nova").textContent = "Ovaj preglednik nema WebGL 2, bez kojeg slagalica ne radi. Ažuriraj preglednik."; return; }
  initGL();
  for(const [ime, k] of [["", 0], ...SLIKE]){
    const b = document.createElement("button"), c = document.createElement("canvas"), s = document.createElement("span");
    b.dataset.k = k; c.width = 320; c.height = 200; s.textContent = ime; b.append(c, s); $("slike").append(b);
    b.onclick = () => { if(k === 0 && (izbor === 0 || !novaFoto)) $("datoteka").click(); else { izbor = k; opis(); } };
    if(!k){ const x = c.getContext("2d"); x.fillStyle = "#b9bfc9"; x.fillRect(152, 60, 16, 80); x.fillRect(120, 92, 80, 16); }
    if(k) setTimeout(() => { try{ c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(snimi(k, 320, 200, 40, 25, 7).buffer), 320, 200), 0, 0); }catch(e){ greska(e); } }, 30 * k);
  }
  natpis("Dodaj sliku iz galerije", "Tvoja fotografija ostaje na ovom uređaju.");
  for(const R of REZ){ const b = document.createElement("button"); b.append(fmt(R), document.createElement("small")); b.onclick = () => { rez = R; opis(); }; $("rezovi").append(b); }
  for(const n of BROJEVI){ const b = document.createElement("button"); b.dataset.n = n; b.textContent = fmt(n); b.onclick = () => { broj = n; $("broj").value = n; opis(); }; $("brojevi").append(b); }
  opis(); dbDo("readonly", s => s.get("igra")).then(s => { if(s && !G){ spremljeno = s; izbornik(); } }).catch(() => {});
}
start();
if("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
