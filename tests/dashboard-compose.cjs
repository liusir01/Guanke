'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const K = require('../web/core.js')
const D = require('../web/dashboard.js')
const calendar = require('../web/calendar.js')
const source = file => fs.readFileSync(path.resolve(__dirname, '../android/app/src/main/kotlin/app/guanke/campus', file + '.kt'), 'utf8')
const pages = source('DashboardPages')
const centers = source('DashboardCenters')
const charts = source('DashboardCharts')

test('首页、教务、个人中心以及图表是 Compose 布局，控件与文字分层', () => {
  const all = pages + centers + charts
  assert.doesNotMatch(all, /AndroidView|ComposeView|HomePane|AgendaPane|ReportCharts|TabletOverview|android\.widget|\.setOnClickListener/)
  for (const entry of ['DashboardPage', 'DashboardSemester', 'DashboardFigure', 'DashboardSummary']) {
    assert.match(all, new RegExp('@Composable internal fun ' + entry + '\\('))
  }
  assert.match(pages, /IwBar\(ui\)[\s\S]*IwAction\(ui,[\s\S]*ui\.send\("settings"\)/)
  assert.match(pages, /420\.dp[\s\S]*72\.dp/)
  assert.match(pages, /if \(split\) LazyColumn[\s\S]*state = secondary/)
  assert.match(pages, /if \(ui.motion\(\)\) timeline\.animateScrollToItem[\s\S]*else timeline\.scrollToItem/)
})

test('同日课程和日程共享时间轴，详情、编辑、类别及分页保留原始路由', () => {
  const date = '2026-08-31'
  const term = K.cleanTerm({ id: 'term', title: '测试学期', start: date, count: 20,
    courses: [{ id:'first', name:'课程样例', day:1, first:1, last:2, weeks:[1], color:0, room:'A101', teacher:'' }],
    events: [{ id:'early', kind:'活动', name:'活动样例', date, begin:'08:10', end:'08:20', color:1, room:'B201' }] })
  const home = D.build({term, items:K.slots(term), calendar, stamp:{date,time:'08:15'}})
  assert.ok(home.hasEvents)
  assert.deepEqual(home.timeline.map(x=>x.action), ['detail:early', 'detail:first_1'])
  assert.match(pages, /optBoolean\("hasEvents"\)\) "今日时间轴" else "课程时间轴"/)
  assert.match(pages, /dashTap\(ui, item\.ds\("action"\)[\s\S]*IwAction\(ui, "编辑日程，[^\n]*ui\.send\(edit\)/)
  assert.match(pages, /if \(expanded\) model\.ds\("action"\)[^\n]*"homeAdd"/)
  assert.match(pages, /"strip" -> ServiceChoices[\s\S]*"agendaSlot"[\s\S]*else -> ServiceCell/)
  assert.match(pages, /itemsIndexed\(body,/)
  assert.match(pages, /sync != home\.optJSONObject\("hero"\)\?\.ds\("action"\)/)
})

test('教务只在目录缺失时保留备用搜索，个人中心字段与掩码分开，学期报告紧邻只读统计', () => {
  assert.match(pages, /"school-services" && it\.ds\("action"\) == action[\s\S]*action\.isNotEmpty\(\) && !directory/)
  for (const key of ['school-tasks','school-major','profile-tools','profile-settings','profile-links',
    'college','major','yearLabel','classLabel','accountTail']) assert.ok(centers.includes('"' + key + '"'), key)
  assert.match(centers, /Regex\("•••• \[0-9\]\{4\}"\)[\s\S]*!guest && maskedAccount\.matches\(it\)/)
  assert.match(centers, /DashboardSemester\(ui, row, find\("profile-stats"\)\)[\s\S]*CenterEntry\(ui, report,[\s\S]*else if \(fallback\.isNotEmpty\(\)\)/)
  assert.match(centers, /rememberTextMeasurer[\s\S]*constraints\.maxWidth/)
  assert.doesNotMatch(centers, /split\(["'] ?·/)
})

test('首页通知原题完整，来源与时间同行，管理账号在深色卡上保持浅底深色字图', () => {
  const news = pages.slice(pages.indexOf('fun DashboardNotice'), pages.indexOf('fun DashboardFocus'))
  assert.match(news, /IwIcon\("bell"[\s\S]*DashPair\(source, date, 12, 12, spread = false,[\s\S]*IwText\(headline, ui\.ink, 14\)/)
  assert.doesNotMatch(news,/maxLines|source \+ "通知"|headline\.take/)
  const account = centers.slice(centers.indexOf('if (canManage) {'), centers.indexOf('fun IdentityField'))
  assert.match(account,/container = Color\.White\.copy\(alpha = \.97f\), content = Color\(tint\)/)
  assert.match(account,/IwIcon\("user-round", tint,[\s\S]*IwText\(caption, tint,[\s\S]*IwIcon\("chevron-right", tint,/)
  const rgb = Number(account.match(/val tint = (0xff[0-9a-f]{6})\.toInt\(\)/)[1])
  const luminance = x => [16,8,0].reduce((sum,n,i)=>{
    const c=((x>>n)&255)/255
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  },.05)
  assert.ok(luminance(0xf7f7f7)/luminance(rgb) >= 4.5)
})

test('同级统计复用数字与标签基线，长考试名和大字推动整排换行', () => {
  const summary = charts.slice(charts.indexOf('fun DashboardSummary'), charts.indexOf('fun DashboardFigure'))
  assert.match(summary,/ServiceStats\(ui, item\)[\s\S]*?if \(!meta.isNullOrBlank\(\)\)[\s\S]*?DashPair/)
  assert.doesNotMatch(summary,/metrics.first\(|SummaryLine|\.weight\(|numeric = true/)
  assert.match(centers,/DashboardRules.columns\(room.value, false\)[\s\S]*ServiceStatsBand\(ui, group, columns, false, false\)/)
  const shared = source('ServiceRows')
  assert.match(shared,/bands\[0\].place\(inset, 0\)[\s\S]*bands\[1\].place\(valuesEnd,[\s\S]*bands\[band\].baseline - baselines\[i\]\[band\]/)
  assert.match(shared,/val valueStyle = TextStyle\(fontSize = statSize\(lead\).sp,[\s\S]*?ServiceRowRules.statWidths\(width - spacing \* \(fields.size - 1\), minimum, ideal\)/)
  assert.match(shared,/val size = statSize\(lead\)[\s\S]*?IwText\(value, accent, size, true,/)
  assert.match(shared,/IwText\(value, accent, statSize\(lead\), true, Modifier.width\(valueWidth\).alignByBaseline\(/)
  assert.match(pages,/metrics.any \{[\s\S]*?size.width > titleRoom[\s\S]*?if \(stack\) 1 else 2/)
  assert.match(pages,/val valueHeight = [\s\S]*?pair.maxOf[\s\S]*?IwText\(value, ui.ink, size, true, Modifier.heightIn\(min = valueHeight\), numeric = true\)/)
})

test('教务概览按栏宽和大字换行，静态指标统一字号，分析入口只在标题行',()=>{
  const overview=centers.slice(centers.indexOf('private fun SchoolOverview'),centers.indexOf('private fun SchoolMeasure'))
  const metric=centers.slice(centers.indexOf('private fun SchoolMeasure'),centers.indexOf('fun DashboardSemester'))
  assert.match(pages,/val contentWidth = if \(split\) \(width - gap\) \/ 2 else width[\s\S]*?DashboardCenters\(ui, tab, rows, split, contentWidth\)/)
  assert.match(centers,/"school-overview" -> SchoolOverview\(ui, row, width\)/)
  assert.match(overview,/val room = with\(density\) \{ \(\(width - 50.dp\) \/ 2\).roundToPx\(\)/)
  assert.match(overview,/fontSize = 22.sp, fontWeight = FontWeight.SemiBold, fontFeatureSettings = "tnum"/)
  assert.match(overview,/width < 278.dp \* density.fontScale \|\| metrics.take\(2\).any[\s\S]*?measure.measure\(it.ds\("title"\)[^\n]*> room[\s\S]*?measure.measure\(it.ds\("value"\)[^\n]*> room/)
  assert.match(overview,/if \(stack\)[\s\S]*?metrics.take\(2\).forEach[\s\S]*?else Row[\s\S]*?alignBy\(LastBaseline\)[\s\S]*?metrics.drop\(2\).forEach/)
  assert.equal(metric.match(/IwText\(amount, -1, 22, true, numeric = true\)/g)?.length,1)
  assert.match(metric,/second = number[\s\S]*caption\(\)\s+number\(\)/)
  assert.match(metric,/takeUnless \{ it\.isBlank\(\) \|\| it == "— \/ —" \} \?: "—"/)
  assert.doesNotMatch(metric,/compact -> caption|maxLines|\.dashTap|\.iwTap|ui\.send\(|\.clickable|chevron-right/)
  assert.equal(overview.match(/IwAction\(ui,/g)?.length,1)
  assert.match(overview,/IwText\(item.ds\("title"\)[\s\S]*?IwAction\(ui, item.ds\("actionLabel"\)[\s\S]*?ui.send\(item.ds\("action"\)\)[\s\S]*?if \(stack\)/)
})

test('学期图表保留无值、零值、横向滚动、点选明细和语音说明', () => {
  for (const key of ['report-heat','report-free','report-weeks','report-days','report-courses',
    'report-history','academic-gpa','academic-average']) assert.ok(charts.includes('"' + key + '"'), key)
  assert.match(charts, /horizontalScroll\([\s\S]*iwTap\(spoken\[index\]\)[\s\S]*Canvas\([\s\S]*DashboardRules.barHeight[\s\S]*if \(height > 0f\)/)
  assert.match(charts, /liveRegion = LiveRegionMode.Polite/)
  assert.match(charts, /List\(7\)[\s\S]*optDouble\(day, Double.NaN\)[\s\S]*DashboardRules.load\(n\)/)
  assert.match(charts, /android\.graphics\.Color\.luminance\(fill\)[\s\S]*if \(n < 0\) "—" else n\.toString\(\)/)
  assert.match(charts, /clearAndSetSemantics \{ contentDescription = dashJoin\(title, summary\)/)
})
