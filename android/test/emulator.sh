#!/bin/bash
# Isprobava za-ducan.apk u emulatoru: primanje popisa, slanje, ažuriranje na noviju verziju. Slike i zapisi idu u /tmp/zd-test/rez.
cd "$(dirname "$0")/../.."
T=/tmp/zd-test; R=$T/rez; mkdir -p "$R"; PKG=hr.zaducan.popis; FAIL=0
ADB=$(command -v adb); adb(){ timeout "${TO:-60}" "$ADB" "$@"; }      # nijedna naredba ne smije visjeti
log(){ echo "$*" | tee -a "$R/rezultat.txt"; }
check(){ if eval "$2"; then log "OK      $1"; else log "GREŠKA  $1"; FAIL=1; fi; }
shot(){ sleep "${2:-2}"; adb exec-out screencap -p > "$R/$1.png"; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > "$R/$1.xml"; }
# spori emulator zna izbaciti "Pixel Launcher isn't responding" preko svega: odgovori Wait i nastavi
# i Chromeove ponude preko stranice ("Chrome notifications…"): No thanks
anr(){ local x b w; x=$(adb shell cat /sdcard/ui.xml 2>/dev/null)
  if grep -qi "isn.t responding" <<<"$x"; then w="Wait"; elif grep -q 'resource-id="com.android.chrome:id/negative_button"' <<<"$x"; then w="No thanks"; else return 1; fi
  b=$(python3 android/test/nadi.py "$w" <<<"$x") && adb shell input tap $b; log "        (zatvoren prozor preko ekrana: $w)"; sleep 3; }
tap(){ local b k; for k in 1 2 3 4 5 6; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; anr && continue; b=$(adb shell cat /sdcard/ui.xml | python3 android/test/nadi.py "$1") && { adb shell input tap $b; return 0; }; sleep 2; done
  log "        (nema na ekranu: $1)"; return 1; }
has(){ grep -qi -- "$2" "$R/$1.xml"; }
# čeka da se tekst pojavi (WebView ponekad kasni s opisom ekrana), pa spremi sliku i opis
see(){ local k; for k in 1 2 3 4 5 6 7 8; do shot "$1" 2; anr && continue; has "$1" "$2" && return 0; done; return 1; }
ver(){ adb shell dumpsys package $PKG | grep -o 'versionCode=[0-9]*' | head -1; }
vc(){ aapt dump badging "$1" | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p"; }
# gumb nove verzije → (prvi put dopuštenje) → Androidov prozor "Update" → instalirano
azuriraj(){ local x=$1
  tap "Dodirni za ažuriranje"
  if see $x-a-prvi-put "isn.t allowed to install\|Settings"; then
    log "OK      prvi put Android traži dopuštenje (Settings)"
    tap "Settings"; see $x-b-dopustenje "Allow from this source"; tap "Allow from this source"; sleep 3
    for k in 1 2 3; do [ "$(adb shell dumpsys activity activities | grep -c 'topResumedActivity.*settings')" = 0 ] && break; adb shell input keyevent 4; sleep 3; done
  fi
  check "Androidov prozor za ažuriranje ($x)" "see $x-c-instalacija 'update this app'"
  tap "Update"; sleep 25; shot $x-d-gotovo 1; }

TO=300 adb wait-for-device; adb shell input keyevent 82; adb logcat -c
sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null   # neka se sustav smiri nakon paljenja
adb shell settings put global verifier_verify_adb_installs 0; adb shell settings put global package_verifier_enable 0
log "Android $(adb shell getprop ro.build.version.release), WebView $(adb shell dumpsys webviewupdate | grep -o "Current WebView package.*" | head -1)"
TO=180 adb install -r "$T/v3.apk"; check "instalirana verzija 3" '[ "$(ver)" = versionCode=3 ]'
adb shell am start -W -n $PKG/.MainActivity; sleep 4
# netom upaljen emulator zna nakon pokretanja vratiti pokretač na vrh: tad pokreni još jednom (i zapiši)
see 01-pokrenuta "Moj popis" || { log "        (aplikacija nije na ekranu nakon pokretanja: pokrećem ponovno)"; adb shell am start -W -n $PKG/.MainActivity; sleep 4; }
check "aplikacija se otvorila (Moj popis)" 'see 01-pokrenuta "Moj popis"'
for i in 1 2 3 4 5 6; do adb shell input swipe 540 1900 540 300 200; done
VN=$(aapt dump badging "$T/v3.apk" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p")
check "dolje piše broj verzije ($VN)" 'see 01b-verzija "Verzija $VN"'
for i in 1 2 3 4 5 6; do adb shell input swipe 540 400 540 1900 200; done

# 1. primljena poveznica (gumb na web stranici šalje zaducan://import?p=…)
P=$(python3 android/test/poveznica.py)
adb shell am start -W -a android.intent.action.VIEW -d "zaducan://import?p=$P"; 
check "prikazan primljeni popis" 'see 02-primljen "Primljen popis: Od Ivice"'
tap "Spremi kao novi popis"
check "spremljen kao novi popis s namirnicama" 'see 03-spremljen "Pekara" && has 03-spremljen "Od Ivice" && has 03-spremljen "Čokolada" && ! has 03-spremljen "Primljen popis"'
# isti popis još jednom → "Dodaj na popis: Od Ivice": sve već piše, ništa se ne udvostruči
adb shell am start -W -a android.intent.action.VIEW -d "zaducan://import?p=$P"; see 03b-opet "Dodaj na popis: Od Ivice"
tap "Dodaj na popis: Od Ivice"
check "Dodaj na popis: ništa dvaput (već je bilo: 4)" 'see 03c-dodano "već je bilo: 4"'

# 2. slanje
for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 300; sleep 1; done
tap "Pošalji popis"
check "otvoren Androidov izbornik za slanje s tekstom popisa" 'see 04-slanje "Sharing text\|Dijeljenje" && has 04-slanje "Za dućan: Od Ivice"'
adb shell input keyevent 4; sleep 2

# 3. ažuriranje: pri otvaranju vidi verziju 4, preuzme je i otvori instalaciju
python3 -m http.server 8000 --directory "$T/posluzitelj" </dev/null >"$R/posluzitelj.log" 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT; sleep 2
adb shell input keyevent 3; sleep 3; adb shell am start -W -n $PKG/.MainActivity     # samo povratak iz pozadine, bez ponovnog paljenja
check "povratak na ekran: gumb za novu verziju (ponovljena provjera)" 'see 05-nova-verzija "Nova verzija aplikacije test 4"'
azuriraj 06
check "nakon ažuriranja verzija 4" '[ "$(ver)" = versionCode=4 ]'
adb shell am start -W -n $PKG/.MainActivity; shot 09-nakon-azuriranja 8
check "popis ostao nakon ažuriranja" 'see 09-nakon-azuriranja "Od Ivice"'
check "nakon ažuriranja nema gumba za novu verziju" '! has 09-nakon-azuriranja "Nova verzija aplikacije"'
kill $SRV 2>/dev/null

# 4. poveznica iz poruke otvorena u Chromeu → gumb "otvori u aplikaciji" → aplikacija (prava stranica s GitHub Pagesa)
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb shell am start -W -a android.intent.action.VIEW -d "https://tocki96.github.io/za-ducan/#p=$P" -p com.android.chrome
if see 10-chrome "Imam aplikaciju"; then
  tap "Imam aplikaciju Za dućan: otvori u njoj"; sleep 3
  see 11-iz-chroma "Primljen popis: Od Ivice" || { tap "Continue" || tap "Open"; }
  check "iz Chroma u aplikaciju: primljeni popis" 'see 11-iz-chroma "Primljen popis: Od Ivice"'
  tap "Odustani"
else check "Chrome je otvorio stranicu s primljenim popisom" false; fi

# 5. objavljeni APK-ovi (pravi ključ, prava stranica)
adb uninstall $PKG >/dev/null
# 5a. njezina 1.1 (stari način) mora vidjeti novu verziju na GitHub Pagesu
if [ -f "$T/pravi-v2.apk" ]; then
  TO=180 adb install "$T/pravi-v2.apk"; adb shell am start -W -n $PKG/.MainActivity
  check "verzija 1.1 vidi novu verziju na stranici" 'see 12-stara-1.1 "Nova verzija aplikacije"'
  adb uninstall $PKG >/dev/null
fi
# 5b. pravo ažuriranje s GitHub Pagesa: prethodna objavljena verzija → trenutna (tek kad je trenutna objavljena)
CUR=$(vc "$T/pravi-trenutni.apk"); PROD=$(curl -fsS "https://tocki96.github.io/za-ducan/apk.json?t=$(date +%s)" | python3 -c "import json,sys; print(json.load(sys.stdin)['v'])" 2>/dev/null)
PREV=""; for f in "$T"/pravi-v*.apk; do v=$(vc "$f"); [ "$v" -ge 3 ] && [ "$v" -lt "$CUR" ] && { [ -z "$PREV" ] || [ "$v" -gt "$(vc "$PREV")" ]; } && PREV=$f; done
if [ "$PROD" = "$CUR" ] && [ -n "$PREV" ] && cmp -s <(curl -fsS "https://tocki96.github.io/za-ducan/za-ducan.apk?t=$(date +%s)") "$T/pravi-trenutni.apk"; then
  log "        pravo ažuriranje: verzija $(vc "$PREV") → $CUR s GitHub Pagesa"
  TO=180 adb install "$PREV"; adb shell am start -W -n $PKG/.MainActivity; sleep 3
  adb shell am start -W -a android.intent.action.VIEW -d "zaducan://import?p=$P"; see 13-pravi-primljen "Spremi kao novi popis"; tap "Spremi kao novi popis"
  check "pravo ažuriranje: gumb nove verzije" 'see 13-pravi-gumb "Dodirni za ažuriranje"'
  azuriraj 14
  check "pravo ažuriranje: instalirana verzija $CUR" '[ "$(ver)" = versionCode=$CUR ]'
  adb shell am start -W -n $PKG/.MainActivity
  check "pravo ažuriranje: popis ostao" 'see 15-pravi-nakon "Od Ivice"'
else log "PRESKOČENO  pravo ažuriranje s GitHub Pagesa (na stranici je verzija ${PROD:-?}, u repozitoriju $CUR; ide nakon objave)"; fi

# 6. poveznica iz poruke (…/za-ducan/p/#p=…) ide ravno u instaliranu aplikaciju, bez Chroma (App Links).
#    Treba pravi APK s tom poveznicom i https://tocki96.github.io/.well-known/assetlinks.json s njegovim ključem.
FP=$(keytool -printcert -jarfile "$T/pravi-trenutni.apk" 2>/dev/null | sed -n 's/^[[:space:]]*SHA256: //p' | head -1)
AL=$(curl -fsS "https://tocki96.github.io/.well-known/assetlinks.json?t=$(date +%s)" 2>/dev/null)
if ! aapt dump xmltree "$T/pravi-trenutni.apk" AndroidManifest.xml | grep -q '/za-ducan/p/'; then log "PRESKOČENO  poveznica ravno u aplikaciju (trenutni APK je nema)"
elif [ -z "$AL" ]; then log "PRESKOČENO  poveznica ravno u aplikaciju (na tocki96.github.io još nema .well-known/assetlinks.json)"
elif [ -z "$FP" ] || ! grep -q "$FP" <<<"$AL"; then check "assetlinks.json na tocki96.github.io potvrđuje ključ aplikacije" false
else
  check "assetlinks.json na tocki96.github.io potvrđuje ključ aplikacije" true
  adb uninstall $PKG >/dev/null; TO=180 adb install "$T/pravi-trenutni.apk"; adb shell am force-stop com.android.chrome
  adb shell pm verify-app-links --re-verify $PKG
  for k in $(seq 1 20); do adb shell pm get-app-links $PKG | grep -q "tocki96.github.io: verified" && break; sleep 3; done
  adb shell pm get-app-links $PKG | tee -a "$R/rezultat.txt"
  check "Android je potvrdio poveznicu (verified)" 'adb shell pm get-app-links $PKG | grep -q "tocki96.github.io: verified"'
  adb shell am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "https://tocki96.github.io/za-ducan/p/#p=$P"   # bez -p: kao iz WhatsAppa
  check "poveznica iz poruke: otvorila se aplikacija s primljenim popisom" 'see 16-poveznica "Primljen popis: Od Ivice" && has 16-poveznica "package=\"$PKG\"" && ! has 16-poveznica "com.android.chrome"'
fi

# 7. podsjetnik (probna verzija 4): Androidovo pitanje za obavijesti, obavijest u zadano vrijeme, i nakon ponovnog
#    paljenja mobitela; dodir otvori popis; kad je sve kupljeno, obavijesti nema. Sat se pomiče unaprijed (adb root).
alarm(){ adb shell dumpsys alarm | grep -q "tag=\*walarm\*:hr.zaducan.popis.PODSJETNIK"; }   # samo red na čekanju ("tag="), ne statistika
obavijest(){ adb shell dumpsys notification --noredact | grep -q "Za dućan: Od Ivice"; }
sat_naprijed(){ local now t; now=$(adb shell date +%s | tr -d '\r'); t=$((now + 34 * 3600))   # sigurno iza "sutra u 9:00"
  adb shell date -u "$(date -u -d @$t +%m%d%H%M%Y.%S)" >/dev/null; log "        (sat pomaknut na $(adb shell date | tr -d '\r'))"; }
adb uninstall $PKG >/dev/null; TO=180 adb install "$T/v4.apk"
adb shell am start -W -n $PKG/.MainActivity; sleep 3
adb shell am start -W -a android.intent.action.VIEW -d "zaducan://import?p=$P"; see 17-primljen "Spremi kao novi popis"; tap "Spremi kao novi popis"; sleep 2
for i in 1 2 3 4 5 6; do adb shell input swipe 540 1900 540 300 200; done
tap "Podsjeti me"; sleep 2; tap "Sutra ujutro (9:00)"
check "podsjetnik: Android pita za obavijesti" 'see 17-dopustenje "send you notifications"'
tap "Allow"
check "APK ne traži USE_EXACT_ALARM (zbog njega je Play Protect 1.8 označio rizičnom)" '! aapt dump badging "$T/pravi-trenutni.apk" | grep -q USE_EXACT_ALARM'
check "podsjetnik: nudi dopuštenje za točno vrijeme" 'see 17-tocno "Dopusti točno vrijeme"'
tap "Dopusti točno vrijeme"
check "Androidov ekran Alarmi i podsjetnici" 'see 17-alarmi "Allow setting alarms and reminders"'
tap "Allow setting alarms and reminders"; sleep 2; shot 17-alarmi-ukljuceno 1
adb shell input keyevent 4; sleep 3
check "točno vrijeme dopušteno" 'adb shell cmd appops get $PKG SCHEDULE_EXACT_ALARM | grep -qi allow'
check "podsjetnik postavljen, piše na popisu" 'see 17-postavljen "Podsjetnik: sutra u 9:00"'
check "podsjetnik: Android ima zakazan alarm" alarm
adb logcat -d -v brief chromium:I AndroidRuntime:E PackageInstaller:I ActivityTaskManager:I ActivityManager:I '*:S' > "$R/logcat-prije-paljenja.txt"
adb shell svc power reboot; sleep 10; TO=300 adb wait-for-device     # kao "Ponovno pokreni" na mobitelu (adb reboot preskoči uredno gašenje)
for k in $(seq 1 100); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
sleep 30; adb shell input keyevent 82; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null
check "podsjetnik: nakon ponovnog paljenja točno vrijeme je i dalje dopušteno" 'adb shell cmd appops get $PKG SCHEDULE_EXACT_ALARM | grep -qi allow'
check "podsjetnik: nakon ponovnog paljenja mobitela alarm je opet zakazan" 'for k in $(seq 1 10); do alarm && break; sleep 3; done; alarm'
TO=60 adb root >/dev/null; sleep 5; TO=60 adb wait-for-device; adb shell settings put global auto_time 0
sat_naprijed
check "podsjetnik: stigla obavijest \"Za dućan: Od Ivice\"" 'for k in $(seq 1 20); do obavijest && break; sleep 3; done; obavijest'
adb shell dumpsys notification --noredact | grep -A2 "android.title=.*Za dućan\|android.text=" | head -6 | tee -a "$R/rezultat.txt"
adb shell cmd statusbar expand-notifications; shot 18-obavijest 3
tap "Za dućan: Od Ivice"; sleep 3
check "podsjetnik: dodir na obavijest otvori popis" 'see 19-iz-obavijesti "Od Ivice" && has 19-iz-obavijesti "package=\"$PKG\""'
check "podsjetnik: nakon obavijesti ne piše više na popisu" '! has 19-iz-obavijesti "Podsjetnik: "'
for i in 1 2 3 4 5 6; do adb shell input swipe 540 1900 540 300 200; done
tap "Podsjeti me"; sleep 2; tap "Sutra ujutro (9:00)"
check "podsjetnik ponovno postavljen (bez pitanja)" 'see 20-opet "Podsjetnik: sutra u 9:00"'
log "        (alarm: $(adb shell dumpsys alarm | grep -A1 'tag=\*walarm\*:hr.zaducan' | grep -o 'window=[^ ]* .*flags=[^ ]*' | head -1))"
check "podsjetnik: alarm je točan (ne do sat vremena kasnije)" 'adb shell dumpsys alarm | grep -A1 "tag=\*walarm\*:hr.zaducan" | grep -q "window=0"'
for n in Mlijeko Kruh Jaja Čokolada; do tap "$n"; sleep 1; done
check "sve kupljeno" 'see 20-kupljeno "Sve je kupljeno"'
adb shell input keyevent 3; sat_naprijed
for k in $(seq 1 60); do alarm || break; sleep 3; done; adb shell dumpsys alarm > "$R/alarm-na-kraju.txt"
check "podsjetnik: alarm se izvršio nakon pomicanja sata" '! alarm'
check "podsjetnik: kad je sve kupljeno, nema obavijesti" '! obavijest'
adb shell am start -W -n $PKG/.MainActivity
check "podsjetnik se izvršio (ne piše više na popisu)" 'see 21-kraj "Sve je kupljeno" && ! has 21-kraj "Podsjetnik: "'

adb logcat -d -v brief chromium:I AndroidRuntime:E PackageInstaller:I ActivityTaskManager:I ActivityManager:I lmkd:I DEBUG:I libc:I '*:S' > "$R/logcat.txt"
grep -i "Uncaught\|FATAL" "$R/logcat.txt" | head -20 | tee -a "$R/rezultat.txt"
log "UKUPNO: $([ $FAIL = 0 ] && echo SVE PROŠLO || echo IMA GREŠAKA)"
exit $FAIL
