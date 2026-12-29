'use strict'
// Exercise production pin, polling and refresh methods with an unreliable
// launcher. No device, installation, school data or special access required.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')

const guide=fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/kotlin/app/guanke/campus/CampusPanels.kt'),'utf8')
const ui=fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/NativeUI.java'),'utf8')

test('安卓桌面 · 仅用户点击精简重试时再次发出系统确认请求',()=>{
 const provider=fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/ScheduleWidget.java'),'utf8')
 assert.match(guide,/"精简重试"[^\n]+ui\.retryWidget\(\)/)
 assert.match(ui,/void retryWidget\(\)\{\s*if\(!scene\.guiding\(\)\)return;\s*dismissWidgetGuide\(\);queuePin\(true\)/)
 assert.match(provider,/Bundle extras=null;\s*if\(!minimal\)[\s\S]*?EXTRA_APPWIDGET_PREVIEW/)
 assert.match(provider,/FLAG_IMMUTABLE/)
 assert.match(provider,/if\(PINNED\.equals\(action\)\)pinned\(intent\)/)
 assert.match(provider,/if\(RETRY\.equals\(action\)\)\{retryRefresh\(c\);return;\}/)
 assert.equal((provider.match(/manager\.requestPinAppWidget\(/g)||[]).length,1)
 assert.equal((ui.match(/queuePin\(true\)/g)||[]).length,1)
 assert.match(ui,/widgetMessage\(minimal\?[^\n]+[\s\S]*?postDelayed\(retryPin,32\)/)
 assert.doesNotMatch(provider+guide+ui,/appWidgetDetail|ACTION_APPWIDGET_PICK|com\.miui\.personalassistant|K70/)
})

test('安卓桌面 · 同层引导不争抢启动器焦点，支持大字、滚动与取消',()=>{
 const prompt=guide.slice(guide.indexOf('fun CampusPrompt'))
 assert.match(prompt,/MochiGlassSurface[\s\S]*?verticalScroll\(rememberScrollState\(\)\)/)
 assert.match(prompt,/小米桌面添加指引[\s\S]*?Row\(Modifier\.fillMaxWidth\(\), horizontalArrangement = Arrangement\.spacedBy\(9\.dp, Alignment\.CenterHorizontally\)\) \{\s+val homeWidth = if \(offerRetry\) Modifier\.weight\(1f\) else Modifier\.widthIn\(min = 136\.dp\)/)
 assert.match(prompt,/"回到桌面"[^\n]+homeWidth[^\n]+primary = !offerRetry[^\n]+widgetHome[\s\S]*?if \(offerRetry\) IwAction\(ui, "精简重试"[^\n]+weight\(1f\)[^\n]+retryWidget/)
 assert.equal((prompt.match(/ui\.retryWidget\(\)/g)||[]).length,1)
 assert.match(prompt,/安卓小部件/)
 assert.match(guide,/liveRegion = LiveRegionMode.Polite/)
 assert.doesNotMatch(ui+guide,/WindowGlass|AlertDialog|XiaomiWidgetGuide.create|dialog.show\(/)
 assert.match(ui,/if\(xiaomiWidget\(\)&&widgetForeground\(\)\)scene.guide\(true\)/)
 assert.match(ui,/if\(!widgetForeground\(\)\|\|scene\.guiding\(\)\)/)
})

test('安卓桌面 · 小米步骤按需打开，只有失败引导提供重试，重复反馈回到可见状态行',()=>{
 const kt=name=>fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/kotlin/app/guanke/campus/'+name+'.kt'),'utf8')
 const rows=kt('CampusRows'),controls=kt('CampusControls'),root=kt('CampusRoot')
 assert.match(rows,/previous == "refreshWidget" && NativeUI\.xiaomiWidget\(\) -> "widgetGuide"/)
 assert.match(rows,/"widgetGuide" -> CampusControls\.WidgetGuideLink\(ui\)/)
 assert.doesNotMatch(rows,/XiaomiSteps\(/)
 assert.match(controls,/if \(!NativeUI\.xiaomiWidget\(\)\) add\(Triple\("widgetHome"[\s\S]*?add\(Triple\("widgetLauncher"[\s\S]*?add\(Triple\("widgetApp"/)
 assert.match(controls,/iwTap\("手动添加指引"\) \{ ui\.manualWidgetGuide\(\) \}/)
 assert.match(root,/fun manualGuide\(\) \{ offerWidgetRetry = false; help = true \}/)
 assert.match(root,/XiaomiWidgetGuide\(ui, insets, offerWidgetRetry\)/)
 assert.match(guide,/if \(offerRetry\) IwAction\(ui, "精简重试"/)
 assert.match(root,/fun widgetMessage\(value: String\) \{ deviceMessage = value; widgetRevision\+\+ \}/)
 assert.match(guide,/if \(widget\) LaunchedEffect\(list, ui\.scene\.widgetRevision\)[\s\S]*?list\.scrollToItem\(0\)/)
})

test('安卓桌面 · 拒绝、无响应、取消、延迟绑定和组件编号暂不可读',t=>{
 const tool=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(tool('javac'),['-version']).error?.code==='ENOENT')return t.skip('需要 JDK')
 function methods(file){
  const code=fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/'+file+'.java'),'utf8')
  return (from,to)=>{
   const start=code.indexOf(from),end=code.indexOf(to,start+1)
   assert.ok(start>=0&&end>start,file+' '+from)
   return code.slice(start,end)
  }
 }
 const ui=methods('NativeUI'),widget=methods('ScheduleWidget')
 const program=`import java.util.*;
class Parent {
 public void onWindowFocusChanged(boolean focused){}
 protected void onDetachedFromWindow(){}
}
public class WidgetLauncherTest extends Parent {
 static long now=100;
 static class Build {static String BRAND="generic",MANUFACTURER="generic";}
 static class android {
 static class net {static class Uri {
  static String fromParts(String scheme,String value,String part){return scheme+":"+value;}
 }}
 static class os {
  static class SystemClock { static long elapsedRealtime(){return now;} }
  static class Bundle {
   RemoteViews preview;
   void putParcelable(String field,RemoteViews value){check(field.equals("preview"));preview=value;}
  }
 }}
 static class R {static class layout {static final int widget_preview=123;}}
 static class RemoteViews {RemoteViews(String pkg,int id){check(id==R.layout.widget_preview);}}
 static class Context {
  int published;
  boolean finishing,focused=true;
  String getPackageName(){return "fixture";}
  boolean isFinishing(){return finishing;}
  boolean isDestroyed(){return false;}
  boolean hasWindowFocus(){return focused;}
  void refreshWidget(boolean manual){check(!manual);published++;}
 }
 static class WindowManager {
  static class BadTokenException extends RuntimeException {}
  static class InvalidDisplayException extends RuntimeException {}
 }
 class TestScene {
  boolean shown,manual;
  int created;
  void guide(boolean value){if(value&&!shown)created++;shown=value;manual=false;}
  void manualGuide(){guide(true);manual=true;}
  void widgetMessage(String s){message=s;}
  boolean guiding(){return shown;}
 }
 static class ComponentName {ComponentName(Context c,Class<?> type){}}
 static class Intent {
  String data;long attempt;
  Intent(Context c,Class<?> type){}
  Intent setData(String value){data=value;return this;}
  Intent putExtra(String name,long value){check("pinAttempt".equals(name));attempt=value;return this;}
  long getLongExtra(String key,long fallback){return "pinAttempt".equals(key)?attempt:fallback;}
  Intent setAction(String a){return this;}
 }
 static class PendingIntent {
  Intent intent;
  static PendingIntent getBroadcast(Context c,int n,Intent i,int f){
   PendingIntent result=new PendingIntent();result.intent=i;return result;
  }
 }
 static class AppWidgetManager {
  static final String EXTRA_APPWIDGET_PREVIEW="preview";
  static final AppWidgetManager instance=new AppWidgetManager();
  static AppWidgetManager getInstance(Context c){return instance;}
  int[] ids={3};
  int attempts;
  boolean minimal;
  Intent last;
  boolean supported=true,accepted=true;
  RuntimeException failure;
  int[] getAppWidgetIds(ComponentName n){
   if(ids==null)throw new IllegalStateException();
   return ids;
  }
  boolean isRequestPinAppWidgetSupported(){return supported;}
  boolean requestPinAppWidget(ComponentName n,Object extras,PendingIntent callback){
   attempts++;check(callback!=null);
   last=callback.intent;minimal=extras==null;
   if(!minimal)check(((android.os.Bundle)extras).preview!=null);
   if(failure!=null)throw failure;
   return accepted;
  }
 }
 static class ScheduleWidget {
  static final int FLAGS=0;
  static final String PINNED="pinned";
  ${widget('private static long pinResponses;', 'private static SharedPreferences store(')}
  static int retries,cancelled;
  static long boundary;
  static int[] sent;
  static void clock(Context c,long at){boundary=at;}
  static void retry(Context c,boolean schedule){if(schedule)retries++;else cancelled++;}
  static String snapshot(Context c){return "[]";}
  static int draw(Context c,AppWidgetManager m,int[] ids){clock(c,now+60000);sent=ids;return ids.length;}
  ${widget('static int[] installed(', 'private static String snapshot(')}
  ${widget('static int refresh(', 'static String refreshMessage(')}
  ${widget('@Override public void onDisabled(', 'private static String date(').replaceAll('@Override','')}
 }
 final Context host=new Context();
 final TestScene scene=new TestScene();
 String panelKey="widgetHelp|fixture";
 boolean isAttachedToWindow(){return true;}
 boolean isShown(){return true;}
 boolean hasWindowFocus(){return host.focused;}
 void widgetSettings(String action){check("widgetHome".equals(action));}
 void post(Runnable r){r.run();}
 boolean destroyed;
 String message,feedback;
 void notice(String s){feedback=s;}
 Runnable pending;
 Map<Runnable,Long> scheduled=new LinkedHashMap<>();
 void removeCallbacks(Runnable r){
  scheduled.remove(r);pending=scheduled.isEmpty()?null:scheduled.keySet().iterator().next();
 }
 void postDelayed(Runnable r,long ms){check(ms>0);scheduled.put(r,now+ms);pending=r;}
 void advance(long ms){
  now+=ms;
  for(Runnable r:new ArrayList<>(scheduled.keySet()))if(scheduled.getOrDefault(r,Long.MAX_VALUE)<=now){
   removeCallbacks(r);r.run();
  }
 }
 void focus(boolean value){host.focused=value;onWindowFocusChanged(value);}
 void tap(){pinWidget();advance(40);}
 ${ui('private boolean widgetPaused;', 'private void widgetSettings(')}
 ${ui('private void pinWidget(', 'else if(widgetPanel())widgetMessage(widgetSummary());')}
 }
 static void check(boolean b){if(!b)throw new AssertionError();}
 void checkFailure(String text){
  pinWidget();check(message.contains(text)&&pending==null&&pinDeadline==0);
 }
 void scenarios(){
  AppWidgetManager m=AppWidgetManager.instance;
  m.accepted=false;m.supported=false;
  checkFailure("未提供直接添加");
  m.supported=true;checkFailure("未接受请求");
  m.failure=new SecurityException();checkFailure("权限");
  m.failure=new IllegalStateException();checkFailure("解锁");
  m.failure=new RuntimeException();checkFailure("暂时无法连接");
  // A false capability hint must not discard a working foreground request.
  m.failure=null;m.accepted=true;m.supported=false;
  int before=m.attempts;
  pinWidget();pinWidget();
  check(m.attempts==before+1&&!message.contains("已添加"));
  advance(5100);check(message.contains("尚未确认")&&pending==null);
  pinWidget();pauseWidget();check(pending==null);resumeWidget();
  advance(1600);check(message.contains("尚未确认")&&pending==null);
  m.ids=null;pinWidget();m.ids=new int[]{3};advance(5100);
  check(message.contains("手动添加")&&!message.contains("已添加"));
  pinWidget();advance(1000);check(!message.contains("已添加"));
  m.ids=new int[]{3,7};advance(3000);
  check(message.contains("已添加到桌面")&&host.published==1&&pending==null);
  check(scene.created==0);

  Build.BRAND="ReDmI";m.accepted=false;
  before=m.attempts;pinWidget();pinWidget();
  check(message.contains("正在请求")&&feedback==null&&m.attempts==before);
  advance(40);check(message.contains("未提供直接添加")&&!scene.manual&&m.attempts==before+1&&!m.minimal);
  check(scene.guiding()&&scene.created==1);
  // An explicit retry waits for the app window to be focused again. No
  // preview bundle on the second request, and no auto-retry after silence.
  focus(false);retryWidget();retryWidget();
  m.accepted=true;before=m.attempts;
  advance(110);check(m.attempts==before);
  focus(true);advance(40);check(m.attempts==before+1&&m.minimal);
  advance(2300);check(!scene.guiding()&&message.contains("桌面已有 2"));
  advance(6000);check(m.attempts==before+1);
  // The primary tap can arrive during a transient focus loss.
  focus(false);before=m.attempts;pinWidget();advance(200);
  check(m.attempts==before&&message.contains("等待窗口"));
  focus(true);advance(40);check(m.attempts==before+1&&!m.minimal);
  advance(2300);check(scene.guiding()&&scene.created==2);
  dismissWidgetGuide();focus(false);before=m.attempts;pinWidget();advance(1600);
  check(m.attempts==before&&message.contains("尚未发出"));
  focus(true);advance(2000);check(m.attempts==before);
  // The launcher can briefly take focus without showing confirmation.
  tap();focus(false);advance(180);focus(true);advance(1600);
  check(scene.guiding()&&scene.created==3);
  dismissWidgetGuide();focus(true);advance(6000);check(!scene.guiding());
  tap();focus(false);pauseWidget();advance(180);resumeWidget();
  advance(400);check(!scene.guiding());
  focus(true);advance(1700);check(scene.guiding()&&scene.created==4);
  dismissWidgetGuide();
  // An OEM overlay goes away but the view never receives focus(true).
  tap();before=m.attempts;focus(false);advance(350);
  check(!scene.guiding()&&pending!=null);
  host.focused=true;advance(350);advance(1600);
  check(m.attempts==before&&scene.guiding());
  dismissWidgetGuide();
  tap();focus(false);pauseWidget();advance(5500);resumeWidget();focus(true);advance(1600);
  check(!scene.guiding()&&message.contains("尚未确认"));
  // A long pause should not consume our opportunity to observe restored focus.
  tap();focus(false);pauseWidget();advance(5500);resumeWidget();advance(400);
  check(pending!=null);
  host.focused=true;advance(400);advance(1600);
  check(!scene.guiding()&&pinDeadline==0&&pending==null);
  // Focus can also return after the bounded probe, without a callback.
  tap();focus(false);pauseWidget();advance(5200);resumeWidget();advance(3200);
  check(pinDeadline==0&&pending==null&&!scene.guiding()&&message.contains("尚未确认"));
  host.focused=true;before=m.attempts;tap();check(m.attempts==before+1);stopWidgetPin();
  tap();panelKey="other";advance(2300);check(!scene.guiding());stopWidgetPin();
  panelKey="widgetHelp|fixture";pinWidget();stopWidgetPin();check(pending==null);
  // Reject a stale callback from attempt A while B is still pending.
  tap();Intent stale=m.last;advance(2300);check(scene.guiding());
  dismissWidgetGuide();tap();check(!m.last.data.equals(stale.data));
  ScheduleWidget.pinned(stale);advance(2300);check(scene.guiding());
  // A late current callback closes the guide and beats a queued retry.
  before=m.attempts;retryWidget();ScheduleWidget.pinned(m.last);
  check(message.contains("桌面已响应")&&!scene.guiding());
  advance(800);check(m.attempts==before);
  tap();m.ids=new int[]{3,7,8};advance(2300);
  check(message.contains("已添加到桌面")&&!scene.guiding()&&feedback==null);
  tap();advance(2300);check(scene.guiding());
  m.ids=new int[]{3,7,8,9};new ScheduleWidget().onUpdate(host,m,new int[]{9});
  check(!scene.guiding()&&message.contains("共 4 个组件"));
  tap();host.finishing=true;advance(2300);check(!scene.guiding());
  host.finishing=false;stopWidgetPin();tap();onDetachedFromWindow();
  check(!scene.guiding()&&pending==null);
  String closed=message;ScheduleWidget.pinned(m.last);
  check(closed.equals(message)&&pending==null);

  m.ids=null;
  ScheduleWidget provider=new ScheduleWidget();
  provider.onUpdate(host,m,new int[]{7,9});
  check(Arrays.equals(ScheduleWidget.sent,new int[]{7,9}));
  provider.onAppWidgetOptionsChanged(host,m,9,null);
  check(Arrays.equals(ScheduleWidget.sent,new int[]{9}));
  check(ScheduleWidget.refresh(host,7,true,true)==1&&ScheduleWidget.sent[0]==7);
  m.ids=new int[]{3};
  check(ScheduleWidget.refresh(host,7,true,true)==2);
  m.ids=new int[]{3,7};
  check(ScheduleWidget.refresh(host,7,true,true)==2);
  m.ids=new int[0];
  check(ScheduleWidget.refresh(host)==0&&ScheduleWidget.retries==0);
  check(ScheduleWidget.refresh(host,0,true,true)==-1&&ScheduleWidget.retries==1);
  m.ids=null;
  check(ScheduleWidget.refresh(host,0,false,false)==-1&&ScheduleWidget.retries==1);
 }
 void snapshots(){
  AppWidgetManager m=AppWidgetManager.instance;
  ScheduleWidget provider=new ScheduleWidget();
  // Reading the instructions never pins, even during a queued tap.
  int prior=m.attempts;
  manualWidgetGuide();advance(2500);
  check(scene.manual&&scene.guiding()&&m.attempts==prior&&pending==null);
  dismissWidgetGuide();pinWidget();manualWidgetGuide();advance(2500);
  check(scene.manual&&scene.guiding()&&m.attempts==prior&&pending==null);
  dismissWidgetGuide();knownWidgets=null;
  // No reliable baseline. Recover the count without claiming old copies as new.
  m.ids=null;tap();advance(2300);check(scene.guiding());
  m.ids=new int[]{7};provider.onUpdate(host,m,m.ids);
  check(!scene.guiding()&&message.contains("检测到 1")&&message.contains("尚未确认")&&host.published==0);
  pauseWidget();m.ids=new int[0];resumeWidget();
  check(!message.contains("1 个组件")&&pending==null);
  // The same ID reappearing after an empty read must not qualify as an addition.
  tap();m.ids=new int[]{7};advance(2300);
  check(scene.guiding()&&message.contains("桌面已有 1")&&host.published==0);
  dismissWidgetGuide();m.ids=null;tap();m.ids=new int[]{7,9};advance(1100);
  check(message.contains("共 2 个组件")&&host.published==1&&pending==null);
  // A partial snapshot may omit one old ID and include a different old copy.
  m.ids=new int[]{7,11};tap();m.ids=new int[]{9,7,11};advance(2300);
  check(scene.guiding()&&message.contains("桌面已有 3")&&host.published==1);
  dismissWidgetGuide();tap();m.ids=new int[]{7,9,11,14};provider.onUpdate(host,m,new int[]{14});
  check(message.contains("共 4 个组件")&&host.published==2&&pending==null);
  // Normal first pin, delayed ID publication and an entirely unreadable baseline.
  stopWidgetPin();knownWidgets=null;m.ids=new int[0];tap();
  ScheduleWidget.pinned(m.last);m.ids=new int[]{19};advance(700);
  check(message.contains("共 1 个组件")&&host.published==3&&pending==null);
  stopWidgetPin();knownWidgets=null;m.ids=null;tap();
  ScheduleWidget.pinned(m.last);m.ids=new int[]{19};advance(700);
  check(message.contains("检测到 1")&&host.published==3&&!scene.guiding()&&pending==null);
  stopWidgetPin();
 }
 void refreshRace(){
  AppWidgetManager m=AppWidgetManager.instance;
  ScheduleWidget provider=new ScheduleWidget();
  int prior=ScheduleWidget.retries;
  provider.onUpdate(host,m,new int[]{21});
  long at=ScheduleWidget.boundary;
  m.ids=new int[0];
  check(ScheduleWidget.refresh(host)==-1&&ScheduleWidget.retries==prior+1);
  check(ScheduleWidget.refresh(host,0,false,false)==0&&ScheduleWidget.boundary==at);
  check(ScheduleWidget.refresh(host)==0&&ScheduleWidget.retries==prior+1);
  m.ids=new int[]{21};
  tap();int requests=m.attempts;
  provider.onUpdate(host,m,new int[]{22});
  provider.onAppWidgetOptionsChanged(host,m,22,null);
  check(ScheduleWidget.refresh(host)==1&&ScheduleWidget.retries==prior+2);
  advance(2300);check(scene.guiding()&&host.published==0);
  m.ids=new int[]{21,22};
  ScheduleWidget.retryRefresh(host);
  check(Arrays.equals(ScheduleWidget.sent,m.ids)&&!scene.guiding()&&message.contains("共 2 个组件"));
  check(host.published==1&&m.attempts==requests&&ScheduleWidget.retries==prior+2&&pending==null);
  provider.onUpdate(host,m,m.ids);provider.onDisabled(host);
  m.ids=new int[0];
  check(ScheduleWidget.boundary==0&&ScheduleWidget.cancelled==1);
  check(ScheduleWidget.refresh(host)==0&&ScheduleWidget.retries==prior+2);
 }
 public static void main(String[] args){
  new WidgetLauncherTest().scenarios();
  new WidgetLauncherTest().snapshots();
  new WidgetLauncherTest().refreshRace();
 }
}`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'widget-launcher-'))
 try{
  const file=path.join(dir,'WidgetLauncherTest.java')
  fs.writeFileSync(file,program)
  for(const [exe,args] of [['javac',['--release','8','-encoding','UTF-8','-d',dir,file]],['java',['-cp',dir,'WidgetLauncherTest']]]){
   const result=spawnSync(tool(exe),args,{encoding:'utf8',timeout:30000})
   assert.equal(result.status,0,result.error?.message||result.stderr)
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
