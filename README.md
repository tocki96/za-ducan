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
Izmjene u `index.html` ne stižu u aplikaciju same od sebe: treba ponovno složiti APK, povećati `versionCode` u `android/AndroidManifest.xml` i isti broj upisati u `apk.json` (`ime` i `novo` se pokažu na gumbu). Aplikacija pri otvaranju pogleda `apk.json`; gumb „Nova verzija aplikacije” preuzme `za-ducan.apk` i otvori Androidov prozor „Ažuriraj” (od verzije 1.2; starije samo otvore preuzimanje u Chromeu). Ključ za potpis nije u repozitoriju.

Podsjetnik (od 1.8, samo u aplikaciji): „Podsjeti me” na popisu, dan i sat po izboru. Vrijeme pamti Android (`Podsjetnik.java`, SharedPreferences); za točno vrijeme traži dopuštenje „Alarmi i podsjetnici” (od 1.9; `USE_EXACT_ALARM` iz 1.8 je Play Protect označio rizičnim), bez njega stigne koju minutu kasnije; i ponovno ga zakaže nakon paljenja mobitela; stranica Androidu šalje sažetak popisa, pa obavijesti nema ako je sve kupljeno. Treba dopuštenje za obavijesti (Android 13+).
„Pošalji popis” šalje tekst popisa i poveznicu `…/za-ducan/#p=…` u kojoj je cijeli popis (bez poslužitelja). Primatelj ga sprema kao novi popis; na Android web stranici gumb „otvori u aplikaciji” šalje `zaducan://import?p=…` aplikaciji. To je stanje u trenutku slanja, ne zajednički popis.
Testovi (`.github/workflows/za-ducan-android.yml`, datoteke u `android/test/`), kod svake izmjene aplikacije:
- `stranica.js`: stranica u Chromeu kao na mobitelu (dodavanje, dućani, slanje i primanje popisa, `sw.js` bez interneta). Lokalno: `node android/test/stranica.js`.
- `emulator.sh` (Android 14): probne verzije 3 i 4 s probnim ključem (primanje, slanje, ažuriranje), poveznica iz Chroma u aplikaciju, stara 1.1 mora vidjeti novu verziju, a nakon objave i pravo ažuriranje prethodne objavljene verzije na trenutnu s GitHub Pagesa.
Slike ekrana i `rezultat.txt` idu u granu `za-ducan-test-rezultati`.
Popis u aplikaciji i popis u Chromeu su odvojeni.

Popis se ne prenosi između mobitela. Ako se obrišu podaci preglednika, popis nestaje.
