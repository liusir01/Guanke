#!/bin/bash
# Manual Xcode build and on-device UI checks on two empty iOS simulators.
# No login, signing identity, profile or personal school data is used.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
out="$PWD/build"
mkdir -p "$out" "$tmp/archive/Payload"
project=ios/Guanke.xcodeproj
bundle=app.guanke.campus
version="$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' ios/Info.plist)"
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
common=(-project "$project" -target Guanke -configuration Release CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" ARCHS=arm64 ONLY_ACTIVE_ARCH=NO)
for sdk in iphoneos iphonesimulator; do
    xcodebuild "${common[@]}" -sdk "$sdk" SYMROOT="$tmp/$sdk/products" OBJROOT="$tmp/$sdk/objects" \
        CONFIGURATION_BUILD_DIR="$tmp/$sdk/app" -quiet build
    app="$tmp/$sdk/app/Guanke.app"
    plutil -lint "$app/Info.plist"
    test "$(lipo -archs "$app/Guanke")" = arm64
    test -s "$app/Assets.car"
    cmp "$app/web/index.html" web/index.html
    cmp "$app/web/native.js" web/native.js
    cmp "$app/bridge/school-sync.js" bridge/school-sync.js
    if [[ "$sdk" == iphoneos ]]; then
        test ! -e "$app/embedded.mobileprovision"
        test ! -e "$app/_CodeSignature"
        if codesign -dv "$app" 2>/dev/null; then echo "Expected an unsigned device app"; exit 1; fi
        if strings "$app/Guanke" | grep GUANKE_SMOKE >/dev/null; then echo "Unexpected simulator probe"; exit 1; fi
        ditto "$app" "$tmp/archive/Payload/Guanke.app"
        (cd "$tmp/archive" && /usr/bin/zip -qry "$tmp/device.ipa" Payload -x '*.DS_Store')
        shasum -a 256 "$tmp/device.ipa"
    else
        codesign --force --sign - --timestamp=none "$app"
        codesign --verify "$app"
    fi
done

selected=""
shutdown_sim() {
    if [[ -n "$selected" ]]; then xcrun simctl shutdown "$selected" || true; fi
    selected=""
}
trap shutdown_sim EXIT
xcrun simctl list devices available -j > "$tmp/devices.json"
for kind in iPad iPhone; do
    selected="$(python3 - "$kind" "$tmp/devices.json" <<'PY'
import json, re, sys
devices=json.load(open(sys.argv[2]))['devices']
supported=[]
for runtime, entries in devices.items():
    if '.iOS-' not in runtime:
        continue
    version=tuple(map(int,re.findall(r'\d+',runtime.split('.iOS-')[-1])))
    if not version or version[0]<26:
        continue
    for item in entries:
        if item.get('isAvailable') and item['name'].startswith(sys.argv[1]):
            supported.append((version,item['name'],item['udid']))
if not supported:
    sys.exit('No suitable simulator for '+sys.argv[1])
version, name, udid=sorted(supported, key=lambda x:x[0], reverse=True)[0]
print('Testing',name,'iOS','.'.join(map(str,version)),file=sys.stderr)
print(udid)
PY
)"
    xcrun simctl bootstatus "$selected" -b
    xcrun simctl install "$selected" "$tmp/iphonesimulator/app/Guanke.app"
    container="$(xcrun simctl get_app_container "$selected" "$bundle" data)"
    result="$container/Documents/gk-launch.txt"
    for run in fresh relaunch; do
        network=0
        wide=0
        if [[ "$kind" == "iPad" && "$run" == "relaunch" ]]; then wide=1; fi
        if [[ "$run" == "relaunch" ]]; then network=1; fi
        SIMCTL_CHILD_GUANKE_WIDE="$wide" SIMCTL_CHILD_GUANKE_NETWORK="$network" SIMCTL_CHILD_GUANKE_SMOKE=1 xcrun simctl launch --terminate-running-process "$selected" "$bundle"
        for ((i=0; i<75; ++i)); do
            if [[ -s "$result" ]]; then break; fi
            sleep 1
        done
        xcrun simctl io "$selected" screenshot "$out/$kind-$run.png"
        sips -Z 1150 "$out/$kind-$run.png" >/dev/null
        if [[ ! -s "$result" ]] || ! grep -q '^passed ' "$result"; then
            if [[ -s "$result" ]]; then cat "$result"; fi
            echo "Failed on $kind ($run)"
            xcrun simctl spawn "$selected" log show --last 100s --style compact --predicate 'process == "Guanke"' | tail -65 || true
            exit 1
        fi
        echo "$kind $run: $(cat "$result")"
        if [[ "$wide" == 1 ]]; then
            frame="$container/Documents/gk-wide.png"
            test -s "$frame"
            mv "$frame" "$out/$kind-wide.png"
            python3 - "$out/$kind-wide.png" <<'PY'
import struct,sys
with open(sys.argv[1],'rb') as f:
    w,h=struct.unpack('>II',f.read(24)[16:24])
if not (w>h and w>=975 and h>=515):
    sys.exit('Incorrect iPad layout bounds')
print('Validated landscape content size',w,h)
PY
        fi
        mv "$result" "$tmp/$kind-$run.txt"
        for view in weeks course; do
            frame="$container/Documents/gk-$view.png"
            test -s "$frame"
            mv "$frame" "$out/$kind-$run-$view.png"
        done
        if [[ "$network" == 1 ]]; then
            net="$container/Documents/gk-network.txt"
            for ((i=0; i<66; ++i)); do
                if [[ -s "$net" ]]; then break; fi
                sleep 1
            done
            if [[ -s "$result" ]] && grep -q '^failed ' "$result"; then cat "$result"; exit 1; fi
            if [[ -s "$net" ]]; then
                echo "$kind: $(cat "$net")"
            else
                echo "$kind: no school network result"
            fi
        fi
    done
    shutdown_sim
done
cp "$tmp/device.ipa" "$out/Guanke-$version-ios-unsigned.ipa"
echo 'All four launches passed.'
