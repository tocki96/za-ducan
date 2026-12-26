#!/bin/bash
# Isprobava za-ducan.apk u emulatoru: primanje popisa, slanje, ažuriranje na noviju verziju. Slike i zapisi idu u /tmp/zd-test/rez.
cd "$(dirname "$0")/../.."
T=/tmp/zd-test; R=$T/rez; mkdir -p "$R"; PKG=hr.zaducan.popis; FAIL=0
ADB=$(command -v adb); adb(){ timeout "${TO:-60}" "$ADB" "$@"; }      # nijedna naredba ne smije visjeti
log(){ echo "$*" | tee -a "$R/rezultat.txt"; }
check(){ if eval "$2"; then log "OK      $1"; else log "GREŠKA  $1"; FAIL=1; fi; }
shot(){ sleep "${2:-2}"; adb exec-out screencap -p > "$R/$1.png"; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > "$R/$1.xml"; }
tap(){ local b k; for k in 1 2 3 4 5 6; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/ui.xml | python3 android/test/nadi.py "$1") && { adb shell input tap $b; return 0; }; sleep 2; done
  log "        (nema na ekranu: $1)"; return 1; }
has(){ grep -qi -- "$2" "$R/$1.xml"; }
ver(){ adb shell dumpsys package $PKG | grep -o 'versionCode=[0-9]*' | head -1; }

TO=300 adb wait-for-device; adb shell input keyevent 82; adb logcat -c
adb shell settings put global verifier_verify_adb_installs 0; adb shell settings put global package_verifier_enable 0
log "Android $(adb shell getprop ro.build.version.release), boot $(adb shell getprop sys.boot_completed)"
TO=180 adb install -r "$T/v3.apk"; check "instalirana verzija 3" '[ "$(ver)" = versionCode=3 ]'
adb shell am start -W -n $PKG/.MainActivity; shot 01-pokrenuta 8
check "aplikacija se otvorila (Moj popis)" 'has 01-pokrenuta "Moj popis"'

# 1. primljena poveznica (gumb na web stranici šalje zaducan://import?p=…)
P=$(python3 android/test/poveznica.py)
adb shell am start -W -a android.intent.action.VIEW -d "zaducan://import?p=$P"; shot 02-primljen 5
check "prikazan primljeni popis" 'has 02-primljen "Primljen popis: Od Ivice"'
tap "Spremi kao novi popis"; shot 03-spremljen 3
check "spremljen kao novi popis s namirnicama" 'has 03-spremljen "Od Ivice" && has 03-spremljen "Čokolada" && has 03-spremljen "Pekara"'

# 2. slanje
for i in 1 2 3 4; do adb shell input swipe 540 1900 540 500 300; sleep 1; done
tap "Pošalji popis"; shot 04-slanje 4
check "otvoren Androidov izbornik za slanje s tekstom popisa" 'has 04-slanje "Od Ivice" && has 04-slanje "android:id/\|chooser\|resolver\|intentresolver"'
adb shell input keyevent 4; sleep 2

# 3. ažuriranje: pri otvaranju vidi verziju 4, preuzme je i otvori instalaciju
(cd "$T/posluzitelj" && python3 -m http.server 8000 >"$R/posluzitelj.log" 2>&1 &) ; sleep 2
adb shell am force-stop $PKG; adb shell am start -W -n $PKG/.MainActivity; shot 05-nova-verzija 8
check "gumb za novu verziju" 'has 05-nova-verzija "Nova verzija aplikacije test 4"'
tap "Dodirni za ažuriranje"; shot 06-prvi-put 8
if has 06-prvi-put "Settings\|Postavke"; then          # prvi put: Android traži dopuštenje za instalaciju iz ove aplikacije
  tap "Settings"; shot 07-dopustenje 3
  tap "Allow from this source"; sleep 2; adb shell input keyevent 4; shot 08-instalacija 4
else cp "$R/06-prvi-put.png" "$R/08-instalacija.png"; cp "$R/06-prvi-put.xml" "$R/08-instalacija.xml"; fi
check "Androidov prozor za ažuriranje" 'has 08-instalacija "update"'
tap "Update"; sleep 20
check "nakon ažuriranja verzija 4" '[ "$(ver)" = versionCode=4 ]'
adb shell am start -W -n $PKG/.MainActivity; shot 09-nakon-azuriranja 8
check "popis ostao nakon ažuriranja" 'has 09-nakon-azuriranja "Od Ivice"'
check "nakon ažuriranja nema gumba za novu verziju" '! has 09-nakon-azuriranja "Nova verzija aplikacije"'

adb logcat -d -v brief chromium:I AndroidRuntime:E PackageInstaller:I ActivityTaskManager:I '*:S' > "$R/logcat.txt"
grep -i "Uncaught\|FATAL" "$R/logcat.txt" | head -20 | tee -a "$R/rezultat.txt"
log "UKUPNO: $([ $FAIL = 0 ] && echo SVE PROŠLO || echo IMA GREŠAKA)"
exit $FAIL
