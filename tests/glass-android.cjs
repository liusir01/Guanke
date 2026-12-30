'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const source = (lang, name, ext) => fs.readFileSync(path.join(__dirname, '../android/app/src/main', lang, 'app/guanke/campus', name + ext), 'utf8')
const java = name => source('java', name, '.java')
const kt = name => source('kotlin', name, '.kt')
const { spawnSync } = require('node:child_process')
const os = require('node:os')
const src = path.join(__dirname,'../android/app/src/main/java/app/guanke/campus')
function checkJava(t, name, code, classes) {
  const run = (command,args) => spawnSync(process.env.JAVA_HOME
    ? path.join(process.env.JAVA_HOME,'bin',command+(process.platform==='win32'?'.exe':''))
    : command,args,{encoding:'utf8',timeout:30000})
  if (run('javac',['-version']).error?.code === 'ENOENT') return t.skip('需要 JDK 或 JAVA_HOME')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'gk-'+name+'-'))
  try {
    const file = path.join(dir,name+'.java')
    fs.writeFileSync(file,code)
    const compile = run('javac',['--release','8','-encoding','UTF-8','-d',dir,file,
      ...classes.map(c=>path.join(src,c+'.java'))])
    assert.equal(compile.status,0,compile.error?.message || compile.stderr)
    const result = run('java',['-cp',dir,'app.guanke.campus.'+name])
    assert.equal(result.status,0,result.error?.message || result.stderr)
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
}
const colors = (code, re) => code.match(re).slice(1).map(Number)
const luma = n => [16,8,0].reduce((sum,shift,i) => {
  const c = (n >>> shift & 255)/255
  return sum + [.2126,.7152,.0722][i]*(c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
}, .05)
function readable(ink, fill) {
  const ratio = luma(ink)/luma(fill)
  assert.ok(Math.max(ratio,1/ratio) >= 4.5, ink.toString(16)+' vs '+fill.toString(16))
}
const root = kt('CampusRoot'), ui = java('NativeUI'), design = kt('CampusDesign')
const dock = root.slice(root.indexOf('fun BoxScope.Dock()'),root.indexOf('fun BrandImage('))
test('Android Compose 导航 · 真实四个页面共享窗口，弹层和学校登录期间不响应导航',()=>{
 const host=java('MainActivity')
 assert.match(host,/sceneRoot=ui\.scene\.create\(\);\s*frame\.addView\(sceneRoot,/)
 assert.match(host,/sceneRoot\.bringToFront\(\);ui\.requestFocus\(\)/)
 assert.match(ui,/scene\.present\(model,panel,pageId\)/)
 assert.match(host,/ui\.scene\.cover\(shown\)/)
 assert.match(root,/selected get\(\) = ui.tabs.indexOf\(page\?\.optString\("tab"\)\).coerceAtLeast\(0\)/)
 assert.match(root,/visible get\(\) = page != null && modal == null/)
 assert.match(root,/SaveableStateProvider\(tab\)[\s\S]*?if \(tab == "table"\) SchedulePage\([\s\S]*?else DashboardPage\(/)
 assert.match(dock,/MochiTabBar\(\s*selectedIndex = selected, items = entries, enabled = visible && !covered/)
 assert.match(dock,/if \(index in ui\.tabs\.indices && visible && !covered\) ui\.send\("tab:" \+ ui\.tabs\[index\]\)/)
 assert.match(dock,/if \(spot\.wide\) Alignment\.TopCenter else Alignment\.BottomCenter/)
 const pages=JSON.parse('['+ui.match(/String\[\] tabs=\{([^}]+)\}/)[1]+']')
 const tabs=Array.from(root.matchAll(/tab\("([^"]+)", R\.drawable\.(gk_[a-z_]+)\)/g),m=>m.slice(1))
 assert.deepEqual(tabs.map(([name],i)=>[pages[i],name]),[
  ['agenda','首页'],['table','课表'],['school','教务'],['me','我的']
 ])
 assert.equal(tabs.length,pages.length)
 // The build generates gk_* vectors from the shared source dictionary.
 const window={}
 require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../web/icons.js'),'utf8'),{window})
 for(const [,icon] of tabs)assert.ok(window.GKIcons[icon.slice(3).replaceAll('_','-')],icon)
})

test('Android 导航 · 蓝色选中态在亮暗底色和真实页面背景色上可读',()=>{
 // Palette only. The renderer's moving backdrop is not available to a JVM test.
 assert.match(dock,/MochiTabBarDefaults.colors\(selectedContent = Color\(ui.blue\)\)/)
 assert.match(dock,/MochiTabItem\(label = label\) \{ tint ->[\s\S]*ColorFilter.tint\(tint\)/)
 const accents=colors(ui,/blue=night\?(0xff\w+):(0xff\w+)/)
 const base=colors(ui,/canvasBg=night\?(0xff\w+):(0xff\w+)/)
 const paper=colors(root,/drawRect\(if \(night\) Color\((0xff\w+)\) else Color\((0xff\w+)\)\)/)
 for (const i of [0,1]) {
   const color=accents[i]
   assert.ok((color&255)>(color>>8&255)&&(color>>8&255)>(color>>16&255))
   for (const bg of [base[i],paper[i],i?0xf3f7fb:0x243450]) readable(color,bg)
 }
})

test('Android 光学效果 · 使用同版本 Mochi 主题和实时底图，不启动手写重绘或手势循环',()=>{
 const gradle=fs.readFileSync(path.join(__dirname,'../android/app/build.gradle'),'utf8')
 const modules=Object.fromEntries([...gradle.matchAll(/io.github.feice11:(mochi-(?:compose|ios)):([\d.]+)/g)].map(m=>m.slice(1)))
 assert.ok(modules['mochi-compose'])
 assert.equal(modules['mochi-compose'],modules['mochi-ios'])
 assert.match(root,/MochiIosTheme\(isDark = dark, pureBlackDark = false, glass = true, blur = true\)/)
 assert.match(root,/mochiBackdropSource\(glass\)[\s\S]*Dashboard\(active\)[\s\S]*LocalMochiBackdrop provides glass\) \{\s*Dock\(\)/)
 assert.match(dock,/MochiTabBarDefaults.behavior\([\s\S]*itemWidth = cell, gel = /)
 assert.doesNotMatch(dock,/postDelayed|postInvalidate|createBitmap|drawBitmap|pointerInput|detectDragGestures|AndroidView/)
 assert.match(root,/fun dispose\(\)[\s\S]*?disposeComposition\(\)/)
})

test('Android 原生交互 · 用户和系统的减少动效开关、辅助标签、点击与长按语义',()=>{
 assert.match(ui,/ValueAnimator.areAnimatorsEnabled\(\)&&\(last==null\|\|!last.optBoolean\("reduceMotion"\)\)/)
 assert.match(root,/animate = ui.motion\(\)[\s\S]*LocalMochiReduceMotion provides !animate/)
 assert.match(dock,/val ms = if \(animate\) \d+ else 0/)
 assert.match(design,/LocalMochiReduceMotion.current[\s\S]*?tween\(if \(reduced\) 0[\s\S]*?combinedClickable\([\s\S]*?onLongClick = onLongClick/)
 assert.match(design,/if \(iconOnly\) modifier.semantics \{ contentDescription = label \}/)
 assert.match(design,/MochiIconButton\(onClick = onClick,[\s\S]*?enabled = enabled/)
 assert.doesNotMatch(dock+design,/focusProperties\s*\{[^}]*canFocus = false|clearFocus\(/)
})

test('分段控件 · 先观察指针再由 Mochi 处理，拒绝的拖动与外部回写不产生业务命令',()=>{
 const choices=kt('ServiceRowsChoices')
 const observer=choices.slice(choices.indexOf('fun Modifier.guardSelection'),choices.indexOf('fun ServiceSegments'))
 assert.match(observer,/PointerEventPass.Initial[\s\S]*gesture.start\([\s\S]*gesture.observe\([\s\S]*awaitPointerEvent\(PointerEventPass.Final\)[\s\S]*finally \{ gesture.finish\(\)/)
 assert.doesNotMatch(observer,/consume\(|ui\.send\(/)
 const segment=choices.slice(choices.indexOf('fun ServiceSegments'),choices.indexOf('fun ServiceChoices'))
 assert.match(segment,/LaunchedEffect\(actions, checked\) \{ selected = checked \}/)
 assert.match(segment,/if \(selected != checked\) \{\s*delay\(\d+\)\s*selected = checked/)
 assert.match(segment,/val select: [\s\S]*?if \(!gesture\.allowed\(\)\) reset\+\+[\s\S]*index in actions\.indices && selected != index[\s\S]*ui\.send\(actions\[index\]\)/)
 assert.match(segment,/guardSelection\(gesture\)[\s\S]*?MochiTabBar\([\s\S]*?onSelect = select,[\s\S]*?guardSelection\(gesture\)[\s\S]*?MochiSegmentedControl\([\s\S]*?onSelect = select,/)
 assert.equal(segment.match(/guardSelection\(gesture\)/g)?.length,2)
 assert.equal(segment.match(/ui\.send\(/g)?.length,1)
})

test('Android JVM · 实际手势保护允许横移，拒绝越界、多指和纵向滚动；结束后下一次手势独立',t=>{
 checkJava(t,'GlassFixture',`package app.guanke.campus;
import static app.guanke.campus.ServiceRowRules.*;
import static java.util.Arrays.asList;
public class GlassFixture {
    static void check(boolean b){if(!b)throw new AssertionError();}
    public static void main(String[] args) {
        check(group(asList("view:week","view:day")));
        check(group(asList("remind:lead:0","remind:lead:15")));
        check(!group(asList("grid:paperApply","grid:paperCancel")));
        check(!group(asList("view:day","view:day")));
        check(!group(asList("theme:light","motion:system")));
        check(!group(asList("filter:","filter:all")));
        for (float d:new float[]{1,1.5f,2,2.625f,3,4}) {
            int w=Math.round(320*d),h=Math.round(62*d);
            float x=40*d,y=h/2f,slop=8*d;
            Gesture g = new Gesture();
            g.start(x,y);
            for(int px=0;px<w;px++) {
                g.observe(px,y,1,w,h,slop);
                check(g.allowed());
            }
            g.finish();
            for (float[] bad:new float[][]{{-1,y,1},{w,y,1},{x,-1,1},{x,h,1},{x,y,2},{x,y,3},
                    {x+3*d,y+slop+1,1},{x-3*d,y-slop-1,1}}) {
                g.start(x,y);
                g.observe(x,y+slop,1,w,h,slop);
                check(g.allowed());
                g.observe(bad[0],bad[1],(int)bad[2],w,h,slop);
                check(!g.allowed());
                g.observe(2*x,y,1,w,h,slop);
                check(!g.allowed());
                g.finish();
                check(g.allowed());
            }
        }
    }
}`,['ServiceRowRules'])
})
