'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.resolve(__dirname,'..')
const read=name=>fs.readFileSync(path.join(root,name),'utf8')
const app=name=>read('android/app/src/main/'+name)
const java=name=>app('java/app/guanke/campus/'+name+'.java')
const kt=name=>app('kotlin/app/guanke/campus/'+name+'.kt')
const source=java('NativeUI')

test('安卓小组件使用系统固定请求，保留不受支持时的手动入口和顶端标题',()=>{
 const widget=java('ScheduleWidget'),layout=app('res/layout/schedule_widget.xml')
 assert.match(widget,/isRequestPinAppWidgetSupported\(\)[\s\S]*?requestPinAppWidget\(new ComponentName\(c,ScheduleWidget\.class\)/)
 assert.match(source,/ScheduleWidget\.requestPin\(host\)[\s\S]*?host\.event\("do",action/)
 assert.match(read('web/app.js'),/case 'widget':[\s\S]*?pinWidget/)
 assert.match(widget,/manager\.requestPinAppWidget\(new ComponentName\(c,ScheduleWidget\.class\),extras,result\)/)
 assert.match(widget,/EXTRA_APPWIDGET_PREVIEW,[\s\S]*?new RemoteViews\(c\.getPackageName\(\),R\.layout\.widget_preview\)/)
 const preview=app('res/layout/widget_preview.xml'),guide=kt('CampusPanels')
 assert.match(app('res/xml/schedule_widget.xml'),/android:previewLayout="@layout\/widget_preview"/)
 assert.match(preview,/i莞大 · 下一项/)
 assert.equal((preview.match(/android:layout_weight=/g)||[]).length,4)
 assert.doesNotMatch(preview,/\d+:\d+|学号|账号|课程名称|教室号|@\+id\/(?:course_title|lesson_time)/)
 assert.match(guide,/双指捏合桌面[\s\S]*?「搜索」，选「安卓小部件」[\s\S]*?i莞大 · 下一项/)
 assert.match(guide,/重新请求[\s\S]*?回到桌面[\s\S]*?ui\.retryWidget\(\)/)
 assert.match(source,/if\(replace&&panelKey\.startsWith\("widgetHelp\|"\)\)stopWidgetPin\(\)/)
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
 assert.match(guide,/"widget-live"[\s\S]*?liveRegion = LiveRegionMode.Polite/)
 const rows=kt('CampusRows')
 assert.match(rows,/widget && action == "pinWidget" && next\?\.optString\("action"\) == "refreshWidget" -> \{ n = 2; "buttons" \}/)
 assert.match(rows,/"buttons" -> CampusControls.Actions\(ui, entries\)/)
 const controls=kt('CampusControls')
 const actions=controls.slice(controls.indexOf('fun Actions('),controls.indexOf('fun WidgetLinks('))
 assert.match(actions,/chunked\(2\)[\s\S]*?"pinWidget" -> "plus"[\s\S]*?"refreshWidget" -> "refresh-cw"/)
 assert.match(actions,/IwAction\(ui, label, glyph,[\s\S]*ui.send\(code\)/)
 assert.doesNotMatch(actions,/maxLines|ellipsize|TextOverflow|clipToBounds/)
 assert.match(source,/"refreshWidget"\.equals\(action\)[\s\S]*?host\.refreshWidget\(true\)/)
 assert.match(java('MainActivity'),/window\.gkRefreshWidget&&window\.gkRefreshWidget\(\)/)
 assert.match(java('MainActivity'),/if\(ready\)refreshWidget\(false\)/)
 assert.match(widget,/clock\(c,week\.nextChange\)/)
 assert.match(widget,/onDisabled\(Context c\)\{pendingBindings=null;clock\(c,0\);retry\(c,false\);\}/)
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
 assert.match(kt('SchedulePreview'),/Image\(image, "分享图片预览/)
 assert.doesNotMatch(kt('SchedulePreview'),/分享课表预览/)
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
 assert.match(kt('CampusRows'),/"actions" -> CampusControls.Actions/)
 assert.match(kt('DashboardPages'),/editAction/)
 assert.match(kt('ServiceRowsGrades'),/creditPoint/)
 assert.match(kt('CampusRows'),/analysis-summary/)
})

test('安卓 PDF 手势区分单指翻页和多指缩放，可通过辅助功能与键盘翻页',()=>{
 const pdf=kt('OutlinePdf')
 assert.match(pdf,/detectTransformGestures[\s\S]*?detectTapGestures\(onDoubleTap/)
 assert.match(pdf,/var single = zoom <= 1f[\s\S]*event.changes.size != 1 \|\| zoom > 1f\) single = false[\s\S]*if \(single && !change.pressed/)
 assert.match(pdf,/!prepared \|\| page \+ step !in 0 until count/)
 assert.match(pdf,/CustomAccessibilityAction\(back\).*turn\(-1\)/)
 assert.match(pdf,/CustomAccessibilityAction\(forward\).*turn\(1\)/)
 assert.match(pdf,/Key.PageDown -> turn\(1\)[\s\S]*Key.PageUp -> turn\(-1\)/)
})

test('安卓导航采用带标签的 Mochi TabBar，底图、点击和遮挡互相独立',()=>{
 const dock=kt('CampusRoot')
 for(const label of ['首页','课表','教务','我的']) assert.ok(dock.includes('tab("'+label+'"'))
 assert.match(dock,/MochiTabItem\(label = label\)[\s\S]*?Image\(painterResource\(res\)/)
 assert.match(dock,/LocalMochiBackdrop provides glass\) \{\s*Dock\(\)/)
 assert.match(dock,/MochiTabBar\([\s\S]*?if \(index in ui.tabs.indices && visible && !covered\) ui.send\("tab:" \+ ui.tabs\[index\]\)/)
 assert.doesNotMatch(dock,/drawBitmapMesh|drawToBitmap|PixelCopy|setFocusable\(false\)/)
})

test('安卓账户只接收展示行，成绩保留分项入口、独立勾选与可收起的分析明细',()=>{
 const profile=kt('DashboardCenters'),panels=kt('ServiceRowsGrades'),study=kt('CampusRows'),bridge=read('web/native.js')
 const centers=read('web/centers.js')
 assert.match(bridge,/GKCenters\.profile\(\)/)
 for(const key of ['profile-account','profile-term','profile-stats','analysis-summary','analysis-meta']){
  assert.ok((key.startsWith('profile-')?centers:bridge).includes(key),key)
  assert.ok((key.startsWith('profile-')?profile:study).includes(key),key)
 }
 assert.match(profile,/val personal = tab == "me"/)
 assert.doesNotMatch(profile,/getSharedPreferences|studentId|studentName|CookieManager|CampusSync/)
 assert.match(profile,/dashTap\(ui, action, dashJoin\(title, sub, value\)/)
 assert.match(panels,/!preview && row.optBoolean\("selectable"\) && id >= 0/)
 assert.match(panels,/onValueChange = \{ checked -> ui.field\(grade.id, if \(checked\) "1" else "0"\)/)
 assert.match(panels,/ServiceButton\(ui, grade.row,[\s\S]*if \(grade.selectable\) GradeCheck\(ui, grade\)/)
 assert.match(kt('ServiceRows'),/action.startsWith\("nativeExpand:"\)[\s\S]*?item.optBoolean\("open"\) -> "chevron-up"/)
})
test('安卓校历周次、教务同步双按钮和关于入口保留原动作与独立图标',()=>{
 const panels=kt('ServiceRows'),bridge=read('web/native.js')
 const context=vm.createContext({})
 context.window=context
 for(const name of ['icons','symbols'])vm.runInContext(read('web/'+name+'.js'),context)
 const actionGroups=[['aboutSite','aboutGitHub','aboutGitee','aboutFeedback']]
 const sync=read('web/sync-ui.js')
 const panel=sync.slice(sync.indexOf('function panel(){'),sync.indexOf('function redraw(){'))
 for(const [current,linked,action,title,expired=false] of [
  [null,false,'syncNow','登录并同步'],[null,true,'syncNow','立即同步'],
  [null,true,'syncNow','登录并同步',true],
  [{phase:'schedule'},true,'syncStop','取消同步'],[{phase:'changes'},true,'syncStop','停止核对']
 ]){
  let group
  vm.runInNewContext(panel+'\npanel()',{
   current,db:{},t:{id:'fixture'},E:String,brief:()=>'',entry:()=>null,active:()=>linked,loginExpired:()=>expired,show:()=>{},
   actionGrid:(key,entries)=>{assert.equal(key,'sync-actions');group=Array.from(entries,([id,,name])=>[id,name]);return ''}
  })
  assert.deepEqual(group,[[action,title],['syncOfficial','校方调停课']])
  actionGroups.push(group.map(([id])=>id))
 }
 for(const actions of actionGroups){
  const choices=actions.map(action=>({action}))
  context.GKSymbols.screen({rows:[{type:'tiles',choices}]})
  assert.equal(new Set(choices.map(c=>c.glyph)).size,actions.length)
  assert.deepEqual(actions,choices.map(c=>c.action))
  for(const c of choices){assert.ok(context.GKIcons[c.glyph]);assert.notEqual(c.glyph,'grid-2x2')}
 }
 assert.match(panels,/if \(action.startsWith\("studyWeek:"\)\) "看课表"/)
 assert.match(java('Glyph'),/static int id\(Context c,String glyph\)[\s\S]*?getIdentifier\(name,"drawable"[\s\S]*?R.drawable.gk_grid_2x2/)
 assert.doesNotMatch(java('Glyph'),/android.widget|ImageView|TextView|NativeUI|setCompoundDrawables/)
 for(const name of ['CampusControls','CampusDesign'])assert.match(kt(name),/Glyph.id\(context, name\)/)
 assert.match(kt('ServiceRowsChoices'),/type == "tiles" -> if \(width \/ scale >= 720f\) 4 else if \(width \/ scale >= 256f\) 2 else 1[\s\S]*ServiceRowRules.columns\(count, capacity, width\)/)
 const update=bridge.slice(bridge.indexOf("else if(modal==='version')"),bridge.indexOf("else if(modal==='dataTools')"))
 assert.match(update,/block\('inline','安装包校验','','versionHash','查看 SHA-256'\)/)
 assert.doesNotMatch(update,/打开官网|'versions'|'aboutSite'/)
 assert.match(kt('CampusControls'),/val label = item.optString\("title"\)/)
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
 assert.equal(c.GKCenters.school().actionLabel,'搜索教务服务')
 assert.ok(origin['profile-account'].guest)
 assert.equal(origin['profile-account'].action,'syncNow')
 assert.equal(origin['profile-account'].editAction,'centerEdit')
 assert.equal(origin['profile-account'].customAvatar,false)
 assert.equal(origin['profile-stats'],undefined)
 assert.equal(origin['profile-report'],undefined)
 assert.ok(school['school-overview'].progress<0)
 const checkAnalysis=page=>{
  const overview=page['school-overview']
  assert.ok(!overview.action&&!overview.actionLabel)
  assert.deepEqual(Array.from(overview.choices,x=>x.title),['平均学分绩点','加权平均分','已修学分'])
  assert.deepEqual(Array.from(overview.choices,x=>x.action),['study:grade','study:grade','study:completion'])
 }
 checkAnalysis(school)
 assert.ok(school['school-overview'].choices.every(item=>!/\d/.test(item.value)))
 assert.ok(!school['school-overview'].choices[2].required)
 assert.equal(school['school-trend'],undefined)
 assert.equal(school['school-tasks'],undefined)
 const shortcuts=[
  ['课程成绩','study:grade'],['等级考试','study:level'],['教学大纲','outline'],['学业进度','study:completion']
 ]
 assert.deepEqual(Array.from(school['school-major'].choices,x=>[x.title,x.action]),shortcuts)
 const services=school['school-services']
 assert.equal(services.type,'tiles')
 assert.deepEqual(Array.from(services.choices,x=>x.action),['study:classroom','study:exam','study:attendance',
  'calendarInfo','schoolGroup:enrollment','schoolGroup:graduation','allServices'])
 assert.equal(services.choices.at(-1).action,c.GKCenters.school().action)
 for(const choice of services.choices)assert.ok(choice.title&&choice.symbol&&c.GKIcons[choice.glyph])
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
 c.GKStudyUI.academicContext=()=>({grades:[{}]})
 const terms=[{term:'2025-2026-1',gpa:3.2}]
 c.GKAcademics.trend=()=>terms
 c.GKAcademics.build=()=>({gpa:3.3,weighted:85.25,earned:42,required:145.5,items:[
  {title:'成绩已更新',action:'academic:analysis',glyph:'chart-column'},
  {title:'测试考试安排',action:'study:exam',glyph:'calendar-days'}
 ]})
 const active=rows('school')
 checkAnalysis(active)
 assert.deepEqual(Array.from(active['school-overview'].choices,x=>x.value),['3.300','85.25','42'])
 assert.equal(active['school-overview'].choices[2].required,'145.5')
 assert.equal(active['school-overview'].progress,42/145.5)
 assert.equal(active['school-trend'],undefined)
 terms.push({term:'2025-2026-2',gpa:null},{term:'2026-2027-1',gpa:0})
 const trend=rows('school')['school-trend']
 assert.equal(trend.action,'academic:history')
 assert.deepEqual(Array.from(trend.choices,x=>[x.title,x.sub,x.value]),[
  ['2025-2026-1','2025·1','3.200'],['2026-2027-1','2026·1','0.000']])
 assert.equal(active['school-tasks'],undefined)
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


test('安卓学期报告和学业规划 · 图表、选项、数值与操作路径',()=>{
 const charts=kt('DashboardCharts'),centers=kt('DashboardCenters'),home=kt('DashboardPages')
 assert.match(home,/if \(action.isNotEmpty\(\)\)[\s\S]*?model.ds\("actionLabel"\), "search", iconOnly = true[\s\S]*?ui.send\(action\)/)
 assert.match(centers,/"school-major", "school-services" -> CenterGroup\(ui, row, width, true\)/)
 assert.match(centers,/"school-tasks" -> CenterGroup\(ui, row, width, false\)/)
 assert.match(centers,/"school-trend" -> SchoolTrend\(ui, row\)/)
 assert.doesNotMatch(centers,/暂无可显示的事项|school-plans|school-common|school-business/)
 assert.match(centers,/item.optBoolean\("customAvatar"\)/)
 assert.match(kt('CampusSettings'),/ui.field\(field.optInt\("id"\), option.optString\("value"\)\)/)
 const totals=centers.slice(centers.indexOf('if (choices.isNotEmpty())',centers.indexOf('fun DashboardSemester')))
 assert.doesNotMatch(totals,/iwTap|dashTap|ui.send\(/)
 assert.match(totals,/ServiceStatsBand\(ui, group, columns, false, false\)/)
 assert.match(kt('ServiceRows'),/val spoken = serviceLabel\(label, value\)[\s\S]*?contentDescription = spoken/)
 assert.match(centers,/DashboardSemester\(ui, row, find\("profile-stats"\)\)[\s\S]*?CenterEntry\(ui, report,[\s\S]*?else if \(fallback.isNotEmpty\(\)\)/)
 assert.match(centers,/不代表实际出勤/)
 assert.match(centers,/alignBy\(LastBaseline\)[\s\S]*?SchoolMeasure\(ui, metric/)
 assert.match(centers,/semantics\(mergeDescendants = true\) \{\s*contentDescription = dashJoin\(title, dashboardSpoken\(amount\)\)/)
 assert.match(kt('CampusControls'),/optBoolean\("decimal"\) -> KeyboardType.Decimal/)
 assert.match(charts,/liveRegion = LiveRegionMode.Polite/)
 assert.match(charts,/amount != "—"\) DashProgress/)
 assert.match(charts,/ReportHeat\(ui, rows,[\s\S]*Color.luminance\(fill\)/)
 for(const key of ['report-heat','report-free','report-courses','report-history','report-days','report-weeks','academic-gpa','academic-average'])
  assert.ok(charts.includes('"'+key+'"'),key)
})

test('安卓平板首页保留双栏独立滚动，手机窄屏单列表，首页工具沿用共享动作',()=>{
 const agenda=kt('DashboardPages')
 assert.equal(agenda.match(/rememberLazyListState\(\)/g)?.length,2)
 assert.match(agenda,/DashboardRules.split\(maxWidth.value, scale\)/)
 assert.match(agenda,/if \(beside\) title\(\) else if \(wide\) Spacer/)
 assert.match(agenda,/if \(split\) LazyColumn[\s\S]*state = secondary/)
 assert.match(agenda,/if \(expanded && expanding\)[\s\S]*?timeline.animateScrollToItem[\s\S]*?else timeline.scrollToItem/)
 assert.match(agenda,/ui.send\("homeTable"\)/)
 assert.match(agenda,/home.ds\("syncAction"\)|home\?\.ds\("syncAction"\)/)
 assert.match(agenda,/ui.send\("settings"\)/)
 assert.match(agenda,/ServiceChoices\(ui, row\)/)
 assert.doesNotMatch(agenda,/AndroidView|setOnTouchListener|PixelCopy/)
})

test('安卓游客课表 · 提示与分栏只显示一个入口，日课表保留明细',()=>{
 const week=kt('SchedulePage')
 const heading=week.slice(week.indexOf('private fun ScheduleHeading'),week.indexOf('private fun SyncNotice'))
 assert.match(heading,/val center = week.optJSONArray\("boards"\)\?\.optJSONObject\(1\)/)
 assert.match(heading,/val busy = week.optBoolean\("busy"\)/)
 assert.match(heading,/if \(sync\)[\s\S]*?ui.send\("syncMain"\)/)
 const sync=heading.match(/val sync = (.*)/)[1]
 assert.match(week,/if \(welcome \|\| demo\)[\s\S]*ui.send\("syncMain"\)[\s\S]*ui.send\("syncPanel"\)[\s\S]*ui.send\("dismissWelcome"\)/)
 assert.match(week,/if \(login\) IwAction\(ui, "登录教务"[\s\S]*?ui.send\("syncMain"\)/)
 assert.match(week,/for \(row in model.scheduleItems\("rows"\)\)[\s\S]*?else -> ServiceCell\(ui, row\)/)
 // Evaluate the actual Kotlin boolean expressions, whose syntax is also valid JavaScript.
 const split=week.match(/val split = (.*)/)[1]
 const sidebar=week.match(/val sidebarLogin = (.*\n +.*)/)[1]
 const banner=week.match(/val banner = (.*\n +.*)/)[1]
 for(let mask=0;mask<64;mask++){
  const flags={demo:!!(mask&1),welcome:!!(mask&8),problem:!!(mask&16),busy:!!(mask&32)}
  const env={wide:!!(mask&2),daily:!!(mask&4),center:{},busy:flags.busy,week:{optBoolean:key=>flags[key]}}
  env.split=vm.runInNewContext(split,env)
  env.sidebarLogin=vm.runInNewContext(sidebar,env)
  assert.equal(env.sidebarLogin,flags.demo&&env.wide&&!env.daily&&!flags.welcome&&!flags.problem&&!flags.busy)
  const toolbar=vm.runInNewContext(sync,env)
  assert.equal(toolbar,!flags.demo&&!flags.busy)
  if(flags.demo||flags.busy)assert.equal(Number(toolbar)+Number(env.sidebarLogin)+Number(vm.runInNewContext(banner,env)),1)
  assert.equal(vm.runInNewContext(sync,{...env,center:null}),true)
 }
})

test('安卓首页 · 日期、教学周和学期按可用宽度独立换行',()=>{
 const home=kt('DashboardPages'),center=kt('DashboardCenters')
 assert.match(home,/val day = home.ds\("dateLabel"\)[\s\S]*val week = home.ds\("weekLabel"\)[\s\S]*val term = home.ds\("term"\)/)
 assert.match(home,/DashPair\(day, week,[\s\S]*DashPair\(term, if \(showState\) sync else ""/)
 assert.match(center,/measure.measure\([\s\S]*?width\(a, leftSize\) \+ width\(b, rightSize\) \+ space <= constraints.maxWidth[\s\S]*?alignByBaseline\(\)[\s\S]*?else Column/)
})

test('安卓首屏 · 概览各指标独立可点，仅在毕业要求有值时显示学分目标',()=>{
 const school=kt('DashboardCenters'),home=kt('DashboardPages')
 assert.match(home,/DashboardRules.hintsOnly\([\s\S]*if \(!hints\) IwText\(value/)
 assert.match(home,/!value.isFinite\(\) \|\| value < 0\) return/)
 const overview=school.slice(school.indexOf('private fun SchoolOverview'),school.indexOf('private fun SchoolMeasure'))
 const metric=school.slice(school.indexOf('private fun SchoolMeasure'),school.indexOf('fun DashboardSemester'))
 assert.match(overview,/metrics\.getOrNull\(2\)\?\.ds\("required"\)[\s\S]*?if \(required\.isNotBlank\(\)\)[\s\S]*?DashProgress\(progress,[\s\S]*?毕业要求 \$required 学分/)
 assert.doesNotMatch(overview,/IwAction|actionLabel/)
 assert.match(metric,/\.dashTap\(ui, item.ds\("action"\), "查看\$title"\)/)
 assert.match(metric,/DashPair\(title, amount, 13, 22,/)
 assert.match(school,/it !in listOf\("同步课表和调停课", "已同步"\)/)
})

test('安卓 JVM · 窄屏和大字自动换列，缺失统计与零值分开，图表整列可见',t=>{
 const {spawnSync}=require('node:child_process'),os=require('node:os')
 const bin=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const probe=spawnSync(bin('javac'),['-version'],{encoding:'utf8'})
 if(probe.error?.code==='ENOENT'){t.skip('需要安装 JDK 或设置 JAVA_HOME');return}
 assert.equal(probe.status,0,probe.stderr)
 const program=`package app.guanke.campus;
import java.util.*;
import static java.util.Arrays.asList;
import static app.guanke.campus.DashboardRules.*;
import static app.guanke.campus.ServiceRowRules.gradeColumns;

public class LayoutFixture {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args){
        check(hintsOnly(asList("—",""),asList("查看成绩","待查")));
        check(!hintsOnly(asList(),asList()));
        check(!hintsOnly(asList("—","0"),asList("查看成绩","已修")));
        check(!hintsOnly(asList("—","—"),asList("查看成绩","")));
        check(!hintsOnly(asList("—"),asList()));
        List<String> blank=asList("—","—","— / —");String analysis="academic:analysis";
        check(queriesOnly(blank,analysis,"请查询",-1));
        check(queriesOnly(asList("—","—","—"),analysis,"登录教务后查看",-1));
        check(!queriesOnly(asList("—","—"),analysis,"请查询",-1));
        check(!queriesOnly(blank,analysis,"",-1)&&!queriesOnly(blank,analysis,"请查询",0));
        check(!queriesOnly(blank,"","请查询",-1));
        check("待查询 / 145.5".equals(spokenValue("— / 145.5")));
        check("0 / 待查询".equals(spokenValue("0 / —")));
        for(String value:new String[]{"0","3.300","0 / 145.5","— / 145.5","45 / —"}){
            check(!queriesOnly(asList("—","—",value),analysis,"上次结果",-1));
            check(!queriesOnly(asList("—",value,"—"),analysis,"请查询",-1));
            check(!queriesOnly(asList(value,"—","—"),analysis,"请查询",-1));
        }
        check(ServiceRowRules.validEdits(3,asList("compareEdit:0","compareEdit:1","compareEdit:2")));
        check(!ServiceRowRules.validEdits(2,asList("compareEdit:1","compareEdit:0")));
        check(!ServiceRowRules.validEdits(3,asList("compareEdit:0","compareEdit:1")));
        for(int phone:new int[]{320,360,390,430})check(gradeColumns(phone-44,1)==2);
        check(gradeColumns(220,1)==1&&gradeColumns(276,1.4f)==2&&gradeColumns(316,1.5f)==2&&gradeColumns(276,2f)==1&&gradeColumns(535,2)==2);
        for(boolean shortcuts:new boolean[]{false,true}){
            check(columns(330,shortcuts)==4&&columns(800-44,shortcuts)==4);
            check(columns((320-30)/1.6f,shortcuts)==2);
            check(columns(109,shortcuts)==1);
        }
        check(columns(237,false)==4&&columns(237,true)==2);
        // Use the actual container after subtracting both gaps. A value must
        // fit at the common font size, or the complete set changes layout.
        for (int scale:new int[]{1,2,3}) {
            int[] floor={55*scale,65*scale,105*scale},ideal={97*scale,75*scale,105*scale};
            for(int available=210*scale;available<=375*scale;available++) {
                int[] band=ServiceRowRules.statWidths(available,floor,ideal);
                if(available<225*scale){check(band.length==0);continue;}
                check(band.length==3 && band[0]+band[1]+band[2]==available);
                for(int i=0;i<3;i++)check(band[i]>=(available>=277*scale?ideal[i]:floor[i]));
            }
        }
        check(!split(390,1)&&split(768,1)&&!split(768,1.65f)&&split(1090,1.8f));
        check(!besideDock(false,800,1)&&!besideDock(true,139,1)&&besideDock(true,140,1));
        check(!besideDock(true,210,1.8f)&&besideDock(true,300,2f));
        for(int count:new int[]{7,16,20,30}){
            for(int viewport:new int[]{260,288,319,330,509,742,1000}){
                for(int minimum:new int[]{16,20,23,32,43,68}){
                    float cell=chartColumn(viewport,minimum,count);
                    check(cell*count>=viewport-.001f&&cell>=minimum);
                    check(Math.abs(cell*Math.min(viewport/minimum,count)-viewport)<.001f);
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
  const compile=spawnSync(bin('javac'),['--release','8','-encoding','UTF-8','-d',dir,name,...['DashboardRules','ServiceRowRules'].map(n=>path.join(root,'android/app/src/main/java/app/guanke/campus',n+'.java'))],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.error?.message||compile.stderr)
  const run=spawnSync(bin('java'),['-cp',dir,'app.guanke.campus.LayoutFixture'],{encoding:'utf8',timeout:15000})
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
