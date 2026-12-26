#!/bin/bash
# Probne verzije 3 i 4 za emulator: probni ključ, a nova verzija se traži na računalu domaćinu (http://10.0.2.2:8000/).
set -euo pipefail
cd "$(dirname "$0")/../.."
T=/tmp/zd-test; rm -rf "$T"; mkdir -p "$T/posluzitelj" "$T/w"
for J in /tmp/za-ducan-apk/14-robolectric-10818077.jar /tmp/zd-jar/14-robolectric-10818077.jar; do [ -s $J ] && cp $J "$T/w/" && break; done || true   # već skinut (lokalno ili GitHubov cache)
keytool -genkeypair -keystore "$T/test.ks" -storetype PKCS12 -alias t -keyalg RSA -keysize 2048 -validity 3650 -storepass testtest -dname CN=test
for V in 3 4; do
  rm -rf "$T/src"; mkdir -p "$T/src"
  cp -r android index.html manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png "$T/src/"
  sed -i 's#"https://tocki96.github.io/za-ducan/"#"http://10.0.2.2:8000/"#' "$T/src/android/src/hr/zaducan/popis/MainActivity.java"
  sed -i 's#<application #<application android:usesCleartextTraffic="true" #; s#android:versionCode="[0-9]*"#android:versionCode="'$V'"#' "$T/src/android/AndroidManifest.xml"
  echo '{"v":'$V',"ime":"test '$V'","novo":"probna verzija"}' > "$T/src/apk.json"
  (cd "$T/src" && RADNA=$T/w KLJUC=$T/test.ks LOZINKA=testtest android/izradi.sh)
  cp "$T/src/za-ducan.apk" "$T/v$V.apk"
done
cp "$T/v4.apk" "$T/posluzitelj/za-ducan.apk"; echo '{"v":4,"ime":"test 4","novo":"probna verzija"}' > "$T/posluzitelj/apk.json"
mkdir -p /tmp/zd-jar; [ -f /tmp/zd-jar/14-robolectric-10818077.jar ] || cp "$T/w/14-robolectric-10818077.jar" /tmp/zd-jar/
# objavljeni APK-ovi (pravi ključ) iz povijesti: pravi-v<versionCode>.apk; trenutni je pravi-trenutni.apk
cp za-ducan.apk "$T/pravi-trenutni.apk"
for c in $(git log --format=%H -- za-ducan.apk); do
  git show "$c:za-ducan.apk" > "$T/x.apk" 2>/dev/null || continue
  v=$(aapt dump badging "$T/x.apk" | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p")
  [ -n "$v" ] && [ ! -f "$T/pravi-v$v.apk" ] && mv "$T/x.apk" "$T/pravi-v$v.apk"
done; rm -f "$T/x.apk"; ls "$T"/pravi-*.apk
grep -c 10.0.2.2 "$T/src/android/src/hr/zaducan/popis/MainActivity.java"
