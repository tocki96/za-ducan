#!/bin/bash
# Probne aplikacije za emulator: privremeni ključ, nova verzija se skida s ovog računala. Rezultat je u $1.
set -euo pipefail
B=$(cd "$(dirname "$0")/../.." && pwd); R=$1; mkdir -p "$R"
export RADNA="$R/radna" LOZINKA=proba123
for k in pravi tudi; do keytool -genkeypair -keystore "$R/$k.ks" -storepass $LOZINKA -keypass $LOZINKA -dname CN=proba -alias a -keyalg RSA -keysize 2048 -validity 99 2>/dev/null; done
V=$(sed -E 's/.*"v": *"([0-9.]+)".*/\1/' "$B/verzija.json"); C=$(grep -oE 'versionCode="[0-9]+' "$B/android/AndroidManifest.xml" | grep -oE '[0-9]+')
slozi(){   # ime, verzija, kod, ključ, naredba nad kopijom
  rm -rf "$R/k"; cp -r "$B" "$R/k"; cd "$R/k"
  sed -i "s#https://tocki96.github.io/za-ducan/bela/#http://127.0.0.1:8000/#" android/src/hr/bela/igra/MainActivity.java net.js
  sed -i 's/    web = new WebView(this);/    WebView.setWebContentsDebuggingEnabled(true); web = new WebView(this);/' android/src/hr/bela/igra/MainActivity.java; grep -q DebuggingEnabled android/src/hr/bela/igra/MainActivity.java
  sed -i "s/versionCode=\"$C\"/versionCode=\"$3\"/; s/versionName=\"$V\"/versionName=\"$2\"/; s/<application /<application android:debuggable=\"true\" android:usesCleartextTraffic=\"true\" /" android/AndroidManifest.xml
  sed -i "s/VERSION = \"$V\"/VERSION = \"$2\"/" game.js; eval "${5:-true}"
  KLJUC="$R/$4.ks" android/izradi.sh | grep ^package; mv Bela.apk "$R/$1.apk"; cd "$B"
}
slozi stara 9.0 900 pravi
slozi nova 9.1 901 pravi
slozi pukla 9.2 902 pravi "sed -i '1s/^/throw Error(1);/' game.js"
slozi tudja 9.3 903 tudi
slozi cijela 9.5 905 pravi
cp "$R/nova.apk" "$R/ostecena.apk"; python3 - "$R/ostecena.apk" <<'P'
import sys
f = sys.argv[1]; b = bytearray(open(f, 'rb').read()); i = b.find(b'assets/www/game.js') + 3000; b[i] ^= 1; open(f, 'wb').write(b)
P
