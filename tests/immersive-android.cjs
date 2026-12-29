'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const dir=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const java=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
const display=java('TimetableDisplay'),activity=java('MainActivity'),base=java('BaseScreen'),ui=java('NativeUI')

test('安卓沉浸显示 · 系统栏临时浮出时仍保护三键、横屏和键盘区域，背景保持铺满',()=>{
 const insets=base.slice(base.indexOf('root.setOnApplyWindowInsetsListener'),base.indexOf('setContentView(root)'))
 assert.match(insets,/getInsetsIgnoringVisibility\(\s*WindowInsets\.Type\.navigationBars\(\)\|WindowInsets\.Type\.tappableElement\(\)\)/)
 for(const side of ['left','right','bottom']){
  assert.ok(insets.includes('Math.max(m.'+side+',nav.'+side+')'))
  assert.ok(insets.includes('getStableInset'+side[0].toUpperCase()+side.slice(1)+'()'))
 }
 assert.match(insets,/getInsets\(WindowInsets\.Type\.ime\(\)\)\.bottom/)
 assert.match(insets,/controlBottom\(Math\.max\(m.bottom,nav.bottom\),m.bottom\)/)
 assert.doesNotMatch(insets,/\.hide\(|requestApplyInsets|postDelayed|windowChanged\(/)
 assert.match(base,/setNavigationBarColor\(android\.graphics\.Color\.TRANSPARENT\)/)
 assert.match(base,/setDecorFitsSystemWindows\(false\)/)
 assert.match(activity,/layoutSystemSpace[\s\S]*?ui\.systemSpace\(left,top,right,bottom,keyboard\)/)
 assert.match(ui,/scene\.place\(landscapeTablet\(\),safeLeft,safeTop,safeRight,bottomSafe,Math\.max\(keyboard,bottomSafe\)\)/)
 const root=fs.readFileSync(path.resolve(dir,'../../../../kotlin/app/guanke/campus/CampusRoot.kt'),'utf8')
 assert.match(root,/Placement\(wide, left, right, if \(wide\) top else bottom, top, ime, bottom\)/)
 assert.match(root,/CampusBackground\(ui, style, paperRevision, false, Modifier\.fillMaxSize\(\)/)
 assert.match(root,/val shown = remember\(panel, split, changeVisible\) \{ tableActions\(panel, split, changeVisible\) \}[\s\S]*?CampusPanels\(ui, shown, insets, paperRevision,/)
 assert.match(display,/void setImmersive\(boolean enabled\)[\s\S]*?putBoolean\("immersive",requested\)/)
 assert.match(root,/spot\.edge\.toDp\(\)[\s\S]*?bottom = if \(spot\.wide\) 0\.dp else gap/)
 assert.match(root,/PaddingValues\(spot\.left\.toDp\(\), spot\.top\.toDp\(\), spot\.right\.toDp\(\), spot\.bottom\.toDp\(\)\)/)
 assert.match(activity,/onConfigurationChanged\(Configuration state\)[^}]+displayMode\.windowChanged\(\)/)
 assert.match(activity,/onWindowFocusChanged\(boolean focused\)[^}]+if\(focused\)ui\.displayMode\.windowChanged\(\);else ui\.displayMode\.cancelPending\(\)/)
 assert.match(activity,/onResume\(\)[^}]+displayMode\.windowChanged\(\)/)
 for(const event of ['onPause','onDestroy'])assert.match(activity,new RegExp(event+'\\(\\)[^}]+displayMode\\.cancelPending'))
 assert.doesNotMatch(display,/postDelayed|\.systemBars\(|Settings\.(Global|Secure)|WRITE_SETTINGS/)
})

test('安卓 JVM · 实际沉浸状态机合并配置和焦点事件，尊重临时显示及原导航行为',t=>{
 const home=process.env.JAVA_HOME
 const exe=n=>home?path.join(home,'bin',n+(process.platform==='win32'?'.exe':'')):n
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需安装 JDK 或设置 JAVA_HOME');return}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gk-insets-'))
 try{
  const source=path.join(tmp,'DisplayCheck.java')
  fs.writeFileSync(source,`public class DisplayCheck {
    static class Build {static class VERSION {static int SDK_INT=36;}}
    static class WindowInsets {static class Type {static int navigationBars(){return 2;}}}
    static class WindowInsetsController {
       static final int BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE=2;
       int behavior=7,hides,shows;
       int getSystemBarsBehavior(){return behavior;}
       void setSystemBarsBehavior(int n){behavior=n;}
       void hide(int n){ok(n==2);hides++;}
       void show(int n){ok(n==2);shows++;}
    }
    static class View {
       static final int SYSTEM_UI_FLAG_HIDE_NAVIGATION=2,SYSTEM_UI_FLAG_IMMERSIVE_STICKY=4;
       int flags=8,requests;
       int getSystemUiVisibility(){return flags;}
       void setSystemUiVisibility(int value){flags=value;}
       void requestApplyInsets(){requests++;}
    }
    static class Screen extends View {
       final Screen host=this;
       WindowInsetsController bars=new WindowInsetsController();
       boolean attached=true,focus=true;
       Runnable queued;
       Screen getWindow(){return this;}
       WindowInsetsController getInsetsController(){return bars;}
       View getDecorView(){return this;}
       View getRootView(){return this;}
       boolean isAttachedToWindow(){return attached;}
       boolean hasWindowFocus(){return focus;}
       boolean isFinishing(){return false;}
       boolean isDestroyed(){return false;}
       void removeCallbacks(Runnable r){if(queued==r)queued=null;}
       void postOnAnimation(Runnable r){ok(queued==null);queued=r;}
       void frame(){Runnable r=queued;queued=null;if(r!=null)r.run();ok(queued==null);}
    }
    static class Scale{float density=2.25f;Scale getDisplayMetrics(){return this;}}
    Scale getResources(){return new Scale();}
    ${base.slice(base.indexOf('int controlBottom('),base.indexOf('void attach('))}
    final Screen ui=new Screen();
    boolean requested,hidden,covered;int originalBehavior;
    ${display.slice(display.indexOf('void covered('),display.lastIndexOf('}'))}
    static void ok(boolean value){if(!value)throw new AssertionError();}
    void run(){
       ok(controlBottom(108,108)==108 && controlBottom(108,0)==27);
       ok(controlBottom(54,0)==0 && controlBottom(54,45)==45);
       ok(controlBottom(0,0)==0 && controlBottom(108,92)==92);
       WindowInsetsController bars=ui.bars;
       changed();windowChanged();ui.frame();ok(bars.hides==0&&bars.shows==0);
       requested=true;ui.focus=false;changed();ok(bars.hides==0);
       ui.focus=true;windowChanged();windowChanged();windowChanged();ui.frame();
       ok(bars.hides==1&&bars.behavior==2&&ui.requests==1);
       for(int n=0;n<200;n++)changed();
       ok(bars.hides==1&&ui.queued==null);
       windowChanged();cancelPending();ui.frame();ok(bars.hides==1);
       ui.focus=false;windowChanged();ui.frame();ok(bars.hides==1);
       ui.focus=true;windowChanged();ui.frame();ok(bars.hides==2&&ui.requests==2);
       covered(true);ok(bars.shows==1&&bars.behavior==7);
       windowChanged();ui.frame();ok(bars.hides==2&&bars.shows==1);
       covered(false);ok(bars.hides==3);
       changed();ok(hidden&&bars.shows==1&&bars.behavior==2);
       requested=false;changed();ok(bars.shows==2&&bars.behavior==7);
       requested=true;ui.bars=null;changed();ok(!hidden);
       ui.bars=bars;windowChanged();ui.frame();ok(hidden&&bars.hides==4);
       requested=false;changed();ok(!hidden&&bars.behavior==7);
       Build.VERSION.SDK_INT=26;requested=true;changed();ok(ui.flags==14);
       ui.flags=8;windowChanged();ui.frame();ok(ui.flags==14);
       covered(true);ok(ui.flags==8);
    }
    public static void main(String[] args){new DisplayCheck().run();}
  }`)
  const compile=spawnSync(exe('javac'),['-source','8','-target','8','-encoding','UTF-8','-d',tmp,source],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',tmp,'DisplayCheck'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
