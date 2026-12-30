'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const dir=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const java=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
const kt=name=>fs.readFileSync(path.resolve(dir,'../../../../kotlin/app/guanke/campus',name+'.kt'),'utf8')
const code=kt('ScheduleEditorPaper'),preview=kt('SchedulePreview'),week=kt('ScheduleBoard'),root=kt('CampusRoot')

test('壁纸预览 · 实际周次、时间列和正文共用同一张固定背景',()=>{
 assert.match(code,/week\?\.optJSONArray\("boards"\)\?\.optJSONObject\(1\)/)
 assert.match(code,/board\?\.optString\("title"\)/)
 assert.match(code,/board\?\.optString\("sub"\)/)
 assert.match(code,/CampusBackground\(ui, live, revision, true,/)
 assert.match(root,/if \(editor\) ui\.wallpaper\.preview\(\) else ui\.wallpaper\.current\(\)/)
 assert.match(root,/theme\.background\(it\.nativeCanvas, w\.toInt\(\), h\.toInt\(\), true\)/)
 assert.match(preview,/Modifier\.verticalScroll\(rememberScrollState\(\)\)/)
 assert.match(preview,/ScheduleBoard\(ui, grid, split = false, active = false/)
 assert.match(week,/times\?\.optJSONArray\(n - 1\)/)
 assert.match(week,/rect\(0, grid\.bands\.periodTop\(n\), s\.axis, s\.line\)/)
 assert.match(week,/s\.paper -> Color\.Transparent/)
 assert.doesNotMatch(code,/createBitmap|drawToBitmap|PixelCopy|capture\(|[fF]ileOutputStream|decodeStream|\.compress\(|\.optString\("(name|student|account|teacher)"\)/)
})

test('壁纸预览 · 与主屏共用 Mochi 底栏，独立玻璃源不含浮层，预览不跳转',()=>{
 const layer=code.slice(code.indexOf('.mochiBackdropSource(paper)'),code.indexOf('CompositionLocalProvider(LocalMochiBackdrop'))
 const dock=code.slice(code.indexOf('private fun PaperDock'))
 assert.equal((code.match(/mochiBackdropSource\(/g)||[]).length,1)
 assert.match(layer,/CampusBackground\([\s\S]*?SchedulePreview\(ui, snapshot/)
 assert.doesNotMatch(layer,/PaperDock|MochiGlassSurface|IwAction|ui\.send|ui\.scene/)
 for(const src of [dock,root]){
  assert.match(src,/MochiTabBar\(/)
  assert.match(src,/gel = \.72f/)
  assert.match(src,/384\.dp else 432\.dp/)
 }
 assert.match(dock,/selectedIndex = 1, items = items, enabled = false, onSelect = \{\}/)
 assert.match(dock,/clearAndSetSemantics \{\}/)
 assert.doesNotMatch(dock,/ui\.send\(/)
 assert.match(code,/LocalMochiBackdrop provides paper[\s\S]*?PaperDock\(ui, wide/)
})

test('壁纸预览 · 样式不变时异步照片和湖畔加载也会使缩略预览及照片操作刷新',()=>{
 const storage=java('GridWallpaper')
 assert.match(storage,/photo=next;loaded=true;loading=false;\s*ui.wallpaperChanged\(\)/)
 assert.match(storage,/lake=image;ui.wallpaperChanged\(\)/)
 assert.match(root,/var paperRevision by mutableIntStateOf\(0\)\s*private set/)
 assert.match(preview,/remember\(spec, ui.scene.paperRevision\) \{ GridTheme\(ui, style\) \}/)
 assert.match(code,/PaperPhotos\(ui, wall, missing, saving, revision\)/)
 assert.match(code,/val photo = remember\(revision\) \{ ui.wallpaper.preview\(\) \}/)
})

test('壁纸预览 · 滑动只改草稿和卡片底色，松手才更新桥接，保留课程文字和时间轴',()=>{
 const slider=code.slice(code.indexOf('private fun PaperAdjustment'),code.indexOf('private fun PaperDock'))
 const tile=kt('ScheduleTile')
 assert.match(code,/for \(name in keys\(\)\) draft\.put\(name, opt\(name\)\)/)
 assert.match(code,/coerceIn\(0, 100\)/)
 assert.match(code,/coerceIn\(60, 100\)/)
 assert.match(code,/LocalScheduleFill provides fill/)
 assert.match(code,/style\.paperStyle\(veil\.intValue,/)
 assert.match(tile,/draftFill\.value \* 2\.55f[\s\S]*?fill\.setColor\(NativeUI\.alpha\(base, alpha\)\)/)
 assert.match(tile,/if \(card\.has\("minute"\)\) minuteLabel\(ui, spec, cell\)\s*else CardLayout\(ui, spec, cell, thin\)::draw/)
 assert.match(tile,/fill\.draw\(c\)\s*label\(c\)/)
 assert.doesNotMatch(week,/LocalScheduleFill|\.setAlpha\(/)
 assert.doesNotMatch(slider.slice(0,slider.indexOf('onValueChangeFinished')),/ui\.send|\.commit\(/)
 assert.match(slider,/onValueChangeFinished[\s\S]*?!ui\.applyingPaper\(\)[\s\S]*?ui\.send\(action \+ state\.intValue\)/)
})

test('壁纸预览 · 单个编辑页保留草稿，折叠无提交，系统返回与取消均经同一撤销入口',()=>{
 const panels=kt('CampusPanels')
 const ui=java('NativeUI')
 assert.match(panels,/updateTransition\(targetState = panel[\s\S]*?host\.AnimatedContent\([\s\S]*?contentKey = \{ it\?\.optString\("key"\)/)
 assert.match(panels,/val paper = item\.optString\("key"\)\.startsWith\("gridPaper\|"\)[\s\S]*?if \(paper\) SchedulePaperEditor\(ui, item, insets, revision\)/)
 assert.match(ui,/if\(replace&&panelKey\.startsWith\("gridPaper\|"\)\)\s*finishPaper\(/)
 assert.match(ui,/wallpaper\.dispose\(\)/)
 assert.match(code,/var opened by remember \{ mutableStateOf\(true\) \}/)
 assert.match(code,/if \(!saving && !ui\.applyingPaper\(\)\) ui\.send\("grid:paperCancel"\)/)
 assert.match(code,/BackHandler \{\s*if \(confirm\) confirm = false else cancel\(\)/)
 assert.match(code,/IwAction\(ui, "取消", "x".*\{ cancel\(\) \}/)
 assert.match(code,/ui\.send\("grid:paperApply"\)/)
 assert.match(code,/AnimatedVisibility\(visible = opened/)
 assert.doesNotMatch(code.slice(code.indexOf('opened = !opened'),code.indexOf('IwAction(ui, "应用"')),/ui\.send|wallpaper\./)
 assert.doesNotMatch(code,/Dialog\(|setContentView|\.dismiss\(|AndroidView/)
})
test('内置湖畔 · 单独的离线资源，选择预设时不覆盖本机照片',()=>{
 const cache=java('GridWallpaper'),theme=java('GridTheme')
 assert.match(cache,/chosenWall>5/)
 assert.match(cache,/chosenWall==4\?draft:null/)
 assert.match(cache,/!lakeRequested&&!disposed[\s\S]*files\.execute[\s\S]*getAssets\(\)\.open\("web\/lake\.jpg"\)/)
 assert.match(theme,/wall==5\?ui\.wallpaper\.lake\(\):wall==4\?image:null/)
 const jpg=fs.readFileSync(path.resolve(__dirname,'../web/lake.jpg'))
 assert.equal(jpg.readUInt16BE(),0xffd8)
 assert.ok(jpg.length<400000)
})

test('整屏预览 · 沿用主窗口三键、IME 和横屏开孔安全区，编辑器不能另行切换系统栏',()=>{
 const base=java('BaseScreen'),activity=java('MainActivity')
 assert.match(base,/setNavigationBarColor\(android\.graphics\.Color\.TRANSPARENT\)/)
 assert.match(base,/setNavigationBarContrastEnforced\(false\)/)
 assert.match(base,/setNavigationBarDividerColor\(android\.graphics\.Color\.TRANSPARENT\)/)
 assert.match(activity,/ui\.systemSpace\(left,top,right,bottom,keyboard\)/)
 assert.match(root,/PaddingValues\(spot\.left\.toDp\(\), spot\.top\.toDp\(\), spot\.right\.toDp\(\), spot\.bottom\.toDp\(\)\)/)
 assert.match(code,/BoxWithConstraints\(Modifier\.fillMaxSize\(\)\.padding\(insets\)\)/)
 assert.doesNotMatch(code,/ui\.host\.getWindow\(|ui\.displayMode\.|FLAG_FULLSCREEN|WindowInsets\.Type\.|\.hide\(/)
 assert.match(activity,/getOnBackPressedDispatcher\(\)\.addCallback\(/)
})

test('安卓 JVM · 实际主窗口的预览安全区，兼容三键、手势和横屏开孔',t=>{
 const {spawnSync}=require('node:child_process')
 const exe=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'paper-bars-'))
 try{
  const check=`public class PaperBars {
   static class Build{static class VERSION{static int SDK_INT;}}
   static class View{}
   static class Insets{int left,top=28,right,bottom;}
   static class DisplayCutout{
    int getSafeInsetLeft(){return 31;}int getSafeInsetRight(){return 0;}
    int getSafeInsetTop(){return 36;}int getSafeInsetBottom(){return 8;}
   }
   static class WindowInsets{
    static class Type{
     static int navigationBars(){return 2;} static int systemBars(){return 3;} static int displayCutout(){return 4;}
     static int ime(){return 8;} static int tappableElement(){return 16;}
    }
    static final WindowInsets CONSUMED = new WindowInsets();
    Insets live=new Insets(),stable=new Insets(),ime=new Insets();
    Insets getInsets(int type){return type==8?ime:live;} Insets getInsetsIgnoringVisibility(int type){return stable;}
    int getStableInsetBottom(){return stable.bottom;} int getSystemWindowInsetBottom(){return Math.max(live.bottom,ime.bottom);}
    int getSystemWindowInsetTop(){return live.top;}
    int getStableInsetLeft(){return 0;} int getSystemWindowInsetLeft(){return 0;}
    int getStableInsetRight(){return 48;} int getSystemWindowInsetRight(){return 0;}
    DisplayCutout getDisplayCutout(){return new DisplayCutout();}
    WindowInsets consumeSystemWindowInsets(){return this;}
   }
   int left,top,right,bottom,keyboard;
   void layoutSystemSpace(View v,int l,int t,int r,int b,int k){left=l;top=t;right=r;bottom=b;keyboard=k;}
   float density=1;
   PaperBars getResources(){return this;}PaperBars getDisplayMetrics(){return this;}
   ${java('BaseScreen').match(/int controlBottom\([\s\S]*?\n    \}/)[0]}
   WindowInsets apply(View v,WindowInsets i){
   ${java('BaseScreen').split('root.setOnApplyWindowInsetsListener((v,i)->{')[1].split('});')[0].replaceAll('android.graphics.Insets','Insets')}
   }
   static void check(boolean ok){if(!ok)throw new AssertionError();}
   void verify(int sdk,int nav){
    Build.VERSION.SDK_INT=sdk;
    WindowInsets i=new WindowInsets();i.stable.bottom=nav;i.stable.right=48;
    if(sdk>=30){i.live.left=31;i.live.top=36;i.live.bottom=8;}
    View v=new View();apply(v,i);
    check(top==(sdk>=28?36:28)&&right==48&&left==(sdk>=28?31:0));
    check(bottom==Math.max(sdk>=28?8:0,nav-36));
    i.live.bottom=nav;apply(v,i);check(bottom==nav&&keyboard==0);
    i.ime.bottom=270;apply(v,i);check(bottom==nav&&keyboard==270);
   }
   public static void main(String[] args){
    for(int sdk:new int[]{26,28,29,30,36})for(int nav:new int[]{24,48})new PaperBars().verify(sdk,nav);
   }
  }`
  fs.writeFileSync(path.join(temp,'PaperBars.java'),check)
  for(const [name,args] of [['javac',['-encoding','UTF-8','PaperBars.java']],['java',['-cp','.','PaperBars']]]){
   const r=spawnSync(exe(name),args,{cwd:temp,encoding:'utf8',timeout:15000})
   assert.equal(r.status,0,r.stderr||String(r.error))
  }
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})

test('课表 · 直接点周次选择教学周，横屏预览标题避开悬浮导航',()=>{
 const apple=fs.readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
 const header=kt('SchedulePage')
 assert.match(header,/\.iwTap\("选择教学周，当前.*ui\.send\("weeks"\)/)
 assert.match(header,/\(maxWidth - 420\.dp\) \/ 2/)
 assert.match(header,/wide && below\) 72\.dp/)
 const ios=apple.slice(apple.indexOf('Button { app.tap("weeks")'),apple.indexOf('.accessibilityLabel("选择教学周，当前"'))
 assert.match(ios,/Text\(screen\["title"\]\)/)
 assert.doesNotMatch(ios,/Image\(/)
 assert.match(code,/horizontalAlignment = if \(wide\) Alignment\.Start else Alignment\.CenterHorizontally/)
 assert.match(code,/PaperDock\(ui, wide, large, Modifier\.align\(if \(wide\) Alignment\.TopCenter else Alignment\.BottomCenter\)/)
 assert.match(java('GridTheme'),/if\(photo!=null\)axisLight=new LinearGradient/)
})
