'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const java=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const sync=java('CampusSync'),host=java('MainActivity')
test('教务原生趋势只画至少两个有效学期，紧凑宫格保留每个操作及读屏说明',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../android/app/src/main/kotlin/app/guanke/campus/DashboardCenters.kt'),'utf8')
 const trend=source.slice(source.indexOf('private fun SchoolTrend('),source.indexOf('internal fun DashboardSemester('))
 assert.match(trend,/toFloatOrNull\(\).*isFinite\(\)[\s\S]*?if \(points.size < 2\) return/)
 assert.match(trend,/\.dashTap\(ui, action,[\s\S]*?contentDescription = dashJoin\(title, spoken\)/)
 assert.match(trend,/DashboardRules.chartColumn\([\s\S]*?horizontalScroll\(scroll\)[\s\S]*?term.ds\("value"\)[\s\S]*?drawLine\([\s\S]*?drawCircle\([\s\S]*?term.ds\("sub"\).ifBlank/)
 assert.match(source,/"school-major", "school-services" -> CenterGroup\(ui, row, width, true\)/)
 assert.match(source,/DashPair\(item.ds\("title"\), hint, 17, 12,[\s\S]*?second = \{ IwText\(hint,/)
 assert.match(source,/vertical = if \(schoolTiles\) 7.dp else 10.dp/)
 assert.match(source,/DashboardRules.columns\(room.value, true\)[\s\S]*?choices.chunked\(columns\)[\s\S]*?dashTap\(ui, action, dashJoin\(label, sub, value\)\)[\s\S]*?repeat\(columns - group.size\)/)
})
function method(source,signature){
 const start=source.indexOf('    '+signature),end=source.indexOf('\n    }',start)
 assert.ok(start>=0&&end>start,signature)
 return source.slice(start,end+6)
}

test('学校登录页退出时恢复 Compose 根容器，查询继续在独立学校 WebView 中运行',()=>{
 assert.match(host,/sceneRoot=ui\.scene\.create\(\);\s*frame\.addView\(sceneRoot,/)
 assert.match(sync,/root\.addView\(layer,0,/)
 const show=method(sync,'private void show(')
 assert.match(show,/layer\.bringToFront\(\)[\s\S]*?host\.front\(\)/)
 assert.doesNotMatch(show,/\.reload\(|\.loadUrl\(|\.destroy\(|View\.GONE/)
 assert.match(sync,/setUseWideViewPort\(true\)/)
 assert.doesNotMatch(sync,/setUserAgentString|\.addJavascriptInterface\(/)
})

test('Android JVM · 登录页层级、超时后的旧回调、页面切换及超长对比结果',t=>{
 const exec=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const run=(name,args)=>spawnSync(exec(name),args,{encoding:'utf8',timeout:20000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 // Exercise the actual read callbacks using a deterministic clock. No Android
 // device, school content, real network or credentials are needed.
 const fixture=`import java.util.*;
import java.util.function.Consumer;
public class SchoolFixture {
 static class View {
    View parent; boolean focused; View front;
    View getParent(){return parent;}
    void bringToFront(){parent.front=this;}
    void requestFocus(){focused=true;}
 }
 View frame=new View(),ui=new View(),sceneRoot=new View();
 ${method(host,'void front(')}
 static class WebView {
    List<Consumer<String>> callbacks=new ArrayList<>();
    void evaluateJavascript(String js,Consumer<String> cb){callbacks.add(cb);}
 }
 static class SystemClock {static long now;static long uptimeMillis(){return now;}}
 static class Uri {String getScheme(){return "https";}}
 static class BaseScreen {static String protectedReturn(Uri u,String method){return null;}}
 static class JSONObject {
    JSONObject put(String k,Object v){return this;}
    Object opt(String k){return null;}
    boolean optBoolean(String k){return false;}
    int optInt(String k){return 0;}
    String optString(String k){return "";}
    JSONArray optJSONArray(String k){return new JSONArray();}
 }
 static class JSONArray {int length(){return 3;}Object opt(int i){return "option"+i;}}
 static class JSONException extends Exception {}
 static class Host {void runOnUiThread(Runnable r){r.run();}}
 static java.util.concurrent.Executor REPORTS=Runnable::run;
 Host host=new Host();
 WebView page=new WebView();
 boolean ready=true,clearing,leaving,recoverPending,login;
 int generation=0,reading=-1;long readStarted;
 String phase="comparison",ticket="job",javascript="reader";
 List<String> replies=new ArrayList<>();
 void emit(String s){replies.add(s);}
 interface Listener {void report(String t,String r);}
 Listener listener=(t,r)->replies.add(r);
 boolean valid(){return page!=null;}
 Uri uri(WebView p){return new Uri();}
 boolean school(Uri u){return true;}
 boolean loginRoute(Uri u){return login;}
 boolean auth(Uri u){return login;}
 String encoded(String raw,String stage){return "ok";}
 void rejected(WebView p){throw new AssertionError();}
 ${method(sync,'private int navigating(')}
 ${method(sync,'private boolean current(')}
 ${method(sync,'private void deliver(')}
 ${method(sync,'private void poll(')}
 public static void main(String[] args)throws Exception{new SchoolFixture().check();}
 void check()throws Exception{
    ui.parent=new View();ui.parent.parent=sceneRoot;sceneRoot.parent=frame;
    View schoolLayer=new View();schoolLayer.parent=frame;schoolLayer.bringToFront();
    front();assert frame.front==sceneRoot&&ui.focused;
    JSONObject request=new JSONObject();poll(request);
    SystemClock.now=4999;poll(request);assert page.callbacks.size()==1&&replies.isEmpty();
    SystemClock.now=5000;poll(request);
    assert page.callbacks.size()==1&&replies.equals(Arrays.asList("incomplete"));
    poll(request);page.callbacks.get(0).accept("{}");assert replies.size()==1;
    page.callbacks.get(1).accept("{}");assert replies.get(1).equals("ok");
    poll(request);navigating();ready=true;poll(request);
    page.callbacks.get(2).accept("{}");assert replies.equals(Arrays.asList("incomplete","ok","wait"));
    String limit="{"+new String(new char[549999]);
    page.callbacks.get(3).accept(limit);assert replies.get(3).equals("ok");
    poll(request);page.callbacks.get(4).accept(limit+"x");assert replies.get(4).equals("incomplete");
    login=true;poll(request);assert replies.get(5).equals("login")&&page.callbacks.size()==5;
    login=false;poll(request);page.callbacks.get(5).accept("null");
    assert replies.size()==7&&replies.get(6).equals("incomplete");
    phase="grade";poll(request);SystemClock.now+=6000;poll(request);
    assert replies.size()==7&&page.callbacks.size()==7;
 }
}`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'android-school-'))
 try{
  const file=path.join(dir,'SchoolFixture.java')
  fs.writeFileSync(file,fixture)
  const build=run('javac',['-encoding','UTF-8','--release','8','-d',dir,file])
  assert.equal(build.status,0,build.stderr)
  const check=run('java',['-ea','-cp',dir,'SchoolFixture'])
  assert.equal(check.status,0,check.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
