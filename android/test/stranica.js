// Test stranice (index.html, sw.js) u Chromeu kao na mobitelu. Lokalno: node android/test/stranica.js
// Na GitHubu: playwright-core + Chrome s računala (CHROME=/usr/bin/google-chrome).
let pw; try{ pw = require("playwright"); }catch(e){ pw = require("playwright-core"); }
const fs = require("fs"), path = require("path"), http = require("http"), { execFileSync } = require("child_process");
const ROOT = path.resolve(__dirname, "../.."), SITE = "https://tocki96.github.io/za-ducan/";
const html = fs.readFileSync(path.join(ROOT, "index.html"));
const PY = execFileSync("python3", [path.join(__dirname, "poveznica.py")]).toString().trim();
let fails = 0; const ok = (c, m) => { console.log((c ? "OK      " : "GREŠKA  ") + m); if(!c) fails++; };
const pack = (d, b64) => "j" + Buffer.from(JSON.stringify(d)).toString("base64url");

async function ctx(b, mock, opts){
  const c = await b.newContext({ ...pw.devices["Pixel 7"], serviceWorkers: "block", ...opts });
  await c.route(/^https?:\/\//, r => {
    const u = r.request().url();
    if(/^https:\/\/(tocki96\.github\.io\/za-ducan|za-ducan\.local)\/(index\.html)?([#?].*)?$/.test(u)) return r.fulfill({ body: html, contentType: "text/html" });
    if(/^https:\/\/tocki96\.github\.io\/za-ducan\/p\/([#?].*)?$/.test(u)) return r.fulfill({ body: fs.readFileSync(path.join(ROOT, "p/index.html")), contentType: "text/html" });
    return r.abort();
  });
  await c.addInitScript(mock => {
    window.shared = null; window.calls = [];
    if(mock === "app"){
      delete window.webkitSpeechRecognition; delete window.SpeechRecognition;
      window.ZaDucan = { version: () => 11, versionName: () => "2.0", has: () => false, speak: () => (calls.push("speak"), false), keepOn: o => calls.push("keepOn:" + o), listen: () => calls.push("listen"),
        checkUpdate: () => { calls.push("check"); setTimeout(() => zdUpdate({ v: 5, ime: "1.4", novo: "probno" }), 50); },
        update: () => { calls.push("update"); zdUpdateState("Preuzimam novu verziju… 40 %", true); },
        share: (t, x) => { shared = { title: t, text: x }; },
        remind: (l, at) => { rcalls.push("remind:" + l); const a = window.remindAnswer || "ok"; if(a === "ok" || a === "tocno") rems[l] = at; return a; },
        unremind: l => { rcalls.push("unremind:" + l); delete rems[l]; }, reminders: () => JSON.stringify(rems),
        state: j => { lastState = JSON.parse(j); }, notifSettings: () => rcalls.push("settings"),
        exactSettings: () => rcalls.push("exact"), exactNo: () => rcalls.push("exactNo") };
      window.rems = {}; window.rcalls = []; window.lastState = null;
    }else{
      navigator.share = async d => { window.shared = d; };
      if(mock === "star") delete window.DecompressionStream;
    }
  }, mock);
  const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); return p;
}
const msg = p => p.textContent("#tmsg");

(async () => {
  const b = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const pages = [];

  // ---------- osnovno: brzo dodaj, obavijest, dućani, kupljeno ----------
  const a = await ctx(b); pages.push(a);
  await a.goto(SITE + "index.html");
  await a.click("#posalji"); ok((await msg(a)).includes("Popis je prazan"), "slanje praznog popisa: " + await msg(a));
  for(let k = 0; k < 3; k++) await a.click('[data-chip="Mlijeko"]');
  ok((await a.textContent('[data-chip="Mlijeko"]')).includes("× 3"), "brzo dodaj 3× = Mlijeko × 3");
  const tb = await a.$eval("#toast", e => { const r = e.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - innerHeight / 2) < 30; });
  ok(tb, "obavijest na sredini ekrana");
  await a.click("#storeAdd"); await a.click('[data-sugg="Lidl"]');
  ok(await a.$eval('#where button[aria-pressed=true]', e => e.textContent === "Lidl" && getComputedStyle(e).backgroundColor === "rgb(255, 255, 255)"), "odabrani dućan bijel");
  await a.fill("#novo", 'Čokolada "Milka" & <b>'); await a.press("#novo", "Enter");
  await a.click('[data-sel=""]'); await a.click('[data-chip="Kruh"]');
  ok(await a.evaluate(() => getComputedStyle(document.body).backgroundColor === "rgb(0, 0, 0)"), "crna pozadina");
  ok((await a.textContent("#verzija")) === "Web verzija", "u Chromeu dolje piše Web verzija");
  ok(await a.isHidden("#podsjeti") && await a.isHidden("#podInfo"), "na webu nema podsjetnika");
  ok(await a.$eval(".box", e => getComputedStyle(e).borderTopColor === "rgb(255, 255, 255)"), "kućica za kvačicu ima bijeli okvir");
  await a.click('.row:has-text("Mlijeko")');     // Mlijeko kupljeno: ne šalje se
  await a.click("#posalji"); await a.waitForFunction(() => window.shared);
  const sh = await a.evaluate(() => shared);
  ok(sh.text.includes("Lidl:\n• Čokolada") && sh.text.includes("Bilo koji dućan:\n• Kruh") && !sh.text.includes("Mlijeko"), "tekst poruke po dućanima, bez kupljenog");
  const link = sh.text.match(/https:\/\/\S+/)[0]; ok(link.startsWith(SITE + "p/#p=z"), "poveznica (" + link.length + " znakova)");
  await a.click("#obrisi"); ok((await msg(a)).includes("Obrisano kupljeno: 1"), "obriši kupljeno");
  await a.click("#vrati"); ok((await a.$$eval(".nm", x => x.map(e => e.textContent))).some(t => t.startsWith("Mlijeko")), "Vrati vraća obrisano");
  await a.click("#obrisi");
  const shown = () => a.$eval("#toast", e => e.classList.contains("show"));
  await a.waitForTimeout(4500); const s45 = await shown(); await a.waitForTimeout(1000);
  ok(s45 && !(await shown()), "obriši kupljeno: Vrati traje 5 sekundi");
  await a.evaluate(() => { let b; while((b = document.querySelector(".row[aria-pressed=false]"))) b.click(); });
  await a.evaluate(() => window.shared = null); await a.click("#posalji");
  ok((await msg(a)).includes("Sve je kupljeno"), "slanje kad je sve kupljeno: " + await msg(a));
  await a.reload(); ok(await a.$eval('#where button[aria-pressed=true]', e => e.textContent) === "Bilo koji", "nakon otvaranja odabran Bilo koji");

  // ---------- primanje (web, Android) ----------
  const r = await ctx(b); pages.push(r);
  await r.goto(link); await r.waitForSelector("#primljeno:not([hidden])");   // p/ (bez aplikacije) prebaci na stranicu
  ok(/^\/za-ducan\/(index\.html)?$/.test(new URL(r.url()).pathname), "poveznica p/ prebacila na stranicu: " + r.url());
  ok((await r.textContent("#primNaslov")) === "Primljen popis: Moj popis", "prikazan primljeni popis");
  ok(await r.isVisible("#primApp") && (await r.getAttribute("#primApp", "href")).startsWith("intent://import?p=z"), "gumb Otvori u aplikaciji (intent)");
  ok(!(await r.evaluate(() => location.hash)), "# maknut iz adrese");
  await r.click("#primSpremi");
  ok((await r.textContent("#listName")) === "Moj popis (primljen)", "isto ime postoji: " + await r.textContent("#listName"));
  ok(JSON.stringify(await r.$$eval(".nm", x => x.map(e => e.textContent))) === JSON.stringify(['Čokolada "Milka" & <b>', "Kruh"]), "namirnice spremljene");
  await r.reload(); ok(await r.isHidden("#primljeno"), "osvježavanje ne uvozi ponovno");
  await r.goto(SITE + "#p=" + PY); await r.waitForSelector("#primljeno:not([hidden])");
  ok((await r.textContent("#primSadrzaj")).includes("Čokolada × 3"), "zapis iz Pythona (kao u emulatoru)");
  ok(await r.evaluate(() => onBack()) === true && await r.isHidden("#primljeno"), "Natrag zatvara primljeni popis");
  await r.goto(SITE + "#p=zAAAAbbbb"); await r.waitForTimeout(300); ok((await msg(r)).includes("nije ispravna"), "loša poveznica");

  // dugo ime primljeno 4 puta: prije se tu stranica zamrzla (beskonačna petlja)
  const long = pack({ n: "Tjedna kupovina za baku i djeda subota 1", s: ["Lidl", "", "Nekorišten"], i: [["Kruh", 1, 1], ["Mlijeko", 2, 0]] });
  for(let k = 0; k < 4; k++){
    await r.goto(SITE + "#p=" + long); await r.waitForSelector("#primljeno:not([hidden])");
    await Promise.race([r.click("#primSpremi"), new Promise((_, no) => setTimeout(() => no(new Error("zamrznuto")), 5000))]).catch(e => ok(false, "dugo ime: " + e.message));
  }
  const names = await r.evaluate(() => JSON.parse(localStorage["popis-namirnica-lists-v1"]).map(l => l.name));
  ok(names.length === new Set(names).size && names.every(n => n.length <= 40) && names.filter(n => n.startsWith("Tjedna")).length === 4, "dugo ime 4×: različita imena do 40 znakova");
  const st = await r.evaluate(() => JSON.parse(localStorage["popis-namirnica-stores-v1"]).map(s => s.name));
  ok(JSON.stringify(st) === JSON.stringify(["Lidl"]), "poveznica ne dodaje prazne ni nekorištene dućane: " + JSON.stringify(st));

  // "Dodaj na popis": primljeno na otvoreni popis, bez dvostrukih namirnica; Vrati poništi
  const m = await ctx(b); pages.push(m);
  await m.goto(SITE + "index.html"); await m.click('[data-chip="Mlijeko"]'); await m.click('[data-chip="Kruh"]'); await m.click('.row:has-text("Kruh")');
  const state = () => m.evaluate(() => ({ items: JSON.parse(localStorage["popis-namirnica-v1"]).map(i => [i.name, i.qty, !!i.done, (JSON.parse(localStorage["popis-namirnica-stores-v1"] || "[]").find(s => s.id === i.store) || {}).name || ""]),
    stores: JSON.parse(localStorage["popis-namirnica-stores-v1"] || "[]").map(s => s.name), lists: JSON.parse(localStorage["popis-namirnica-lists-v1"] || "[]").length }));
  const s0 = await state();
  await m.goto(SITE + "#p=" + pack({ n: "Od mame", s: ["Lidl", "Pekara"], i: [["Mlijeko", 3, -1], ["Kruh", 1, 1], ["Jaja", 2, 0], ["jaja", 4, 0]] }));
  await m.waitForSelector("#primljeno:not([hidden])");
  ok((await m.textContent("#primDodaj")) === "Dodaj na popis: Moj popis", "gumb: " + await m.textContent("#primDodaj"));
  await m.click("#primDodaj"); const s1 = await state();
  ok(await m.isHidden("#primljeno") && (await m.textContent("#listName")) === "Moj popis" && s1.lists <= 1, "dodano na otvoreni popis, bez novog popisa");
  ok(JSON.stringify(s1.items) === JSON.stringify([["Mlijeko", 3, false, ""], ["Kruh", 1, false, ""], ["Jaja", 4, false, "Lidl"]]), "bez dvostrukih: veća količina, kupljeno vraćeno, novo u svom dućanu: " + JSON.stringify(s1.items));
  ok(JSON.stringify(s1.stores) === JSON.stringify(["Lidl"]), "napravljen samo dućan koji treba: " + JSON.stringify(s1.stores));
  ok((await msg(m)) === "Dodano na popis Moj popis: 2, već je bilo: 1", "poruka: " + await msg(m));
  await m.click("#vrati"); const s2 = await state();
  ok(JSON.stringify(s2.items) === JSON.stringify(s0.items) && s2.stores.length === 0, "Vrati poništi dodavanje: " + JSON.stringify(s2));
  await m.reload(); ok(JSON.stringify((await state()).items) === JSON.stringify(s0.items), "poništeno ostaje i nakon otvaranja");

  // stari preglednik bez DecompressionStream
  const o = await ctx(b, "star"); pages.push(o);
  await o.goto(link); await o.waitForTimeout(300); ok((await msg(o)).includes("prestar"), "stari preglednik: " + await msg(o));

  // ---------- aplikacija (lažni Android) ----------
  const p = await ctx(b, "app"); pages.push(p);
  await p.goto("https://za-ducan.local/index.html"); await p.waitForTimeout(300);
  ok((await p.textContent("#novaVerzija")).includes("1.4: probno"), "gumb nove verzije");
  ok((await p.textContent("#verzija")) === "Verzija 2.0", "u aplikaciji dolje piše Verzija 2.0");
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.evaluate(() => zdUpdate({ v: 5, ime: "1.4" }));
  ok(await p.$eval("#novaVerzija", e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; }), "gumb nove verzije se vidi i kad je popis spušten");
  ok(await p.$eval("#verzija", e => { const r = e.getBoundingClientRect(); return r.right > innerWidth - 40; }), "verzija je u desnom kutu");
  await p.click("#novaVerzija"); ok(await p.isDisabled("#novaVerzija"), "gumb zaključan tijekom preuzimanja");
  await p.evaluate(() => zdUpdate({ v: 5, ime: "1.4" })); ok(!(await p.isDisabled("#novaVerzija")), "gumb se vrati nakon odustajanja");
  await p.evaluate(h => { location.hash = h; }, "#p=" + PY); await p.waitForSelector("#primljeno:not([hidden])");
  ok(await p.isHidden("#primApp"), "u aplikaciji nema gumba Otvori u aplikaciji"); await p.click("#primSpremi");
  await p.click("#posalji"); await p.waitForFunction(() => window.shared);
  ok((await p.evaluate(() => shared.title)) === "Popis za dućan: Od Ivice", "aplikacija šalje preko Androida");
  await p.click("#citaj"); ok((await msg(p)).includes("hrvatskog glasa"), "nema hrvatskog glasa: poruka");
  await p.click("#mic"); await p.evaluate(() => zdHeard("jabuke")); ok((await p.$$eval(".nm", x => x.map(e => e.textContent))).includes("Jabuke"), "diktiranje dodaje namirnicu");
  ok(JSON.stringify(await p.evaluate(() => calls)) === JSON.stringify(["check", "update", "speak", "listen"]), "pozivi Androidu: " + JSON.stringify(await p.evaluate(() => calls)));

  // ---------- podsjetnik (aplikacija), sat: subota 2. 1. 2027. 10:30 u Zagrebu ----------
  const q = await ctx(b, "app", { timezoneId: "Europe/Zagreb" }); pages.push(q);
  await q.clock.install({ time: new Date("2027-01-02T10:30:00+01:00") });
  await q.goto("https://za-ducan.local/index.html"); await q.waitForTimeout(200);
  const T = s => new Date(s).getTime(), txt = sel => q.textContent(sel);
  ok(await q.isVisible("#podsjeti") && await q.isHidden("#podInfo"), "gumb Podsjeti me, bez postavljenog podsjetnika");
  await q.click("#podsjeti");
  ok(await q.isVisible("#podsjetnik") && (await txt("#podNaslov")) === "Podsjetnik za popis: Moj popis", "otvoren izbornik podsjetnika");
  const dani = await q.$$eval("#podDani button", x => x.map(e => e.textContent));
  ok(JSON.stringify(dani) === JSON.stringify(["Danas", "Sutra", "Prekosutra", "Utorak 5. 1.", "Srijeda 6. 1.", "Četvrtak 7. 1.", "Petak 8. 1.", "Subota 9. 1."]), "dani: " + JSON.stringify(dani));
  ok((await txt("#podVrijeme")) === "9:00" && (await txt("#podRecenica")) === "Podsjetit ću te sutra u 9:00.", "zadano: " + await txt("#podRecenica"));
  await q.click('[data-podd="0"]');
  ok((await txt("#podRecenica")).startsWith("To vrijeme je već prošlo") && await q.isDisabled("#podPostavi"), "prošlo vrijeme se ne može postaviti");
  await q.click('[data-podm="60"]'); await q.click('[data-podm="60"]'); await q.click('[data-podm="-15"]');
  ok((await txt("#podRecenica")) === "Podsjetit ću te danas u 10:45." && !(await q.isDisabled("#podPostavi")), "sat ±: " + await txt("#podRecenica"));
  for(let k = 0; k < 14; k++) await q.click('[data-podm="60"]');
  await q.click('[data-podd="4"]');
  ok((await txt("#podVrijeme")) === "0:45" && (await txt("#podRecenica")) === "Podsjetit ću te u srijedu 6. siječnja u 0:45.", "preko ponoći i dan u tjednu: " + await txt("#podRecenica"));
  await q.click("#podPostavi");
  ok(await q.evaluate(() => rems.main) === T("2027-01-06T00:45:00+01:00"), "Androidu točno vrijeme: " + new Date(await q.evaluate(() => rems.main)).toISOString());
  ok(await q.isHidden("#podsjetnik") && (await msg(q)) === "Podsjetnik postavljen: u srijedu 6. siječnja u 0:45", "poruka: " + await msg(q));
  ok((await txt("#podInfo")) === "Podsjetnik: u srijedu 6. siječnja u 0:45", "na popisu piše podsjetnik: " + await txt("#podInfo"));
  await q.click("#podInfo");
  ok(await q.isVisible("#podSad") && (await q.$eval('[data-podd="4"]', e => e.getAttribute("aria-pressed"))) === "true" && (await txt("#podVrijeme")) === "0:45", "otvoren s postavljenim podsjetnikom");
  await q.click('[data-podq="1,1020"]');
  ok(await q.evaluate(() => rems.main) === T("2027-01-03T17:00:00+01:00") && (await msg(q)) === "Podsjetnik postavljen: sutra u 17:00", "Sutra popodne jednim dodirom (zamijeni stari)");
  await q.click("#podInfo"); await q.click("#podMakni");
  ok(await q.isHidden("#podInfo") && !(await q.evaluate(() => rems.main)) && (await msg(q)) === "Podsjetnik maknut", "Makni podsjetnik");
  await q.evaluate(() => remindAnswer = "pitam"); await q.click("#podsjeti"); await q.click('[data-podq="1,540"]');
  ok(await q.isVisible("#podsjetnik") && await q.isHidden("#podIskljuceno"), "čeka Androidovo pitanje za obavijesti");
  await q.evaluate(() => zdReminded(false));
  ok(await q.isVisible("#podIskljuceno"), "odbijene obavijesti: objašnjenje i gumb za postavke");
  await q.click("#podPostavke"); ok((await q.evaluate(() => rcalls)).includes("settings"), "gumb otvara postavke obavijesti");
  await q.evaluate(() => zdReminded(true));
  ok(await q.isHidden("#podsjetnik") && (await msg(q)) === "Podsjetnik postavljen: sutra u 9:00", "dopuštene obavijesti: postavljen");
  await q.evaluate(() => remindAnswer = "iskljuceno"); await q.click("#podsjeti"); await q.click("#podPostavi");
  ok(await q.isVisible("#podIskljuceno"), "isključene obavijesti: objašnjenje");
  ok(await q.evaluate(() => onBack()) === true && await q.isHidden("#podsjetnik"), "Natrag zatvara podsjetnik");
  await q.evaluate(() => remindAnswer = "tocno"); await q.click("#podsjeti"); await q.click('[data-podq="1,540"]');
  ok(await q.isVisible("#podTocno") && await q.isHidden("#podIzbor") && !(await q.$eval("#toast", e => e.classList.contains("show"))) && (await txt("#podInfo")) === "Podsjetnik: sutra u 9:00", "postavljen, nudi dopuštenje za točno vrijeme (bez izbornika i obavijesti preko)");
  ok(await q.$eval("#podTocnoDa", e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "gumb Dopusti točno vrijeme se vidi");
  await q.click("#podTocnoDa"); ok((await q.evaluate(() => rcalls)).includes("exact") && await q.isHidden("#podsjetnik"), "Dopusti točno vrijeme: Androidove postavke");
  await q.click("#podsjeti"); await q.click('[data-podq="1,1020"]'); await q.click("#podTocnoNe");
  ok((await q.evaluate(() => rcalls)).includes("exactNo") && await q.isHidden("#podsjetnik") && (await txt("#podInfo")) === "Podsjetnik: sutra u 17:00", "Ne treba: podsjetnik ostaje");
  await q.evaluate(() => remindAnswer = "pitam"); await q.click("#podsjeti"); await q.click('[data-podq="1,540"]'); await q.evaluate(() => zdReminded(true, true));
  ok(await q.isVisible("#podTocno"), "nakon dopuštenja za obavijesti nudi i točno vrijeme");
  await q.evaluate(() => onBack());
  await q.evaluate(() => remindAnswer = "ok");
  await q.click('[data-chip="Kruh"]'); await q.click('[data-chip="Jaja"]'); await q.click('[data-chip="Jaja"]');
  ok(JSON.stringify(await q.evaluate(() => lastState.main)) === JSON.stringify({ n: "Moj popis", o: ["Kruh", "Jaja × 2"] }), "Androidu sažetak za obavijest: " + JSON.stringify(await q.evaluate(() => lastState)));
  await q.click('.row:has-text("Kruh")'); await q.click('.row:has-text("Jaja")');
  ok(JSON.stringify(await q.evaluate(() => lastState.main.o)) === "[]", "sve kupljeno: sažetak prazan (obavijesti neće biti)");
  await q.click("#listBtn"); await q.fill("#newListName", "Drugi"); await q.press("#newListName", "Enter");
  ok((await txt("#listName")) === "Drugi", "drugi popis");
  await q.click("#podsjeti"); await q.click('[data-podq="1,540"]');
  const drugi = await q.evaluate(() => Object.keys(rems).find(k => k !== "main"));
  await q.evaluate(() => { location.hash = "#l=main"; }); await q.waitForTimeout(200);
  ok((await txt("#listName")) === "Moj popis" && !(await q.evaluate(() => location.hash)), "dodir na obavijest otvori taj popis (#l=)");
  await q.evaluate(() => { location.hash = "#l=nepostoji"; }); await q.waitForTimeout(200);
  ok((await txt("#listName")) === "Moj popis", "nepostojeći popis: ništa");
  await q.click("#listBtn"); await q.click(`[data-ldel="${drugi}"]`);
  ok((await q.evaluate(() => rcalls)).includes("unremind:" + drugi) && !(await q.evaluate(d => rems[d], drugi)), "obrisan popis: makne se i podsjetnik");

  // ---------- sw.js: bez interneta se otvara popis, ne APK preuzet u pregledniku ----------
  const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".apk": "application/vnd.android.package-archive" };
  const srv = http.createServer((q, s) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if(!f.startsWith(ROOT) || !fs.existsSync(f)){ s.writeHead(404); return s.end(); }
    s.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(s);
  }).listen(0);
  const U = `http://localhost:${srv.address().port}/`;
  const c = await b.newContext({ ...pw.devices["Pixel 7"], acceptDownloads: true }); const w = await c.newPage(); pages.push(w); w.errs = [];
  await w.goto(U + "index.html"); await w.evaluate(() => navigator.serviceWorker.ready); await w.reload();
  ok(await w.evaluate(() => !!navigator.serviceWorker.controller), "sw.js upravlja stranicom");
  await w.goto(U + "za-ducan.apk").catch(() => {});      // preuzimanje APK-a u pregledniku
  await w.waitForTimeout(1000); await c.setOffline(true);
  const off = await w.goto(U).then(x => x.text()).catch(e => "greška: " + e.message);
  ok(off.includes('id="novo"'), "bez interneta otvara popis (ne APK)");
  srv.close();

  for(const x of pages) if(x.errs.length) ok(false, "greške na stranici: " + JSON.stringify(x.errs));
  await b.close();
  console.log(fails ? `UKUPNO: ${fails} GREŠAKA` : "UKUPNO: SVE PROŠLO");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
