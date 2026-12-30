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
  assert.deepEqual(Array.from(gaps,g=>[g.day,g.after]),[[1,0],[1,11],[2,1]])
  assert.equal(grid.slotTitle(cells[0],x=>x.name),'示例课程')
  assert.equal(grid.slotFlag(cells[0]),'3 项冲突')
  assert.deepEqual(Array.from(cells.slice(1),g=>[g.begin,g.count]),[['10:00',1],['10:10',1]])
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

test('iOS 跨课间考试 · 分隔线和色块共用实际坐标，只绕开该日列的跨线安排',()=>{
  const window={}
  vm.runInNewContext(source('web/grid.js'),{window})
  const {TIMES}=require('../web/core.js')
  const regular={day:1,first:3,last:4,begin:TIMES[2][0],end:TIMES[3][1],name:'按节次'}
  const exam={day:2,begin:'11:55',end:'12:10',kind:'考试',event:true,name:'跨午间'}
  const projected=window.GKGrid.placements([regular,exam],TIMES)
  assert.equal(projected.cells[0].minute,undefined)
  assert.equal(projected.cells[0].first,3)
  assert.equal(projected.cells[0].last,4)
  const band=projected.minuteBands.find(x=>x.after===4)
  const minute=projected.cells[1].minute
  assert.ok(band.scale<1 && minute.from<8.5 && minute.to>8.5)
  assert.ok(Math.abs((minute.to-8)*band.scale*45-10)<1e-6)
  assert.equal(window.GKGrid.placements([regular],TIMES).minuteBands,undefined)
  const plan=section('private struct BoardPlan {','private struct CalendarGrid:')
  const grid=section('private struct CalendarGrid:','private struct EmptySlotPress:')
  const card=section('private func minuteCard(','func dayLabel(')
  assert.match(plan,/inserts\[band.int\("after"\)\]=step\*CGFloat\(band.number\("scale"\)\)/)
  assert.match(plan,/if timed.isEmpty \|\| fixedBreak\(index\) \{ return starts\[index\+1\] \}\s+return \(ends\[index\]\+starts\[index\+1\]\)\/2/)
  assert.match(plan,/starts\[part.first\]<y && y<ends\[part.last\][\s\S]*days.insert\(part.row.int\("day"\)\)/)
  assert.match(plan,/position\(minute.number\("from"\)\)<y && y<position\(minute.number\("to"\)\)[\s\S]*days.insert\(row.int\("day"\)\)/)
  assert.match(grid,/plan.breakHeights\[after\]>0 && plan.fixedBreak\(after\)/)
  assert.match(grid,/let y=plan.separator\(after:i\)\s+let covered=plan.crossingDays\(at:y\)[\s\S]*days.indices where !covered.contains\(day\+1\)[\s\S]*y:head\+y,width:cell/)
  assert.match(card,/let top=plan.position\(m.number\("from"\)\)[\s\S]*plan.position\(m.number\("to"\)\)-top[\s\S]*y:head\+y/)
})

test('iOS 课表 · 冲突只显示主项、数量及真实时间，轻点展开全组',()=>{
  const event=section('private struct EventMetrics {','private struct BoardPlan {')
  assert.match(swift,/var includesEvent:Bool \{flag\("event"\) \|\| flag\("hasEvent"\)\}/)
  assert.match(event,/row\["begin"\].*prefix\(5\)/)
  assert.match(event,/row\["end"\].*suffix\(5\)/)
  assert.match(event,/metrics\.split \? "\\n":"–"/)
  assert.doesNotMatch(event,/style\.int\("time"\)/)
  assert.doesNotMatch(event,/range\(of:" · "\)|divider\.lowerBound/)
  assert.match(event,/Text\(row\.timetableFlag\)[\s\S]*?Text\(row\["title"\]\)/)
  assert.match(event,/if grouped \{return 2\}/)
  assert.match(event,/Text\(clock\)[\s\S]*?\.layoutPriority\(1\)/)
  assert.match(swift,/count>1 && self\["flag"\]\.contains\("冲突"\) \? String\(count\)\+"项冲突"/)
  const minute=section('private func minuteCard(','func dayLabel(')
  assert.doesNotMatch(minute,/m\.int\("lanes?"\)/)
  assert.match(minute,/max\(1,cell-gap\)/)
  assert.match(minute,/Button \{ app\.tap\(row\["action"\]\) \}[\s\S]*Text\(row\.timetableFlag\)[\s\S]*Text\(row\["title"\]\)/)
  assert.match(minute,/\.accessibilityHint\(grouped \? "展开查看同一时段的各项安排"/)
  const course=section('private struct CourseText:','private struct CourseLoad:')
  assert.match(course,/!single \|\| row\.int\("count"\)>1[\s\S]*Text\(row\.timetableFlag\)/)
})

test('iOS 冲突展开 · 双行时间、课程色条与文字按行对齐，整行直达详情',()=>{
  const slot=section('private struct ConflictSlot:','private struct ListRows:')
  const list=section('private struct ListRows:','private struct Note:')
  assert.match(list,/case "conflictSlot":\s+ConflictSlot\(row:row\)\s+if cell.id != entries.last\?\.id \{ Divider\(\) \}/)
  assert.match(slot,/Button \{ app.tap\(row\["action"\]\) \} label: \{\s+HStack/)
  assert.match(slot,/VStack\(alignment:\.trailing,[\s\S]*Text\(row\["begin"\]\)\s+Text\(row\["end"\]\)[\s\S]*monospacedDigit\(\)/)
  assert.match(slot,/Rectangle\(\).fill\(style.courseColor\(row\)\)\.frame\(width:2\)\s+VStack\(alignment:\.leading,[\s\S]*Text\(row\["title"\]\)[\s\S]*Text\(row\["meta"\]\)/)
  assert.match(slot,/\.lineLimit\(nil\)[\s\S]*\.interactionContour\(Rectangle\(\)\)[\s\S]*\.buttonStyle\(\.plain\)[\s\S]*row\["sub"\]/)
  assert.doesNotMatch(slot,/\.glass|\.background|\.surface|\.bubble|RoundedRectangle|Capsule|Image\(|\bLabel\(/)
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

test('iOS 个人中心 · 资料按字段显示，状态和掩码分组，长班名与大字号可换行',()=>{
  const account=section('private struct ProfileIdentity:','private struct SemesterCard:')
  for(const key of ['title','sub','status','stamp','accountTail','college','major','yearLabel','classLabel']){
    assert.ok(account.includes('account["'+key+'"]'),key)
  }
  assert.doesNotMatch(account,/\.components\(|\.split\(|\.replacingOccurrences\(|joined\(separator:/)
  assert.match(account,/HStack\(spacing:12\) \{ avatar; identity; manage \}/)
  assert.match(account,/if type\.isAccessibilitySize \{ avatar; identity \}/)
  assert.match(account,/!status\.isEmpty && !tail\.isEmpty[\s\S]*?ViewThatFits[\s\S]*?\{ state; number \}[\s\S]*?else if !tail\.isEmpty \{ number \}/)
  assert.match(account,/if !hasDetails && !account\["sub"\]\.isEmpty/)
  assert.match(account,/if hasDetails \{\s*Divider\(\)\s*details/)
  assert.match(account,/if !account\["college"\]\.isEmpty \{ detail\("学院",account\["college"\]\) \}/)
  assert.match(account,/if !account\["major"\]\.isEmpty \{ detail\("专业",account\["major"\]\) \}/)
  assert.match(account,/if !year\.isEmpty && !group\.isEmpty[\s\S]*?ViewThatFits[\s\S]*?if !type\.isAccessibilitySize[\s\S]*?HStack\([^\n]*\) \{\s*detail\("年级",year\)\s*detail\("班级",group\)/)
  assert.match(account,/VStack\([^\n]*\) \{\s*detail\("年级",year\)\s*detail\("班级",group\)[\s\S]*?else if !year\.isEmpty[\s\S]*?else if !group\.isEmpty/)
  assert.match(account,/\.lineLimit\(nil\)/)
  assert.doesNotMatch(account,/\.lineLimit\(\d|\.minimumScaleFactor|\.fixedSize\(horizontal:true|studentId|UserDefaults/)
  assert.match(swift,/ProfileIdentity\(account:profile\.account\)\.privacySensitive\(\)/)
})
