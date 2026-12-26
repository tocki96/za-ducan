# Za dućan

Popis za kupovinu za mobitel, s vrlo velikim slovima i jakim kontrastom.

- Popisi, dućani, kvačice, brzo dodavanje čestih namirnica, čitanje naglas
- Veličina slova prati postavke mobitela i prilagodi se širini ekrana (A− / A+)
- Radi bez interneta; popis se sprema samo na mobitelu (u pregledniku)

## Bela
Preseljena u repozitorij [bela](https://github.com/tocki96/bela), adresa https://tocki96.github.io/bela/. Mapa `bela/` ovdje je samo kopija gotove igre: preglednik preusmjeri na novu adresu, a ikone na početnom zaslonu i aplikacije za Android do verzije 2.8 odavde uzimaju nove verzije. Ne mijenja se ručno, nego je osvježi `stara-adresa.sh` iz repozitorija bela. Ne briši je dok netko još ima staru aplikaciju.

## Slagalice
Preseljene u repozitorij [slagalice](https://github.com/tocki96/slagalice), adresa https://tocki96.github.io/slagalice/. Mapa `slagalice/` ovdje samo preusmjerava staru adresu.

## Instalacija na mobitel
1. Otvori adresu stranice u **Chromeu** (iPhone: Safari).
2. ⋮ → **Dodaj na početni zaslon** / **Instaliraj aplikaciju** (iPhone: Dijeli → Dodaj na početni zaslon).
3. Otvaraj je s ikone.

### Android aplikacija (APK)
`za-ducan.apk` (izvor u `android/`, slaže se s `android/izradi.sh`). Preuzimanje: adresa stranice + `za-ducan.apk`.
Stranica je spakirana u aplikaciju, pa radi bez interneta. Čitanje naglas, diktiranje i „Drži ekran upaljen” idu preko Androida (`window.ZaDucan`), a 360 Promo se otvara izravno ako je instaliran.
Izmjene u `index.html` ne stižu u aplikaciju same od sebe: treba ponovno složiti APK, povećati `versionCode` u `android/AndroidManifest.xml` i isti broj upisati u `apk.json`. Tada aplikacija na vrhu pokaže „Nova verzija aplikacije”. Ključ za potpis nije u repozitoriju.
Popis u aplikaciji i popis u Chromeu su odvojeni.

Popis se ne prenosi između mobitela. Ako se obrišu podaci preglednika, popis nestaje.
