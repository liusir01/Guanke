"""Compile the local Guanke model into the device and simulator executables.

The WKWebView that runs this code has no access to a school page. The shell
does not load sibling scripts, stylesheets, a service worker or remote URLs.
The asset list comes from the same source as Android and browser tests.
"""
from pathlib import Path
import json
import re
import sys
import zlib

ROOT = Path(__file__).resolve().parent.parent


def resources(root=ROOT):
    web = root / 'web'
    names = re.findall(r'<script src="([a-z0-9-]+\.js)" defer></script>',
                       (web / 'index.html').read_text('utf-8'))
    if len(names) != len(set(names)) or names[-2:] != ['native.js', 'app.js']:
        raise ValueError('Review script order')
    if not {'core.js', 'planner.js', 'outline-data.js', 'dashboard.js', 'symbols.js'} <= set(names):
        raise ValueError('Missing model')
    code = ["(function(){'use strict';window.gkEmbedded=true;"]
    for i, name in enumerate(names, 1):
        source = (web / name).read_text('utf-8')
        if not source.strip():
            raise ValueError(name)
        code += [';window.gkBootPart=%d;' % i, source, ';']
    code += ['window.gkBootPart=99;return Boolean(window.gkReady && window.GKNative);})()']
    assets = {'engine': '\n'.join(code), 'shell': (web / 'native-shell.html').read_text('utf-8')}
    for file in ('bridge/school-sync.js', 'bridge/desktop.js', 'bridge/locate.js',
                 'web/outline-data.js'):
        assets[file] = (root / file).read_text('utf-8')
    return assets


def emit(path):
    assets = resources()
    raw = json.dumps(assets, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    if not 100_000 < len(raw) < 6_000_000:
        raise ValueError('Runtime size out of range')
    blob = zlib.compress(raw, 9)
    if zlib.decompress(blob) != raw:
        raise ValueError('Corrupt local model')
    lines = ['// Generated in DerivedSources. Do not commit.',
             'static const unsigned long GKRawLength = %dUL;' % len(raw),
             'static const unsigned char GKCompressed[] = {']
    lines.extend(','.join(map(str, blob[i:i+36])) + ',' for i in range(0, len(blob), 36))
    lines.append('};')
    path.parent.mkdir(parents=True, exist_ok=True)
    result = ('\n'.join(lines) + '\n').encode('ascii')
    if not path.exists() or path.read_bytes() != result:
        path.write_bytes(result)
    print('Guanke embedded runtime', len(raw), 'bytes, compressed', len(blob))


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--javascript':
        sys.stdout.buffer.write(resources()['engine'].encode('utf-8'))
    elif len(sys.argv) == 2 and Path(sys.argv[1]).name == 'GKRuntimeData.h':
        emit(Path(sys.argv[1]))
    else:
        raise SystemExit('Provide the path to GKRuntimeData.h or --javascript')
