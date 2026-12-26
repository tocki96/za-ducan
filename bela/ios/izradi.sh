#!/bin/bash
# Slaže Bela.ipa (samo na Macu s Xcodeom; vidi .github/workflows/iphone.yml). Nije potpisana: potpiše je program kojim se stavlja na iPhone.
#   izradi.sh         ../Bela.ipa za iPhone
#   izradi.sh sim     $RADNA/sim/Bela.app za simulator, s provjerom provjera.js
set -euo pipefail; cd "$(dirname "$0")"
W=${RADNA:-$(mktemp -d)}; V=$(sed -E 's/.*"v": *"([0-9.]+)".*/\1/' ../verzija.json); mkdir -p "$W"
app(){ # sdk, cilj, mapa, dodatno
  local A="$3/Bela.app"; mkdir -p "$A/www/fonts" "$A/www/cards/h"
  xcrun -sdk "$1" swiftc -O -parse-as-library -target "$2" ${4:-} Bela.swift -o "$A/Bela"
  sed "s/VERZIJA/$V/" Info.plist > "$A/Info.plist"
  local P=$([ "$1" = iphoneos ] && echo iPhoneOS || echo iPhoneSimulator)
  /usr/libexec/PlistBuddy -c "Add :CFBundleSupportedPlatforms array" -c "Add :CFBundleSupportedPlatforms:0 string $P" -c "Add :DTPlatformName string $1" -c "Add :DTSDKName string $1$(xcrun -sdk "$1" --show-sdk-version)" "$A/Info.plist"
  cp ../{index.html,engine.js,solo.js,cards.js,inet.js,net.js,uci.js,game.js,manifest.webmanifest,icon-192.png,icon-512.png,apple-touch-icon.png} "$A/www/"
  cp ../fonts/*.woff2 "$A/www/fonts/"; cp ../cards/*.webp "$A/www/cards/"; cp ../cards/h/*.webp "$A/www/cards/h/"
  for x in "120 Ikona60x60@2x" "180 Ikona60x60@3x" "152 Ikona76x76@2x~ipad"; do sips -z ${x%% *} ${x%% *} ../icon-512.png --out "$A/${x#* }.png" >/dev/null; done
  plutil -lint "$A/Info.plist"
}
if [ "${1:-}" = sim ]; then app iphonesimulator arm64-apple-ios15.4-simulator "$W/sim" "-D PROVJERA"; cp provjera.js "$W/sim/Bela.app/"; codesign -f -s - "$W/sim/Bela.app"; exit; fi
rm -rf "$W/ipa"; app iphoneos arm64-apple-ios15.4 "$W/ipa/Payload"
rm -f ../Bela.ipa; I="$PWD/../Bela.ipa"; (cd "$W/ipa" && zip -qry -X "$I" Payload); ls -l ../Bela.ipa; lipo -info "$W/ipa/Payload/Bela.app/Bela"
