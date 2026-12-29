'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const dir=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const code=fs.readFileSync(path.join(dir,'GlassSegments.java'),'utf8')
const kotlin=name=>fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/kotlin/app/guanke/campus',name+'.kt'),'utf8')
const campus=kotlin('CampusSegments')

test('二级选项 · 单行使用 Mochi，带图标与状态色的前景不抢点击和无障碍焦点',()=>{
 assert.match(code,/isAttachedToWindow\(\)&&singleRow\([\s\S]*?mochi=CampusSegments\.create\(/)
 assert.match(code,/if\(mochi!=null&&!cancelled&&isAttachedToWindow\(\).*\s*commit\(index,items\.optJSONObject\(index\)\.optString\("action"\)\)/)
 assert.match(code,/addViewInLayout\(mochi,[\s\S]*removeViewInLayout\(mochi\)[\s\S]*setVisibility\(VISIBLE\)/)
 assert.match(code,/if\(mode<0\|\|x<0\|\|x>=getWidth\(\)\)\{cancelled=true;return true;/)
 assert.match(code,/if\(mochi==null\|\|!disallow\)super\.requestDisallowInterceptTouchEvent/)
 assert.match(campus,/import ui\.feice\.mochi\.basic\.MochiSegmentedControl/)
 assert.match(campus,/MochiSegmentedControl\(\s*selectedIndex = current,[\s\S]*?items = titles/)
 assert.match(campus,/Glyph\.id\(ui\.host, glyph\)/)
 assert.match(campus,/Image\(painterResource\(item\.icon\), null/)
 assert.match(campus,/ui\.statusInk\(item, selectedInk\)/)
 assert.match(campus,/\.clearAndSetSemantics \{\}/)
 assert.match(campus,/LocalMochiReduceMotion provides !animate/)
 assert.match(campus,/delay\(650\)\s*current = checked/)
 assert.equal(campus.match(/select\.accept\(/g).length,1)
 assert.doesNotMatch(campus,/\.clickable\(|\.pointerInput\(|setMaxLines|Ellipsis|\.send\(/)
})

test('二级选项 · 原生语义、单次派发、切换续接和玻璃降级路径',()=>{
 assert.match(code,/if\(!"strip"\.equals\(data\.optString\("type"\)\)\)return null/)
 assert.match(code,/!group\.equals\(family\(action\)\)/)
 assert.match(code,/setCheckable\(true\);info\.setChecked\(v\.isSelected\(\)\)/)
 assert.match(code,/getChildAt\(hover\)\.performClick\(\)/)
 assert.equal(code.match(/ui\.send\(/g).length,1)
 assert.match(code,/state\.take\(key,checked\)/)
 assert.match(code,/target==index&&SystemClock\.uptimeMillis\(\)<=deadline/)
 assert.match(code,/if\(!ui\.motion\(\)\)\{snap\(index\);return;/)
 assert.match(code,/GlassBar\.gesture\(/)
 assert.match(code,/hit<0\|\|hit\/cols!=downIndex\/cols/)
 assert.match(code,/hover!=checked&&hit==hover/)
 assert.match(code,/x<0\|\|y<0\|\|x>=getWidth\(\)\|\|y>=getHeight\(\)/)
 assert.match(code,/getParent\(\)\.requestDisallowInterceptTouchEvent\(true\)/)
 assert.match(code,/GlassMaterial\.scene\(ui,this\)/)
 assert.match(code,/lens\.refract\(/)
 assert.match(code,/GlassField\.warp\(/)
 assert.match(code,/drawBitmapMesh\(/)
 assert.match(code,/onDetachedFromWindow\(\)\{\s*stop\(\);removeCallbacks\(confirm\)/)
 assert.doesNotMatch(code,/setMaxLines|setEllipsize|GlassMaterial\.capture|BitmapFactory|setLayerType/)
 const draw=code.slice(code.indexOf('void onDraw(Canvas'),code.indexOf('void dispatchDraw('))
 assert.doesNotMatch(draw,/new |\.measure\(|requestLayout\(/)
})

test('二级页面 · 方向仅在换页时使用，关闭后的页面不能再次提交',()=>{
 const get=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
 const shell=get('GlassMaterial'),ui=get('NativeUI'),route=get('GlassRoute')
 assert.match(ui,/GlassSegments\.create\(this,data,segments\)/)
 assert.match(ui,/child instanceof GlassSegments\|\|!child\.getLocalVisibleRect/)
 assert.match(ui,/else if\(replace\)\{\s*if\(motion\(\)\)GlassRoute\.move\(sheet,direction\)/)
 assert.match(ui,/panel\.optInt\("direction",1\)<0\?-1:1/)
 assert.match(ui,/if\(this!=sheet&&e.getActionMasked\(\)!=MotionEvent.ACTION_CANCEL\)return true/)
 assert.match(ui,/if\(old\.getParent\(\)==this&&sheet!=old\)removeView\(old\)/)
 assert.match(ui,/if\(fresh\|\|theme\)panelBox.setBackground\(new GlassMaterial.Shell/)
 assert.match(shell,/if\(phase!=null\)phase\.cancel\(\)/)
 assert.match(shell,/glass = compact \? lens\.refract[\s\S]*dense \? 18\+9\*depth[\s\S]*dense \? 21\+11\*depth/)
 assert.match(ui,/replace&&sheetImage==null&&content!=null&&content\.isLaidOut\(\)[\s\S]*pageHost\.getChildCount\(\)==1[\s\S]*sheetImage=GlassMaterial\.capture/)
 assert.doesNotMatch(route,/Bitmap|\.capture\(|WebView|PixelCopy/)
 assert.match(get('GridEditor'),/GlassRoute\.present\(ui,sheet\)/)
})
test('Compose 选项面板 · 避开键盘和系统栏，搜索保留原记录，取消或离开后不提交',()=>{
 const get=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
 const root=kotlin('CampusRoot'),picker=kotlin('CampusPicker'),panels=get('Panels')
 assert.match(panels,/ui\.scene\.choose\(trigger,f\)/)
 assert.match(get('NativeUI'),/int pickerBottom\(\)\{return Math\.max\(keyboard,bottomSafe\)/)
 assert.match(root,/ui\.paddingLeft, ui\.paddingRight,[^\n]*ui\.paddingTop, ui\.pickerBottom\(\)/)
 assert.match(root,/PaddingValues\(spot\.left\.toDp\(\), spot\.top\.toDp\(\), spot\.right\.toDp\(\), spot\.bottom\.toDp\(\)\)/)
 assert.match(root,/CampusPicker\(ui, request, insets/)
 assert.match(picker,/BoxWithConstraints\(Modifier\.fillMaxSize\(\)\.padding\(insets\)\)/)
 assert.match(picker,/MochiGlassSurface\([\s\S]*?\.heightIn\(max = limit\)/)
 assert.match(picker,/MochiTextField\(value = query, onValueChange = \{ query = it \}/)
 assert.match(picker,/source\.filter \{ key in it\.key \}/)
 assert.match(picker,/state\.scrollToItem\(if \(query\.isBlank\(\)\) \(request\.selected - 2\)\.coerceAtLeast\(0\) else 0\)/)
 assert.match(picker,/items\(results, key = \{ it\.index \}\)[\s\S]*?Role\.RadioButton[\s\S]*?choose\(option\.json\)/)
 assert.match(root,/if \(request === picker && request\.anchor\.isAttachedToWindow\) \{\s*picker = null\s*ui\.components\.choose\(request\.field, item\)/)
 assert.match(panels,/item\.optBoolean\("on"\)\)return;[\s\S]*?ui\.send\(item\.optString\("action"\)\)[\s\S]*?ui\.field\(field\.optInt\("id"\),item\.optString\("value"\)\)/)
 assert.match(picker,/onViewDetachedFromWindow\(v: View\) = dismiss\(\)/)
 assert.match(picker,/onDispose \{\s*anchor\.removeOnAttachStateChangeListener\(observer\)\s*ui\.importantForAccessibility = previous/)
 assert.match(get('MainActivity'),/if\(ui!=null&&ui\.scene\.dismiss\(\)\)return;/)
 assert.match(root,/fun dismiss\(\): Boolean \{\s*if \(picker == null\) return false\s*picker = null\s*return true/)
})
test('底栏沉浸 · 开启后覆盖四个原生页，保留原设置，进入学校认证自动恢复',()=>{
 const get=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
 const display=get('TimetableDisplay')
 assert.match(display,/getBoolean\("immersive",false\)/)
 assert.match(display,/boolean hide=requested&&!covered;/)
 assert.match(display,/preferences\.edit\(\)\.putBoolean\("immersive",requested\)\.apply\(\)/)
 assert.match(get('SettingsPanel'),/add\(appearance,ui\.displayMode\.setting\(\)\)/)
 assert.doesNotMatch(get('GridEditor'),/displayMode\.setting\(/)
 assert.doesNotMatch(display,/\.paper!=null|FLAG_FULLSCREEN/)
 assert.match(display,/BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/)
 assert.match(display,/bars\.hide\(WindowInsets.Type.navigationBars\(\)\)/)
 assert.match(display,/bars\.show\(WindowInsets.Type.navigationBars\(\)\)[\s\S]*setSystemBarsBehavior\(originalBehavior\)/)
 assert.match(get('MainActivity'),/ui\.displayMode\.covered\(shown\)/)
 assert.match(get('NativeUI'),/pageBackground\(.*\);\s*displayMode.changed\(\)/)
 assert.doesNotMatch(display,/\.systemBars\(|\.statusBars\(|Settings\.(Global|Secure)|WRITE_SETTINGS|OVERLAY|WebView/)
})

test('二级选项 JVM · 排除命令与无效拖动，逐像素检查正向、镜像和多行分段',t=>{
 const home=process.env.JAVA_HOME
 const exe=n=>home?path.join(home,'bin',n+(process.platform==='win32'?'.exe':'')):n
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gk-segments-'))
 try{
  const java=path.join(tmp,'SegmentCheck.java')
  const bar=fs.readFileSync(path.join(dir,'GlassBar.java'),'utf8')
  const gesture=bar.match(/static int gesture\([\s\S]*?\n    \}/)[0]
  const intercept=code.slice(code.indexOf('@Override public boolean dispatchTouchEvent('),code.indexOf('@Override public boolean onTouchEvent('))
  fs.writeFileSync(java,`public class SegmentCheck {
   ${code.slice(code.indexOf('static String family('),code.indexOf('static View create('))}
   static class GlassBar { ${gesture} }
   static class MotionEvent {
    static final int ACTION_DOWN=0,ACTION_CANCEL=3;
    int action,x,y;
    MotionEvent(int action,int x,int y){this.action=action;this.x=x;this.y=y;}
    int getActionMasked(){return action;}
    int getX(){return x;} int getY(){return y;}
    int getPointerCount(){return action==5?2:1;}
   }
   // Exercise the real ViewGroup dispatch guards. The child stands in for
   // a pointer handler that might emit a final selection while cancelled.
   static class Parent {
    boolean blocked,cancelled;
    public boolean dispatchTouchEvent(MotionEvent e){onInterceptTouchEvent(e);return !cancelled;}
    public boolean onInterceptTouchEvent(MotionEvent e){return false;}
    public void requestDisallowInterceptTouchEvent(boolean value){blocked=value;}
   }
   static class Row extends Parent {
    Parent parent=new Parent();
    Parent getParent(){return parent;}
    Object mochi=new Object();
    boolean drag;
    int slop=8;
    float downX,downY;
    int getHeight(){return 58;} int getWidth(){return 280;}
    ${intercept}
    boolean event(int action,int x,int y){return dispatchTouchEvent(new MotionEvent(action,x,y));}
   }
   static void ok(boolean v){if(!v)throw new AssertionError();}
   public static void main(String[] args){
    Row row=new Row();
    ok(row.event(0,35,24));
    row.requestDisallowInterceptTouchEvent(true);
    ok(!row.blocked&&!row.parent.blocked);
    ok(row.event(2,40,26)&&!row.drag);
    ok(row.event(2,150,29)&&row.drag&&row.parent.blocked);
    ok(row.event(1,200,31));
    for(int[] bad:new int[][]{{2,35,40},{5,40,25},{3,40,25},{1,-1,25},{1,280,25},{1,36,58}}){
     row=new Row();
     ok(row.event(0,35,24)&&!row.event(bad[0],bad[1],bad[2]));
     ok(!row.cancelled&&row.event(0,35,24)&&row.event(1,35,24));
    }
    ok(row.event(0,35,24)&&row.event(2,150,24)&&!row.event(1,150,-1));
    for(String a:new String[]{"theme:dark","startAt:agenda","noticeFilter:教务","semester:0","studyStatus:past","remind:lead:10","graduateGroup:2"})
     ok(eligible(family(a),3,1)&&!eligible(family(a),3,0)&&!eligible(family(a),3,2));
    for(String a:new String[]{"grid:wall:2","grid:section:text","grid:spacing:compact","grid:preset:solid"})
     ok(eligible(family(a),4,0)&&eligible(family(a),4,1));
    for(String a:new String[]{"close","toggleWeek:1","color:0","preset:odd","grid:","",
       "grid:paperCancel","grid:paperApply","eventPage:2","unknown:delete","unknown:apply"})
     ok(!eligible(family(a),3,1));
    for(String a:new String[]{"calendarYear:2026","remind:examLead:60","filter:todo","view:week"})
     ok(eligible(family(a),2,1));
    // Four short presets, five wallpapers, a two-way semester switch.
    ok(singleRow(4,4,2,224,56,1f)&&singleRow(5,5,4,280,56,1f));
    ok(singleRow(2,2,0,192,96,1.25f));
    // No truncation for a one-pixel shortage, an unselected custom style,
    // an explicit line break, extra-large fonts or a multi-row reminder grid.
    ok(!singleRow(4,4,2,223,56,1f)&&!singleRow(4,4,-1,360,56,1f));
    ok(!singleRow(2,2,1,380,0,1f)&&!singleRow(2,2,0,360,96,1.26f));
    ok(!singleRow(6,3,2,760,64,1f));
    ok(!family("grid:reset").equals(family("close")));
    ok(!family("remind:examLead:15").equals(family("remind:lead:15")));
    ok(columns(6,360,88)==3&&columns(6,285,100)==2&&columns(4,280,85)==2);
    for(int width:new int[]{181,233,275,309,338,365,492,521,777,1281,2049}){
     for(int count=2;count<=8;count++)for(int preferred:new int[]{56,68,88,104,145,240}){
      int n=columns(count,width,preferred);
      ok(n>=1&&n<=4&&n<=count&&(n==1||n*preferred<=width));
      ok(edge(width,n,0)==0&&edge(width,n,n)==width);
      for(int i=0;i<count;i++){
       int col=i%n,first=edge(width,n,col),next=edge(width,n,col+1);
       ok(next>first&&at((first+next)/2,width,n)==col);
       for(int x=first;x<next;x++)ok((i/n)*n+at(x,width,n)==i);
       for(int x=width-next;x<width-first;x++)ok((i/n)*n+at(width-1-x,width,n)==i);
      }
     }
    }
   }
  }`)
  const compile=spawnSync(exe('javac'),['-source','8','-target','8','-encoding','UTF-8','-d',tmp,java],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',tmp,'SegmentCheck'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
