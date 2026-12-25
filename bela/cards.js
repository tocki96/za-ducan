/* Dva špila slika: cards/h = Hrvatice, cards = tradicionalni njemački. Porijeklo i licence: cards/IZVOR.txt. */
{
const list = [...Array(32).keys()], img = src => `<img src="${src}" alt="" decoding="sync" draggable="false">`, keep = {};
const SETS = { h: { name: "Hrvatice", dir: "cards/h/", r: 1.576 }, n: { name: "Njemačke", dir: "cards/", r: 1.625 } };
self.Cards = {
  SETS, set: "h",
  use(k){                                         // učitaj cijeli špil odmah da karte ne trepere
    this.set = SETS[k] ? k : "h"; const s = SETS[this.set];
    document.documentElement.style.setProperty("--r", s.r);
    keep[this.set] ||= list.map(n => { const i = new Image(); i.src = `${s.dir}${n}.webp`; i.decode?.().catch(() => {}); return i; });
  },
  face(c){ return img(`${SETS[this.set].dir}${c}.webp`); },
  back: `<img alt="" draggable="false" src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 150" preserveAspectRatio="none"><defs><pattern id="d" width="28" height="44" patternUnits="userSpaceOnUse" x="8" y="9"><rect width="28" height="44" fill="#2b7037"/><path d="M14 0l14 22-14 22L0 22z" fill="#8fb394"/><path d="M0 0l7 11-7 11zM28 0l-7 11 7 11zM0 22l7 11-7 11zM28 22l-7 11 7 11z" fill="#113d1b"/></pattern></defs><rect width="100" height="150" rx="6" fill="#fff"/><rect x="8" y="9" width="84" height="132" fill="url(#d)"/></svg>')}">`,
  icon: s => `<img class="ic" src="cards/boja${s}.webp" alt="">`
};
}
