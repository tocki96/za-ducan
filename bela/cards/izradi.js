/* Slaže slike karata iz izvor/german.svgz: node bela/cards/izradi.js (treba Playwright i Python s Pillowom). */
const { chromium } = require("playwright"), fs = require("fs"), zlib = require("zlib"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const svg = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "izvor/german.svgz"))).toString().replace(/<\?xml[^>]*>/, "");
const font = fs.readFileSync(path.join(__dirname, "../fonts/a700.woff2")).toString("base64");
const TAG = ["7", "8", "9", "10", "D", "B", "K", "A"], COL = [7, 6, 5, 4, 3, 2, 1, 0], INK = ["#c4000c", "#8a5a00", "#006b12", "#7a2a10"], ICON = ["heart", "bell", "leaf", "acorn"];
const W = 128, H = 208, Z = 3;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Z }), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "karte-"));
  await p.setContent(`<style>@font-face{font-family:AH;font-weight:700;src:url(data:font/woff2;base64,${font})}body{margin:0;font:700 10px AH}#deck{position:absolute;width:0;height:0}#o{display:block}</style>${svg}<svg id="o" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="position:absolute;left:0;top:0"></svg>`);
  await p.evaluate(async () => {
    await document.fonts.ready;
    for(const id of ["heart-s", "bell-s", "leaf-s", "acorn-s", "card-outline", "card-shadow"]) document.getElementById(id).setAttribute("display", "none");
    // stare oznake u kutovima (U, O, K, brojevi), a kod likova i znak boje koji bi smetao novoj oznaci
    for(const g of document.querySelectorAll("#deck [id^='g-']")) for(const e of [...g.children]){
      const o = document.getElementById("o"); o.innerHTML = ""; const k = e.cloneNode(true); o.append(k); const b = k.getBBox(), R = b.x + b.width, B = b.y + b.height;
      if((B < 27 && (R < 27 || b.x > 117)) || (/king|queen|jack/.test(g.id) && R < 52 && B < 95 && b.width < 32)) e.remove();
    }
  });
  const shot = async (html, n) => { await p.evaluate(h => { document.getElementById("o").innerHTML = h; }, html); await p.screenshot({ path: path.join(tmp, n + ".png"), omitBackground: true }); };
  const card = fill => `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="9" fill="${fill}" stroke="#3a1a12" stroke-width="2"/>`;
  const box = {};
  for(const i of ICON) box[i] = await p.evaluate(i => { const o = document.getElementById("o"); o.innerHTML = `<use href="#${i}"/>`; const r = o.firstChild.getBBox(); return [r.x, r.y, r.width, r.height]; }, i);
  for(let s = 0; s < 4; s++){
    const icon = (x, y, w, h) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${box[ICON[s]].map((v, i) => i < 2 ? v - 1 : v + 2).join(" ")}"><use href="#${ICON[s]}"/></svg>`;
    for(let r = 0; r < 8; r++){
      const face = r > 3 && r < 7, [x, y, w, h] = face ? [16, 4, 122, 216] : r === 7 ? [40, 44, 64, 136] : s < 2 ? [21, 2, 102, 220] : [13, 2, 118, 220];
      const art = r === 7 ? `<g transform="translate(76 104)">${icon(-40, -84, 80, 80)}<g transform="rotate(180)">${icon(-40, -84, 80, 80)}</g><path d="M-44 0H44" stroke="${INK[s]}" stroke-width="2"/></g>`
        : `<svg x="${face ? 22 : 33}" y="4" width="${face ? 103 : 91}" height="200" viewBox="${COL[r] * 144 + x} ${y} ${w} ${h}"><use href="#${["heart", "diamond", "spade", "club"][s]}-suit"/></svg>`;
      await shot(card("#fffdf6") + art
        + (r === 4 || r === 5 ? `<g transform="translate(118 196) rotate(180)">${icon(0, 0, 25, 26)}</g>` : "")
        + `<text x="${r === 3 ? 3 : 6}" y="39" font-size="${r === 3 ? 36 : 43}" letter-spacing="${r === 3 ? -4 : 0}" fill="${INK[s]}" font-family="AH" font-weight="700">${TAG[r]}</text>${icon(6, 46, 25, 26)}`, s * 8 + r);
    }
    await shot(icon(0, 40, 128, 128), "boja" + s);
  }
  await shot(card("#fffdf6") + `<defs><pattern id="m" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#1d4f73"/><path d="M0 0h16M0 0v16" stroke="#e9f0f2" stroke-width="3"/><circle cx="8" cy="8" r="2.5" fill="#e9f0f2"/></pattern></defs><rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="4" fill="url(#m)" stroke="#1d4f73" stroke-width="2"/>`, "back");
  await b.close();
  execFileSync("python3", ["-c", "import sys,glob,os\nfrom PIL import Image\nfor f in glob.glob(sys.argv[1]+'/*.png'):\n  n=os.path.basename(f)[:-4]; m=Image.open(f).convert('RGBA')\n  if n[:4]=='boja': m=m.crop(m.getbbox()); m.thumbnail((96,96)); q=Image.new('RGBA',(96,96)); q.paste(m,((96-m.width)//2,(96-m.height)//2)); m=q\n  m.save(sys.argv[2]+'/'+n+'.webp',quality=78,method=6)", tmp, __dirname]);
})();
