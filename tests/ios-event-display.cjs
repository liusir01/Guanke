'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const source=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const swift=source('ios/NativeUI.swift')
function section(from,to){
  const start=swift.indexOf(from),end=swift.indexOf(to,start+from.length)
  assert.ok(start>=0&&end>start,from)
  return swift.slice(start,end)
}

test('iOS 日程来源 · 课前、同一课间、课后及同一节的两种安排',()=>{
  const window={}
  vm.runInNewContext(source('web/grid.js'),{window})
  const grid=window.GKGrid
  const bells=Array.from({length:11},(_,i)=>{
    const h=String(8+i).padStart(2,'0')
    return [h+':00',h+':45']
  })
  const event=(day,begin,end)=>({day,begin,end,event:true,name:'小组讨论'})
  const {cells,gaps}=grid.placements([
    {day:1,begin:'08:00',end:'09:45',first:1,last:2,name:'示例课程'},
    event(1,'07:30','08:00'),event(1,'08:45','09:00'),event(2,'08:48','08:55'),
    event(1,'18:45','19:00'),event(1,'09:15','09:20'),
    event(2,'10:00','10:10'),event(2,'10:10','10:20')
  ],bells)
  assert.deepEqual(Array.from(gaps,g=>[g.day,g.after]),[[1,0],[1,1],[1,11],[2,1]])
  assert.equal(grid.slotTitle(cells[0],x=>x.name),'示例课程 · 小组讨论')
  assert.equal(grid.slotFlag(cells[0]),'2 项冲突')
  assert.equal(grid.slotFlag(cells[1]),'2 项安排')
  const bridge=source('web/native.js')
  assert.match(bridge,/courses:b\.courses\.map\(previewCard\),gaps:b\.gaps\.map\(previewCard\)/)
  assert.match(bridge,/count>1\?'overlaps:':'detail:'/)
})

test('iOS 周课表 · 各周独立布局，预览复用课间高度，第一周保留页索引',()=>{
  const swipe=section('private struct SwipeWeek:','private extension Entry {')
  assert.match(swipe,/where !row\.includesEvent/)
  assert.match(swipe,/let plans=boards\.map/)
  assert.match(swipe,/plans\[1\]\.height/)
  assert.match(swipe,/model\.plans\[indices\[index\]\]/)
  const plan=section('private struct BoardPlan {','private struct CalendarGrid:')
  assert.match(plan,/daily \? \[\]:board\.items\("gaps"\)/)
  assert.match(plan,/inserts\[after\]=max\(inserts\[after\],metrics\.minimumHeight\+4\)/)
  assert.match(plan,/occupied\[lastPart\]\.contains\(day\)/)
  assert.match(plan,/top\[period\]=bottom\[period-1\]\+inserts\[period-1\]/)
  assert.match(plan,/height=bottom\[11\]\+inserts\[11\]/)
  assert.match(plan,/y>=starts\[\$0\] && y<ends\[\$0\]/)
  assert.match(swift,/Board\(app:app,data:board,cards:board\.items\("courses"\),\s*plan:BoardPlan\(/)
})

test('iOS 课表 · 真实起止时间与课程开关独立，同格保留两个名称和数量',()=>{
  const event=section('private struct EventMetrics {','private struct BoardPlan {')
  assert.match(swift,/var includesEvent:Bool \{flag\("event"\) \|\| flag\("hasEvent"\)\}/)
  assert.match(event,/row\["begin"\].*prefix\(5\)/)
  assert.match(event,/row\["end"\].*suffix\(5\)/)
  assert.match(event,/metrics\.split \? "\\n":"–"/)
  assert.doesNotMatch(event,/style\.int\("time"\)/)
  assert.match(event,/grouped,let divider=text\.range\(of:" · "\)/)
  assert.match(event,/if grouped \{return 2\}/)
  assert.match(event,/Text\(clock\)[\s\S]*?\.layoutPriority\(1\)/)
  assert.match(event,/String\(row\.int\("count"\)\)\+"项"/)
})

test('iOS 课表 · 空格长按排除课间，拆分后的课程只读一次，日程保留详情',()=>{
  const board=section('private struct Board:','private struct CourseText:')
  assert.match(board,/plan\.period\(at:point\.y\)/)
  assert.match(board,/return !cards\.contains/)
  assert.match(board,/accessibilityHidden\(part\.continuation\)/)
  assert.match(board,/course\(row,top:plan\.ends\[after\],height:plan\.breakHeights\[after\]/)
  assert.match(board,/Button \{ app\.tap\(row\["action"\]\) \} label:/)
  assert.match(board,/\.contextMenu \{[\s\S]*?app\.tap\(row\["action"\]\)/)
  assert.match(board,/weekday,category,row\["title"\],row\["time"\],location/)
})

test('iOS 手机和平板 · 今日时间轴、焦点卡和时间轴条目保留日程动作',()=>{
  assert.equal(swift.match(/home\.flag\("hasEvents"\) \? "今日时间轴":"课程时间轴"/g)?.length,2)
  const focus=section('private struct TodayFocus:','private struct TodayMetric:')
  const lesson=section('private struct TodayLesson:','private struct EditEventButton:')
  assert.match(focus,/hero\.flag\("event"\) \? "calendar\.badge\.clock"/)
  assert.match(focus,/app\.tap\(hero\["action"\]\)/)
  assert.match(lesson,/item\.flag\("event"\)[\s\S]*?item\["kind"\]/)
  assert.match(lesson,/app\.tap\(item\["action"\]\)/)
})

test('iOS 个人中心 · 长院系资料与账号状态独立换行，沿用脱敏展示模型',()=>{
  const account=section('private struct ProfileIdentity:','private struct SemesterCard:')
  assert.equal(account.match(/ViewThatFits\(in:\.horizontal\)/g)?.length,2)
  assert.match(account,/if type\.isAccessibilitySize \{ avatar; name \}/)
  assert.match(account,/VStack\(alignment:\.leading,spacing:10\) \{ state; manage \}/)
  for(const key of ['title','sub','status','stamp'])assert.ok(account.includes('account["'+key+'"]'))
  assert.match(account,/guard parts\.count==4 else \{return text\}/)
  assert.match(account,/parts\.prefix\(2\)\.joined\(separator:" · "\)\+"\\n"\+parts\.suffix\(2\)/)
  assert.match(account,/\.accessibilityLabel\(account\["sub"\]\)/)
  assert.match(account,/replacingOccurrences\(of:"•••• ",with:"••••\\u\{00A0\}"\)/)
  assert.match(account,/\.lineLimit\(nil\)/)
  assert.doesNotMatch(account,/\.lineLimit\(\d|\.minimumScaleFactor|\.fixedSize\(horizontal:true|studentId|UserDefaults/)
  assert.match(swift,/ProfileIdentity\(account:profile\.account\)\.privacySensitive\(\)/)
})
