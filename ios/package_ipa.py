"""Package the unsigned Guanke device build for simple mobile IPA importers.

Only application files are included. The first regular entry is an uncompressed
XML plist at the canonical path. Directories and Unix execute bits are explicit.
No signing or certificate handling takes place here.
"""
import argparse
import hashlib
import io
from pathlib import Path, PurePosixPath
import plistlib
import re
import stat
import struct
import zipfile

APP = 'Payload/Guanke.app/'
INFO = APP + 'Info.plist'
EXEC = APP + 'Guanke'
WIDGET = APP + 'PlugIns/GuankeWidget.appex/'
W_INFO = WIDGET + 'Info.plist'
W_EXEC = WIDGET + 'GuankeWidget'
LIMIT = 96 * 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def guard(name):
    p = PurePosixPath(name)
    require(name == str(p) and name.startswith(APP) and not p.is_absolute()
            and '..' not in p.parts and '\\' not in name and ':' not in name
            and name.isascii(), 'Unexpected application path')
    if 'PlugIns' in p.parts[2:] or name.lower().startswith((APP + 'PlugIns/').lower()):
        require(name.startswith(WIDGET), 'Unexpected extension')
    nested = p.parts[4:] if name.startswith(WIDGET) else p.parts[2:]
    require(not any(x.startswith('.') or x in ('_CodeSignature', 'embedded.mobileprovision')
                    or x.lower().endswith(('.app', '.appex', '.mobileprovision', '.p12', '.key'))
                    for x in nested), 'Signed, hidden or nested file')


def read_source(source):
    files = {}
    seen = set()
    total = 0

    def add(path, data):
        nonlocal total
        guard(path)
        require(path.casefold() not in seen, 'Duplicate bundle path')
        seen.add(path.casefold())
        total += len(data)
        require(total <= LIMIT, 'Oversized bundle')
        files[path] = data

    if source.is_dir():
        require(source.name == 'Guanke.app' and not source.is_symlink(), 'Guanke.app required')
        for path in sorted(source.rglob('*')):
            require(not path.is_symlink(), 'Links are not expected in this build')
            if path.is_dir() or path.name == '.DS_Store':
                continue
            require(path.is_file() and path.stat().st_size <= LIMIT, 'Invalid device file')
            add(APP + path.relative_to(source).as_posix(), path.read_bytes())
    else:
        with zipfile.ZipFile(source) as z:
            require(sum(i.file_size for i in z.infolist()) <= LIMIT, 'Oversized archive')
            for item in z.infolist():
                require(not stat.S_ISLNK(item.external_attr >> 16) and not item.flag_bits & 1,
                        'Unexpected symlink or encryption')
                if item.is_dir():
                    require(item.filename == 'Payload/' or item.filename.startswith(APP),
                            'Extra wrapper directory')
                    continue
                add(item.filename, z.read(item))
    return files


def inspect_executable(exe):
    require(len(exe) >= 32, 'Truncated executable')
    magic, cpu, _, kind, count, size = struct.unpack_from('<6I', exe)
    require((magic, cpu, kind) == (0xfeedfacf, 0x100000c, 2)
            and 1 <= count <= 1024 and len(exe) >= 32 + size, 'Expected ARM64 device executable')
    offset = 32
    device = False
    for _ in range(count):
        cmd, length = struct.unpack_from('<II', exe, offset)
        require(length >= 8 and offset + length <= 32 + size, 'Invalid load command')
        require(cmd != 0x1d, 'Will not repack a signed executable')
        if cmd == 0x32:
            device = length >= 24 and struct.unpack_from('<I', exe, offset + 8)[0] == 2
        offset += length
    require(offset == 32 + size and device, 'Expected a device build, not a simulator')


def inspect(files):
    require(INFO in files and EXEC in files, 'Missing main application')
    for path in files:
        guard(path)
    plists = {path for path in files if path.lower().endswith('/info.plist')}
    require(plists in ({INFO}, {INFO, W_INFO}), 'Ambiguous application metadata')
    meta = plistlib.loads(files[INFO])
    for key, value in {'CFBundleIdentifier': 'app.guanke.campus', 'CFBundleExecutable': 'Guanke',
                       'CFBundlePackageType': 'APPL', 'CFBundleSupportedPlatforms': ['iPhoneOS'],
                       'UIDeviceFamily': [1, 2]}.items():
        require(meta.get(key) == value, 'Unexpected ' + key)
    require(re.fullmatch(r'\d+\.\d+\.\d+', meta['CFBundleShortVersionString']) and
            meta['CFBundleVersion'].isdigit(), 'Invalid version')
    inspect_executable(files[EXEC])
    version = tuple(int(x) for x in meta['CFBundleShortVersionString'].split('.'))
    if version >= (3, 2, 4) or any(p.startswith(WIDGET) for p in files):
        require(W_INFO in files and W_EXEC in files, 'Missing timetable widget')
        widget = plistlib.loads(files[W_INFO])
        for key, expected in {'CFBundleIdentifier': meta['CFBundleIdentifier'] + '.widget',
                              'CFBundleExecutable': 'GuankeWidget', 'CFBundlePackageType': 'XPC!',
                              'CFBundleSupportedPlatforms': ['iPhoneOS'],
                              'CFBundleVersion': meta['CFBundleVersion'],
                              'CFBundleShortVersionString': meta['CFBundleShortVersionString']}.items():
            require(widget.get(key) == expected, 'Unexpected widget ' + key)
        require(widget.get('NSExtension', {}).get('NSExtensionPointIdentifier') ==
                'com.apple.widgetkit-extension', 'Incorrect WidgetKit extension')
        inspect_executable(files[W_EXEC])
    require(APP + 'Assets.car' in files, 'Missing asset catalog')
    return meta


def package(files):
    meta = inspect(files)
    xml = plistlib.dumps(meta, fmt=plistlib.FMT_XML, sort_keys=False)
    require(plistlib.loads(xml) == meta, 'Metadata changed during XML conversion')
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w', allowZip64=False) as z:
        def write(name, data=b'', method=zipfile.ZIP_STORED):
            e = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            e.create_system = 3
            if name.endswith('/'):
                e.external_attr = (0o40755 << 16) | 0x10
            else:
                e.external_attr = (0o100755 if name in (EXEC, W_EXEC) else 0o100644) << 16
            z.writestr(e, data, compress_type=method, compresslevel=6)

        write('Payload/')
        write(APP)
        write(INFO, xml)
        write(EXEC, files[EXEC], zipfile.ZIP_DEFLATED)
        dirs = {APP, 'Payload/'}
        paths = sorted(set(files) - {INFO, EXEC}, key=lambda v: (v.count('/'), v))
        for name in paths:
            parts = name.split('/')
            for i in range(3, len(parts)):
                folder = '/'.join(parts[:i]) + '/'
                if folder not in dirs:
                    write(folder)
                    dirs.add(folder)
            write(name, files[name], zipfile.ZIP_DEFLATED)
    return stream.getvalue()


def verify(content, original):
    # Walk the local headers as well as the central index. Simple importers
    # often stop after the first few headers, before an archive is unpacked.
    with zipfile.ZipFile(io.BytesIO(content)) as z:
        require(z.namelist()[:4] == ['Payload/', APP, INFO, EXEC], 'Main bundle is not first')
        require(z.getinfo(INFO).compress_type == 0 and z.getinfo(INFO).header_offset < 128,
                'The plist must be directly readable near the beginning')
        require(z.getinfo(EXEC).external_attr >> 16 == 0o100755, 'Execute bit lost')
        if W_EXEC in original:
            require(z.getinfo(W_EXEC).external_attr >> 16 == 0o100755, 'Widget execute bit lost')
        require(z.testzip() is None and not z.comment, 'Archive integrity failure')
        offset = 0
        objects = {}
        for item in z.infolist():
            marker, version, flag, method, _, _, crc, packed, raw, chars, extra = struct.unpack_from(
                '<4s5H3I2H', content, offset)
            require(marker == b'PK\x03\x04' and offset == item.header_offset
                    and not flag and not extra and not item.extra and version <= 20
                    and method == item.compress_type and method in (0, 8)
                    and (crc, packed, raw) == (item.CRC, item.compress_size, item.file_size),
                    'Unsupported local header')
            offset += 30
            require(content[offset:offset+chars].decode('ascii') == item.filename, 'Path mismatch')
            offset += chars + packed
            if not item.is_dir():
                objects[item.filename] = z.read(item)
        require(offset == z.start_dir, 'Unexpected padding')
        require(set(original) == set(objects), 'Application file set changed')
        require(objects[INFO].startswith(b'<?xml') and inspect(objects) == inspect(original),
                'Plist contents changed')
        require(all(objects[n] == v for n, v in original.items() if n != INFO),
                'Original program or resource changed')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path, help='Unsigned Guanke.app or original unsigned IPA')
    parser.add_argument('output', type=Path, help='New .ipa file')
    args = parser.parse_args()
    require(args.output.suffix.lower() == '.ipa' and not args.output.exists(), 'Use a new .ipa path')
    files = read_source(args.input)
    blob = package(files)
    verify(blob, files)
    with args.output.open('xb') as dst:
        dst.write(blob)
    print('Validated shallow application and XML metadata, unchanged executable and resources')
    print('IPA', len(blob), hashlib.sha256(blob).hexdigest())


if __name__ == '__main__':
    main()
