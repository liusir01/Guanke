'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.resolve(__dirname,'..')
const read=name=>fs.readFileSync(path.join(root,name),'utf8')
const app=name=>read('android/app/src/main/'+name)
const java=name=>app('java/app/guanke/campus/'+name+'.java')
const source=java('NativeUI')

test('安卓小组件使用系统固定请求，保留不受支持时的手动入口和顶端标题',()=>{
 const widget=java('ScheduleWidget'),layout=app('res/layout/schedule_widget.xml')
 assert.match(widget,/isRequestPinAppWidgetSupported\(\)[\s\S]*?requestPinAppWidget\(new ComponentName\(c,ScheduleWidget\.class\)/)
 assert.match(source,/ScheduleWidget\.requestPin\(host\)[\s\S]*?host\.event\("do",action/)
 assert.match(read('web/app.js'),/case 'widget':[\s\S]*?pinWidget/)
 assert.match(layout,/<LinearLayout[^>]+android:gravity="top"/)
 for(const file of ['values','values-night']){
  const palette=app('res/'+file+'/widget_colors.xml')
  for(const [,color] of layout.matchAll(/@color\/(widget_\w+)/g))assert.ok(palette.includes('name="'+color+'"'))
 }
})

test('安卓课表分享与保存分离，分享授权只覆盖单张限时、只读的 PNG',()=>{
 const host=java('MainActivity'),tools=java('WeekTools'),file=java('WeekImageFile')
 assert.match(host,/void shareWeek\(String text\)[\s\S]*?trusted\(\)[\s\S]*?WeekTools\.share/)
 assert.match(host,/Intent\.ACTION_CREATE_DOCUMENT/)
 assert.match(tools,/Intent\.ACTION_SEND/)
 assert.match(tools,/Intent\.EXTRA_STREAM,uri/)
 assert.match(tools,/Intent\.FLAG_GRANT_READ_URI_PERMISSION/)
 assert.doesNotMatch(tools,/FLAG_GRANT_(?:WRITE|PERSISTABLE|PREFIX)_URI_PERMISSION/)
 assert.match(tools,/Intent\.createChooser/)
 assert.match(file,/MODE_READ_ONLY/)
 assert.match(file,/!name\.matches\(FILE\)/)
 assert.match(file,/age<LIFETIME/)
 assert.match(file,/!"image\/png"\.equals\(info\.outMimeType\)/)
 const provider=app('AndroidManifest.xml').match(/<provider[^>]*\.WeekImageFile[^>]*>/)[0]
 assert.match(provider,/android:exported="false"/)
 assert.match(provider,/android:grantUriPermissions="true"/)
 assert.ok(file.includes(provider.match(/android:authorities="([^"]+)"/)[1]))
})

test('日程分类、确认与删除、保存与分享使用可区分的安卓图标',()=>{
 const context=vm.createContext({})
 context.window=context
 for(const name of ['icons','symbols'])vm.runInContext(read('web/'+name+'.js'),context)
 const verify=keys=>{
  const choices=keys.map(action=>({action}))
  context.GKSymbols.screen({rows:[{type:'actions',choices}]})
  const icons=choices.map(x=>x.glyph)
  assert.equal(new Set(icons).size,keys.length)
  for(const icon of icons){assert.ok(context.GKIcons[icon]);assert.notEqual(icon,'grid-2x2')}
 }
 verify(['filter:courses','filter:exams','filter:tasks','filter:plans'])
 verify(['cancelDelete','remove:delCourse:id'])
 verify(['nativeSubmit','delCourse:id'])
 verify(['nativeSubmit','delEvent:id'])
 verify(['saveImage','shareImage'])
 assert.match(source,/case "actions":return components\.actions/)
 assert.match(java('AgendaPane'),/editAction/)
 assert.match(java('Panels'),/creditPoint/)
 assert.match(java('StudyRows'),/analysis-summary/)
})

test('安卓 PDF 手势区分单指翻页和多指缩放，可通过辅助功能翻页',()=>{
 const pdf=java('OutlinePdf')
 assert.doesNotMatch(pdf,/action\(footer,"chevron-(left|right)"/)
 assert.match(pdf,/getPointerCount\(\)>1/)
 assert.match(pdf,/pinch\.isInProgress\(\)\|\|factor>1f/)
 assert.match(pdf,/index\+step>=pageCount/)
 assert.match(pdf,/ACTION_SCROLL_FORWARD/)
 assert.match(pdf,/ACTION_SCROLL_BACKWARD/)
})

// Compile the real date, selection, binding and size decisions in a plain JVM.
// The doubles only supply synthetic rows and capture RemoteViews operations.
test('安卓小组件 JVM · 上海跨年七日、日期标记、空课表、过期、单项与后续安排',t=>{
 const {spawnSync}=require('node:child_process'),os=require('node:os')
 const jdk=process.env.JAVA_HOME
 const executable=jdk?path.join(jdk,'bin',process.platform==='win32'?'javac.exe':'javac'):'javac'
 const run=jdk?path.join(jdk,'bin',process.platform==='win32'?'java.exe':'java'):'java'
 const probe=spawnSync(executable,['-version'],{encoding:'utf8'})
 if(probe.error?.code==='ENOENT'){t.skip('需要安装 JDK 或设置 JAVA_HOME');return}
 assert.equal(probe.status,0,probe.stderr)
 const code=java('ScheduleWidget')
 function extract(start,end){
  const a=code.indexOf(start),b=code.indexOf(end,a+1)
  assert.ok(a>=0&&b>a,'请核对小组件生产方法的边界 '+start)
  return code.slice(a,b)
 }
 const ids=['schedule_widget','widget_day'].flatMap(layout=>
  Array.from(app('res/layout/'+layout+'.xml').matchAll(/@\+id\/(\w+)/g),m=>m[1]))
 const declarations=ids.map((name,i)=>name+'='+(i+1)).join(',')
 const program=String.raw`import java.util.*;
import java.text.SimpleDateFormat;
public class WidgetFixture {
    static class R {
        static class id { static final int ${declarations}; }
        static class layout { static final int widget_day=1,schedule_widget=2; }
        static class drawable { static final int widget_day_mark=1; }
        static class color { static final int widget_start=1; }
    }
    static class android {
        static class view { static class View { static final int VISIBLE=0,INVISIBLE=4,GONE=8; } }
        static class util { static class TypedValue { static final int COMPLEX_UNIT_DIP=1; } }
        static class content { static class res { static class Configuration { static final int ORIENTATION_LANDSCAPE=2; } } }
        static class os {
            static class Bundle {
                int width,height;
                int getInt(int key){return key==1||key==2?width:height;}
            }
        }
    }
    static class AppWidgetManager {
        static final int OPTION_APPWIDGET_MIN_WIDTH=1,OPTION_APPWIDGET_MAX_WIDTH=2,
            OPTION_APPWIDGET_MIN_HEIGHT=3,OPTION_APPWIDGET_MAX_HEIGHT=4;
        android.os.Bundle options=new android.os.Bundle();
        android.os.Bundle getAppWidgetOptions(int id){return options;}
    }
    static class Context {
        int orientation=1;float fontScale=1;
        Context getResources(){return this;}
        Context getConfiguration(){return this;}
        String getPackageName(){return "fixture";}
        int getColor(int id){return id;}
    }
    static class RemoteViews {
        Map<Integer,String> text=new HashMap<>();
        Map<Integer,Integer> visibility=new HashMap<>();
        List<RemoteViews> cells=new ArrayList<>();
        int highlight;
        RemoteViews(String pkg,int layout){}
        void removeAllViews(int id){eq(id,R.id.date_strip);cells.clear();}
        void addView(int id,RemoteViews child){eq(id,R.id.date_strip);cells.add(child);}
        void setTextViewText(int id,String value){text.put(id,value);}
        void setContentDescription(int id,String value){text.put(id,value);}
        void setViewVisibility(int id,int value){visibility.put(id,value);}
        void setTextViewTextSize(int id,int unit,float value){}
        void setTextColor(int id,int value){}
        void setInt(int id,String method,int value){
            eq(id,R.id.day_num);eq(method,"setBackgroundResource");highlight=value;
        }
    }
    static class JSONArray {
        static String[][] fixture;
        String[] record;
        JSONArray(String source){eq(source,"fixture");}
        JSONArray(String[] record){this.record=record;}
        int length(){return fixture.length;}
        JSONArray getJSONArray(int i){return new JSONArray(fixture[i]);}
        String getString(int i){return record[i];}
    }
    ${extract('private static String date(', 'private static void draw(')}
    // 2026-12-31 00:30 in Shanghai, still Wednesday in UTC.
    static final long NOW=java.time.Instant.parse("2026-12-30T16:30:00Z").toEpochMilli();
    static RemoteViews render(int width,int height,String[]... rows){
        JSONArray.fixture=rows;
        Week week=new Week(NOW);
        String[] text=upcoming("fixture",NOW,week);
        Context c=new Context();
        AppWidgetManager m=new AppWidgetManager();
        m.options.width=width;m.options.height=height;
        int id=1;
        ${extract('RemoteViews v=new RemoteViews(', 'v.setOnClickPendingIntent(')}
        return v;
    }
    static void eq(Object actual,Object expected){
        if(!Objects.equals(actual,expected))throw new AssertionError("expected "+expected+", got "+actual);
    }
    static void strip(RemoteViews board,int... counts){
        eq(board.visibility.get(R.id.date_group),0);
        eq(board.cells.size(),7);eq(counts.length,7);
        for(int i=0;i<7;i++){
            RemoteViews cell=board.cells.get(i);
            String day=i==0?"31":String.valueOf(i),label="四五六日一二三".substring(i,i+1);
            eq(cell.text.get(R.id.day_label),label);
            eq(cell.text.get(R.id.day_num),day);
            eq(cell.highlight,i==0?R.drawable.widget_day_mark:0);
            eq(cell.visibility.get(R.id.day_mark),counts[i]>0?0:4);
            eq(cell.text.get(R.id.day_cell),(i==0?"今天，12月":"1月")+day+"日，周"+label+
                (counts[i]>0?"，"+counts[i]+" 项安排":""));
        }
    }
    public static void main(String[] args){
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        Week week=new Week(NOW);
        eq(Arrays.toString(week.dates),"[2026-12-31, 2027-01-01, 2027-01-02, 2027-01-03, 2027-01-04, 2027-01-05, 2027-01-06]");
        eq(upcoming("",NOW)[1],"同步你的课表");
        RemoteViews empty=render(340,300);
        eq(empty.text.get(R.id.course_title),"还没有安排");
        eq(empty.text.get(R.id.after_title),"常规作息");
        strip(empty,0,0,0,0,0,0,0);

        String[] yesterday={"2026-12-30","18:00","19:00","已过期","甲","三"};
        String[] ended={"2026-12-31","00:01","00:30","刚结束","乙","四"};
        RemoteViews past=render(340,300,yesterday,ended);
        eq(past.text.get(R.id.course_title),"暂无后续安排");
        strip(past,0,0,0,0,0,0,0);

        String[] live={"2026-12-31","00:30","01:15","活动一","  教室甲  ","四"};
        String[] next={"2027-01-01","09:00","10:00","课程二","教室乙","五"};
        String[] extra={"2027-01-01","14:00","15:00","课程三","教室丙","五"};
        String[] last={"2027-01-06","08:30","10:00","第七天","","三"};
        String[] later={"2027-01-07","10:00","11:00","第八天","","四"};
        RemoteViews single=render(340,300,ended,live);
        eq(single.text.get(R.id.course_title),"活动一");
        eq(single.text.get(R.id.tag),"莞课 · 正在进行  周四");
        eq(single.visibility.get(R.id.after_group),8);
        eq(single.visibility.get(R.id.featured_info),0);
        eq(single.visibility.get(R.id.lesson_time),8);
        eq(single.text.get(R.id.detail_time),"00:30–01:15");
        eq(single.text.get(R.id.detail_place),"教室甲");
        strip(single,1,0,0,0,0,0,0);
        eq(render(340,300,last).text.get(R.id.detail_place),"地点待定");
        RemoteViews several=render(340,300,yesterday,ended,live,next,extra,last,later);
        eq(several.text.get(R.id.course_title),"活动一");
        eq(several.visibility.get(R.id.after_group),0);
        eq(several.text.get(R.id.after_title),"接着 · 课程二");
        eq(several.text.get(R.id.after_time),"明天  09:00–10:00   教室乙");
        strip(several,1,2,0,0,0,0,1);
        RemoteViews beyond=render(340,300,later);
        eq(beyond.text.get(R.id.course_title),"第八天");
        strip(beyond,0,0,0,0,0,0,0);
        RemoteViews small=render(190,105,live,next);
        eq(small.visibility.get(R.id.date_group),8);eq(small.cells.size(),0);
        eq(small.visibility.get(R.id.lesson_time),0);
        eq(small.visibility.get(R.id.after_group),8);
    }
}`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-widget-'))
 try{
  const name=path.join(dir,'WidgetFixture.java')
  fs.writeFileSync(name,program)
  const compile=spawnSync(executable,['--release','8','-encoding','UTF-8','-d',dir,name],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.error?.message||compile.stderr)
  const result=spawnSync(run,['-Dfile.encoding=UTF-8','-cp',dir,'WidgetFixture'],{encoding:'utf8',timeout:15000})
  assert.equal(result.status,0,result.error?.message||result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
