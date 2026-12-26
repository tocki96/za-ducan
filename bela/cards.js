/* Dva špila slika: cards/hrv = Hrvatice, cards = tradicionalni njemački. Porijeklo i licence: cards/IZVOR.txt. */
{
const list = [...Array(32).keys()], img = src => `<img src="${src}" alt="" decoding="sync" draggable="false">`, keep = {};
/* Znakovi boja po uzoru na Hrvatice: srce, bundeva, pik, žir. */
const SUIT = [
  '<path d="M50 94C18 66 6 50 6 31 6 16 17 7 29 7c10 0 17 6 21 14C54 13 61 7 71 7c12 0 23 9 23 24 0 19-12 35-44 63z" fill="#d8141c"/><path d="M50 94c32-28 44-44 44-63C94 16 83 7 71 7c12 16 6 52-21 87z" fill="#9c0d14"/>',
  '<circle cx="50" cy="50" r="42" fill="#f4c816" stroke="#3a2408" stroke-width="4"/><path d="M8 50a42 42 0 0 0 84 0z" fill="#2f7d32"/><path d="M9 38Q50 22 91 38v22Q50 44 9 60z" fill="#a51c1c" stroke="#3a2408" stroke-width="3"/><path d="M50 14v14" stroke="#3a2408" stroke-width="6" stroke-linecap="round"/><path d="M50 92l-6 7h12z" fill="#2f7d32"/>',
  '<path d="M50 6C22 16 6 40 14 66c5 16 22 20 36 14z" fill="#f2d21c"/><path d="M50 6c28 10 44 34 36 60-5 16-22 20-36 14z" fill="#2f8f35"/><path d="M50 6C22 16 6 40 14 66c5 16 22 20 36 14 14 6 31 2 36-14C94 40 78 16 50 6zM50 6v90" fill="none" stroke="#24521f" stroke-width="4" stroke-linecap="round"/>',
  '<path d="M28 50V26C28 12 38 4 50 4s22 8 22 22v24z" fill="#f4c816"/><path d="M50 4c12 0 22 8 22 22v24H52c6-14 6-32-2-46z" fill="#c4281c"/><path d="M16 58c0-12 14-16 34-16s34 4 34 16c0 16-14 26-34 26S16 74 16 58z" fill="#2f7d32"/><path d="M22 58h56M26 69h48" stroke="#174a1b" stroke-width="4" stroke-linecap="round"/><path d="M50 84c0 6 4 10 12 12" stroke="#2f7d32" stroke-width="6" fill="none" stroke-linecap="round"/>'
];
const SETS = { h: { name: "Hrvatice", dir: "cards/hrv/", r: 1.539 }, n: { name: "Njemačke", dir: "cards/", r: 1.625 } };
self.Cards = {
  SETS, set: "h",
  use(k){                                         // učitaj cijeli špil odmah da karte ne trepere
    this.set = SETS[k] ? k : "h"; const s = SETS[this.set];
    document.documentElement.style.setProperty("--r", s.r);
    keep[this.set] ||= list.map(n => { const i = new Image(); i.src = `${s.dir}${n}.webp`; i.decode?.().catch(() => {}); return i; });
  },
  face(c){ return img(`${SETS[this.set].dir}${c}.webp`); },
  back: `<img alt="" draggable="false" src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150" preserveAspectRatio="none"><defs><pattern id="d" width="14" height="14" patternUnits="userSpaceOnUse" x="1" y="5"><circle cx="7" cy="7" r="2" fill="#f3c9c4"/></pattern></defs><rect width="100" height="150" rx="8" fill="#fff"/><rect x="6" y="6" width="88" height="138" rx="5" fill="#b3262e"/><rect x="6" y="6" width="88" height="138" rx="5" fill="url(#d)"/><circle cx="50" cy="75" r="27" fill="#fff"/><path d="M50 95C36 84 31 78 31 69c0-6 4-10 9-10 5 0 8 3 10 6 2-3 5-6 10-6 5 0 9 4 9 10 0 9-5 15-19 26z" fill="#b3262e"/></svg>')}">`,
  icon: s => Cards.set === "h" ? `<svg class="ic" viewBox="0 0 100 100" aria-hidden="true">${SUIT[s]}</svg>` : `<img class="ic" src="cards/boja${s}.webp" alt="">`
};
}
