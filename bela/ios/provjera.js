// Vrti se u aplikaciji u simulatoru (vidi izradi.sh): radi li sve što igra treba, i igra li se.
const o = {}, $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms)), errs = [];
window.addEventListener("error", e => errs.push(String(e.message))); window.addEventListener("unhandledrejection", e => errs.push(String(e.reason)));
o.adresa = location.href; o.sigurno = isSecureContext; o.verzija = $("#ver").textContent; o.ios = navigator.userAgent.match(/OS [\d_]+/)?.[0];
o.izbornik = [...document.querySelectorAll("#nav button")].map(b => b.textContent).join(", ");
o.font = document.fonts.check("800 17px Nunito"); o.slike = [...document.images].every(i => i.naturalWidth > 0);
const px = v => { const d = document.createElement("div"); d.style.cssText = `position:fixed;height:var(${v})`; document.body.append(d); const h = d.getBoundingClientRect().height; d.remove(); return h; };
o.rubovi = ["--st", "--sb", "--sl", "--sr"].map(px); o.zaslon = [innerWidth, innerHeight];
const raw = crypto.getRandomValues(new Uint8Array(32)), key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]), iv = raw.slice(0, 12);
const box = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode("bela")); o.sifriranje = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, box)) === "bela";
const base = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveBits"]), t0 = performance.now(); await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: iv, iterations: 150000 }, base, 512); o.kljucMs = Math.round(performance.now() - t0);
o.krivulja = !!(await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"])).privateKey; o.socket = typeof WebSocket; o.podijeli = typeof navigator.share;
$("[data-do=net]").click(); o.prijatelji = $("#dlg").innerText.replace(/\n+/g, " | ").slice(0, 120); $("#dlg .cl").click(); await wait(300);
$("[data-do=new]").click(); await wait(200); $('#dlg [data-v="501"]').click();
let n = 0; const T = Date.now(); while(Date.now() - T < 25000){ const d = $("#dlg"); if(d.open) d.close(); const b = $("[data-bid],[data-decl],[data-bela]") || $("#hand .go"); if(b){ b.click(); n++; } await wait(60); }
o.potezi = n; o.spremljeno = !!JSON.parse(localStorage["bela-igra-1"] || "null");
const W = innerWidth, H = innerHeight, [st, sb] = o.rubovi;
o.preko = [...document.querySelectorAll("#score,#dock button,#hand button,.pl")].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.top < st - 1 || q.bottom > H - sb + 1 || q.left < -1 || q.right > W + 1); }).map(e => e.id || e.className);
o.greske = errs; return JSON.stringify(o, null, 1);
