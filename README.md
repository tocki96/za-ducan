# Za dućan

Popis za kupovinu za mobitel, s vrlo velikim slovima i jakim kontrastom.

- Popisi, dućani, kvačice, brzo dodavanje čestih namirnica, čitanje naglas
- Veličina slova prati postavke mobitela i prilagodi se širini ekrana (A− / A+)
- Radi bez interneta; popis se sprema samo na mobitelu (u pregledniku)

## Bela
U mapi `bela/` je zasebna aplikacija: kartaška igra bela protiv računala (adresa stranice + `bela/`), sa svojom ikonom i `sw.js`.
Provjera pravila: `node bela/test.js`. Kod svake izmjene igre povećaj broj u `CACHE` u `bela/sw.js`.

## Instalacija na mobitel
1. Otvori adresu stranice u **Chromeu** (iPhone: Safari).
2. ⋮ → **Dodaj na početni zaslon** / **Instaliraj aplikaciju** (iPhone: Dijeli → Dodaj na početni zaslon).
3. Otvaraj je s ikone.

Popis se ne prenosi između mobitela. Ako se obrišu podaci preglednika, popis nestaje.
