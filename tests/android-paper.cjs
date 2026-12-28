'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const dir=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const java=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
const code=java('PaperPreview'),week=java('WeekPager')

test('壁纸预览 · 当前周共用原生课表，时间列和正文共用固定整屏背景',()=>{
 assert.match(code,/boards\.optJSONObject\(1\)/)
 assert.match(code,/valid\(board,times\)\?new WeekPager\(ui,week\):null/)
 assert.match(code,/board\.optString\("title"\)/)
 assert.match(code,/board\.optString\("sub"\)/)
 assert.match(code,/new GridTheme\(ui,style,ui\.wallpaper\.preview\(\)\)/)
 assert.match(code,/paper\.background\(canvas,getWidth\(\),getHeight\(\),true\)/)
 assert.match(code,/pager\.panes\[1\]\.setBackground\(null\)/)
 assert.match(code,/scroll\.addView\(pager/)
 assert.match(code,/dock=new GlassBar\(ui,page\)/)
 assert.match(code,/page=new GlassPage\(ui\)[\s\S]*page\.bindDock\(dock\)/)
 assert.doesNotMatch(code,/createBitmap|drawToBitmap|PixelCopy|capture\(|[fF]ileOutputStream|decodeStream|\.compress\(|\.optString\("(name|student|account|teacher)"\)/)
 assert.match(week,/times\.optJSONArray\(i\)/)
 assert.match(week,/cell\(axis,0,i\+1,1\)/)
})

test('壁纸预览 · 正式玻璃底栏只采样同一预览的壁纸、课程和滚动内容',()=>{
 assert.match(code,/boardLayer\.addView\(scroll,[\s\S]+screen\.addView\(page,[\s\S]+screen\.addView\(dock,/)
 assert.match(code,/dock\.choose\(java\.util\.Arrays\.asList\(ui\.tabs\)\.indexOf\("table"\),ui\.night\(\)\)/)
 assert.match(code,/scroll\.setClipToPadding\(false\)/)
 assert.match(code,/scroll\.setOnScrollChangeListener\([^\n]+dock\.requestSample\(\)/)
 assert.match(code,/sample\.dock\.requestSample\(\)/)
 assert.match(code,/boardLayer\.invalidate\(\);\s+dock\.requestSample\(\)/)
 assert.match(code,/screen\.addView\(dock,new LayoutParams\(-1,ui\.dp\(80\),Gravity\.BOTTOM/)
 assert.match(code,/onDetachedFromWindow\(\)[\s\S]*dock\.release\(\)/)
 assert.doesNotMatch(code,/private LinearLayout dock\(|ui\.bar\.|ui\.pageHost|Bitmap.createBitmap\(/)
 assert.doesNotMatch(code,/page\.addView\(\s*(dock|screen)\b|scroll\.addView\(\s*(dock|screen)\b/)
 const bar=java('GlassBar')
 const branch=bar.match(/if\s*\(previewPage\s*!=\s*null\)\s*\{([^{}]*previewPage\.draw\([^{}]*)\}/)?.[1]
 assert.ok(branch,'预览条带只绘制底层课表页')
 assert.equal([...branch.matchAll(/\.draw\(/g)].length,1)
 assert.doesNotMatch(branch,/getParent\(|getRootView\(|ui\.pageHost|sky\(|getLocationInWindow/)
 assert.match(branch,/previewPage\.getLeft\(\)\s*-\s*getLeft\(\)/)
 assert.match(branch,/previewPage\.getTop\(\)\s*-\s*getTop\(\)/)
 assert.match(bar,/previewPage\s*==\s*null\s*&&\s*ui\.pageHost\.drawTrack\(/)
 assert.match(bar,/if\s*\(previewPage\s*==\s*null\)\s*ui\.send\(/)
 assert.match(bar,/if\s*\(previewPage\s*==\s*null\)\s*ui\.pageHost\.release\(/)
})

test('壁纸预览 · 滑动只改预览副本、遮罩和底色，保留文字及时间轴',()=>{
 const adjust=code.slice(code.indexOf('static void adjust'),code.indexOf('private void updatePaper'))
 assert.match(code,/style=copy\(row\.optJSONObject\("style"\)\)/)
 assert.match(adjust,/parent\.findViewWithTag\(TAG\)/)
 assert.match(adjust,/!"veil"\.equals\(field\)/)
 assert.match(adjust,/Math\.max\(fill\?60:0,Math\.min\(100,value\)\)/)
 assert.match(adjust,/slot\[0\]<1\|\|slot\[1\]<1/)
 assert.match(adjust,/paint\.setColor\(NativeUI\.alpha\(/)
 assert.doesNotMatch(adjust,/setAlpha\(|new WeekPager|setText|requestLayout|\.send\(|\.commit\(/)
 assert.match(week,/card\.setTag\(new int\[\]\{day,first,span\}\)/)
})

test('壁纸预览 · 打开即整屏调节，维持同一草稿，收起时不提交',()=>{
 const ui=java('NativeUI'),editor=java('GridEditor'),panels=java('Panels')
 assert.doesNotMatch(code+editor,/点按放大|setImageBitmap\(photo\)|sample\.open\(row\)|screen\.setScale[XY]/)
 assert.match(ui,/paperEditor=PaperPreview\.present\(paperEditor,this,panel\);\s+return;/)
 assert.match(ui,/finishPaper\(boolean acknowledged\)\{\s+closePaperEditor\(\)/)
 assert.match(ui,/void dispose\(\)\{destroyed=true;closePaperEditor\(\)/)
 assert.match(code,/current\.bind\(rows,panel\.optBoolean\("paperSaving"\)\);\s+return current;/)
 assert.match(code,/dispatchTouchEvent\(MotionEvent event\)\{return onTouchEvent\(event\);/)
 assert.match(code,/scroll\.setImportantForAccessibility\(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS\)/)
 assert.match(code,/isShowing\(\)&&!ui\.applyingPaper\(\)\)ui\.send\("grid:paperCancel"\)/)
 assert.match(code,/setCancelable\(true\)/)
 assert.match(code,/ui\.tap\(cancel,"grid:paperCancel"\);ui\.tap\(apply,"grid:paperApply"\)/)
 assert.match(code,/tray=new PaperTray\(ui,page\)[\s\S]*screen\.addView\(tray,/)
 assert.match(code,/tray\.refresh\(\)/)
 assert.doesNotMatch(code.slice(code.indexOf('private void fold('),code.indexOf('static void adjust')),/ui\.send\(|ui\.tap\(|\.dismiss\(|new WeekPager/)
 assert.match(panels,/PaperPreview\.adjust\(bar\.getRootView\(\)/)
 assert.match(panels,/getProgress\(\)!=saved\)\{saved=bar\.getProgress\(\)/)
 assert.match(code,/getInsetsIgnoringVisibility\(WindowInsets\.Type\.systemBars\(\)\|WindowInsets\.Type\.displayCutout\(\)\)/)
 assert.match(code,/window\.setLayout\(-1,-1\)/)
 assert.match(code,/WindowGlass\.enter\(screen,ui\.motion\(\)\)/)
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
test('整屏预览 · 仅独立窗口使用沉浸草稿，保留状态栏、退出路径和系统边缘手势',()=>{
 assert.match(code,/previewWindow=dialog\.getWindow\(\)/)
 assert.match(code,/immersive=ui\.displayMode\.previewImmersive\(\);/)
 assert.doesNotMatch(code,/ui\.host\.getWindow\(|ui\.displayMode\.(finishDraft|covered)|FLAG_FULLSCREEN\b|hide\(WindowInsets\.Type\.(statusBars|systemBars)/)
 assert.match(code,/if\(focus\)previewBars\(\)/)
 assert.match(code,/onConfigurationChanged[\s\S]+hasWindowFocus\(\)[\s\S]+previewBars\(\)/)
 assert.match(code,/setNavigationBarColor\(Color\.TRANSPARENT\)/)
 assert.match(code,/setNavigationBarContrastEnforced\(false\)/)
 assert.match(code,/setNavigationBarDividerColor\(Color\.TRANSPARENT\)/)
 const listener=code.slice(code.indexOf('private WindowInsets previewInsets'),code.indexOf('private void open('))
 assert.doesNotMatch(listener,/previewBars\(|\.hide\(|requestApplyInsets|postDelayed/)
})

test('安卓 JVM · 预览只隐藏导航键，兼容三键、手势和横屏开孔',t=>{
 const {spawnSync}=require('node:child_process')
 const exe=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'paper-bars-'))
 try{
  const check=`public class PaperBars {
   static class Build{static class VERSION{static int SDK_INT;}}
   static class WindowInsetsController{
    static final int APPEARANCE_LIGHT_STATUS_BARS=1,APPEARANCE_LIGHT_NAVIGATION_BARS=2,BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE=3;
    int hidden,behavior;
    void hide(int type){hidden|=type;}void show(int type){hidden&=~type;}
    void setSystemBarsBehavior(int value){behavior=value;}
    void setSystemBarsAppearance(int value,int mask){}
   }
   static class View{
    static final int SYSTEM_UI_FLAG_LAYOUT_STABLE=1,SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN=2,SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION=4,
     SYSTEM_UI_FLAG_HIDE_NAVIGATION=8,SYSTEM_UI_FLAG_IMMERSIVE_STICKY=16,SYSTEM_UI_FLAG_LIGHT_STATUS_BAR=32,SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR=64;
    int flags,left,top,right,bottom;
    void setSystemUiVisibility(int value){flags=value;} int getWindowSystemUiVisibility(){return flags;}
    void setPadding(int l,int t,int r,int b){left=l;top=t;right=r;bottom=b;}
   }
   static class Insets{int left=0,top=28,right=0,bottom;}
   static class DisplayCutout{
    int getSafeInsetLeft(){return 31;}int getSafeInsetRight(){return 0;}
    int getSafeInsetTop(){return 20;}int getSafeInsetBottom(){return 0;}
   }
   static class WindowInsets{
    static class Type{static int navigationBars(){return 2;}static int systemBars(){return 3;}static int displayCutout(){return 4;}}
    Insets live=new Insets(),stable=new Insets();
    Insets getInsets(int type){return live;}Insets getInsetsIgnoringVisibility(int type){return stable;}
    int getStableInsetBottom(){return stable.bottom;} int getSystemWindowInsetBottom(){return live.bottom;}
    int getStableInsetTop(){return 28;} int getSystemWindowInsetTop(){return 28;}
    int getStableInsetLeft(){return 0;} int getSystemWindowInsetLeft(){return 0;}
    int getStableInsetRight(){return 48;}int getSystemWindowInsetRight(){return 0;}
    DisplayCutout getDisplayCutout(){return new DisplayCutout();}
   }
   boolean immersive;
   PaperBars ui=this,previewWindow=this;
   int dp(int size){return size;}boolean night(){return false;}
   View v=new View();View getDecorView(){return v;}
   WindowInsetsController bars=new WindowInsetsController();WindowInsetsController getInsetsController(){return bars;}
   ${code.slice(code.indexOf('private void previewBars()'),code.indexOf('@Override public void onWindowFocusChanged'))}
   ${code.slice(code.indexOf('private WindowInsets previewInsets'),code.indexOf('private void open('))}
   static void check(boolean ok){if(!ok)throw new AssertionError();}
   void verify(int sdk,int nav){
    Build.VERSION.SDK_INT=sdk;
    WindowInsets i=new WindowInsets();i.stable.bottom=nav;
    immersive=true;previewBars();previewInsets(v,i);
    check(v.top==28&&v.bottom==0&&v.right==0);
    if(sdk>=30){
     check(bars.hidden==2&&bars.behavior==3);
     i.live.bottom=nav;previewInsets(v,i);check(v.bottom==nav);
    }else{
     check((v.flags&24)==24);check(v.left==(sdk>=28?31:0));
    }
    immersive=false;previewBars();previewInsets(v,i);
    check(v.top==28&&v.bottom==nav&&bars.hidden==0&&(v.flags&24)==0);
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
 const android=java('NativeUI'),apple=fs.readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
 const header=android.slice(android.indexOf('LinearLayout weekName='),android.indexOf('lead=weekName;'))
 assert.match(header,/tap\(weekName,"weeks"\)/)
 assert.match(header,/setContentDescription\("选择教学周，当前"/)
 assert.doesNotMatch(header,/new IconView|new ImageView|roundControl\(/)
 const ios=apple.slice(apple.indexOf('Button { app.tap("weeks")'),apple.indexOf('.accessibilityLabel("选择教学周，当前"'))
 assert.match(ios,/Text\(screen\["title"\]\)/)
 assert.doesNotMatch(ios,/Image\(/)
 assert.match(code,/ui\.landscapeTablet\(\)\?Gravity\.START\|Gravity\.CENTER_VERTICAL:Gravity\.CENTER/)
 assert.match(code,/sample\.paper\.setVeil\(amount\)/)
 assert.match(java('GridTheme'),/if\(photo!=null\)axisLight=new LinearGradient/)
 assert.match(java('GlassMaterial'),/owner\.inPaperWindow\(v\)/)
})
