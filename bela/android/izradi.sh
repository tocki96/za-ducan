#!/bin/bash
# Slaže Bela.apk bez Android Studija. Treba: apt-get install aapt apksigner zipalign dalvik-exchange, JDK 17+.
#   KLJUC=/put/do/bela.keystore LOZINKA=... bela/android/izradi.sh
# Ključ se NE sprema u repozitorij. Bez istog ključa nova verzija se ne može instalirati preko stare.
set -euo pipefail
cd "$(dirname "$0")"; W=${RADNA:-/tmp/bela-apk}; M=https://repo1.maven.org/maven2/org/robolectric/android-all
mkdir -p "$W"
get(){ [ -s "$W/$1.jar" ] || { curl -fsSL --http1.1 -o "$W/$1.part" "$M/$1/android-all-$1.jar" && mv "$W/$1.part" "$W/$1.jar"; }; }
SDK=14-robolectric-10818077; get $SDK                       # Android 14: klase i sustavski resursi
rm -rf "$W/o" "$W/r" "$W/a"; mkdir -p "$W/o" "$W/r" "$W/a/www/cards/h" "$W/a/www/fonts" "$W/t"
(cd "$W/r" && unzip -oq "$W/$SDK.jar" resources.arsc AndroidManifest.xml && rm -f ../sys.jar && zip -0q ../sys.jar resources.arsc AndroidManifest.xml)
javac --release 8 -Xlint:-options -cp "$W/$SDK.jar" -d "$W/o" src/hr/bela/igra/*.java
javac -nowarn -cp "$W/o" -d "$W/t" test/*.java && for t in HubTest DialTest; do java -cp "$W/o:$W/t" hr.bela.igra.$t; done
dalvik-exchange --dex --min-sdk-version=24 --output="$W/classes.dex" "$W/o"
cp ../{index.html,engine.js,solo.js,cards.js,inet.js,net.js,uci.js,game.js,manifest.webmanifest,icon-192.png,icon-512.png,apple-touch-icon.png} "$W/a/www/"
cp ../fonts/* "$W/a/www/fonts/"; cp ../cards/*.webp ../cards/*.txt "$W/a/www/cards/"; cp ../cards/h/*.webp "$W/a/www/cards/h/"
rm -f "$W/u.apk"; aapt package -f -M AndroidManifest.xml -S res -A "$W/a" -I "$W/sys.jar" -0 webp -0 woff2 -F "$W/u.apk"
(cd "$W" && aapt add u.apk classes.dex >/dev/null); zipalign -f 4 "$W/u.apk" "$W/z.apk"
apksigner sign --ks "$KLJUC" --ks-pass env:LOZINKA --out ../Bela.apk "$W/z.apk"; rm -f ../Bela.apk.idsig
apksigner verify --min-sdk-version 24 -v ../Bela.apk | head -4; aapt dump badging ../Bela.apk | grep -E "^(package|sdk|target|launch|uses-perm)"; ls -l ../Bela.apk
