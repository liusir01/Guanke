"""Cross-compile and audit a real arm64 iOS app without a signing identity.
Provide zig (clang driver), rust-lld or ld64.lld, and LIEF for binary auditing.
Only public Apple import symbols used by Guanke.m are listed below.
"""
import argparse, hashlib, os, pathlib, plistlib, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APIS = {
    '/usr/lib/libSystem.B.dylib':
        '_CC_SHA256 dyld_stub_binder __Unwind_Resume __Block_object_assign __Block_object_dispose __NSConcreteStackBlock __NSConcreteGlobalBlock '
        '___stack_chk_fail ___stack_chk_guard _memcpy _memset _memmove _bzero',
    '/usr/lib/libobjc.A.dylib':
        '_OBJC_EHTYPE_id ___objc_personality_v0 _objc_begin_catch _objc_end_catch _objc_exception_rethrow _OBJC_CLASS_$_NSObject _OBJC_METACLASS_$_NSObject __objc_empty_cache _objc_alloc '
        '_objc_autoreleasePoolPop _objc_autoreleasePoolPush _objc_autoreleaseReturnValue '
        '_objc_destroyWeak _objc_loadWeakRetained _objc_msgSend _objc_msgSendSuper2 _objc_release '
        '_objc_retain _objc_retainAutoreleasedReturnValue _objc_setProperty_nonatomic_copy '
        '_objc_storeStrong _objc_storeWeak _objc_unsafeClaimAutoreleasedReturnValue _objc_initWeak '
        '_objc_retainAutoreleaseReturnValue _objc_retainBlock _objc_copyWeak _objc_alloc_init _objc_opt_class _objc_opt_new _objc_opt_isKindOfClass',
    'CoreFoundation':'___CFConstantStringClassReference',
    'Foundation':'_NSClassFromString _NSTemporaryDirectory',
    'UIKit':'_UIApplicationMain',
    'WebKit':''
}
CLASSES = {
    'Foundation': 'NSArray NSBundle NSData NSDictionary NSMutableDictionary NSFileManager NSHTTPURLResponse NSJSONSerialization '
                  'NSNumber NSString NSURL NSURLRequest NSUUID NSUserDefaults NSOperationQueue NSURLSessionConfiguration NSURLSession',
    'UIKit': 'UIApplication UIActivityViewController UIAlertAction UIAlertController UIBlurEffect UIButton UIColor '
             'UIFont UIImage UIImageSymbolConfiguration UILabel UIResponder UIView UIViewController '
             'UIVisualEffectView UIWindow UIWindowScene UISceneConfiguration',
    'WebKit': 'WKWebView WKWebViewConfiguration WKWebsiteDataStore WKUserScript'
}
def imports(dst):
    paths, symbols = [], set()
    for i,(api,syms) in enumerate(APIS.items()):
        lib=api if api.startswith('/') else f'/System/Library/Frameworks/{api}.framework/{api}'
        names=syms.split()
        for c in CLASSES.get(api,'').split():
            names+=['_OBJC_CLASS_$_'+c,'_OBJC_METACLASS_$_'+c]
        symbols.update(names)
        lines=[
            '--- !tapi-tbd','tbd-version: 4','targets: [ arm64-ios ]',
            f"install-name: '{lib}'",'current-version: 1.0.0','compatibility-version: 1.0.0',
            'exports:', '  - targets: [ arm64-ios ]',
            '    symbols: [ '+', '.join("'"+s+"'" for s in names)+' ]','...','']
        out=dst/f'system-{i}.tbd'
        out.write_text('\n'.join(lines), encoding='ascii')
        paths.append(out)
    return paths,symbols

def run(args):
    subprocess.run([str(x) for x in args],check=True)

def build(opts,folder):
    import lief
    os.environ['ZIG_LOCAL_CACHE_DIR']=str(folder/'local')
    os.environ['ZIG_GLOBAL_CACHE_DIR']=str(folder/'global')
    obj=folder/'Guanke.o'
    exe=folder/'Guanke'
    run([opts.zig,'clang','-target','arm64-apple-ios16.0','-O2','-DGK_PORTABLE=1','-fobjc-arc',
         '-fblocks','-fobjc-exceptions','-fexceptions','-nostdinc','-Wall','-Werror','-c',ROOT/'Guanke.m','-o',obj])
    paths,exports=imports(folder)
    fat=lief.MachO.parse(str(obj))
    need={s.name for s in fat.at(0).symbols if s.type==lief.MachO.Symbol.TYPE.UNDEFINED}
    if need-exports: raise ValueError('Unrecognized system imports: '+repr(sorted(need-exports)))
    args=[opts.lld]
    if 'ld64.lld' not in Path(opts.lld).name:args+=['-flavor','darwin']
    run(args+['-arch','arm64','-platform_version','ios','16.0','26.0','-no_adhoc_codesign',
              '-headerpad','0x1000','-no_fixup_chains','-no_objc_relative_method_lists','-dead_strip','-e','_main','-o',exe,obj,*paths])
    fat=lief.MachO.parse(str(exe))
    b=fat.at(0)
    assert b.header.cpu_type==lief.MachO.Header.CPU_TYPE.ARM64
    assert b.header.file_type==lief.MachO.Header.FILE_TYPE.EXECUTE
    assert b.build_version.platform==lief.MachO.BuildVersion.PLATFORMS.IOS
    assert b.entrypoint and b.has_main_command and not b.has_code_signature and b.has_dyld_info
    assert {lib.name.split('/')[-1] for lib in b.libraries}=={'libSystem.B.dylib','libobjc.A.dylib','UIKit','WebKit','Foundation','CoreFoundation'}
    print('arm64 iPhoneOS, main',hex(b.entrypoint),'imports',len(need),'unsigned')
    data=exe.read_bytes()
    for v in [b'GKApp',b'GKScene',b'GKHome',b'WKWebView',b'UIGlassEffect',b'setInteractive:',b'_UIApplicationMain']:
        assert v in data,v
    return data

def bundle(opts,data):
    info=plistlib.loads((ROOT/'Info.plist').read_bytes())
    icons=['AppIcon20x20','AppIcon29x29','AppIcon40x40','AppIcon60x60']
    ipad=icons[:3]+['AppIcon76x76','AppIcon83.5x83.5']
    info['CFBundleIcons~ipad']={'CFBundlePrimaryIcon':{'CFBundleIconFiles':ipad,'UIPrerenderedIcon':False}}
    info.update(UIDeviceFamily=[1,2],CFBundleSupportedPlatforms=['iPhoneOS'],DTPlatformName='iphoneos',
        CFBundleIcons={'CFBundlePrimaryIcon':{'CFBundleIconFiles':icons,'UIPrerenderedIcon':False}},
        CFBundleIconFiles=icons)
    files={'Guanke':data,'Info.plist':plistlib.dumps(info,fmt=plistlib.FMT_BINARY),'PkgInfo':b'APPL????'}
    for d in ('web','bridge'):
        for f in sorted((ROOT.parent/d).iterdir()):
            if f.is_file() and f.name not in ('sw.js','app.webmanifest') and f.suffix in {'.txt','.png','.jpg','.js','.css','.html','.svg'}:
                files[d+'/'+f.name]=f.read_bytes()
    for f in sorted((ROOT/'Icons').glob('AppIcon*.png')):files[f.name]=f.read_bytes()
    assert {'AppIcon76x76@2x.png','AppIcon83.5x83.5@2x.png','AppIcon60x60@3x.png','AppIcon60x60@2x.png','web/index.html','web/sync-ui.js','bridge/school-sync.js'}<=files.keys()
    out=Path(opts.out).resolve()
    out.parent.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(out,'w') as pack:
        for name in ['Payload/','Payload/Guanke.app/','Payload/Guanke.app/web/','Payload/Guanke.app/bridge/']:
            entry=zipfile.ZipInfo(name,(2026,12,26,0,0,0))
            entry.create_system=3
            entry.external_attr=(0o40755<<16)|0x10
            pack.writestr(entry,b'')
        for name,payload in files.items():
            entry=zipfile.ZipInfo('Payload/Guanke.app/'+name,(2026,12,26,0,0,0))
            entry.create_system=3
            entry.external_attr=(0o100755 if name=='Guanke' else 0o100644)<<16
            pack.writestr(entry,payload,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(out) as z:
        assert z.testzip() is None
        assert z.getinfo('Payload/Guanke.app/Guanke').external_attr>>16==0o100755
        print(out.name,len(z.namelist()),'entries',out.stat().st_size,'bytes')
        print('SHA-256',hashlib.sha256(out.read_bytes()).hexdigest())

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--zig',default='zig')
    p.add_argument('--lld',default='rust-lld')
    p.add_argument('--out',required=True)
    args=p.parse_args()
    with tempfile.TemporaryDirectory(prefix='Guanke-iOS-',dir=os.environ.get('TMPDIR')) as td:
        bundle(args,build(args,Path(td)))
