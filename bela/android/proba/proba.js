// Ažuriranje u pravom Androidu (emulator): node proba.js <mapa s aplikacijama iz slozi.sh>. Igrom upravlja preko WebView alata za razvoj.
const { execFileSync } = require("child_process"), fs = require("fs"), http = require("http"), path = require("path"), D = process.argv[2], P = "hr.bela.igra";
const adb = (...a) => execFileSync("adb", a, { encoding: "utf8", maxBuffer: 1e8 }), wait = ms => new Promise(r => setTimeout(r, ms));
let latest = { v: "9.0", n: 1 }, file = "stara", cut = false, slow = 0, asks = 0, bad = 0;
http.createServer(async (q, r) => {
  const h = { "access-control-allow-origin": "*" };
  if(q.url.includes("verzija.json")){ asks++; r.writeHead(200, h); return r.end(JSON.stringify(latest)); }
  const b = fs.readFileSync(path.join(D, file + ".apk")); r.writeHead(200, { ...h, "content-length": b.length });
  if(cut){ r.write(b.subarray(0, b.length / 2)); await wait(300); return r.destroy(); }
  if(slow) for(let i = 0; i < 10; i++){ r.write(b.subarray(b.length * i / 10 | 0, b.length * (i + 1) / 10 | 0)); await wait(slow / 10); } else r.write(b);
  r.end();
}).listen(8000);
/* Izračunaj izraz u stranici aplikacije. */
async function js(x){
  const pid = adb("shell", `pidof ${P} || true`).trim().split(" ")[0]; if(!pid) throw Error("igra nije pokrenuta");
  adb("forward", "tcp:9333", "localabstract:webview_devtools_remote_" + pid);
  const all = await (await fetch("http://127.0.0.1:9333/json")).json(), t = all.find(t => t.url.includes("bela.local")); if(!t) throw Error("nema stranice: " + JSON.stringify(all.map(t => t.url)));
  const w = new WebSocket(t.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/, "ws://127.0.0.1:9333"));
  try{ return await new Promise((ok, no) => {
    setTimeout(no, 5000, Error("sporo")); w.onerror = () => no(Error("veza")); w.onopen = () => w.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: x, returnByValue: true } }));
    w.onmessage = m => { const j = JSON.parse(m.data); if(j.id === 1) ok(j.result.result.value); };
  }); }finally{ w.close(); }
}
const until = async (x, s = 40) => { for(const e = Date.now() + s * 1e3; ; await wait(400)){ try{ const v = await js(x); if(v) return v; }catch(e){ /* još se učitava */ } if(Date.now() > e) return false; } };
const stop = () => adb("shell", "am", "force-stop", P), open = async () => { stop(); adb("shell", "am", "start", "-W", "-n", P + "/.MainActivity"); if(!await until("!!document.querySelector('#nav button')")){ shot("ne-otvara"); throw Error("igra se ne otvara: " + await js("document.title").catch(e => e.message + (e.cause ? " " + e.cause : "")) + "\n" + adb("shell", "cat /proc/net/unix | grep -i devtools; dumpsys package com.google.android.webview | grep versionName; ps -A | grep bela; true")); } await wait(1500); };
const VER = "document.getElementById('ver').textContent", DLG = "(document.getElementById('dlg').open ? document.getElementById('dlg').innerText.replace(/\\s+/g,' ').trim() : '')", tap = t => js(`(()=>{const b=[...document.querySelectorAll('#dlg button,#dlg a,#nav button')].find(b=>b.textContent.startsWith('${t}'));b&&b.click();return !!b})()`);
const is = (what, v, ok) => { if(!ok) bad++; console.log(ok ? "OK  " : "PALO", what, "|", v); };
const has = async (what, x, re) => { const v = await js(x).catch(e => e.message); is(what, v, re.test(v)); };
const files = () => adb("shell", `run-as ${P} ls files || true`).split(/\s+/).filter(f => /igra|nova/.test(f)).join(" ");
const shot = n => { const b = execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1e8 }); fs.writeFileSync(path.join(D, n + ".png"), b); };
(async () => {
  adb("reverse", "tcp:8000", "tcp:8000"); try{ adb("uninstall", P); }catch(e){ /* nije bila */ } adb("install", path.join(D, "stara.apk"));
  await open(); await has("polazna verzija", VER, /9\.0/); await has("nema pitanja kad nema novije", DLG, /^$/); console.log("preglednik", await js("navigator.userAgent.match(/Chrome.[0-9]+/)[0]"));
  await js("localStorage.setItem('proba','ostalo')"); await js("Bela && localStorage.setItem('bela-igra-1', JSON.stringify(Bela.newGame(1001, 3)))"); await wait(8000);      // WebView zapisuje na disk s nekoliko sekundi zadrške
  await open(); await has("spremljeno preživi gašenje", "localStorage.getItem('proba') + document.getElementById('nav').innerText", /ostalo[^]*Nastavi igru/);
  latest = { v: "9.1", n: 1 }; file = "nova"; await open(); await has("pita pri otvaranju", DLG, /9\.1.*Ažuriraj.*Kasnije/); shot("pitanje");
  await tap("Kasnije"); await has("kasnije: ostaje gumb", "document.getElementById('nav').innerText", /Nova verzija 9\.1/); await open(); await has("pita i idući put", DLG, /9\.1/);
  cut = true; await tap("Ažuriraj"); await until(`/nije uspjelo/.test(${DLG})`); await has("prekinuto skidanje", DLG, /nije uspjelo.*9\.0/); cut = false;
  file = "ostecena"; await tap("Pokušaj"); await wait(500); await until(`/nije uspjelo/.test(${DLG})`); await has("oštećena datoteka odbijena", DLG, /nije uspjelo/);
  latest = { v: "9.3", n: 1 }; file = "tudja"; await open(); await tap("Ažuriraj"); await until(`/nije uspjelo/.test(${DLG})`); await has("tuđi potpis odbijen", DLG, /nije uspjelo/); is("ništa nije ostalo", files(), files() === "");
  latest = { v: "9.1", n: 1 }; file = "nova"; slow = 3000; await open(); await tap("Ažuriraj"); await wait(1500); await has("vidi se napredak", DLG, /Skidam: \d+ %/); shot("skidanje"); await tap("Odustani"); await wait(3500); await has("odustajanje ne mijenja verziju", VER, /9\.0/); slow = 0;
  await open(); await has("prije ažuriranja", "localStorage.getItem('proba') + document.getElementById('nav').innerText", /ostalo[^]*Nastavi igru/);
  const t = Date.now(); await js("localStorage.setItem('tik-prije','da')"); await tap("Ažuriraj"); await until(`/Ažurirano na verziju 9\\.1/.test(${VER})`); await has("ažurirano za " + ((Date.now() - t) / 1000).toFixed(1) + " s", VER, /Ažurirano na verziju 9\.1/); shot("azurirano");
  await has("partija i postavke ostale", "localStorage.getItem('proba') + localStorage.getItem('tik-prije') + document.getElementById('nav').innerText", /ostaloda[^]*Nastavi igru/); is("spremljena", files(), files() === "igra.apk");
  await has("slike i slova", "[...document.images].every(i => i.naturalWidth) + ' ' + [...document.fonts].some(f => f.status === 'loaded')", /true true/);
  await open(); await has("ostaje i nakon ponovnog otvaranja", VER, /^Verzija 9\.1/); await has("više ne pita", DLG, /^$/);
  latest = { v: "9.2", n: 1 }; file = "pukla"; await open(); await tap("Ažuriraj"); await until(`/nije proradila/.test(${DLG})`); await has("pokvarena: vraća se sama", `${DLG} + ${VER}`, /nije proradila.*9\.1/); shot("vraceno"); await has("partija ostala i nakon vraćanja", "localStorage.getItem('proba') + (localStorage.getItem('bela-igra-1') || '').length", /ostalo\d{3,}/); await wait(8000);
  await open(); await has("pokvarenu više ne nudi sama", `${DLG} + document.getElementById('nav').innerText`, /^(?!Nova verzija)[^]*Nova verzija 9\.2/);
  await tap("Nova verzija"); await tap("Ažuriraj"); await wait(4000); await open(); await has("ugašena usred probe", VER, /^Verzija 9\.1/); is("bez ostataka", files(), files() === "igra.apk");
  latest = { v: "9.4", n: 99 }; await open(); await has("treba cijela aplikacija", `${DLG} + document.querySelector('#dlg a').href`, /otvori skinutu datoteku.*Bela\.apk/); await tap("Kasnije");
  await js("window.__pomak = 0; (()=>{ const n = Date.now; Date.now = () => n() + __pomak; window.__vid = []; document.addEventListener('visibilitychange', () => __vid.push(document.visibilityState)); })()");      // sat se pomiče prije odlaska: u pozadini Android zaledi aplikaciju
  // Početni zaslon se na sporom emulatoru zna otvarati dulje od nekoliko sekundi: vraćam se tek kad je aplikacija stvarno u pozadini.
  const state = () => (/ActivityRecord\{[^}]*hr\.bela\.igra[^]*?state=(\w+)/.exec(adb("shell", "dumpsys", "activity", "activities")) || [])[1];
  const away = async () => { const t = Date.now(); adb("shell", "input", "keyevent", "3"); let s; do { await wait(300); s = state(); } while(s !== "STOPPED" && Date.now() - t < 30000); console.log(`     u pozadini nakon ${Date.now() - t} ms (${s})`); await wait(700); };
  for(let i = 1; i <= 3; i++){
    asks = 0; await js("__pomak += 7e5; __vid.length = 0"); await away(); adb("shell", "am", "start", "-n", P + "/.MainActivity"); await until(`/9\\.4/.test(${DLG})`, 10);
    is("pita i kad se vratiš u otvorenu igru, " + i + ". put", asks, asks === 1); console.log("     vidljivost: " + await js("__vid.join(' ')")); await has("pitanje je tu", DLG, /9\.4/); await tap("Kasnije");
  }
  asks = 0; await away(); adb("shell", "am", "start", "-n", P + "/.MainActivity"); await wait(2500); is("ne gnjavi ako si se odmah vratio", asks, asks === 0);
  latest = { v: "9.5", n: 1 }; adb("install", "-r", path.join(D, "cijela.apk")); await open(); await has("ručno instalirana novija ima prednost", VER, /9\.5/); is("stara skinuta obrisana", files(), files() === "");
  adb("reverse", "--remove-all"); await open(); await has("bez interneta radi", `${VER} + ${DLG}`, /^Verzija 9\.5$/);
  console.log(bad ? `PALO: ${bad}` : "Sve provjere prošle."); process.exit(bad ? 1 : 0);
})().catch(e => { console.log("PALO", e); process.exit(1); });
