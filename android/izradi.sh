#!/bin/bash
# Slaže za-ducan.apk bez Android Studija (isto kao android/izradi.sh u repozitoriju bela).
# Treba: apt-get install aapt apksigner zipalign dalvik-exchange, JDK 17+.
#   KLJUC=/put/do/za-ducan.keystore LOZINKA=... android/izradi.sh
# Ključ se NE sprema u repozitorij. Bez istog ključa nova verzija se ne može instalirati preko stare.
# Kod nove verzije povećaj versionCode u AndroidManifest.xml i isti broj upiši u ../apk.json.
set -euo pipefail
cd "$(dirname "$0")"; W=${RADNA:-/tmp/za-ducan-apk}; M=https://repo1.maven.org/maven2/org/robolectric/android-all
mkdir -p "$W"
get(){ [ -s "$W/$1.jar" ] || { curl -fsSL --http1.1 --retry 6 --retry-delay 30 --retry-all-errors -o "$W/$1.part" "$M/$1/android-all-$1.jar" && mv "$W/$1.part" "$W/$1.jar"; }; }
SDK=14-robolectric-10818077; get $SDK                       # Android 14: klase i sustavski resursi
rm -rf "$W/o" "$W/r" "$W/a"; mkdir -p "$W/o" "$W/r" "$W/a/www"
(cd "$W/r" && unzip -oq "$W/$SDK.jar" resources.arsc AndroidManifest.xml && rm -f ../sys.jar && zip -0q ../sys.jar resources.arsc AndroidManifest.xml)
javac --release 8 -Xlint:-options -cp "$W/$SDK.jar" -d "$W/o" src/hr/zaducan/popis/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$W/classes.dex" "$W/o"
cp ../{index.html,manifest.webmanifest,icon-192.png,icon-512.png,apple-touch-icon.png} "$W/a/www/"
V=$(sed -n 's/.*versionCode="\([0-9]*\)".*/\1/p' AndroidManifest.xml); grep -q "\"v\":$V\b" ../apk.json || { echo "apk.json nema v:$V"; exit 1; }
rm -f "$W/u.apk"; aapt package -f -M AndroidManifest.xml -S res -A "$W/a" -I "$W/sys.jar" -F "$W/u.apk"
(cd "$W" && aapt add u.apk classes.dex >/dev/null); zipalign -f 4 "$W/u.apk" "$W/z.apk"
apksigner sign --ks "$KLJUC" --ks-pass env:LOZINKA --out ../za-ducan.apk "$W/z.apk"; rm -f ../za-ducan.apk.idsig
apksigner verify --min-sdk-version 24 -v ../za-ducan.apk | head -4; aapt dump badging ../za-ducan.apk | grep -E "^(package|sdk|target|launch|uses-perm)"; ls -l ../za-ducan.apk
