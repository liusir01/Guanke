#!/bin/bash
# Build the unsigned device package. Pass --verify to also run both simulators.
# No login, signing identity, profile or personal school data is used.
set -euo pipefail
cd "$(dirname "$0")/.."
last_checkpoint=$SECONDS
smoke_checkpoint() {
    local elapsed=$SECONDS
    printf '[Apple %ss total, +%ss] %s\n' "$elapsed" "$((elapsed-last_checkpoint))" "$1"
    last_checkpoint=$elapsed
}
tmp="$(mktemp -d)"
out="$PWD/build"
mkdir -p "$out" "$tmp/roundtrip"
project=ios/Guanke.xcodeproj
bundle=app.guanke.campus
version="$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' ios/Info.plist)"
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
mode=${1:---package}
case "$mode" in
    --package) smoke_checkpoint "Device package only" ;;
    --verify) node --test tests/widget-timeline.cjs; smoke_checkpoint "Toolchain and widget checks" ;;
    *) echo "Usage: bash ios/smoke.sh [--package|--verify]" >&2; exit 2 ;;
esac
common=(-project "$project" -target Guanke -configuration Release CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" ONLY_ACTIVE_ARCH=NO)
for sdk in iphoneos iphonesimulator; do
    # Device packages always target Apple silicon. Only the isolated
    # simulator build follows the architecture of the hosted Mac.
    arch=arm64
    if [[ "$sdk" == iphonesimulator ]]; then arch="$(uname -m)"; fi
    case "$arch" in arm64|x86_64) ;; *) exit 1 ;; esac
    xcodebuild "${common[@]}" ARCHS="$arch" -sdk "$sdk" SYMROOT="$tmp/$sdk/products" OBJROOT="$tmp/$sdk/objects" \
        CONFIGURATION_BUILD_DIR="$tmp/$sdk/app" -quiet build
    smoke_checkpoint "$sdk release build"
    app="$tmp/$sdk/app/Guanke.app"
    plutil -lint "$app/Info.plist"
    widget="$app/PlugIns/GuankeWidget.appex"
    plutil -lint "$widget/Info.plist"
    test "$(lipo -archs "$widget/GuankeWidget")" = "$arch"
    test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$widget/Info.plist")" = "$bundle.widget"
    test "$(/usr/libexec/PlistBuddy -c 'Print NSExtension:NSExtensionPointIdentifier' "$widget/Info.plist")" = "com.apple.widgetkit-extension"
    test "$(lipo -archs "$app/Guanke")" = "$arch"
    test -s "$app/Assets.car"
    cmp "$app/web/index.html" web/index.html
    cmp "$app/web/native.js" web/native.js
    cmp "$app/web/dashboard.js" web/dashboard.js
    cmp "$app/web/outline-data.js" web/outline-data.js
    cmp "$app/web/outline.js" web/outline.js
    cmp "$app/bridge/school-sync.js" bridge/school-sync.js
    if [[ "$sdk" == iphoneos ]]; then
        test ! -e "$app/embedded.mobileprovision"
        test ! -e "$app/_CodeSignature"
        if codesign -dv "$app" 2>/dev/null; then echo "Expected an unsigned device app"; exit 1; fi
        if strings "$app/Guanke" | grep GUANKE_SMOKE >/dev/null; then echo "Unexpected simulator probe"; exit 1; fi
        if strings "$app/Guanke" | grep -E '__gkSmoke(Term|Panel)' >/dev/null; then echo "Unexpected simulator fixture"; exit 1; fi
        python3 -B ios/package_ipa.py "$app" "$tmp/device.ipa"
        # Verify a real extraction via macOS tools independently of Python.
        python3 -B tests/check_ipa.py "$tmp/device.ipa"
        /usr/bin/unzip -tq "$tmp/device.ipa"
        /usr/bin/ditto -x -k "$tmp/device.ipa" "$tmp/roundtrip"
        recovered="$tmp/roundtrip/Payload/Guanke.app"
        plutil -lint "$recovered/Info.plist"
        test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$recovered/Info.plist")" = "$bundle"
        test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$recovered/Info.plist")" = "$version"
        test -x "$recovered/Guanke"
        cmp "$app/Guanke" "$recovered/Guanke"
        test -x "$recovered/PlugIns/GuankeWidget.appex/GuankeWidget"
        cmp "$widget/GuankeWidget" "$recovered/PlugIns/GuankeWidget.appex/GuankeWidget"
        cmp bridge/desktop.js "$recovered/bridge/desktop.js"
        cmp web/calendar.js "$recovered/web/calendar.js"
        cmp web/planner.js "$recovered/web/planner.js"
        shasum -a 256 "$tmp/device.ipa"
        if [[ "$mode" == --package ]]; then
            cp "$tmp/device.ipa" "$out/Guanke-$version-ios-unsigned.ipa"
            if [[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REF_NAME:-}" == next ]]; then
                node --test tests/widget-timeline.cjs
                bash tests/wk-comparison.sh
            fi
            smoke_checkpoint "Unsigned ARM64 package ready (simulators not requested)"
            exit 0
        fi
    else
        codesign --force --sign - --timestamp=none "$widget"
        codesign --force --sign - --timestamp=none "$app"
        codesign --verify --deep "$app"
    fi
    smoke_checkpoint "$sdk product checks"
done

selected=""
shutdown_sim() {
    if [[ -n "$selected" ]]; then xcrun simctl shutdown "$selected" || true; fi
    selected=""
}
finish_smoke() {
    local status=$?
    # On a failed fresh launch keep only completed, in-app fixture images.
    # Never copy the container, web content, account windows or logs.
    if [[ "$status" != 0 && -n "$selected" && "$run" == fresh && -n "$container" ]]; then
        local view frame
        for view in welcome dashboard accessible plan board guest me report school plans analysis grades trial parts prefs paint wall paper paperday weeks course agenda style alerts calendar free image; do
            frame="$container/Documents/gk-$view.png"
            if [[ -s "$frame" && ! -s "$out/$kind-fresh-$view.png" ]]; then
                cp "$frame" "$out/$kind-fresh-$view.png" || true
            fi
        done
    fi
    shutdown_sim
    return "$status"
}
run=""
container=""
trap finish_smoke EXIT
# The app already checked the visible native timetable. Check the actual
# simulator framebuffer before allowing any navigation to a school page.
capture_offline() {
    python3 - "$selected" "$original" "$probe_error" "$probe_ready" "$network" <<'PY'
from pathlib import Path
import struct, subprocess, sys, zlib
device, filename, failure, ready, network = sys.argv[1:]
target = Path(filename)
if target.exists() or Path(ready).exists() or Path(failure).exists():
    sys.exit('Stale offline capture state')
try:
    subprocess.run(['xcrun','simctl','io',device,'screenshot','--type=png',filename],check=True,timeout=100)
except subprocess.TimeoutExpired:
    sys.exit('Offline screenshot timed out')
data = target.read_bytes()
if not data.startswith(b'\x89PNG\r\n\x1a\n') or data[12:16] != b'IHDR':
    sys.exit('Missing offline PNG header')
width, height = struct.unpack('>II',data[16:24])
if min(width,height)<300 or max(width,height)>8192:
    sys.exit('Invalid offline screenshot dimensions')
offset, parts = 8, []
while offset+12<=len(data):
    size, kind = struct.unpack_from('>I4s',data,offset)
    end = offset+8+size
    if end+4>len(data) or zlib.crc32(data[offset+4:end])!=struct.unpack_from('>I',data,end)[0]:
        sys.exit('Corrupt offline screenshot')
    if kind==b'IDAT':
        parts.append(data[offset+8:end])
    offset = end+4
    if kind==b'IEND':
        break
if not parts or offset!=len(data) or kind!=b'IEND':
    sys.exit('Incomplete offline screenshot')
# A blank scene has very few distinct filtered byte values. No OCR, pixel
# samples or school data are logged. Decompression also verifies the stream.
pixels = zlib.decompress(b''.join(parts))
if len(pixels)<width*height or len(set(pixels[::31]))<16:
    sys.exit('Blank offline screenshot')
if Path(failure).exists():
    sys.exit('Offline screenshot handshake expired')
if network=='1':
    Path(ready).touch(exist_ok=False)
PY
}
# The simulated app can download the previous public file into its own
# temporary directory. Never send it to an external share destination.
sample="$(python3 -c 'import json; d=json.load(open("docs/latest.json")); print(json.dumps({k:d[k] for k in ("draft","prerelease","tag_name","assets")},separators=(",",":")) )')"
xcrun simctl list devices available -j > "$tmp/devices.json"
for kind in iPhone iPad; do
    container=""
    run=""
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
        if not item.get('isAvailable'):
            continue
        # User-visible device names can be changed. Use the model identifier
        # first and break ties deterministically within the newest runtime.
        kind=sys.argv[1]
        model=(item.get('deviceTypeIdentifier') or '').partition('.SimDeviceType.')[2] or item['name']
        if not re.match(r'^'+kind+r'(?:[- ]|$)',model):
            continue
        if kind=='iPad':
            preferred=bool(re.search(r'(?<!\d)11[- ]inch',model,re.I))
        else:
            preferred='max' not in model.lower()
        supported.append((version,preferred,model,item['name'],item['udid']))
if not supported:
    sys.exit('No suitable simulator for '+sys.argv[1])
version, preferred, model, name, udid=max(supported)
print('Testing',name,'('+model+')','iOS','.'.join(map(str,version)),file=sys.stderr)
print(udid)
PY
)"
    xcrun simctl bootstatus "$selected" -b
    xcrun simctl install "$selected" "$tmp/iphonesimulator/app/Guanke.app"
    smoke_checkpoint "$kind boot and install"
    container="$(xcrun simctl get_app_container "$selected" "$bundle" data)"
    result="$container/Documents/gk-launch.txt"
    for run in fresh relaunch; do
        network=0
        if [[ "$run" == "relaunch" ]]; then network=1; fi
        # A heavily loaded simulator can take longer than the device boot
        # watchdog. If the app recovered successfully, repeat once in a
        # new container. Still require a real file boot AND a memory boot.
        for pass in 1 2; do
            probe_error="$container/Documents/gk-probe-error.txt"
            probe_ready="$container/Documents/gk-probe-ready"
            if [[ -e "$result" || -e "$probe_ready" || -e "$probe_error" ]]; then
                echo "Unexpected stale $kind simulator state"; exit 1
            fi
            SIMCTL_CHILD_GUANKE_ASSET="$sample" SIMCTL_CHILD_GUANKE_MEMORY_BOOT="$network" SIMCTL_CHILD_GUANKE_NETWORK="$network" SIMCTL_CHILD_GUANKE_SMOKE=1 xcrun simctl launch --terminate-running-process "$selected" "$bundle"
            # Keep the app's own boot checks unchanged. This budget includes
            # every native scene, layout and PNG capture on a cold host.
            for ((i=0; i<660; ++i)); do
                if [[ -s "$result" ]]; then break; fi
                # Counting only the fixture frames distinguishes a stalled
                # launch from a busy renderer. Never dump the data directory.
                if (( i > 0 && i % 60 == 0 )); then
                    count=0
                    for frame in "$container"/Documents/gk-*.png; do
                        if [[ -s "$frame" ]]; then count=$((count+1)); fi
                    done
                    echo "$kind $run: $count offline frames after $i polls"
                fi
                sleep 1
            done
            if [[ ! -s "$result" ]] || ! grep -q '^passed ' "$result"; then
                if [[ -s "$result" ]]; then cat "$result"; fi
                echo "Failed on $kind ($run)"
                xcrun simctl spawn "$selected" log show --last 65s --style compact --predicate 'process == "Guanke"' | tail -65 || true
                exit 1
            fi
            if [[ "$run" == fresh && "$pass" == 1 ]] && grep -q 'embedded memory' "$result"; then
                echo "$kind recovered on its own. Rechecking the file path on a clean install."
                mv "$result" "$tmp/$kind-recovered.txt"
                xcrun simctl terminate "$selected" "$bundle"
                xcrun simctl uninstall "$selected" "$bundle"
                xcrun simctl install "$selected" "$tmp/iphonesimulator/app/Guanke.app"
                container="$(xcrun simctl get_app_container "$selected" "$bundle" data)"
                result="$container/Documents/gk-launch.txt"
                continue
            fi
            break
        done
        if [[ "$run" == relaunch ]]; then grep -q 'embedded memory' "$result"; else grep -q 'embedded shell' "$result"; fi
        mv "$result" "$tmp/$kind-$run.txt"
        echo "$kind $run: $(cat "$tmp/$kind-$run.txt")"
        smoke_checkpoint "$kind $run offline UI"
        original="$tmp/$kind-$run-original.png"
        capture_offline
        smoke_checkpoint "$kind $run verified framebuffer"
        # Resize the immutable, offline image while the probe is running.
        sips -Z 1150 "$original" --out "$out/$kind-$run.png" >/dev/null
        for view in welcome dashboard weeks course agenda style alerts calendar free image; do
            frame="$container/Documents/gk-$view.png"
            test -s "$frame"
            if [[ "$run" == fresh ]]; then
                sips -Z 1050 "$frame" --out "$out/$kind-$run-$view.png" >/dev/null
            fi
        done
        if [[ "$run" == fresh ]]; then
            for view in accessible plan board guest me report school plans analysis grades trial parts prefs paint wall paper paperday; do
                frame="$container/Documents/gk-$view.png"
                if [[ "$view" == board && ! -s "$frame" ]]; then continue; fi
                test -s "$frame"
                cp "$frame" "$out/$kind-$run-$view.png"
            done
        fi
        if [[ "$network" == 1 ]]; then
            smoke_checkpoint "$kind app screenshots"
            net="$container/Documents/gk-network.txt"
            for ((i=0; i<66; ++i)); do
                if [[ -s "$net" || -s "$probe_error" || -s "$result" ]]; then break; fi
                sleep 1
            done
            if [[ -s "$probe_error" ]]; then cat "$probe_error"; exit 1; fi
            if [[ -s "$result" ]] && grep -q '^failed ' "$result"; then cat "$result"; exit 1; fi
            if [[ -s "$net" ]]; then
                echo "$kind: $(cat "$net")"
                smoke_checkpoint "$kind public page and update probe"
                handoff="$container/Documents/gk-share.txt"
                for ((i=0; i<76; ++i)); do
                    if [[ -s "$handoff" ]]; then break; fi
                    sleep 1
                done
                if [[ -s "$handoff" ]]; then
                    echo "$kind: $(cat "$handoff")"
                    progress="$container/Documents/gk-progress.txt"
                    if [[ -s "$progress" ]]; then cat "$progress"; fi
                    # An empty simulator only. No login view or destination
                    # is included in the capture or selected by the test.
                    if grep -q 'capture safe' "$handoff"; then
                        xcrun simctl io "$selected" screenshot "$out/$kind-ipa-handoff.png"
                        sips -Z 1250 "$out/$kind-ipa-handoff.png" >/dev/null
                    fi
                else
                    echo "$kind: public IPA share handoff unconfirmed"
                fi
            else
                echo "$kind: no school network result"
            fi
            if [[ ! -s "$net" ]] || ! grep -q 'login visible, no credentials, public release version verified' "$net"; then
                # Isolate a runner connectivity problem without logging redirects or page bodies.
                for probe in 'https://jwx.dgut.edu.cn/framework/xsMainV.htmlx' 'https://gitee.com/Liu1Jiahua2/guanke-updates-test/raw/master/latest.json' 'https://api.github.com/repos/spark-official701/Guanke/releases/latest'; do
                    (
                        status="$(curl -q --silent --proto '=https' --max-time 16 --connect-timeout 8 -o /dev/null -w '%{http_code}' "$probe" || true)"
                        echo "$kind host connectivity check: $probe HTTP $status"
                    ) &
                done
                wait
            fi
            smoke_checkpoint "$kind transfer and diagnostics"
        fi
    done
    if [[ "$kind" == "iPad" ]]; then
        xcrun simctl terminate "$selected" "$bundle" || true
        xcrun simctl uninstall "$selected" "$bundle"
        echo 'XCUITest: iPad portrait, landscape, sheet and back to portrait'
        xc="$tmp/rotation.xcresult"
        log="$tmp/rotation.log"
        rc=0
        xcodebuild test -project "$project" -scheme GuankeTests \
            -destination "platform=iOS Simulator,id=$selected" -parallel-testing-enabled NO \
            -derivedDataPath "$tmp/rotation-build" -resultBundlePath "$xc" \
            -test-timeouts-enabled YES -default-test-execution-time-allowance 360 \
            -maximum-test-execution-time-allowance 420 > "$log" 2>&1 || rc=$?
        grep -Ei 'iPad (portrait|rotated|horizontal swipes)| error:|Test Case|TEST (FAILED|SUCCEEDED)' "$log" | tail -26 || true
        if [[ -d "$xc" ]] && xcrun xcresulttool export attachments --path "$xc" --output-path "$tmp/screens"; then
            python3 - "$tmp/screens" "$out" <<'PY'
from pathlib import Path
import subprocess, sys, json, re
directory, out = map(Path,sys.argv[1:])
manifest=directory/'manifest.json'
if manifest.exists():
    for test in json.loads(manifest.read_text()):
        for entry in test.get('attachments',[]):
            name = re.match(r'^(Guanke-iPad-(?:home-wide|rotated-weeks|rotated|upright|notifications|wallpaper))(?=[._ -]|$)', entry.get('suggestedHumanReadableName',''))
            src = directory / entry.get('exportedFileName','')
            if name and src.is_file() and src.parent==directory:
                subprocess.run(['sips','-s','format','png','-Z','1350',str(src),'--out',str(out/(name[1]+'.png'))], check=True)
PY
        fi
        # Preserve real window captures even if a later gesture fails.
        rotdata="$(xcrun simctl get_app_container "$selected" "$bundle" data || true)"
        if [[ -d "$rotdata" ]]; then
            for view in home board board-dark wide weeks; do
                frame="$rotdata/Documents/gk-window-$view.png"
                if [[ -s "$frame" ]]; then cp "$frame" "$out/iPad-window-$view.png"; fi
            done
        fi
        if [[ "$rc" != 0 ]]; then tail -65 "$log"; exit "$rc"; fi
        if [[ -d "$rotdata" ]]; then
            grep -qx 'received' "$rotdata/Documents/gk-delivery.txt"
            echo "XCUITest: preview and scheduled iPad notification received"
            for view in home board board-dark wide weeks; do
                test -s "$rotdata/Documents/gk-window-$view.png" || { echo "Missing iPad window capture: $view"; exit 1; }
            done
            test -s "$out/Guanke-iPad-home-wide.png" || test -s "$out/iPad-window-home.png"
        else
            echo "Missing notification test container"; exit 1
        fi
        echo "XCUITest: iPad rotation passed"
        smoke_checkpoint "$kind rotation, notification and XCUITest export"
    fi
    shutdown_sim
    smoke_checkpoint "$kind shutdown"
done
cp "$tmp/device.ipa" "$out/Guanke-$version-ios-unsigned.ipa"
echo 'All four launches and the iPad orientation test passed.'
