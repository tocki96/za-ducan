#!/bin/bash
# Isprobava za-ducan.apk u emulatoru: primanje popisa, slanje, ažuriranje na noviju verziju. Slike i zapisi idu u /tmp/zd-test/rez.
cd "$(dirname "$0")/../.."
T=/tmp/zd-test; R=$T/rez; mkdir -p "$R"; PKG=hr.zaducan.popis; FAIL=0
ADB=$(command -v adb); adb(){ timeout "${TO:-60}" "$ADB" "$@"; }      # nijedna naredba ne smije visjeti
log(){ echo "$*" | tee -a "$R/rezultat.txt"; }
check(){ if eval "$2"; then log "OK      $1"; else log "GREŠKA  $1"; FAIL=1; fi; }
shot(){ sleep "${2:-2}"; adb exec-out screencap -p > "$R/$1.png"; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > "$R/$1.xml"; }
# spori emulator zna izbaciti "Pixel Launcher isn't responding" preko svega: odgovori Wait i nastavi
anr(){ local x b; x=$(adb shell cat /sdcard/ui.xml 2>/dev/null); grep -qi "isn.t responding" <<<"$x" || return 1
  b=$(python3 android/test/nadi.py "Wait" <<<"$x") && adb shell input tap $b; log "        (zatvoren prozor: sustav ne odgovara)"; sleep 3; }
tap(){ local b k; for k in 1 2 3 4 5 6; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; anr && continue; b=$(adb shell cat /sdcard/ui.xml | python3 android/test/nadi.py "$1") && { adb shell input tap $b; return 0; }; sleep 2; done
  log "        (nema na ekranu: $1)"; return 1; }
has(){ grep -qi -- "$2" "$R/$1.xml"; }
# čeka da se tekst pojavi (WebView ponekad kasni s opisom ekrana), pa spremi sliku i opis
see(){ local k; for k in 1 2 3 4 5 6 7 8; do shot "$1" 2; anr && continue; has "$1" "$2" && return 0; done; return 1; }
ver(){ adb shell dumpsys package $PKG | grep -o 'versionCode=[0-9]*' | head -1; }

TO=300 adb wait-for-device; adb shell input keyevent 82; adb logcat -c
sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null   # neka se sustav smiri nakon paljenja
adb shell settings put global verifier_verify_adb_installs 0; adb shell settings put global package_verifier_enable 0
log "Android $(adb shell getprop ro.build.version.release), WebView $(adb shell dumpsys webviewupdate | grep -o "Current WebView package.*" | head -1)"
TO=180 adb install -r "$T/v3.apk"; check "instalirana verzija 3" '[ "$(ver)" = versionCode=3 ]'
adb shell am start -W -n $PKG/.MainActivity; sleep 4
check "aplikacija se otvorila (Moj popis)" 'see 01-pokrenuta "Moj popis"'

# 1. primljena poveznica (gumb na web stranici šalje zaducan://import?p=…)
P=$(python3 android/test/poveznica.py)
adb shell am start -W -a android.intent.action.VIEW -d "zaducan://import?p=$P"; 
check "prikazan primljeni popis" 'see 02-primljen "Primljen popis: Od Ivice"'
tap "Spremi kao novi popis"
check "spremljen kao novi popis s namirnicama" 'see 03-spremljen "Pekara" && has 03-spremljen "Od Ivice" && has 03-spremljen "Čokolada" && ! has 03-spremljen "Primljen popis"'

# 2. slanje
for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 300; sleep 1; done
tap "Pošalji popis"
check "otvoren Androidov izbornik za slanje s tekstom popisa" 'see 04-slanje "Sharing text\|Dijeljenje" && has 04-slanje "Za dućan: Od Ivice"'
adb shell input keyevent 4; sleep 2

# 3. ažuriranje: pri otvaranju vidi verziju 4, preuzme je i otvori instalaciju
python3 -m http.server 8000 --directory "$T/posluzitelj" </dev/null >"$R/posluzitelj.log" 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT; sleep 2
adb shell am force-stop $PKG; adb shell am start -W -n $PKG/.MainActivity
check "gumb za novu verziju" 'see 05-nova-verzija "Nova verzija aplikacije test 4"'
tap "Dodirni za ažuriranje"
if see 06-prvi-put "isn.t allowed to install\|Settings"; then          # prvi put: Android traži dopuštenje za instalaciju iz ove aplikacije
  log "OK      prvi put Android traži dopuštenje (Settings)"
  tap "Settings"; see 07-dopustenje "Allow from this source"
  tap "Allow from this source"; sleep 3
  for k in 1 2 3; do has_now=$(adb shell dumpsys activity activities | grep -c "topResumedActivity.*settings"); [ "$has_now" = 0 ] && break; adb shell input keyevent 4; sleep 3; done
fi
check "Androidov prozor za ažuriranje" 'see 08-instalacija "update this app"'
tap "Update"; sleep 25; shot 08b-gotovo 1
check "nakon ažuriranja verzija 4" '[ "$(ver)" = versionCode=4 ]'
adb shell am start -W -n $PKG/.MainActivity; shot 09-nakon-azuriranja 8
check "popis ostao nakon ažuriranja" 'see 09-nakon-azuriranja "Od Ivice"'
check "nakon ažuriranja nema gumba za novu verziju" '! has 09-nakon-azuriranja "Nova verzija aplikacije"'

adb logcat -d -v brief chromium:I AndroidRuntime:E PackageInstaller:I ActivityTaskManager:I '*:S' > "$R/logcat.txt"
grep -i "Uncaught\|FATAL" "$R/logcat.txt" | head -20 | tee -a "$R/rezultat.txt"
log "UKUPNO: $([ $FAIL = 0 ] && echo SVE PROŠLO || echo IMA GREŠAKA)"
exit $FAIL
