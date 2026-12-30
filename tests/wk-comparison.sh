#!/bin/bash
# Independent iPhone simulator probe. No Xcode project changes, production
# app install, external traffic, credentials, shared store or packaged fixtures.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -B - "$@" <<'PY'
import json, platform, plistlib, re, subprocess, sys, tempfile, threading, time, uuid
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

def run(*args, timeout=60):
    return subprocess.run(args, timeout=timeout, check=True, stdout=subprocess.PIPE).stdout.decode('utf8').strip()

def sim(*args, timeout=60):
    return run('xcrun', 'simctl', *args, timeout=timeout)

home = '/framework/xsMainV.htmlx'
form = '/xxwcqk/xxwcqk_idxOnlb.do'
report = '/xxwcqk/xxwcqkOnkctx.do'
pages = json.loads(run('node', 'tests/comparison-school.cjs'))
if set(pages) != {home, form, report} or any(re.search(r'https?://', page) for page in pages.values()):
    sys.exit('Expected exactly three self-contained mock pages.')
requests = Counter()

class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.headers.get('Host') != host or self.path not in pages:
            self.send_error(404)
            return
        requests[self.path] += 1
        data = pages[self.path].encode('utf8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self'; form-action 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(data)

bundle = 'org.example.GuankeComparisonProbe'
name = 'ComparisonProbe'
reader = Path('bridge/school-sync.js').read_text('utf8')
school = 'https://jwx.dgut.edu.cn'
if reader.count(school) != 1:
    sys.exit('Review comparison reader origin before running this probe.')

def run_probe(app):
    candidates = []
    for runtime, devices in json.loads(sim('list', 'devices', 'available', '-j'))['devices'].items():
        version = re.search(r'\.iOS-(\d+(?:-\d+)*)$', runtime)
        if not version:
            continue
        for device in devices:
            model = device.get('deviceTypeIdentifier', '')
            if '.iPhone-' in model and device.get('isAvailable'):
                candidates.append((tuple(map(int, version[1].split('-'))), model, runtime))
    if not candidates:
        sys.exit('No iPhone simulator runtime available.')
    version, model, runtime = max(candidates)
    print('Temporary iOS WKWebView probe:', model, runtime, flush=True)
    # Use the installed model as a template only. Never boot, reset or read
    # the data of an existing device, even if it happens to be running.
    device = str(uuid.UUID(sim('create', name + '-' + uuid.uuid4().hex[:8], model, runtime))).upper()
    try:
        sim('bootstatus', device, '-b', timeout=300)
        # A cold hosted simulator may still be starting system services after bootstatus.
        # Only increase provisioning time. Keep the query and result deadlines intact.
        sim('install', device, str(app), timeout=180)
        result = Path(sim('get_app_container', device, bundle, 'data')) / 'Documents' / 'probe.txt'
        if result.exists():
            sys.exit('Unexpected pre-existing probe state.')
        sim('launch', device, bundle, timeout=180)
        for _ in range(150):
            if result.exists():
                break
            time.sleep(1)
        else:
            sys.exit('No iOS WKWebView probe result within 150 seconds.')
        outcome = result.read_text('utf8')
        print('iOS WKWebView:', outcome, flush=True)
        if not outcome.startswith('PASS ') or requests != {home: 4, form: 4, report: 1}:
            sys.exit('Unexpected probe result or request count: ' + str(requests))
    finally:
        try:
            subprocess.run(['xcrun', 'simctl', 'shutdown', device], check=False, timeout=60)
        finally:
            sim('delete', device)

with tempfile.TemporaryDirectory(prefix='wk-comparison-') as tmp, ThreadingHTTPServer(('127.0.0.1', 0), Fixture) as server:
    host = '127.0.0.1:' + str(server.server_port)
    origin = 'http://' + host
    app = Path(tmp).resolve() / (name + '.app')
    app.mkdir()
    # Local origin substitution exists exclusively in this disposable bundle.
    source = reader.replace(school, origin)
    if 'https://' in source or source.count('http://') != 1:
        sys.exit('Unexpected additional reader endpoint.')
    (app / 'reader.js').write_text(source, 'utf8')
    run('node', '--check', str(app / 'reader.js'))
    metadata = dict(CFBundleExecutable=name, CFBundleIdentifier=bundle, CFBundleName=name,
                    CFBundleVersion='1', CFBundleShortVersionString='1.0', CFBundlePackageType='APPL',
                    CFBundleInfoDictionaryVersion='6.0', CFBundleSupportedPlatforms=['iPhoneSimulator'],
                    MinimumOSVersion='16.0', UIDeviceFamily=[1], LSRequiresIPhoneOS=True, UILaunchScreen={},
                    ProbeOrigin=origin, ProbePaths=[home, form, report],
                    NSAppTransportSecurity={'NSAllowsLocalNetworking': True})
    scene = dict(UISceneConfigurationName='Probe', UISceneClassName='UIWindowScene',
                 UISceneDelegateClassName='ComparisonProbe')
    metadata['UIApplicationSceneManifest'] = dict(UIApplicationSupportsMultipleScenes=False,
        UISceneConfigurations={'UIWindowSceneSessionRoleApplication': [scene]})
    (app / 'Info.plist').write_bytes(plistlib.dumps(metadata))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        if sys.argv[1:] == ['--check']:
            # Fixture sanity only. This cannot pass as an iOS result.
            from http.client import HTTPConnection
            for path, page in pages.items():
                client = HTTPConnection('127.0.0.1', server.server_port, timeout=5)
                client.request('GET', path)
                reply = client.getresponse()
                if reply.status != 200 or reply.read().decode('utf8') != page:
                    sys.exit('Loopback fixture mismatch.')
                client.close()
            print('Fixture and local reader checks passed. iOS simulator not run.')
        elif sys.argv[1:] or sys.platform != 'darwin':
            sys.exit('Run bash tests/wk-comparison.sh on macOS with an iOS simulator, or use --check.')
        else:
            sdk = run('xcrun', '--sdk', 'iphonesimulator', '--show-sdk-path')
            run('xcrun', '--sdk', 'iphonesimulator', 'clang', '-isysroot', sdk,
                '-target', platform.machine() + '-apple-ios16.0-simulator', '-fobjc-arc', '-fmodules',
                '-framework', 'Foundation', '-framework', 'UIKit', '-framework', 'WebKit',
                'tests/WKComparison.m', '-o', str(app / name), timeout=150)
            run('codesign', '--force', '--sign', '-', '--timestamp=none', str(app))
            run_probe(app)
    finally:
        server.shutdown()
PY
