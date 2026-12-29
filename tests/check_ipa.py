"""Read-only check for Guanke release IPA downloads. No extraction or signing."""
import argparse
import hashlib
import io
from pathlib import Path
import plistlib
import re
import struct
import sys
import zipfile
import zlib
from xml.parsers.expat import ExpatError

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'ios'))
from package_ipa import APP, EXEC, INFO, LIMIT, inspect, require, verify


def inspect_download(path, expected=None):
    require(path.is_file(), '找不到这个文件。')
    require(0 < path.stat().st_size <= LIMIT, '文件为空或超过 i莞大安装包大小上限。')
    raw = path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    print(f'{len(raw):,} bytes   SHA-256 {digest}')
    if expected:
        require(re.fullmatch('[A-Fa-f0-9]{64}', expected), '请提供完整的 64 位 SHA-256。')
        require(digest == expected.lower(), '文件与发布页的 SHA-256 不符，请重新下载。')
    require(not raw[:512].lstrip().lower().startswith((b'<!doctype html', b'<html', b'<?xml')),
            '下载到的是网页或错误信息。请从 Releases 的附件直接下载 .ipa 文件。')
    require(raw.startswith(b'PK\x03\x04'), '缺少 ZIP 文件头，请检查下载是否完整。')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        items = z.infolist()
        names = z.namelist()
        if INFO not in names:
            if any(n.lower().endswith('.ipa') for n in names):
                raise ValueError('这是含有 IPA 的外层 ZIP，请使用里面的 .ipa 文件。')
            if any(n.endswith('/ios/Info.plist') or n.endswith('/ios/Guanke.m') for n in names):
                raise ValueError('这是源码归档，请下载 Releases 中的 .ipa 附件。')
            raise ValueError('没有找到 Payload/Guanke.app/Info.plist，主包缺失或多套了一层目录。')
        require(len({n.casefold() for n in names}) == len(names), '压缩包内有重名文件。')
        require(all(i.filename == 'Payload/' or i.filename.startswith(APP) for i in items),
                '安装包内出现额外目录。')
        require(EXEC in names, '缺少主程序。')
        require(sum(i.file_size for i in items) <= LIMIT, '解包后超过大小上限。')
        require(all(not i.flag_bits & 1 and i.compress_type in (0, 8) for i in items),
                '归档加密或压缩方式不受支持。')
        entry = z.getinfo(INFO)
        plist = z.read(entry)
        metadata = plistlib.loads(plist)
        require(isinstance(metadata, dict), 'Info.plist 主节点格式有误。')
        print(f'{INFO}   {metadata.get("CFBundleShortVersionString", "?")} '
              f'({metadata.get("CFBundleVersion", "?")})')
        require(names[:3] == ['Payload/', APP, INFO] and entry.compress_type == 0
                and plist.startswith(b'<?xml'), '可读到主配置，但未采用 3.2.1 起的兼容封装。')
        require(plist in raw[:4096], '主配置没有完整置于前 4 KiB。')
        files = {i.filename: z.read(i) for i in items if not i.is_dir()}
        inspect(files)
        verify(raw, files)
    require(path.suffix.lower() == '.ipa', '主包有效，请保留 .ipa 后缀。')
    print('主包、XML、ARM64 真机程序、ZIP 文件头和内容完整性检查通过。')
    return digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ipa', type=Path)
    parser.add_argument('--sha256', help='optional expected SHA-256 from the release')
    args = parser.parse_args()
    try:
        inspect_download(args.ipa, args.sha256)
    except zipfile.BadZipFile:
        parser.exit(1, '归档目录或内容损坏，请重新下载完整文件。\n')
    except (plistlib.InvalidFileException, ExpatError):
        parser.exit(1, '主配置无法解析。\n')
    except (OSError, ValueError, KeyError, TypeError, AttributeError, EOFError, struct.error, zlib.error) as error:
        parser.exit(1, f'检查未通过。{error}\n')


if __name__ == '__main__':
    main()
