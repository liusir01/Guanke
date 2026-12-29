'use strict'
// Exercise production pin, polling and refresh methods with an unreliable
// launcher. No device, installation, school data or special access required.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')

test('安卓桌面 · 精简重试保留公开的确认回调，不自动重复请求或打开厂商私有页面',()=>{
 const src=name=>fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/'+name+'.java'),'utf8')
 const provider=src('ScheduleWidget'),ui=src('NativeUI'),guide=src('XiaomiWidgetGuide')
 assert.match(guide,/精简重试[\s\S]*?retry\.run\(\);dialog\.dismiss\(\)/)
 assert.match(provider,/Bundle extras=null;\s*if\(!minimal\)[\s\S]*?EXTRA_APPWIDGET_PREVIEW/)
 assert.match(provider,/FLAG_IMMUTABLE/)
 assert.match(provider,/if\(PINNED\.equals\(action\)\)pinned\(intent\)/)
 assert.equal((provider.match(/manager\.requestPinAppWidget\(/g)||[]).length,1)
 assert.equal((ui.match(/queuePin\(true\)/g)||[]).length,1)
 assert.match(ui,/XiaomiWidgetGuide\.create\(this,\(\)->queuePin\(true\)/)
 assert.match(ui,/widgetFeedback\(minimal\?[^\n]+[\s\S]*?postDelayed\(retryPin,32\)/)
 assert.doesNotMatch(provider+guide+ui,/appWidgetDetail|ACTION_APPWIDGET_PICK|com\.miui\.personalassistant|K70/)
})

test('安卓桌面 · 指引弹窗使用独立窗口材质，两个操作保持并排且各执行一次',()=>{
 const guide=fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/XiaomiWidgetGuide.java'),'utf8')
 assert.match(guide,/new WindowActionGlass\(row,ui\.night\(\),primary,ui\.motion\(\)\)/)
 assert.match(guide,/new WindowGlass\(scroll,ui\.night\(\),26\)/)
 assert.match(guide,/WindowGlass\.enter\(scroll,ui\.motion\(\)\)/)
 assert.doesNotMatch(guide,/GlassMaterial\.|buttonImage|sheetImage|setOnDismissListener/)
 assert.match(guide,/setMinimumHeight\(ui\.dp\(48\)\)/)
 assert.match(guide,/setContentDescription\(label\)/)
 assert.match(guide,/actions\.addView\(again,ui\.flex\(-1\)\)[\s\S]*?actions\.addView\(desktop,p\)/)
 assert.match(guide,/desktop\.setOnClickListener\(v->\{dialog\.dismiss\(\);home\.run\(\);\}\)/)
 for(const action of ['retry.run()','home.run()'])assert.equal(guide.split(action).length,2)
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
 static class Dialog {
  Runnable again,home;
  java.util.function.Consumer<Dialog> dismissed;
  boolean shown;
  void setOnDismissListener(java.util.function.Consumer<Dialog> listener){dismissed=listener;}
  boolean isShowing(){return shown;}
  void show(){shown=true;}
  void dismiss(){shown=false;dismissed.accept(this);}
 }
 static class XiaomiWidgetGuide {
  static int created;
  static Dialog create(WidgetLauncherTest owner,Runnable retry,Runnable goHome){
   created++;Dialog d=new Dialog();d.again=retry;d.home=goHome;return d;
  }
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
  static int retries;
  static int[] sent;
  static void clock(Context c,long at){}
  static void retry(Context c,boolean schedule){if(schedule)retries++;}
  static String snapshot(Context c){return "[]";}
  static int draw(Context c,AppWidgetManager m,int[] ids){sent=ids;return ids.length;}
  ${widget('static int[] installed(', 'private static String snapshot(')}
  ${widget('static int refresh(', 'static String refreshMessage(')}
  ${widget('@Override public void onUpdate(', 'private static String date(').replaceAll('@Override','')}
 }
 final Context host=new Context();
 final WidgetLauncherTest body=this;
 Object findViewWithTag(String key){return this;}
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
 void widgetMessage(String s){message=s;}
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
 ${ui('private static final String WIDGET_STATUS=', 'void widgetMessage(')}
 ${ui('private void pinWidget(', 'else if(body!=null&&body.findViewWithTag(WIDGET_STATUS)')}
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
  check(XiaomiWidgetGuide.created==0);

  Build.BRAND="ReDmI";m.accepted=false;
  before=m.attempts;pinWidget();pinWidget();
  check(feedback.contains("正在请求")&&m.attempts==before);
  advance(40);check(message.contains("未提供直接添加")&&m.attempts==before+1&&!m.minimal);
  check(widgetDialog!=null&&widgetDialog.isShowing()&&XiaomiWidgetGuide.created==1);
  // An explicit retry waits for the app window to be focused again. No
  // preview bundle on the second request, and no auto-retry after silence.
  focus(false);widgetDialog.again.run();widgetDialog.dismiss();
  m.accepted=true;before=m.attempts;
  advance(110);check(m.attempts==before);
  focus(true);advance(40);check(m.attempts==before+1&&m.minimal);
  advance(2300);check(widgetDialog==null&&message.contains("桌面已有 2"));
  advance(6000);check(m.attempts==before+1);
  // The primary tap can arrive during a transient focus loss.
  focus(false);before=m.attempts;pinWidget();advance(200);
  check(m.attempts==before&&feedback.contains("等待窗口"));
  focus(true);advance(40);check(m.attempts==before+1&&!m.minimal);
  advance(2300);check(widgetDialog!=null&&XiaomiWidgetGuide.created==2);
  widgetDialog.dismiss();focus(false);before=m.attempts;pinWidget();advance(1600);
  check(m.attempts==before&&message.contains("尚未发出"));
  focus(true);advance(2000);check(m.attempts==before);
  // The launcher can briefly take focus without showing confirmation.
  tap();focus(false);advance(180);focus(true);advance(1600);
  check(widgetDialog!=null&&XiaomiWidgetGuide.created==3);
  widgetDialog.dismiss();focus(true);advance(6000);check(widgetDialog==null);
  tap();focus(false);pauseWidget();advance(180);resumeWidget();
  advance(400);check(widgetDialog==null);
  focus(true);advance(1700);check(widgetDialog!=null&&XiaomiWidgetGuide.created==4);
  widgetDialog.dismiss();
  // An OEM overlay goes away but the view never receives focus(true).
  tap();before=m.attempts;focus(false);advance(350);
  check(widgetDialog==null&&pending!=null);
  host.focused=true;advance(350);advance(1600);
  check(m.attempts==before&&widgetDialog!=null);
  widgetDialog.dismiss();
  tap();focus(false);pauseWidget();advance(5500);resumeWidget();focus(true);advance(1600);
  check(widgetDialog==null&&message.contains("尚未确认"));
  tap();panelKey="other";advance(2300);check(widgetDialog==null);stopWidgetPin();
  panelKey="widgetHelp|fixture";pinWidget();stopWidgetPin();check(pending==null);
  // Reject a stale callback from attempt A while B is still pending.
  tap();Intent stale=m.last;advance(2300);check(widgetDialog!=null);
  widgetDialog.dismiss();tap();check(!m.last.data.equals(stale.data));
  ScheduleWidget.pinned(stale);advance(2300);check(widgetDialog!=null);
  // A late current callback closes the guide and beats a queued retry.
  before=m.attempts;widgetDialog.again.run();ScheduleWidget.pinned(m.last);
  check(message.contains("桌面已响应")&&widgetDialog==null);
  advance(800);check(m.attempts==before);
  tap();m.ids=new int[]{3,7,8};advance(2300);
  check(message.contains("已添加到桌面")&&widgetDialog==null);
  tap();advance(2300);check(widgetDialog!=null);
  m.ids=new int[]{3,7,8,9};new ScheduleWidget().onUpdate(host,m,new int[]{9});
  check(widgetDialog==null&&message.contains("共 4 个组件"));
  tap();host.finishing=true;advance(2300);check(widgetDialog==null);
  host.finishing=false;stopWidgetPin();tap();onDetachedFromWindow();
  check(widgetDialog==null&&pending==null);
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
 public static void main(String[] args){new WidgetLauncherTest().scenarios();}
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
