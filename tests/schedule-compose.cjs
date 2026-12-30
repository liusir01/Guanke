'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const vm = require('node:vm')
const {spawnSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const android = 'android/app/src/main/'
const campus = 'app/guanke/campus/'
const kt = file => read(android + 'kotlin/' + campus + 'Schedule' + file + '.kt')
const page = kt('Page'), board = kt('Board'), pager = kt('Pager'), tile = kt('Tile')
const preview = kt('Preview'), special = kt('Special'), paper = kt('EditorPaper'), colors = kt('EditorColors')
const window = {}
vm.runInNewContext(read('web/grid.js'), {window})
const grid = window.GKGrid

test('Compose 课表 · 主页面、日课表、平板、预览和工具没有复用旧 View 层', () => {
  const all = [page, board, pager, tile, preview, special, paper, colors].join('\n')
  assert.doesNotMatch(all, /\b(AndroidView|WebView|WeekPager|TermViews|PaperTray|GridEditor|EventTile)\b/)
  for (const action of ['weeks', 'view:week', 'view:day', 'tableMenu', 'syncMain',
    'syncPanel', 'dismissWelcome', 'changes', 'sideDay:', 'study:classroom', 'add']) {
    assert.ok(page.includes('"' + action + '"'), action)
  }
  assert.match(page, /MochiSegmentedControl\(/)
  assert.match(page, /ServiceChoices\(ui, row\)/)
  assert.match(page, /ServiceCell\(ui, row\)/)
  assert.match(page, /"timeline"[\s\S]*?"editAction"[\s\S]*?ui\.send\(edit\)/)
  assert.match(page, /val sync = center == null \|\| !week\.optBoolean\("demo"\) && !busy/)
  for (const type of ['weekPicker','weekPreview','freeChart','freeRanges','preview','paperPreview','figure'])
    assert.ok(special.includes('"' + type + '"'), type)
  assert.match(special, /bringIntoView\(\)/)
  assert.match(special, /"terms"[\s\S]*?"today"/)
  assert.match(special, /cells\.optBoolean\(n\)/)
  assert.match(preview, /raw\.length > 810000/)
  assert.match(preview, /outWidth !in 1\.\.1050 \|\| options\.outHeight !in 1\.\.2250/)
  assert.match(preview, /detectTransformGestures/)
  assert.match(preview, /detectTapGestures\(onDoubleTap/)
  assert.match(preview, /ScheduleBoard\(ui, grid, split = false, active = false/)
  assert.match(preview, /ScheduleTile\(ui, spec, cell, thin = false, active = false/)
})

test('Compose 课表 · 返回本周只在周次选择页出现，日视图同时恢复今天', () => {
  const heading = page.slice(page.indexOf('private fun ScheduleHeading('), page.indexOf('private fun SyncNotice('))
  assert.match(heading, /ui\.send\("weeks"\)/)
  assert.doesNotMatch(heading, /canToday|回到今天|ui\.send\("today"\)/)
  assert.match(special, /if \(current > 0\) IwAction\(ui, "回到本周"[\s\S]*?ui\.send\("today"\)/)
  const handler = read('web/app.js').match(/case 'today':([^\n]+)/)[1]
  for (const view of ['day', 'week']) for (const w of [4, 7]) {
    const state = {view, w, d: 1, t: {count: 18}, actual: () => 4,
      today: () => '2026-09-24', day: date => new Date(date).getUTCDay(), finish: () => true}
    assert.equal(vm.runInNewContext('(function(){' + handler + '})()', state), true)
    assert.deepEqual([state.view, state.w, state.d], [view, 4, 4])
  }
})

test('Compose 课表菜单 · 仅在侧栏或变动横幅已经提供入口时移除对应动作', () => {
  const scene = read(android + 'kotlin/' + campus + 'CampusRoot.kt')
  const menu = scene.slice(scene.indexOf('private fun tableActions'), scene.indexOf('fun cover('))
  assert.match(menu, /!panel\.optString\("key"\)\.startsWith\("tableMenu\|"\)\) return panel/)
  assert.match(menu, /val copy = JSONObject\(panel.toString\(\)\)[\s\S]*?copy\.optJSONArray\("rows"\)[\s\S]*?downTo 0[\s\S]*?return copy/)
  const remove = menu.match(/if \((.+)\) choices.remove\(i\)/)[1]
  assert.match(scene, /val split = spot.wide && week != null && !week.optBoolean\("daily"\)[\s\S]*?optJSONObject\(1\) != null/)
  assert.match(scene, /val changeVisible = !week\?\.optJSONArray\("boards"\)\?\.optJSONObject\(1\)\?\.optString\("change"\)\.isNullOrEmpty\(\)/)
  assert.match(scene, /remember\(panel, split, changeVisible\) \{ tableActions\(panel, split, changeVisible\) \}/)
  assert.match(page, /val changes = center.optString\("change"\)\s*if \(changes.isNotEmpty\(\)\)[\s\S]*?ui.send\("changes"\)/)
  assert.match(page, /if \(split\) \{\s*ScheduleInspector[\s\S]*?IwAction\(ui, "添加安排"[\s\S]*?ui.send\("add"\)/)
  const bridge = read('web/native.js')
  const table = bridge.slice(bridge.indexOf("else if(modal==='tableMenu')"), bridge.indexOf("else if(title==='选择教学周'"))
  const actions = Array.from(table.matchAll(/\['[^']+','([^']+)','',\d+\]/g), m=>m[1])
  assert.deepEqual(actions,['add','free','changes','weekImage'])
  for (const split of [false,true]) for (const changeVisible of [false,true]) {
    const shown = actions.filter(action=>!vm.runInNewContext(remove, {split,changeVisible,action}))
    const accessible = [...shown,...(split?['add']:[]),...(changeVisible?['changes']:[])]
    assert.deepEqual(accessible.sort(), [...actions].sort())
  }
})

test('Compose 换周 · 多指中止、纵向让行、最多一次提交，桥接超时或模型变化会解除锁定', () => {
  assert.match(pager, /key\(week\.optString\("term"\), daily, center\.optString\("action"\), previous, next, width\)/)
  assert.match(pager, /changes\.singleOrNull\(\) \?: break/)
  const drag = pager.slice(pager.indexOf('awaitEachGesture {'), pager.indexOf('val centerGrid'))
  assert.match(drag, /awaitFirstDown\(requireUnconsumed = false, pass = PointerEventPass\.Initial\)/)
  assert.match(drag, /while \(true\) \{[\s\S]*?awaitPointerEvent\(PointerEventPass\.Initial\)/)
  assert.doesNotMatch(drag, /awaitPointerEvent\(\)|PointerEventPass\.Main/)
  assert.match(drag, /horizontal = true\s*\}\s*pointer\.consume\(\)/)
  assert.match(pager, /abs\(dx\) <= abs\(dy\) \* 1\.12f/)
  assert.match(pager, /TimetableMetrics\.target\([\s\S]*?!released, previous\.isNotEmpty\(\), next\.isNotEmpty\(\)/)
  assert.equal((pager.match(/ui\.send\(/g) || []).length, 1)
  assert.match(pager, /ui\.send\([\s\S]*?delay\(1200\)[\s\S]*?finally\s*\{\s*offset = 0f\s*settling = null/)
  assert.match(pager, /centerGrid\.height\.toDp\(\)/)
  assert.match(pager, /graphicsLayer \{\s*translationX/)
  assert.match(board, /bands\.periodAt\(point\.y\)/)
  assert.match(board, /CustomAccessibilityAction\("第 \$period 节添加安排"/)
  assert.match(board, /cards\.any[\s\S]*?period in it\.optInt\("first"\)\.\.it\.optInt\("last"\)/)
})

test('图表 · 七个整数均分仍按学期显示，只有七天的课时图使用星期和节数', () => {
  const study = read('web/study-ui.js')
  const source = study.slice(study.indexOf('function figures(type)'), study.indexOf('function rooms(s)'))
  const figure = vm.runInNewContext('(' + source + ')', {
    gradeList: Array.from({length:7}, (_, i) => ({row:{term:'学期' + (i + 1)}, mark:85})),
    GKStudy: { gradeGroups:(rows, key) => rows.map(row => ({title:key(row), weighted:row.mark, markRows:1})) },
    fmt:String
  })('grade')
  assert.equal(figure.title, '学期加权均分')
  assert.equal(figure.type, 'figure')
  assert.equal(figure.choices.length, 7)
  assert.ok(figure.choices.every(x => x.value === '85' && x.progress === .85))
  const bridge = read('web/native.js')
  const ids = bridge.slice(bridge.lastIndexOf('const counts=new Map()', bridge.indexOf('const grades=nodes.filter')),
    bridge.indexOf('const grades=nodes.filter')).trim().replace(/\}$/, '')
  vm.runInNewContext(ids, {nodes:[figure]})
  assert.equal(figure.rowKey, 'figure-0')
  assert.match(bridge, /weekHistogram[\s\S]*?type:'figure',title:'每天的上课节数'/)
  assert.match(special, /if \(item\.optString\("title"\) != "每天的上课节数"\) return null/)
  assert.match(special, /if \(days\.length\(\) != 7\) return null[\s\S]*?toIntOrNull\(\) \?: return null/)
  assert.match(special, /val load = dailyCourseLoad\(item\)\s+if \(load == null\) DashboardFigure\(ui, item\)/)
  const charts = read(android + 'kotlin/' + campus + 'DashboardCharts.kt')
  assert.match(charts, /else -> rows\.forEach \{ ReportLine\(ui, it\) \}/)
  assert.match(charts, /DashProgress\(item\.optDouble\("progress"/)
})

test('课间和日程 · 按星期传来的非时间顺序不能影响坐标，合并卡保留真实时段及冲突性质', () => {
  const times = Array.from({length: 11}, (_, n) => {
    const hour = String(8 + n).padStart(2, '0')
    return [hour + ':00', hour + ':45']
  })
  const event = (day, begin, end, name = '活动') => ({day, event:true, begin, end, name, kind:'日程'})
  const layout = grid.placements([
    event(1, '20:00', '21:00'), event(2,'07:00','07:30'), event(3,'08:45','09:00'),
    event(3,'08:03','08:21','甲'), event(3,'08:21','08:43','乙'),
    {day:4, first:1, last:2, begin:'08:00', end:'09:45', name:'课程'},
    event(4,'08:10','08:20','复习'), event(4,'08:50','08:55')
  ], times)
  assert.deepEqual(Array.from(layout.gaps, row => row.after), [11, 0, 1])
  assert.deepEqual(Array.from(layout.cells, row => row.count), [1, 1, 3])
  assert.equal(grid.slotFlag(layout.cells[2]), '3 项冲突')
  assert.equal(grid.slotTitle(layout.cells[2], x => x.name), '课程')
  assert.match(board, /val gaps = board\.scheduleItems\("gaps"\)\.filter[\s\S]*?bands\.insert\([\s\S]*?for \(gap in gaps\)/)
  assert.match(board, /bands\.segmentEnd\(day, start, last\)/)
  assert.match(tile, /if \(cell\.continuation\) target = target\.clearAndSetSemantics/)
  assert.match(tile, /val event = cell\.span == 0 \|\| card\.hasScheduleEvent\(\)/)
  assert.match(tile, /if \(event\) \{[\s\S]*?"×\$many"[\s\S]*?flag = text\(visible, clock/)
  assert.match(tile, /val padding = if \(event\) 0 else/)
  assert.match(tile, /val safe = max\(1, width - s\.px\(4\)\)/)
  assert.match(tile, /description[\s\S]*?"time"[\s\S]*?contentDescription = description/)
  assert.match(tile, /ui\.send\(action\)/)
})

test('壁纸草稿与课程颜色 · 遵循实际配置取值，只有确认后才提交并保留本地照片事务', () => {
  const style = grid.normalize(null)
  const wall = grid.rows(style, true, 'wall')
  assert.equal(wall[0].type, 'paperPreview')
  assert.deepEqual(Array.from(wall.filter(x => x.type === 'slider'), x => [x.action, x.min, x.max]),
    [['grid:veil:',0,100],['grid:fill:',60,100]])
  assert.equal(grid.change(style, 'fill', '59'), null)
  assert.equal(grid.change(style, 'veil', '101'), null)
  assert.match(paper, /BackHandler[\s\S]*?cancel\(\)/)
  assert.match(paper, /grid:paperCancel/)
  assert.match(paper, /enabled = !saving && !missing && !confirm/)
  assert.match(paper, /ui\.send\("grid:paperApply"\)/)
  assert.match(paper, /onValueChangeFinished = \{[\s\S]*?ui\.send\(action \+ state\.intValue\)/)
  assert.match(paper, /ui\.wallpaper\.pick\(\)/)
  assert.match(paper, /ui\.wallpaper\.remove\(\)/)
  assert.match(paper, /mochiBackdropSource\(paper\)/)
  assert.match(paper, /LocalMochiBackdrop provides paper/)
  assert.match(tile, /draftFill\.value/)
  assert.doesNotMatch(paper, /(?:Uri|File|BitmapFactory|Base64|confirmDraft|cancelDraft)/)
  assert.equal(grid.change(style, 'color', '7', '0a00ff').colors[7], '0A00FF')
  assert.equal(grid.change(style, 'color', '8', 'abcdef'), null)
  assert.equal(grid.change(style, 'color', '0', 'xyzabc'), null)
  assert.match(colors, /MochiTextField\(/)
  assert.match(colors, /MochiSlider\(/)
  assert.match(colors, /if \(valid\)[\s\S]*?ui\.send\("grid:color:\$index:/)
})

const exe = name => process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', name) : name
test('JVM 几何与手势 · 五天和七天全像素边界，4096 种课间组合，取消、反向甩动及首末周', t => {
  if (spawnSync(exe('javac'), ['-version'], {encoding:'utf8'}).error?.code === 'ENOENT')
    return t.skip('requires javac')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schedule-compose-'))
  const java = name => path.join(root, android, 'java', campus, name + '.java')
  try {
    const file = path.join(dir, 'ScheduleSpecTest.java')
    fs.writeFileSync(file, 'package app.guanke.campus;\n' + [
      'final class ScheduleSpecTest {',
      '  static void ok(boolean b) { if (!b) throw new AssertionError(); }',
      '  public static void main(String[] ignored) {',
      '    for (int days : new int[]{5,7}) {',
      '      for (int width : new int[]{301,355,389,552,917,1201,1955}) for (int side : new int[]{38,51,74}) {',
      '        ok(TimetableMetrics.dayAt(side-1,width,side,days)==0);',
      '        ok(TimetableMetrics.dayAt(width,width,side,days)==0);',
      '        for (int d=1;d<=days;d++) for (int x=TimetableMetrics.edge(width,side,days,d-1);x<TimetableMetrics.edge(width,side,days,d);x++)',
      '          ok(TimetableMetrics.dayAt(x+.5f,width,side,days)==d);',
      '      }',
      '      for (int mask=0;mask<4096;mask++){',
      '        TimetableBands b=new TimetableBands(days,54,53,50);',
      '        for (int i=11;i>=0;i--) if ((mask & (1<<i))!=0) {',
      '          ok(b.insert(1,i)); ok(b.insert(days,i)); ok(!b.insert(1,i));',
      '        }',
      '        ok(b.bottom()==54+11*53+Integer.bitCount(mask)*50);',
      '        int y=54;',
      '        for(int i=0;i<=11;i++){',
      '          ok(b.gapTop(i)==y);',
      '          if((mask & (1<<i))!=0) {ok(b.periodAt(y+.5f)==0&&b.periodAt(y+49.5f)==0);y+=50;}',
      '          if (i==11) break;',
      '          ok(b.periodTop(i+1)==y&&b.periodAt(y+.5f)==i+1&&b.periodAt(y+52.5f)==i+1);',
      '          ok(b.segmentEnd(2,i+1,11)==11);',
      '          int end=b.segmentEnd(1,i+1,11);',
      '          ok(end>=i+1&&end<=11&&b.height(i+1,end)==(end-i)*53);',
      '          y+=53;',
      '        }',
      '        ok(y==b.bottom()&&b.periodAt(y)==0);',
      '      }',
      '    }',
      '    for(int sign : new int[]{-1,1}){',
      '      ok(TimetableMetrics.target(500*sign,0,1000,420,9,false,true,true)==1-sign);',
      '      ok(TimetableMetrics.target(230*sign,0,1000,420,9,false,true,true)==1);',
      '      ok(TimetableMetrics.target(40*sign,450*sign,1000,420,9,false,true,true)==1-sign);',
      '      ok(TimetableMetrics.target(18*sign,450*sign,1000,420,9,false,true,true)==1);',
      '      ok(TimetableMetrics.target(500*sign,-450*sign,1000,420,9,false,true,true)==1);',
      '      ok(TimetableMetrics.target(500*sign,0,1000,420,9,true,true,true)==1);',
      '      ok(TimetableMetrics.target(500*sign,0,1000,420,9,false,sign<0,sign>0)==1);',
      '    }',
      '  }',
      '}'
    ].join('\n'))
    const compile = spawnSync(exe('javac'), ['--release','8','-encoding','UTF-8','-d',dir,
      java('TimetableMetrics'),java('TimetableBands'),file], {encoding:'utf8', timeout:30000})
    assert.equal(compile.status, 0, compile.stderr)
    const run = spawnSync(exe('java'), ['-cp',dir,'app.guanke.campus.ScheduleSpecTest'], {encoding:'utf8', timeout:30000})
    assert.equal(run.status, 0, run.stderr)
  } finally {
    fs.rmSync(dir, {recursive:true, force:true})
  }
})
