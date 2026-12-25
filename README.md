# Za dućan

Popis za kupovinu za mobitel, s vrlo velikim slovima i jakim kontrastom.

- Popisi, dućani, kvačice, brzo dodavanje čestih namirnica, čitanje naglas
- Veličina slova prati postavke mobitela i prilagodi se širini ekrana (A− / A+)
- Radi bez interneta; popis se sprema samo na mobitelu (u pregledniku)

## Bela
U mapi `bela/` je zasebna aplikacija: kartaška igra bela protiv računala (adresa stranice + `bela/`), sa svojom ikonom i `sw.js`.
Provjera pravila: `node bela/test.js`. Kod svake izmjene igre povećaj broj verzije na svim mjestima koja ta provjera nabroji.
Igra s prijateljima preko interneta (`bela/inet.js`) radi u pregledniku i u aplikaciji: šifrirane poruke idu preko javnih MQTT posrednika, bez vlastitog poslužitelja. `bela/Bela.mobileconfig` je iPhone profil koji samo stavlja ikonu igre na početni zaslon.
Aplikaciju za iPhone `bela/Bela.ipa` (izvor u `bela/ios/`) slaže i isprobava `.github/workflows/iphone.yml` na GitHubovom Macu kad se promijeni igra ili `bela/ios/`. Nije potpisana, pa se na iPhone stavlja programom kao što je Sideloadly.
Igra preko Bluetootha radi samo u Android aplikaciji `bela/Bela.apk` (izvor u `bela/android/`, slaže se s `bela/android/izradi.sh`). Kod svake izmjene igre APK treba ponovno složiti i povećati `versionCode`: aplikacija pri otvaranju pita za novu verziju i iz tog APK-a uzme samo igru. Ako se promijeni i dio pisan u Javi koji igra treba, povećaj `LEVEL` u `MainActivity.java` i `n` u `bela/verzija.json`, pa će tražiti instalaciju cijelog APK-a. Ažuriranje isprobava `.github/workflows/android.yml` u emulatoru. Ključ za potpis nije u repozitoriju.

## Slagalice
U mapi `slagalice/` je zasebna aplikacija: slagalice do 10 000 puzli (adresa stranice + `slagalice/`), sa svojom ikonom i `sw.js`.
Dijelove i ugrađene slike računa grafički procesor (WebGL 2, `slike.js`), pa su oštri i kod najvećeg broja. Vlastita fotografija se smanji na odabranu rezoluciju (najviše 8192 točke po duljoj stranici, nikad se ne povećava) i malo obreže da dijelovi budu kvadratni; kod puno dijelova bude mutna.
Od 250 puzli može se slagati odjednom ili po dijelovima (rub, pa polja mreže); svaki dio ima svoj plato s puzlama. Gumb Skupi zbije nespojene puzle u jednu hrpu ispod okvira.
Slike po motivima su u `slagalice/slike/` (popis u `galerija.js`, autori i licence u `slike/IZVORI.txt`); skidaju se tek kad se odaberu, pa se započeta sprema na uređaj.
Provjera pravila: `node slagalice/test.js`. Kod svake izmjene povećaj broj verzije u `sw.js` i `index.html`. Sprema se jedna započeta slagalica, samo na uređaju.

## Instalacija na mobitel
1. Otvori adresu stranice u **Chromeu** (iPhone: Safari).
2. ⋮ → **Dodaj na početni zaslon** / **Instaliraj aplikaciju** (iPhone: Dijeli → Dodaj na početni zaslon).
3. Otvaraj je s ikone.

### Android aplikacija (APK)
`za-ducan.apk` (izvor u `android/`, slaže se s `android/izradi.sh`, isto kao Bela). Preuzimanje: adresa stranice + `za-ducan.apk`.
Stranica je spakirana u aplikaciju, pa radi bez interneta. Čitanje naglas, diktiranje i „Drži ekran upaljen” idu preko Androida (`window.ZaDucan`), a 360 Promo se otvara izravno ako je instaliran.
Izmjene u `index.html` ne stižu u aplikaciju same od sebe: treba ponovno složiti APK, povećati `versionCode` u `android/AndroidManifest.xml` i isti broj upisati u `apk.json`. Tada aplikacija na vrhu pokaže „Nova verzija aplikacije”. Ključ za potpis nije u repozitoriju.
Popis u aplikaciji i popis u Chromeu su odvojeni.

Popis se ne prenosi između mobitela. Ako se obrišu podaci preglednika, popis nestaje.
