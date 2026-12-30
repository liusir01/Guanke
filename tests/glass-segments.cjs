'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const dir=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const kotlin=name=>fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/kotlin/app/guanke/campus',name+'.kt'),'utf8')
const get=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
const choices=kotlin('ServiceRowsChoices'),root=kotlin('CampusRoot'),rows=kotlin('CampusRows')
const segments=choices.slice(choices.indexOf('private fun ServiceSegments('),choices.indexOf('internal fun ServiceChoices('))

test('二级选项 · 单行使用 Mochi，图标与状态色的前景不抢点击和无障碍焦点',()=>{
 assert.match(rows,/"tiles", "tools", "commands", "picks", "strip" -> ServiceChoices\(ui, item\)/)
 assert.match(choices,/if \(type == "strip"\) segmentIndex\(entries\) else -1/)
 assert.match(choices,/if \(ServiceRowRules\.fits\(count, checked, width, longest \+ 18f, scale\)\) \{\s*ServiceSegments\(ui, entries, checked\)/)
 assert.match(choices,/\.measure\(it\.serviceText\("title"\), style, softWrap = false\)/)
 assert.match(choices,/optBoolean\("disabled"\) \|\| '\\n' in it\.serviceText\("title"\)/)
 assert.match(segments,/if \(useDock\)[\s\S]*MochiTabBar\(selectedIndex = target, items = tabs, onSelect = select,[\s\S]*gel = \.72f/)
 assert.match(segments,/MochiSegmentedControl\(\s*selectedIndex = target,[\s\S]*?items = captions/)
 assert.match(segments,/ui\.statusInk\(entry, if \(index == target\) active else ui\.muted\)/)
 assert.match(segments,/if \(decorated\) Row\([^\n]*\.clearAndSetSemantics \{\}/)
 assert.match(segments,/IwIcon\(icon, ink, 17\)/)
 assert.match(segments,/IwText\(captions\[index\], ink, 13/)
 assert.match(root,/LocalMochiReduceMotion provides !animate/)
 assert.doesNotMatch(segments,/\.clickable\(|\.pointerInput\(|setMaxLines|Ellipsis|AndroidView/)
})

test('二级选项 · 受控状态、单次派发、被拒后的恢复和大字号网格',()=>{
 assert.match(segments,/remember\(actions\) \{ mutableIntStateOf\(checked\) \}/)
 assert.match(segments,/LaunchedEffect\(actions, checked\) \{ selected = checked \}/)
 assert.match(segments,/delay\(650\)\s*selected = checked/)
 assert.match(segments,/if \(!gesture\.allowed\(\)\) reset\+\+/)
 assert.match(segments,/index in actions\.indices && selected != index/)
 assert.equal(segments.match(/ui\.send\(/g).length,1)
 const observer=choices.slice(choices.indexOf('private fun Modifier.guardSelection'),choices.indexOf('private fun ServiceSegments'))
 assert.match(observer,/awaitPointerEvent\(PointerEventPass.Initial\)/)
 assert.match(observer,/gesture\.observe\([\s\S]+?event\.changes\.size/)
 assert.match(observer,/awaitPointerEvent\(PointerEventPass.Final\)[\s\S]+?finally \{ gesture\.finish\(\) \}/)
 assert.doesNotMatch(observer,/\.consume\(|ui\.send\(/)
 assert.match(choices,/val columns = ServiceRowRules\.columns\(count, capacity, width\)/)
 assert.match(choices,/val pair = type == "strip" && entries.size == 2/)
 assert.match(choices,/pair -> if \(ServiceRowRules\.paired\(constraints.maxWidth,[\s\S]*?longestPixels\)\) 2 else 1/)
 assert.match(choices,/entries\.chunked\(columns\)[\s\S]*?Modifier\.weight\(1f\)[\s\S]*?ServiceOption\(ui, option/)
 assert.match(kotlin('ServiceRows'),/selected = isSelected[\s\S]*?MochiButtonDefaults\.behavior\(yieldToScroll = true\)/)
 assert.doesNotMatch(choices,/setMaxLines|Ellipsis|Bitmap|AndroidView|onGloballyPositioned/)
})

test('二级页面 · 方向仅在换页时使用，退出中的页面不可点击、不可提交',()=>{
 const panels=kotlin('CampusPanels')
 assert.match(panels,/updateTransition\(targetState = panel, label = "panel-host"\)[\s\S]*?host.AnimatedContent\(\s*contentKey = \{ it\?\.optString\("key"\)\?\.startsWith\("gridPaper\|"\) \}/)
 assert.match(panels,/targetState\.optInt\("direction"\) < 0\) -1 else 1/)
 const ordinary=panels.slice(panels.indexOf('fun CampusSheet('),panels.indexOf('fun CampusPrompt('))
 assert.equal(ordinary.match(/MochiGlassSurface\(/g).length,1)
 assert.match(ordinary,/MochiGlassSurface\([\s\S]*?AnimatedContent\([\s\S]*?contentKey = \{ it\.optString\("key"\) \}[\s\S]*?\.using\(SizeTransform\(clip = true\)[\s\S]*?tween\(ms, easing = settle\)[\s\S]*?CampusSheetPage\(ui, page/)
 assert.doesNotMatch(ordinary.slice(ordinary.indexOf('MochiGlassSurface(')),/slide(In|Out)Vertically|\.animateItem\(/)
 assert.match(ordinary,/if \(!motion\) \(EnterTransition.None togetherWith ExitTransition.None\).using\(null\)/)
 assert.match(panels,/visibility, host.currentState == null, host.targetState == null/)
 assert.match(ordinary,/Modifier.animateEnterExit\(\s*enter = if \(motion && entering\) slideInVertically\([\s\S]*?initialOffsetY = fromBottom[\s\S]*?if \(motion && leaving\) slideOutVertically\([\s\S]*?targetOffsetY = fromBottom/)
 assert.match(ordinary,/val surface = Modifier.align\(edge\).*then\(slide\)[\s\S]*?MochiGlassSurface\(modifier = surface/)
 assert.match(panels,/slideInHorizontally\(tween\(ms, easing = settle\)\) \{ direction \* travel/)
 assert.match(panels,/if \(animate && paper\)[^\n]*\n\s*else \(EnterTransition.None togetherWith ExitTransition.None\).using\(null\)/)
 assert.match(panels,/AnimatedVisibility\([\s\S]*?background\(shadeColor\(ui\)\)[\s\S]*?AnimatedContent\(/)
 assert.match(panels,/LocalMochiGlassShadow provides \{ \.10f \}/)
 assert.match(kotlin('CampusDesign'),/campusPress\(\) = copy\(pressScale = 1\.018f, follow = 1\.dp, maxGrow = 1\.5\.dp\)/)
 assert.match(panels,/val activeKey by rememberUpdatedState\(key\)/)
 assert.match(panels,/if \(active\) Modifier else Modifier\.clearAndSetSemantics \{\}/)
 assert.match(panels,/Column\(panelGuard\(pageKey == activeKey\)/)
 assert.match(panels,/awaitPointerEvent\(PointerEventPass\.Initial\)\.changes\.forEach \{ it\.consume\(\) \}/)
 assert.match(panels,/Box\(panelGuard\(current\)\.fillMaxSize\(\)\)[\s\S]*?SchedulePaperEditor[\s\S]*?CampusSheet/)
 assert.doesNotMatch(panels,/\.capture\(|AndroidView|WebView|PixelCopy/)
})

test('弹层进退 · 玻璃从底边完整出入，手机及居中平板保留系统栏余量',()=>{
 const panels=kotlin('CampusPanels')
 assert.match(panels,/insets.calculateBottomPadding\(\) \+ inset/)
 assert.match(panels,/val available = .*maxHeight - inset \* 2/)
 assert.match(panels,/if \(centered\) \(\(available - height \+ 1\) \/ 2\).coerceAtLeast\(0\) else 0\s*height \+ bottom \+ gap/)
 for(const [window,top,system,inset,centered] of [[844,30,24,8,false],[390,20,18,14,true],[768,24,36,14,true],[640,24,335,2,false]]){
  const room=window-top-system-2*inset
  for(let h=1;h<=room;h++){
   const y=top+inset+(centered?Math.floor((room-h)/2):room-h)
   const fromBottom=h+system+inset+(centered?Math.floor((room-h+1)/2):0)
   assert.equal(y+fromBottom,window)
  }
 }
 assert.match(kotlin('CampusPicker'),/val scrim = pickerShade\(ui\)/)
 assert.match(panels,/if \(standalone\) pickerShade\(ui\) else Color.Transparent/)
 assert.doesNotMatch(root.slice(root.indexOf('AnimatedContent(targetState = request'),root.indexOf('if (help && !covered)')),/slide(In|Out)Vertically/)
})

test('Compose 选项面板 · 避开键盘和系统栏，搜索保留原记录，取消、认证或离开后不提交',()=>{
 const picker=kotlin('CampusPicker')
 assert.match(kotlin('CampusControls'),/ui\.scene\.choose\(field\)/)
 assert.match(get('NativeUI'),/scene\.place\([^\n]*Math\.max\(keyboard,bottomSafe\)/)
 assert.match(root,/Placement\(wide, left, right, if \(wide\) top else bottom, top, ime, bottom\)/)
 assert.match(root,/PaddingValues\(spot\.left\.toDp\(\), spot\.top\.toDp\(\), spot\.right\.toDp\(\), spot\.bottom\.toDp\(\)\)/)
 assert.match(root,/CampusPicker\(ui, current, insets/)
 assert.match(picker,/BoxWithConstraints\(Modifier\.fillMaxSize\(\)\.padding\(insets\)\)/)
 assert.match(picker,/MochiGlassSurface\([\s\S]*?\.heightIn\(max = limit\)/)
 assert.match(picker,/MochiTextField\(value = query, onValueChange = \{ query = it \}/)
 assert.match(picker,/source\.filter \{ key in it\.key \}/)
 assert.match(picker,/state\.scrollToItem\(if \(query\.isBlank\(\)\) \(request\.selected - 2\)\.coerceAtLeast\(0\) else 0\)/)
 assert.match(picker,/items\(results, key = \{ it\.index \}\)[\s\S]*?Role\.RadioButton[\s\S]*?choose\(option\.json\)/)
 assert.match(root,/if \(picker\?\.panelKey != currentKey \|\| changed\) picker = null/)
 assert.match(root,/if \(value\) \{ picker = null; help = false \}/)
 assert.match(root,/if \(current === picker && current\.panelKey == modal\?\.optString\("key"\)\) \{\s*picker = null\s*if \(!item\.optBoolean\("on"\)\)/)
 assert.match(root,/if \(action\.isNotEmpty\(\)\) ui\.send\(action\)\s*else ui\.field\(current\.field\.optInt\("id"\), item\.optString\("value"\)\)/)
 assert.match(get('MainActivity'),/if\(ui!=null&&ui\.scene\.dismiss\(\)\)return;/)
 assert.match(root,/if \(picker == null\) return false\s*picker = null\s*return true/)
})
test('底栏沉浸 · 开启后覆盖四个原生页，保留原设置，进入学校认证自动恢复',()=>{
 const get=name=>fs.readFileSync(path.join(dir,name+'.java'),'utf8')
 const display=get('TimetableDisplay')
 assert.match(display,/getBoolean\("immersive",false\)/)
 assert.match(display,/boolean hide=requested&&!covered;/)
 assert.match(display,/preferences\.edit\(\)\.putBoolean\("immersive",requested\)\.apply\(\)/)
 const settings=kotlin('CampusSettings')
 assert.match(settings,/ui\.displayMode\.previewImmersive\(\)/)
 assert.match(settings,/"device-immersive" ->\s+CampusControls\.Toggle\([\s\S]*ui\.displayMode\.setImmersive\(it\)/)
 assert.doesNotMatch(kotlin('ScheduleEditorPaper'),/setImmersive|previewImmersive/)
 assert.doesNotMatch(display,/\.paper!=null|FLAG_FULLSCREEN/)
 assert.match(display,/BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/)
 assert.match(display,/bars\.hide\(WindowInsets.Type.navigationBars\(\)\)/)
 assert.match(display,/bars\.show\(WindowInsets.Type.navigationBars\(\)\)[\s\S]*setSystemBarsBehavior\(originalBehavior\)/)
 assert.match(get('MainActivity'),/ui\.displayMode\.covered\(shown\)/)
 assert.match(get('NativeUI'),/void apply\([\s\S]*?displayMode\.changed\(\)/)
 assert.doesNotMatch(display,/\.systemBars\(|\.statusBars\(|Settings\.(Global|Secure)|WRITE_SETTINGS|OVERLAY|WebView/)
})

test('二级选项和学业对比 JVM · 排除非互斥命令、无效手势和失配重选，逐像素检查正反向边界',t=>{
 const home=process.env.JAVA_HOME
 const exe=n=>home?path.join(home,'bin',n+(process.platform==='win32'?'.exe':'')):n
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gk-segments-'))
 try{
  const java=path.join(tmp,'SegmentCheck.java')
  fs.writeFileSync(java,`package app.guanke.campus;
   import java.util.*;
   import static app.guanke.campus.ServiceRowRules.*;
   public class SegmentCheck {
    static void ok(boolean value) {if(!value) throw new AssertionError();}
    static boolean accepts(String... keys) {return group(Arrays.asList(keys));}
    public static void main(String[] args) {
     Gesture gesture=new Gesture();
     gesture.start(35,24);
     gesture.observe(40,26,1,280,58,8);ok(gesture.allowed());
     gesture.observe(150,29,1,280,58,8);ok(gesture.allowed());
     gesture.observe(270,-1,1,280,58,8);ok(!gesture.allowed());
     for(int[] bad:new int[][]{{1,35,40},{2,40,25},{1,-1,25},{1,280,25},{1,36,58},{1,52,-1}}) {
      gesture.start(35,24);
      gesture.observe(bad[1],bad[2],bad[0],280,58,8);ok(!gesture.allowed());
      gesture.observe(35,24,1,280,58,8);ok(!gesture.allowed());
      gesture.finish();ok(gesture.allowed());
     }
     // Compose owns RTL hit testing. The veto accepts every in-bounds
     // horizontal release, from either edge; it cannot remap the index.
     for(int width:new int[]{181,233,275,309,338,365,492,521,777,1281,2049}) {
      for(int start:new int[]{0,width-1})for(int x=0;x<width;x++){
       gesture.start(start,30);gesture.observe(x,30,1,width,58,8);ok(gesture.allowed());
      }
      for(int count=2;count<=8;count++)for(int preferred:new int[]{56,68,88,104,145,240}){
       int capacity=Math.max(1,Math.min(4,width/preferred));
       int col=columns(count,capacity,width);
       ok(col>=1&&col<=capacity&&col<=count&&(col==1||col*preferred<=width));
       ok(col*48+(col-1)*6<=width);
       ok(fits(count,0,width,preferred,1f)==(count*preferred<=width));
      }
     }
     for(String family:new String[]{"theme","startAt","motion","bulletin","launch","days","size","view",
       "filter","noticeFilter","calendarYear","semester","studyStatus","graduateGroup","remind:lead",
       "remind:examLead","grid:wall","grid:section","grid:spacing","grid:preset"}){
       ok(accepts(family+":1",family+":2"));
       ok(!accepts(family+":1",family+":1"));
       ok(!accepts(family+":1",family+":"));
     }
     for(String bad:new String[]{"close","toggleWeek:1","color:0","preset:odd","grid:","",
       "grid:paperCancel","grid:paperApply","eventPage:2","unknown:delete","unknown:apply"}){
       ok(!accepts(bad,family(bad)+":3"));
     }
     ok(!accepts("remind:examLead:15","remind:lead:15"));
     ok(!accepts("grid:wall:3","grid:preset:solid"));
     ok(!accepts("studyStatus:1"));
     ok(fits(4,2,224,56,1f)&&fits(5,4,280,56,1f)&&fits(2,0,192,96,1.25f));
     ok(!fits(4,2,223,56,1f)&&!fits(4,-1,360,56,1f));
     ok(!fits(2,1,380,0,1f)&&!fits(2,0,360,96,1.26f));
     ok(columns(6,4,360)==3&&columns(6,2,285)==2&&columns(4,3,280)==2);
     List<String> edits=new ArrayList<>();
     for(int i=0;i<3;i++){
       edits.add("compareEdit:"+i);ok(validEdits(i+1,edits));
       ok(!validEdits(i,edits));
     }
     ok(!validEdits(0,Collections.<String>emptyList()));
     ok(!validEdits(2,Arrays.asList("compareEdit:1","compareEdit:0")));
     ok(!validEdits(2,Arrays.asList("compareEdit:0","compareEdit:0")));
     ok(!validEdits(1,Arrays.asList("comparePick:0")));
     ok(!validEdits(1,Arrays.asList("")));
     edits.add("compareEdit:3");ok(!validEdits(4,edits));
    }
   }`)
  const compile=spawnSync(exe('javac'),['--release','8','-encoding','UTF-8','-d',tmp,path.join(dir,'ServiceRowRules.java'),java],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',tmp,'app.guanke.campus.SegmentCheck'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
