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
 assert.match(widget,/manager\.requestPinAppWidget\(new ComponentName\(c,ScheduleWidget\.class\),extras,result\)/)
 assert.match(widget,/EXTRA_APPWIDGET_PREVIEW,[\s\S]*?new RemoteViews\(c\.getPackageName\(\),R\.layout\.widget_preview\)/)
 const preview=app('res/layout/widget_preview.xml'),guide=java('XiaomiWidgetGuide')
 assert.match(app('res/xml/schedule_widget.xml'),/android:previewLayout="@layout\/widget_preview"/)
 assert.match(preview,/i莞大 · 下一项/)
 assert.equal((preview.match(/android:layout_weight=/g)||[]).length,4)
 assert.doesNotMatch(preview,/\d+:\d+|学号|账号|课程名称|教室号|@\+id\/(?:course_title|lesson_time)/)
 assert.match(guide,/双指捏合桌面[\s\S]*?「搜索」，选「安卓小部件」[\s\S]*?i莞大 · 下一项/)
 assert.match(guide,/Glyph\.prefix\([\s\S]*?重新请求[\s\S]*?回到桌面/)
 assert.match(source,/if\(panelKey\.startsWith\("widgetHelp\|"\)\)stopWidgetPin\(\)/)
 assert.doesNotMatch(widget+guide+source,/appWidgetDetail|ACTION_APPWIDGET_PICK|com\.miui\.personalassistant/)
 assert.match(widget,/PendingIntent\.getBroadcast\(c,703,[\s\S]*?setAction\(PINNED\),FLAGS/)
 assert.match(widget,/PINNED\.equals\(action\)\|\|TICK\.equals\(action\)[\s\S]*?refresh\(c,0,PINNED\.equals\(action\)\|\|TICK\.equals\(action\),true\)/)
 assert.match(source,/ScheduleWidget\.added\(previousWidgets,after\)[\s\S]*?已添加到桌面/)
 assert.match(source,/pinDeadline[\s\S]*?after\.length>0\?"桌面已有 "[\s\S]*?尚未确认新增/)
 assert.doesNotMatch(source,/if\(before==null\)\{widgetMessage[^\n]*return;/)
 assert.match(source,/if\(pinDeadline>0\)\{[\s\S]*?checkWidgetPlacement\(\)/)
 assert.match(source,/if\(after==null\)\{\s*widgetMessage\("[^"]*手动添加/)
 assert.match(widget,/if\(invalid\)\{\s*store\(c\)\.edit\(\)\.remove\(KEY\)/)
 assert.match(widget,/return !week\.unreadable&&sent==ids\.length\?sent:-1/)
 assert.match(source,/widgetHelp\|[\s\S]*?setAccessibilityLiveRegion/)
 assert.match(source,/widget&&next!=null&&"pinWidget"[\s\S]*?"refreshWidget"[\s\S]*?components\.actions\(new JSONArray\(\)\.put\(r\)\.put\(next\)\)/)
 assert.match(java('Panels'),/CampusControls\.actions\(ui,items\)/)
 const controls=app('kotlin/app/guanke/campus/CampusControls.kt')
 const actions=controls.slice(controls.indexOf('fun actions('),controls.indexOf('fun interface Change'))
 assert.match(actions,/chunked\(2\)[\s\S]*?"pinWidget" -> "plus"[\s\S]*?"refreshWidget" -> "refresh-cw"/)
 assert.match(actions,/MochiButton\(onClick = \{ ui\.send\(code\) \}[\s\S]*?BasicText\(label,[\s\S]*?weight\(1f, fill = false\)/)
 assert.doesNotMatch(actions,/maxLines|ellipsize|TextOverflow|clipToBounds/)
 assert.match(source,/"refreshWidget"\.equals\(action\)[\s\S]*?host\.refreshWidget\(true\)/)
 assert.match(java('MainActivity'),/window\.gkRefreshWidget&&window\.gkRefreshWidget\(\)/)
 assert.match(java('MainActivity'),/if\(ready\)refreshWidget\(false\)/)
 assert.match(widget,/clock\(c,week\.nextChange\)/)
 assert.match(widget,/onDisabled\(Context c\)\{clock\(c,0\);retry\(c,false\);\}/)
 assert.match(widget,/alarms\.setWindow\(AlarmManager\.RTC,at,10\*60_000L,next\)/)
 assert.match(widget,/putExtra\(AppWidgetManager\.EXTRA_APPWIDGET_ID,id\)\.addFlags\(Intent\.FLAG_RECEIVER_FOREGROUND\)/)
 assert.match(widget,/getBroadcast\(c,id,update,flags\)/)
 for(const action of ['widgetHome','widgetLauncher','widgetApp']){
  assert.ok(read('web/app.js').includes("row('"+action+"'"))
  assert.ok(source.includes('case "'+action+'"'))
 }
 for(const entry of ['Intent.CATEGORY_HOME','Settings.ACTION_HOME_SETTINGS','Settings.ACTION_APPLICATION_DETAILS_SETTINGS','Settings.ACTION_SETTINGS'])
  assert.ok(source.includes(entry),entry)
 assert.match(widget,/alarms\.set\(AlarmManager\.RTC,at,next\)/)
 assert.doesNotMatch(widget,/RTC_WAKEUP|setRepeating|setExactAndAllowWhileIdle|requestPermissions/)
 const receiver=app('AndroidManifest.xml').match(/<receiver android:name="\.ScheduleWidget"[\s\S]*?<\/receiver>/)?.[0]||''
 assert.match(receiver,/android:exported="false"/)
 assert.ok(receiver.includes('i莞大 · 下一项')&&layout.includes('i莞大 · 下一项'))
 for(const name of ['BOOT_COMPLETED','MY_PACKAGE_REPLACED','TIME_SET','DATE_CHANGED','TIMEZONE_CHANGED'])
  assert.ok(receiver.includes('android.intent.action.'+name),name)
 assert.match(layout,/<LinearLayout[^>]+android:gravity="top"/)
 for(const file of ['values','values-night']){
  const palette=app('res/'+file+'/widget_colors.xml')
  for(const [,color] of layout.matchAll(/@color\/(widget_\w+)/g))assert.ok(palette.includes('name="'+color+'"'))
 }
})

test('安卓小组件区分损坏存储与游客，其他平台不发送 Android 失败信号',()=>{
 const js=read('web/app.js'),code=js.slice(js.indexOf('let limitedWidgetMinute='),js.indexOf('function render(top='))
 for(const platform of ['android','ios','web']){
  const posted=[],c={window:{},items:[],broken:true,demo:true,lastPreview:undefined}
  if(platform==='android')c.window.GuankeDevice={preview:data=>posted.push(data)}
  if(platform==='ios')c.window.webkit={messageHandlers:{widget:{postMessage:data=>posted.push(data)}}}
  vm.runInNewContext(code,c)
  c.publishWidget();c.publishWidget()
  assert.deepEqual(posted,platform==='android'?[null]:platform==='ios'?['']:[])
  if(platform==='android'){
   assert.equal(c.window.gkRefreshWidget(),false)
   c.broken=false
   assert.equal(c.window.gkRefreshWidget(),true)
   assert.deepEqual(posted,[null,null,''])
  }else assert.equal(c.window.gkRefreshWidget,undefined)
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
 assert.match(tools,/Intent\.createChooser\(send,"分享图片"\)/)
 assert.match(tools,/setContentDescription\("分享图片预览/)
 assert.doesNotMatch(tools,/分享课表预览/)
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

test('安卓底栏只重放图标与文字，保留键盘焦点、实时折射和低版本网格',()=>{
 const dock=java('GlassBar'),ink=java('GlassInk'),page=java('GlassPage')
 assert.doesNotMatch(dock,/RippleDrawable|setForeground\(new|\.drawRoundRect\(rim[^;]+STROKE/)
 assert.match(dock,/private final KyantHighlight reflection=new KyantHighlight\(false\)/)
 assert.match(dock,/reflection\.draw\(canvas,rim,ui\.density,[^;]+;\s+ink\.glints\(canvas,lens/)
 assert.match(dock,/previewPage==null&&ui\.pageHost\.drawTrack\(/)
 assert.match(dock,/if\(previewPage==null\)ui\.pageHost\.release\(\)/)
 assert.match(dock,/if\(previewPage==null\)ui\.send\(code\)/)
 assert.match(dock,/slot\.setForeground\(null\);slot\.setDefaultFocusHighlightEnabled\(false\)/)
 assert.match(dock,/slot\.setFocusable\(true\);slot\.setContentDescription\(titles\[i\]\)/)
 assert.match(dock,/!isInTouchMode\(\)[\s\S]*slot\.isFocused\(\)[\s\S]*drawRoundRect/)
 assert.doesNotMatch(ink,/slot\.draw\(/)
 assert.match(ink,/View v=group\.getChildAt\(i\)[\s\S]*v\.draw\(canvas\)/)
 assert.match(dock,/labels\[i\]\.setMaxLines\(1\)/)
 assert.match(ink,/v\.getLeft\(\)-v\.getScrollX\(\),y\+v\.getTop\(\)-v\.getScrollY\(\)/)
 assert.match(page,/KyantLens\.Filter\.project\(optics[\s\S]*c\.clipPath\(shape\)[\s\S]*c\.drawRenderNode\(chip\)/)
 assert.match(ink,/clipPath\(cut\)[\s\S]*drawBitmapMesh/)
})

test('安卓账户只接收展示行，成绩保留分项入口、独立勾选与可收起的分析明细',()=>{
 const profile=java('ProfilePane'),panels=java('Panels'),study=java('StudyRows'),bridge=read('web/native.js')
 const centers=read('web/centers.js')
 assert.match(bridge,/GKCenters\.profile\(\)/)
 for(const key of ['profile-account','profile-term','profile-stats','analysis-summary','analysis-meta']){
  assert.ok((key.startsWith('profile-')?centers:bridge).includes(key),key)
  assert.ok((key.startsWith('profile-')?profile:study).includes(key),key)
 }
 assert.match(source,/tab\.equals\("me"\)&&ProfilePane\.supports/)
 assert.doesNotMatch(profile,/getSharedPreferences|studentId|studentName|CookieManager|CampusSync/)
 assert.match(profile,/ui\.tap\(line,item\.optString\("action"\)\)/)
 assert.match(panels,/!preview&&r\.optBoolean\("selectable"\)&&r\.has\("id"\)/)
 assert.match(panels,/pick\.setOnCheckedChangeListener\(\(v,on\)->ui\.field/)
 assert.match(panels,/if\(!preview\)ui\.tap\(card,r\.optString\("action"\)\)/)
 assert.match(study,/id\.startsWith\("analysis-"\).*startsWith\("nativeExpand:"\)/)
 assert.match(study,/open\?"chevron-up":"chevron-down"/)
})

test('安卓校历周次、教务同步和关于入口保留原动作、图标与四格布局',()=>{
 const panels=java('Panels'),bridge=read('web/native.js')
 const context=vm.createContext({})
 context.window=context
 for(const name of ['icons','symbols'])vm.runInContext(read('web/'+name+'.js'),context)
 for(const actions of [['aboutSite','aboutGitHub','aboutGitee','aboutFeedback'],
     ['syncNow','syncOff','changes','syncOfficial'],['syncStop','terms','changes','syncOfficial']]){
  const choices=actions.map(action=>({action}))
  context.GKSymbols.screen({rows:[{type:'tiles',choices}]})
  assert.equal(new Set(choices.map(c=>c.glyph)).size,4)
  assert.deepEqual(actions,choices.map(c=>c.action))
  for(const c of choices){assert.ok(context.GKIcons[c.glyph]);assert.notEqual(c.glyph,'grid-2x2')}
 }
 assert.match(source,/action\.startsWith\("studyWeek:"\).*teachingWeek/)
 assert.match(panels,/ui\.pill\(item\.optString\("value","看课表"\),action,false\)/)
 assert.match(source,/"sync-actions".*"about-links".*components\.linkGrid/)
 assert.match(panels,/View linkGrid[\s\S]*start\+=2[\s\S]*i<2[\s\S]*ui\.tap\(button,code\)/)
 const update=bridge.slice(bridge.indexOf("else if(modal==='version')"),bridge.indexOf("else if(modal==='dataTools')"))
 assert.match(update,/block\('inline','安装包校验','','versionHash','查看 SHA-256'\)/)
 assert.doesNotMatch(update,/打开官网|'versions'|'aboutSite'/)
 assert.match(panels,/static String caption\(JSONObject item\)\{\s*return item\.optString\("title"\);/)
 assert.match(java('ReleaseUpdate'),/case "aboutSite":link="https:\/\/spark-official701\.github\.io\/Guanke\/"/)
})

test('安卓双中心 · 访客、头像选择、课表计划和空学业概览均来自共享展示模型',()=>{
 const term={id:'local-term',title:'测试学期',count:3,start:'2026-09-07'}
 const c=vm.createContext({
  demo:true,broken:false,db:{terms:[term]},t:term,items:[],GKNative:{},
  GKLink:{available:true,accountState:()=>({status:'等待登录',linked:false,editable:true}),
   brief:()=> '等待登录',archived:()=>false},
  GKUpdate:{available:true,summary:()=> '已是新版',version:'0'},
  GKStudyUI:{academicContext:()=>({})},GKAcademics:{build:()=>({items:[]})},
  GKSemester:{build:()=>({...term,week:2,end:'2026-09-27',state:'active',progress:.45,
   remainingDays:12,courses:2,planned:9,past:4,remaining:5})},now:()=>({})
 })
 c.window=c
 for(const file of ['icons','symbols','centers'])vm.runInContext(read('web/'+file+'.js'),c)
 const rows=name=>Object.fromEntries(c.GKSymbols.screen(c.GKCenters[name]()).rows.map(r=>[r.rowKey,r]))
 const origin=rows('profile'),school=rows('school')
 assert.equal(c.GKCenters.school().title,'教务')
 assert.equal(c.GKCenters.school().sub,'东莞理工学院')
 assert.equal(c.GKCenters.school().action,'allServices')
 assert.ok(origin['profile-account'].guest)
 assert.equal(origin['profile-account'].action,'syncNow')
 assert.equal(origin['profile-account'].editAction,'centerEdit')
 assert.equal(origin['profile-account'].customAvatar,false)
 assert.equal(origin['profile-stats'],undefined)
 assert.equal(origin['profile-report'],undefined)
 assert.ok(school['school-overview'].progress<0)
 assert.ok(school['school-overview'].choices.every(item=>item.action&&!/\d/.test(item.value)))
 assert.equal(school['school-tasks'],undefined)
 const shortcuts=[
  ['课程成绩','study:grade'],['等级考试','study:level'],['教学大纲','outline'],['学业进度','study:completion']
 ]
 assert.deepEqual(Array.from(school['school-major'].choices,x=>[x.title,x.action]),shortcuts)
 assert.equal(school['school-services'].title,'全部服务')
 assert.equal(school['school-services'].action,'allServices')
 assert.match(school['school-services'].sub,/搜索/)
 assert.equal(school['school-services'].glyph,'search')
 assert.equal(c.GKCenters.school().rows.filter(row=>row.action==='allServices').length,1)
 for(const removed of ['school-plans','school-common','school-business'])assert.equal(school[removed],undefined)
 for(const key of ['school-major','profile-tools']){
  const actions=(school[key]||origin[key]).choices
  assert.equal(actions.length,4)
  for(const x of actions)assert.ok(x.action&&x.glyph!=='grid-2x2'&&c.GKIcons[x.glyph])
 }
 const picker=(name,count)=>({name,choices:Array.from({length:count},(_,i)=>({value:String(i)}))})
 const icons=picker('icon',8),tones=picker('tone',6)
 c.GKCenters.avatarField(icons);c.GKCenters.avatarField(tones)
 assert.equal(icons.rowKey,'avatar-icon');assert.equal(tones.rowKey,'avatar-tone')
 assert.ok(icons.choices.every(x=>c.GKIcons[x.glyph]))
 assert.deepEqual(tones.choices.map(x=>x.tone),[0,1,2,3,4,5])
 c.demo=false;c.db.centerProfiles=[{id:term.id,linked:false,name:'同学甲',icon:2,tone:4}]
 c.GKAcademics.build=()=>({items:[{title:'测试考试安排',action:'study:exam',glyph:'calendar-days'}]})
 const active=rows('school')
 assert.deepEqual(Array.from(active['school-tasks'].choices,x=>[x.title,x.action]),[['测试考试安排','study:exam']])
 assert.deepEqual(Array.from(active['school-major'].choices,x=>[x.title,x.action]),shortcuts)
 const current=rows('profile')
 assert.equal(current['profile-account'].title,'同学甲')
 assert.equal(current['profile-account'].glyph,icons.choices[2].glyph)
 assert.equal(current['profile-account'].tone,4)
 assert.equal(current['profile-term'].action,'terms')
 assert.equal(current['profile-term'].reportAction,'semesterReport')
 assert.deepEqual(Array.from(current['profile-stats'].choices,x=>x.value),['2','9','4','5'])
 assert.equal(current['profile-report'].action,'semesterReport')
 c.t={...term,id:'different'}
 assert.notEqual(rows('profile')['profile-account'].title,'同学甲')
})

test('安卓学期报告和学业规划 · 原生图表、选项、数值与操作路径',()=>{
 const charts=java('ReportCharts'),profile=java('ProfilePane'),school=java('SchoolPane')
 assert.match(source,/tab\.equals\("school"\)&&SchoolPane\.supports/)
 assert.match(source,/tab\.equals\("school"\)&&SchoolPane\.replacesSearch\(model\.optJSONArray\("rows"\),model\.optString\("action"\)\)/)
 assert.match(school,/case "school-major":group\(right,row,true\);break;/)
 assert.match(school,/case "school-tasks":group\(left,row,false\);break;/)
 assert.match(school,/ui\.place\(panel,entry\(services\),0\);ui\.place\(right,panel,12\)/)
 assert.doesNotMatch(school,/暂无可显示的事项|school-plans|school-common|school-business/)
 assert.match(profile,/item\.optBoolean\("customAvatar"\)/)
 assert.match(profile,/ui\.field\(field\.optInt\("id"\),display\(option,"value"\)\)/)
 const totals=profile.slice(profile.indexOf('private void totals('),profile.indexOf('static View reportSummary('))
 assert.doesNotMatch(totals,/ui\.tap\(|setOnClickListener|setClickable\(true\)/)
 assert.match(totals,/cell\.setImportantForAccessibility\(View\.IMPORTANT_FOR_ACCESSIBILITY_YES\)/)
 assert.match(totals,/cell\.setContentDescription\(join\(key,value\)\)/)
 assert.match(profile,/case "profile-term":[\s\S]*?ui\.place\(left,term\(row,stats\),12\)[\s\S]*?entry\(report\)[\s\S]*?else if\(!fallback\.isEmpty\(\)\)ui\.place\(left,ui\.pill\("学期报告",fallback,false\)/)
 assert.match(profile,/case "profile-report":break;/)
 assert.match(profile,/ui\.tap\(line,item\.optString\("action"\)\)/)
 assert.match(profile,/不代表实际出勤/)
 assert.match(school,/if\(amount>=0&&!Double\.isInfinite\(amount\)\)/)
 assert.match(school,/stack\?ui\.lp\(-1,-2\):ui\.flex\(-2\)/,'绩点和加权均分随文字测高，不能被中间 44dp 分隔线限高')
 assert.match(school,/ui\.tap\(group,action\)/)
 assert.match(school,/ui\.tap\(block,action\)/)
 assert.match(source,/f\.optBoolean\("decimal"\)\?InputType\.TYPE_NUMBER_FLAG_DECIMAL/)
 assert.match(charts,/setAccessibilityLiveRegion/)
 assert.match(charts,/!"—"\.equals\(number\)\)progress\(block,item/)
 assert.match(charts,/new HeatRow/)
 assert.match(charts,/Color\.luminance\(fill\[i\]\)/)
 for(const key of ['report-heat','report-free','report-courses','report-history','report-days','report-weeks','academic-gpa','academic-average'])
  assert.ok(charts.includes('"'+key+'"'),key)
})

test('安卓平板首页保留通栏、双栏滚动和原生控件，手机沿用原首页',()=>{
 const agenda=java('AgendaPane'),tablet=java('TabletOverview'),report=java('ReportCharts')
 assert.match(source,/if\(agenda!=null&&!changedTheme&&id\.equals\(signature\)\)agenda\.refresh\(home\)/)
 assert.match(agenda,/home=wide\?null:new HomePane/)
 assert.match(agenda,/tablet=wide\?new TabletOverview/)
 assert.match(agenda,/if\(tablet!=null\)tablet\.refresh\(model\);else home\.refresh\(model\)/)
 assert.match(agenda,/masthead\.addView\(tablet\.header[\s\S]*?addView\(columns,area\)/)
 assert.match(agenda,/columns\.addView\(summary[\s\S]*columns\.addView\(list,ui\.flex\(-1\)\)/)
 assert.match(agenda,/list\.setSelectionFromTop/)
 const refresh=tablet.slice(tablet.indexOf('void refresh(JSONObject data)'),tablet.indexOf('private View metricGrid()'))
 assert.match(refresh,/metrics\[i\]\.bind/)
 assert.match(refresh,/write\(countdown,left\)/)
 assert.doesNotMatch(refresh,/removeAllViews|new (?:LinearLayout|TextView|TabletOverview)|setAdapter/)
 assert.match(tablet,/while\(slots\.size\(\)<count\)/)
 assert.match(tablet,/if\(item!=null\)slot\.bind/)
 for(const code of ['homeTable','homePlans','homeAdd','settings','syncAction','emptyAction'])
  assert.ok(tablet.includes('"'+code+'"'),code)
 assert.match(report,/content\.addView\(canvas,new FrameLayout\.LayoutParams\(naturalWidth,-2\)\)/)
 assert.match(report,/scrollable\(panel,barRow,chartWidth\(viewport,widthNeeded,barRow\.getChildCount\(\)\)\)/)
})

test('安卓游客课表 · 欢迎、示例、同步中和分栏使用一个明显的入口，日课表保留明细',()=>{
 const term=java('TermViews')
 assert.match(source,/if\(!wk\.optBoolean\("demo"\)\|\|cur==null\)\{\s*ImageView sync=roundControl\([\s\S]*?"syncMain"/)
 assert.match(source,/if\(wk\.optBoolean\("welcome"\)\)\{[\s\S]*?tap\(login,"syncMain"\)[\s\S]*?dismissWelcome/)
 assert.match(source,/else if\(wk\.optBoolean\("demo"\)&&!TermViews\.sidebarLogin\(wk,split\)\|\|wk\.optBoolean\("problem"\)\|\|wk\.optBoolean\("busy"\)\)/)
 assert.match(source,/tap\(act,demo\?"syncMain":"syncPanel"\)/)
 assert.match(source,/if\(wk!=null&&wk\.optBoolean\("daily"\)\)\{\s*LinearLayout rows=column\(\);addRows\(rows,model\.optJSONArray\("rows"\)\)/)
 assert.match(term,/if\(sidebarLogin\(model,true\)\)centeredAction\(pane,"登录教务","syncMain"[\s\S]*?board\.optJSONArray\("timeline"\)/)
 assert.equal((term.match(/"syncMain"/g)||[]).length,1)
})

test('安卓首页 · 日期、教学周和学期独立排版，手机与平板按实际可用宽度换行',()=>{
 const home=java('HomePane'),tablet=java('TabletOverview')
 const calendar=home.slice(home.indexOf('static final class CalendarLine'),home.indexOf('private View heading('))
 assert.match(home,/new CalendarLine\(ui,false\)/)
 assert.match(tablet,/new HomePane\.CalendarLine\(ui,true\)/)
 for(const pane of [home,tablet]){
  assert.match(pane,/calendar\.bind\(data\)/)
  assert.doesNotMatch(pane,/(?:combine|join)\(data\.optString\("(?:dateLabel|term|weekLabel)"\)/)
 }
 for(const [field,key] of [['date','dateLabel'],['week','weekLabel'],['term','term']])
  assert.ok(calendar.includes('bind('+field+',data.optString("'+key+'")'))
 assert.match(calendar,/week=ui\.label\([^\n]*ui\.blue,true/)
 assert.match(calendar,/week\.setBackground\(/)
 assert.match(calendar,/term=ui\.label\([^\n]*ui\.muted,false/)
 assert.match(calendar,/MeasureSpec\.getSize\(ws\)/)
 assert.match(calendar,/firstWidth\+gap\+lastWidth>room/)
 assert.match(calendar,/arrange\(day,week,d,w,room\)/)
 assert.match(calendar,/arrange\(this,term,[^\n]+natural\(term\),room\)/)
 assert.doesNotMatch(calendar,/setMaxLines|setEllipsize|setSingleLine|removeAllViews|setOnClickListener/)
 assert.match(home,/greeting\.getMeasuredWidth\(\)\+link\.getMeasuredWidth\(\)\+settings\.getMeasuredWidth\(\)/)
})

test('安卓首屏 · 仅隐藏整组无数据的占位，学分预留箭头，保留异常同步信息',()=>{
 const home=java('HomePane'),tablet=java('TabletOverview'),school=java('SchoolPane')
 assert.match(home,/boolean compact=hintsOnly\(items\)/)
 assert.match(home,/if\(!compact\)\{[\s\S]*?value\.setFontFeatureSettings\("tnum"\)/)
 assert.match(tablet,/boolean hintsOnly=HomePane\.hintsOnly\(values\)/)
 assert.match(tablet,/write\(value,hintsOnly\?"":amount\)/)
 assert.match(school,/compact\?query\(credits\):credits\(credits,item\)/)
 assert.match(school,/count\.getCompoundPaddingLeft\(\)-count\.getCompoundPaddingRight\(\)/)
 assert.match(school,/p\.topMargin=dp\(4\);block\.addView\(count,p\)/)
 assert.match(java('CenterViews'),/!"已同步"\.equals\(sync\)/)
})

test('安卓 JVM · 长按阴影不超出图层，窄屏和大字自动换列，访客登录不重复',t=>{
 const {spawnSync}=require('node:child_process'),os=require('node:os')
 const bin=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const probe=spawnSync(bin('javac'),['-version'],{encoding:'utf8'})
 if(probe.error?.code==='ENOENT'){t.skip('需要安装 JDK 或设置 JAVA_HOME');return}
 assert.equal(probe.status,0,probe.stderr)
 function method(file,signature){
  const src=java(file),start=src.indexOf('    static '+signature),end=src.indexOf('\n    }',start)
  assert.ok(start>=0&&end>start,signature)
  return src.slice(start,end+6)
 }
 const program=`public class LayoutFixture {
    ${method('GlassBar','float shadowUnit(')}
    ${method('Panels','int gradeColumns(')}
    ${method('ProfilePane','int columns(')}
    ${method('CenterViews','boolean split(')}
    ${method('AgendaPane','boolean wideHeader(')}
    ${method('TabletOverview','boolean shortPane(')}
    ${method('ReportCharts','int chartWidth(')}
    ${method('ReportCharts','int barHeight(')}
    ${method('ReportCharts','int load(')}
    ${method('SchoolPane','String spokenValue(')}
    static class JSONObject {
        String key,action;
        java.util.Set<String> flags=new java.util.HashSet<>();
        boolean optBoolean(String key){return flags.contains(key);}
        JSONObject(String k,String a){key=k;action=a;}
        String optString(String k){return "rowKey".equals(k)||"detail".equals(k)?key:action;}
        boolean isNull(String k){return optString(k)==null;}
    }
    static class JSONArray {
        JSONObject[] rows;
        JSONArray(JSONObject... rows){this.rows=rows;}
        int length(){return rows.length;}
        JSONObject optJSONObject(int i){return rows[i];}
    }
    ${method('CenterViews','JSONObject find(')}
    ${method('CenterViews','String display(')}
    ${method('SchoolPane','boolean supports(')}
    ${method('SchoolPane','boolean replacesSearch(')}
    ${method('SchoolPane','boolean queriesOnly(')}
    ${method('HomePane','boolean hintsOnly(')}
    ${method('TermViews','boolean sidebarLogin(')}
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args){
        JSONObject missing=new JSONObject("查看成绩","—"),blank=new JSONObject("待查",""),zero=new JSONObject("已修","0");
        check(hintsOnly(new JSONArray(missing,blank)));
        check(!hintsOnly(null)&&!hintsOnly(new JSONArray()));
        check(!hintsOnly(new JSONArray(missing,zero)));
        check(!hintsOnly(new JSONArray(missing,new JSONObject("","—"))));
        check(!hintsOnly(new JSONArray(missing,null)));
        JSONArray empty=new JSONArray(missing,missing,new JSONObject("学分","— / —"));
        check(queriesOnly(empty,"请查询",-1));
        check(!queriesOnly(empty,"",-1)&&!queriesOnly(empty,"请查询",0));
        for(String value:new String[]{"0","3.300","0 / 145.5","— / 145.5","45 / —"}){
            JSONObject actual=new JSONObject("数据",value);
            check(!queriesOnly(new JSONArray(missing,missing,actual),"上次结果",-1));
            check(!queriesOnly(new JSONArray(missing,actual,missing),"请查询",-1));
        }
        JSONObject overview=new JSONObject("school-overview",null),services=new JSONObject("school-services","allServices");
        check(replacesSearch(new JSONArray(overview,services),"allServices"));
        check(!replacesSearch(new JSONArray(overview,services),"settings"));
        check(!replacesSearch(new JSONArray(overview),"allServices"));
        check(!replacesSearch(new JSONArray(services),"allServices"));
        check(!replacesSearch(new JSONArray(overview,new JSONObject("school-services","")),"allServices"));
        for(int mask=0;mask<64;mask++){
            boolean visitor=(mask&1)!=0,wide=(mask&2)!=0,daily=(mask&4)!=0;
            boolean welcome=(mask&8)!=0,problem=(mask&16)!=0,busy=(mask&32)!=0;
            JSONObject model=new JSONObject("week",null);
            if(visitor)model.flags.add("demo");
            if(welcome)model.flags.add("welcome");
            if(problem)model.flags.add("problem");
            if(busy)model.flags.add("busy");
            boolean split=wide&&!daily,side=sidebarLogin(model,split);
            check(side==(visitor&&split&&!welcome&&!problem&&!busy));
            if(visitor){
                boolean banner=welcome||!split||problem||busy;
                check((side?1:0)+(banner?1:0)==1);
            }
        }
        for(float d:new float[]{1,1.5f,2,2.625f,3,4}){
            check(shadowUnit(d,10*d,12*d)==d);
            for(float h:new float[]{.35f*d,d,2*d,4*d,12*d}){
                for(float w:new float[]{.35f*d,d,3*d,8*d,20*d}){
                    float unit=shadowUnit(d,w,h);
                    check(unit>=0&&unit<=d);
                    if(unit==0)continue;
                    for(float pressure:new float[]{.2f,.65f,1f}){
                        float spread=unit*4*(.5f+.48f*pressure);
                        check(spread+.68f*unit<w);
                        check(spread+(.42f+1.5f*pressure)*unit<h);
                    }
                }
            }
        }
        for(int phone:new int[]{320,360,390,430})check(gradeColumns(phone-44,1)==2);
        check(gradeColumns(220,1)==1);
        check(gradeColumns(276,1.4f)==1);
        check(gradeColumns(535,2)==2);
        check(columns(360-30,true)==4);
        check(columns(360-30,false)==2);
        check(columns((320-30)/1.6f,true)==2);
        check(columns((320-30)/1.6f,false)==1);
        check(columns(800-44,false)==4);
        check(columns(320-30,true)==4);
        check(!split(390,1));check(split(768-44,1));
        check(!split(768-44,1.65f));check(split(1090-44,1.8f));
        check(!wideHeader(false,800,1100));
        check(!wideHeader(true,390,355));
        check(wideHeader(true,600,410));
        check(wideHeader(true,800,784));
        check(shortPane(false,682-24-56));
        check(!shortPane(true,682-24-56));
        check(!shortPane(false,700));
        check(!shortPane(true,864-24-56));
        check(chartWidth(742,36,20)==742);
        check(chartWidth(509,23,20)==509);
        for(int count:new int[]{7,16,20,30}){
            for(int viewport:new int[]{260,288,319,330,509,742,1000}){
                for(int minimum:new int[]{16,20,23,32,43,68}){
                    int width=chartWidth(viewport,minimum,count);
                    check(width>=viewport&&width>=minimum*count);
                    if(width>viewport){
                        int visible=viewport/minimum;
                        check(Math.abs(width*(double)visible/count-viewport)<1);
                    }
                }
            }
        }
        check(barHeight(0,180)==0&&barHeight(.35,180)==63&&barHeight(2,180)==180);
        check(barHeight(Double.NaN,180)==0&&barHeight(Double.POSITIVE_INFINITY,180)==0);
        check(load(Double.NaN)==-1&&load(-1)==-1&&load(1.5)==-1);
        check(load(0)==0&&load(30)==30);
        check(spokenValue("—").equals("待查询"));
        check(spokenValue("0 / —").equals("0 / 待查询"));
        check(spokenValue("3.658").equals("3.658"));
    }
}`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-layout-'))
 try{
  const name=path.join(dir,'LayoutFixture.java')
  fs.writeFileSync(name,program)
  const compile=spawnSync(bin('javac'),['--release','8','-encoding','UTF-8','-d',dir,name],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.error?.message||compile.stderr)
  const run=spawnSync(bin('java'),['-cp',dir,'LayoutFixture'],{encoding:'utf8',timeout:15000})
  assert.equal(run.status,0,run.error?.message||run.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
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
    ${extract('static boolean added(', 'enum Pin ')}
    ${extract('private static String date(', 'private static int draw(')}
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
    static void placementAndClock(){
        Week week=new Week(NOW);
        eq(added(new int[]{12},new int[]{12}),false);
        eq(added(new int[]{12,13},new int[]{13,12}),false);
        eq(added(new int[]{12},new int[]{12,13}),true);
        eq(added(new int[]{12},new int[]{13}),true);
        eq(added(null,new int[]{13}),false);
        eq(added(new int[]{13},null),false);
        eq(added(new int[]{},new int[]{0,-1}),false);
        eq(week.nextChange,java.time.Instant.parse("2026-12-31T16:00:00Z").toEpochMilli());
        week.boundary(NOW,"2026-12-30","23:59");
        week.boundary(NOW,"2027-01-01","00:00");
        week.boundary(NOW,"2026-12-31","00:30");
        eq(week.nextChange,java.time.Instant.parse("2026-12-31T16:00:00Z").toEpochMilli());
        week.boundary(NOW,"2026-12-31","13:00");
        week.boundary(NOW,"2026-12-31","00:45");
        eq(week.nextChange,NOW+15*60000);
        JSONArray.fixture=new String[][]{
            {"2026-12-31","00:10","00:40","正在进行","甲","四"},
            {"2026-12-31","00:50","01:10","下节","乙","四"}
        };
        week=new Week(NOW);upcoming("fixture",NOW,week);
        eq(week.nextChange,NOW+10*60000);
        long end=week.nextChange;
        week=new Week(end);eq(upcoming("fixture",end,week)[1],"下节");
        eq(week.nextChange,NOW+20*60000);
        long start=week.nextChange;
        week=new Week(start);eq(upcoming("fixture",start,week)[0],"i莞大 · 正在进行  周四");
        eq(week.nextChange,NOW+40*60000);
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
        placementAndClock();
        Week week=new Week(NOW);
        eq(Arrays.toString(week.dates),"[2026-12-31, 2027-01-01, 2027-01-02, 2027-01-03, 2027-01-04, 2027-01-05, 2027-01-06]");
        eq(upcoming("",NOW)[1],"同步你的课表");
        eq(upcoming(null,NOW)[1],"课表未载入");
        JSONArray.fixture=new String[][]{{"2026-12-31","08:00","09:00","旧安排","旧地点","四"},{}};
        Week invalid=new Week(NOW);
        String[] message=upcoming("fixture",NOW,invalid);
        eq(message[1],"课表未载入");eq(message[3],"");
        eq(invalid.unreadable,true);eq(invalid.time,"");eq(invalid.place,"");eq(invalid.count[0],0);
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
        eq(single.text.get(R.id.tag),"i莞大 · 正在进行  周四");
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
