/* Slike karata su u mapi cards/ (porijeklo i licenca: cards/IZVOR.txt). Učitaju se odmah da ne trepere. */
self.Cards = {
  face: c => `<img src="cards/${c}.webp" alt="" decoding="sync" draggable="false">`,
  back: '<img src="cards/back.webp" alt="" decoding="sync" draggable="false">',
  icon: s => `<img class="ic" src="cards/boja${s}.webp" alt="">`,
  keep: [...Array(32).keys(), "back", "boja0", "boja1", "boja2", "boja3"].map(n => { const i = new Image(); i.src = `cards/${n}.webp`; i.decode?.().catch(() => {}); return i; })
};
