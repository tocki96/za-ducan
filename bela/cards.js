/* Crteži karata po uzoru na mađarice, nacrtani za ovu igru (SVG). */
(function(root){
"use strict";
const INK = ["#c01a1f", "#a34a00", "#16693a", "#5b3216"];                  // boja slova po boji karte
const SUIT = [
  `<path d="M50 92C20 66 6 50 6 31 6 16 17 7 29 7c10 0 17 6 21 14C54 13 61 7 71 7c12 0 23 9 23 24 0 19-14 35-44 61z" fill="#d3222a"/><path d="M50 92c30-26 44-42 44-61C94 16 83 7 71 7c14 14 10 48-21 85z" fill="#a5131c"/><path d="M18 34c0-9 5-14 11-15" stroke="#ffb3a8" stroke-width="6" stroke-linecap="round" fill="none"/>`,
  `<path d="M43 4h14v14H43z" fill="#8a4a00"/><circle cx="50" cy="54" r="40" fill="#f3a21b"/><path d="M50 14a40 40 0 0 1 0 80c18-20 18-60 0-80z" fill="#d97a0b"/><path d="M11 46h78v14H11z" fill="#c1301c"/><path d="M50 62v26" stroke="#6b2d00" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="66" r="7" fill="#6b2d00"/><path d="M23 38c3-7 8-11 14-13" stroke="#ffe3a0" stroke-width="6" stroke-linecap="round" fill="none"/>`,
  `<path d="M50 4c10 14 40 26 38 50-1 18-20 24-34 18l4 24H42l4-24C32 78 13 72 12 54 10 30 40 18 50 4z" fill="#2c9650"/><path d="M50 4c10 14 40 26 38 50-1 18-20 24-34 18l-4-6z" fill="#187238"/><path d="M50 24v46M50 44 32 34M50 44l18-10M50 60 30 52M50 60l20-8" stroke="#bfe8a8" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  `<path d="M50 4v14" stroke="#4c6b1e" stroke-width="9" stroke-linecap="round"/><path d="M22 42h56c2 26-12 44-28 54C34 86 20 68 22 42z" fill="#b9762f"/><path d="M54 42h24c2 26-12 44-28 54 8-16 8-36 4-54z" fill="#8c5119"/><path d="M14 42c0-18 16-28 36-28s36 10 36 28c0 5-72 5-72 0z" fill="#5d8026"/><path d="M26 34l10-10M42 38l14-18M60 38l12-12" stroke="#b7d06a" stroke-width="4" stroke-linecap="round"/>`
];
const use = (s, x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 100 100">${SUIT[s]}</svg>`;
const COAT = [["#d3222a", "#8f1219"], ["#e58a12", "#a85a05"], ["#2c9650", "#155f30"], ["#9a5f28", "#663a12"]];

function pips(s, n){
  const ten = n === 10, L = ten ? 42 : 32, R = ten ? 74 : 69, M = ten ? 58 : 50.5, w = ten ? 23 : 26, y = { 7: [22, 58, 94], 8: [22, 58, 94], 9: [14, 44, 74, 104], 10: [14, 44, 74, 104] }[n];
  const a = y.flatMap(v => [[L, v], [R, v]]);
  if(n === 7) a.push([M, 40]); if(n === 8) a.push([M, 40], [M, 76]);
  if(n === 9) a.push([M, 59]); if(n === 10) a.push([M, 29], [M, 89]);
  return a.map(([x, v]) => use(s, x, v, w)).join("");
}
/* Dečko, baba i kralj: poprsje u boji karte. */
function court(s, r){
  const [a, b] = COAT[s], skin = "#f3c79b", shade = "#dba06f", hair = ["#5a2d12", "#c98524", "#d9d3c7"][r - 4];
  const body = `<path d="M26 146c0-34 12-48 38-48s38 14 38 48z" fill="${a}"/><path d="M64 98c26 0 38 14 38 48H76c4-18 0-36-12-48z" fill="${b}"/>`;
  const face = `<path d="M57 82h14v20l-7 7-7-7z" fill="${shade}"/><ellipse cx="64" cy="68" rx="16" ry="20" fill="${skin}"/><path d="M70 50c12 4 14 30-2 38 6-12 6-26 2-38z" fill="${shade}"/><circle cx="58" cy="67" r="2.2" fill="#2a1a12"/><circle cx="70" cy="67" r="2.2" fill="#2a1a12"/><path d="M64 68l-2 7h4" stroke="#a9693c" stroke-width="1.8" fill="none"/>`;
  const mouth = `<path d="M58 80q6 4 12 0" stroke="#a02a22" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
  let x;
  if(r === 4) x = `<path d="M46 74c-4-22 6-30 18-30s22 8 18 30l-5-14H51z" fill="${hair}"/>${face}${mouth}<path d="M42 52c4-20 40-24 46-2-14-5-32-5-46 2z" fill="${a}"/><path d="M42 52c14-7 32-7 46-2l2 6c-16-6-34-5-50 2z" fill="${b}"/><path d="M82 44c4-16 12-22 18-24 0 12-6 22-14 28z" fill="#fff" stroke="#c9b58c" stroke-width="1.5"/><path d="M50 100l14 14 14-14" stroke="#ffe9b0" stroke-width="4" fill="none"/>`;
  if(r === 5) x = `<path d="M40 104c-2-42 4-62 24-62s26 20 24 62c-8 4-12 0-12-8V62H52v34c0 8-4 12-12 8z" fill="${hair}"/>${face}${mouth}<path d="M46 56c4-14 32-14 36 0-10-5-26-5-36 0z" fill="${hair}"/><path d="M46 46l4-14 7 9 7-13 7 13 7-9 4 14c-12-5-24-5-36 0z" fill="#f0b92c" stroke="#a46c06" stroke-width="1.5"/><circle cx="53" cy="70" r="0" /><path d="M50 102q14 16 28 0" stroke="#fff3cf" stroke-width="4" stroke-dasharray="1 6" stroke-linecap="round" fill="none"/>`;
  if(r === 6) x = `${face}<path d="M46 66c0 34 8 42 18 46 10-4 18-12 18-46-2 8-6 10-10 9q-8-4-16 0c-4 1-8-1-10-9z" fill="${hair}"/><path d="M82 66c0 34-8 42-18 46 6-10 8-24 8-37 4 1 8-1 10-9z" fill="#b3aa98"/><path d="M59 83q5 3 10 0" stroke="#a02a22" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M42 54V26l11 11 11-17 11 17 11-11v28c-14-5-30-5-44 0z" fill="#f0b92c" stroke="#a46c06" stroke-width="1.5"/><path d="M42 54c14-5 30-5 44 0v-8c-14-5-30-5-44 0z" fill="${a}"/><path d="M30 122q34-22 68 0" stroke="#fff" stroke-width="8" fill="none"/><path d="M30 122q34-22 68 0" stroke="#2a1a12" stroke-width="3" stroke-dasharray="2 9" fill="none"/>`;
  return body + x + use(s, 70, 112, 28);
}
function ace(s){
  const rays = Array.from({ length: 12 }, (_, i) => `<path d="M62 76l-4-52h8z" fill="#f0b92c" transform="rotate(${i * 30} 62 76)"/>`).join("");
  return `<g opacity=".55">${rays}</g><circle cx="62" cy="76" r="36" fill="#fffaf0"/>${use(s, 33, 47, 58)}`;
}
const TAG = ["7", "8", "9", "10", "D", "B", "K", "A"];
function face(c){
  const s = c >> 3, r = c & 7, two = r === 3;
  return `<svg viewBox="0 0 104 150" aria-hidden="true"><rect x="1" y="1" width="102" height="148" rx="9" fill="#fffaf0" stroke="#3a1a12" stroke-width="2"/>
<svg x="2" y="2" width="100" height="146" viewBox="2 2 100 146">${r < 4 ? pips(s, r + 7) : r === 7 ? ace(s) : court(s, r)}</svg>
<text x="${two ? 4 : 7}" y="35" font-size="${two ? 32 : 37}" font-weight="700" letter-spacing="${two ? -3 : 0}" fill="${INK[s]}">${TAG[r]}</text>${use(s, 6, 41, 24)}</svg>`;
}
const back = `<svg viewBox="0 0 104 150" aria-hidden="true"><rect x="1" y="1" width="102" height="148" rx="9" fill="#fffaf0" stroke="#3a1a12" stroke-width="2"/><rect x="8" y="8" width="88" height="134" rx="5" fill="#1d4f73"/><path d="M52 14l38 61-38 61-38-61z" fill="none" stroke="#f0b92c" stroke-width="4"/><path d="M52 40l22 35-22 35-22-35z" fill="#f0b92c"/><path d="M52 58l11 17-11 17-11-17z" fill="#1d4f73"/></svg>`;
root.Cards = { face, back, icon: s => `<svg class="ic" viewBox="0 0 100 100" aria-hidden="true">${SUIT[s]}</svg>` };
})(self);
