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
