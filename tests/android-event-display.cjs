'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const {spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const kt=name=>fs.readFileSync(path.resolve(root,'../../../../kotlin/app/guanke/campus',name+'.kt'),'utf8')

test('周课表 · 时间栏、日期长按、事件分段与课间分隔线共用每周独立的布局',()=>{
 const board=kt('ScheduleBoard'),pager=kt('SchedulePager')
 assert.match(board,/if \(!spec\.daily\) \{[\s\S]*?board\.scheduleItems\("gaps"\)/)
 assert.match(board,/bands\.insert\(gap\.optInt\("day"\), gap\.optInt\("after", -1\)\)/)
 assert.match(pager,/centerGrid\.height\.toDp\(\)[\s\S]*?ScheduleGrid\(board, spec, width\)[\s\S]*?grid\.height\.toDp\(\)/)
 assert.match(board,/grid\.slot\(grid\.dayAt\(point\.x\), grid\.bands\.periodAt\(point\.y\)\)/)
 assert.match(board,/day !in 1\.\.cols \|\| period !in 1\.\.11/)
 assert.match(board,/period in it\.optInt\("first"\)\.\.it\.optInt\("last"\)/)
 assert.match(board,/bands\.segmentEnd\(day, start, last\)/)
 assert.match(board,/if \(span == 0\) bands\.gapTop\(start\) else bands\.periodTop\(start\)/)
 assert.match(board,/rules = if \(spec.daily\) emptyList\(\) else bands.rules\(\)/)
 assert.match(board,/if \(!cell.summary\)[\s\S]*?rule.cover\(day, cell.top, cell.top \+ cell.height\)/)
 assert.match(board,/rule.visible\(day\)[\s\S]*?rule.y.toFloat\(\)/)
 assert.match(kt('ScheduleTile'),/if \(cell\.continuation\).*clearAndSetSemantics/)
 assert.match(kt('SchedulePreview'),/ScheduleBoard\(ui, grid, split = false, active = false/)
 const slide=pager.slice(pager.indexOf('.graphicsLayer {'),pager.indexOf('ScheduleBoard(ui, grid'))
 assert.doesNotMatch(slide,/requestLayout|\.measure\(|\.insert\(|ScheduleGrid\(/)
})

test('日程卡 · 名称和实际钟点优先，冲突和同格数量可见，支持触摸和悬停',()=>{
 const tile=kt('ScheduleTile')
 const event=tile.slice(tile.indexOf('if (event) {'),tile.indexOf('val statusPaint'))
 assert.match(kt('ScheduleBoard'),/optBoolean\("event"\) \|\| optBoolean\("hasEvent"\)/)
 assert.match(tile,/cell\.span == 0 \|\| card\.hasScheduleEvent\(\)/)
 assert.match(tile,/card\.optString\("begin", time\.substringBefore\(" – "\)\)/)
 assert.match(event,/many > 1 && \(details\.isEmpty\(\).*\) "×\$many"/)
 assert.match(event,/reserve \+ info\.height \+ 2 \* gap <= h/)
 assert.match(event,/status\.contains\("冲突"\)/)
 assert.match(tile,/flag\?\.let \{ line\(it\) \}\s*line\(title\)/)
 assert.doesNotMatch(event,/style\.optInt\("time"/)
 assert.match(tile,/contentDescription = description/)
 assert.match(tile,/target\.hoverable\(hover\)\.iwTap[\s\S]*?ui\.send\(action\)/)
})

test('安卓冲突卡 · 仅主项使用整列和实时时段，点按后查看所有安排，错峰文字独立',()=>{
 const board=kt('ScheduleBoard'),tile=kt('ScheduleTile')
 const timed=board.slice(board.indexOf('for (card in timed.sortedWith'),board.indexOf('height = if (spec.daily)'))
 assert.doesNotMatch(timed,/optInt\("lanes?"\)|optJSONArray\("items"\)/)
 assert.match(timed,/bands.position\(minute.optDouble\("from"\)\)[\s\S]*bands.position\(minute.optDouble\("to"\)\)/)
 assert.match(timed,/edge\(day - 1\) \+ gutter, top, column - 2 \* gutter,\s*max\(1, bottom - top\)/)
 assert.match(timed,/if \(minute.optBoolean\("summary"\)\)[\s\S]*summary = true/)
 const minute=tile.slice(tile.indexOf('private fun minuteLabel'),tile.indexOf('internal fun ScheduleTile'))
 assert.match(minute,/val marker = if \(count > 1\).*项冲突/)
 assert.match(minute,/if \(showBadge\) append\(marker, badge\)[\s\S]*if \(shifted\) append\("错峰", clock\)/)
 assert.match(minute,/if \(conflict && !cell.summary\)[\s\S]*canvas.drawRect\(0f, 0f, stripe, height, badge\)/)
 assert.match(tile,/action.startsWith\("overlaps:"\)[\s\S]*点按查看全部安排[\s\S]*ui.send\(action\)/)
 assert.doesNotMatch(minute,/card\.optJSONArray\("items"\)/)
})

test('安卓课表桥接 · 先开始的考试与错峰课冲突，卡片只使用错峰课的时段、地点及进行状态',()=>{
 const vm=require('node:vm'), K=require('../web/core.js'), env={window:{}}
 const source=name=>fs.readFileSync(path.resolve(__dirname,'../web',name+'.js'),'utf8')
 vm.runInNewContext(source('grid'),env)
 const GKGrid=env.window.GKGrid
 const term={...K.blank(),start:'2026-08-31',count:3}
 term.courses=[{id:'late',day:1,first:3,last:4,room:'7B-301',bell:'late',weeks:[1],name:'错峰实验',color:2}]
 term.events=[{id:'early',date:term.start,begin:'10:15',end:'10:45',name:'冲突考试',kind:'考试',room:'6A-105',color:0}]
 const slots=K.slots(term), layout=GKGrid.placements(slots,K.TIMES)
 assert.equal(layout.cells.length+layout.gaps.length,1)
 const stamp={date:term.start,time:'10:17'}
 const fn=source('native').match(/^  function card\(group\)\{[\s\S]*?^  \}/m)
 assert.ok(fn)
 const card=vm.runInNewContext('('+fn[0]+')',{GKGrid,K,stamp,style:{},gridTitle:x=>x.name,
  gridRoom:x=>x.room,courseLines:x=>x,GKStatus:{status:()=>4}})
 const row=card(layout.cells[0])
 assert.equal(row.action,'overlaps:'+slots.find(x=>!x.event).key)
 assert.equal(row.title,'错峰实验')
 assert.equal(row.flag,'2 项冲突')
 assert.equal(row.shifted,true)
 assert.equal(row.place,'7B-301')
 assert.equal(row.time,'10:30 – 12:05')
 assert.ok(Math.abs(row.minute.from-(5+5/45))<1e-7)
 const lunch=layout.minuteBands.find(b=>b.after===4)
 assert.equal(lunch.scale,10/45)
 assert.ok(Math.abs((row.minute.to-8)*lunch.scale*45-5)<1e-7)
 assert.equal(row.live,false)
 assert.equal(row.event,false)
 assert.equal(row.hasEvent,false)
 assert.equal(row.kind,'')
 assert.doesNotMatch(JSON.stringify(row),/冲突考试|6A-105|10:15|10:45/)
 stamp.time='10:30'
 assert.equal(card(layout.cells[0]).live,true)
})

test('安卓冲突明细 · 连续时间表统一时刻列、色条、标题和地点，整行打开详情',()=>{
 const rows=kt('CampusRows'),service=kt('ServiceRows')
 assert.match(rows,/type == "conflictSlot" -> \{\s*while \(items\.getOrNull\(i \+ n\)\?\.optString\("type"\) == type\) n\+\+/)
 assert.match(rows,/"conflictSlot" -> ServiceConflictSlots\(ui, entries\)/)
 const list=service.slice(service.indexOf('internal fun ServiceConflictSlots'),service.indexOf('private fun ServiceNote'))
 assert.match(list,/if \(index > 0\) Spacer/)
 assert.match(list,/iwTap\("查看详情"\) \{ ui.send\(action\) \}[\s\S]*Row\(Modifier.fillMaxWidth\(\).then\(target\)/)
 assert.match(list,/GridTheme.custom\(ui, style, tone\) else ui.tint\(tone\)/)
 assert.match(list,/Column\(horizontalAlignment = Alignment.End[\s\S]*"begin"[^\n]*numeric = true[\s\S]*"end"[^\n]*numeric = true/)
 assert.match(list,/width\(2.dp\).fillMaxHeight\(\).background\(Color\(color\)\)[\s\S]*Column\(Modifier.weight\(1f\)[\s\S]*IwText\(title,[\s\S]*IwText\(meta,/)
 assert.doesNotMatch(list,/ServiceButton|IwIcon|IwTile|Badge|RoundedCornerShape|MochiButton|maxLines/)
})

test('手机和平板首页 · 当天出现日程后更新时间轴、类型和原详情入口',()=>{
 const home=kt('DashboardPages')
 assert.match(home,/home\.optBoolean\("hasEvents"\)\) "今日时间轴" else "课程时间轴"/)
 assert.match(home,/home\.dRows\("timeline"\)/)
 assert.match(home,/hero\.optBoolean\("event"\)\) hero\.ds\("kind"\)/)
 assert.match(home,/item\.optBoolean\("event"\)\) item\.ds\("kind"\)/)
 for(const key of ['item','hero']) assert.ok(home.includes('dashTap(ui, '+key+'.ds("action")'))
 assert.match(home,/timeline\.forEachIndexed[\s\S]*?DashboardSlot\(ui, item, compact, true/)
})

test('个人中心 · 学籍字段分别展示，姓名与遮掩尾号可换行，窄屏按实测宽度堆叠',()=>{
 const profile=kt('DashboardCenters')
 const card=profile.slice(profile.indexOf('private fun DashboardAccount'),profile.indexOf('private fun IdentityField'))
 for(const [label,key] of [['学院','college'],['专业','major'],['年级','yearLabel'],['班级','classLabel']])
  assert.ok(card.includes('"'+label+'" to item.ds("'+key+'")'))
 assert.match(card,/!guest && fields\.any \{ it\.second\.isNotEmpty\(\) \}/)
 assert.match(card,/!guest && maskedAccount\.matches\(it\)/)
 assert.match(profile,/Regex\("•••• \[0-9\]\{4\}"\)/)
 assert.match(card,/nameWidth = measure\.measure\(name/)
 assert.match(card,/if \(compact\) IwIcon\("user-round"/)
 assert.match(card,/if \(stack\) \{\s*Spacer[\s\S]*?identity\(\)/)
 assert.match(card,/DashPair\(status, tail,/)
 assert.match(card,/fields\.chunked\(2\)[\s\S]*?DashPair\(a\.second, b\.second,/)
 assert.doesNotMatch(card,/maxLines|TextOverflow|\.substring\(|split\(/)
 // Evaluate the production width predicates, with density converted to px.
 const stack=card.match(/val stack = (room - \(if \(canManage\) manageWidth else 0\) < maxOf\(nameWidth, with\(density\) \{ \d+\.dp\.roundToPx\(\) \}\))/)
 assert.ok(stack)
 const predicate=stack[1]
  .replace('(if (canManage) manageWidth else 0)','(canManage ? manageWidth : 0)')
  .replace(/with\(density\) \{ (\d+)\.dp\.roundToPx\(\) \}/,'Math.round($1 * scale)')
  .replace('maxOf','Math.max')
 const useStack=require('node:vm').runInNewContext('(room, canManage, manageWidth, nameWidth, scale) => '+predicate)
 const pair=profile.match(/if \(width\(a, leftSize\) \+ width\(b, rightSize\) \+ space <= constraints\.maxWidth\) \{\s*Row[\s\S]*?\} else Column/)
 assert.ok(pair)
 for(const scale of [1,1.25,1.5,2])for(let room=96;room<=780;room++) {
  for(const title of [0,92,148,295,450])for(const button of [0,54,99,130,201]){
   const target=Math.max(title,Math.round(92*scale))
   assert.equal(useStack(room,true,button,title,scale),room<target+button)
   assert.equal(useStack(room,false,button,title,scale),room<target)
  }
 }
})
test('JVM · 穷举 12 处课间组合，跨节课程和长按边界',t=>{
 const exe=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gk-event-display-'))
 try{
  const file=path.join(dir,'BandTest.java')
  fs.writeFileSync(file,`package app.guanke.campus;
public class BandTest {
 static void ok(boolean value){if(!value)throw new AssertionError();}
 public static void main(String[] args){
  // 90 px per lesson: the 10-minute recess is 20 px high. A transparent
  // Mon 1–2 and Tue 08:55–09:40 both used to reveal lines at y=150,170.
  for(int days:new int[]{5,7}){
   TimetableBands clock=new TimetableBands(days,60,90,96);
   clock.reserve(1,20);
   clock.reserve(4,20);
   int start=clock.position(1+25/45.),end=clock.position(3+15/45.);
   ok(start==110&&end==200&&end-start==90);
   ok(clock.position(8.5)-clock.position(7+40/45.)==20);
   ok(clock.periodTop(5)==460&&clock.periodAt(450)==0);
   java.util.List<TimetableBands.Rule> rules=clock.rules();
   ok(rules.size()==10&&rules.get(0).y==160);
   ok(rules.get(3).y==450&&rules.get(3).cut&&rules.get(7).cut);
   for(TimetableBands.Rule row:rules){
    row.cover(1,clock.periodTop(1)+4,clock.gapTop(2)-4);
    row.cover(2,start,end);
    row.cover(3,clock.position(7+40/45.),clock.position(8.5));
    ok(row.y>60&&row.y<clock.bottom());
    for(int d=1;d<=days;d++)ok(row.visible(d)==(d>2||row.y!=160));
   }
   // A distinct non-minute break entry retains its own two edges.
   ok(clock.insert(days,1)&&clock.rules().size()==11);
   ok(clock.rules().get(0).y==150&&clock.rules().get(1).y==246);
  }
  for(int days:new int[]{5,7})for(int w=38+days;w<=1340;w++)for(int day=1;day<=days;day++){
   int left=TimetableMetrics.edge(w,38,days,day-1),right=TimetableMetrics.edge(w,38,days,day);
   int inset=TimetableMetrics.cardInset(right-left,4);
   ok(left+inset<right-inset);
   ok(TimetableMetrics.dayAt(left+inset,w,38,days)==day);
   ok(TimetableMetrics.dayAt(right-inset-.1f,w,38,days)==day);
   if(right-left>=9)ok(inset==4);
  }
  for(int days:new int[]{5,7})for(int mask=0;mask<4096;mask++){
   int header=65,line=53,gap=49;
   TimetableBands b=new TimetableBands(days,header,line,gap);
   ok(!b.insert(0,0)&&!b.insert(days+1,3)&&!b.insert(1,-1)&&!b.insert(2,12));
   for(int after=11;after>=0;after--)if((mask&(1<<after))!=0){
    ok(b.insert(days,after)&&b.insert(1,after)&&!b.insert(days,after));
   }
   ok(b.extra()==Integer.bitCount(mask)*gap);
   int previous=header;
   ok(b.rules().size()==10+Integer.bitCount(mask));
   for(TimetableBands.Rule row:b.rules()){
    ok(row.y>previous&&row.y<b.bottom());
    previous=row.y;
   }
   int y=header;
   ok(b.periodAt(y-.01f)==0);
   for(int after=0;after<=11;after++){
    ok(b.gapTop(after)==y);
    if((mask&(1<<after))!=0){
     ok(b.occupied(1,after)&&b.occupied(days,after)&&!b.occupied(2,after));
     for(int x=0;x<gap;x++)ok(b.periodAt(y+x+.5f)==0);
     y+=gap;
    }
    if(after==11)break;
    ok(b.periodTop(after+1)==y);
    for(int x=0;x<line;x++)ok(b.periodAt(y+x+.5f)==after+1);
    y+=line;
   }
   ok(y==b.bottom()&&b.periodAt(y)==0&&y==header+11*line+b.extra());
   for(int start=1;start<=11;start++)for(int last=start;last<=11;last++){
    ok(b.segmentEnd(2,start,last)==last);
    ok(b.height(start,last)==b.periodTop(last)+line-b.periodTop(start));
    for(int first=start;first<=last;){
     int end=b.segmentEnd(days,first,last);
     ok(end>=first&&end<=last&&b.height(first,end)==line*(end-first+1));
     if(end<last){
      ok(b.occupied(days,end));
      ok(b.periodTop(first)+b.height(first,end)==b.gapTop(end));
      ok(b.periodTop(end+1)==b.gapTop(end)+gap);
     }
     first=end+1;
    }
   }
  }
 }
}`)
  const compile=spawnSync(exe('javac'),['--release','8','-encoding','UTF-8','-d',dir,path.join(root,'TimetableBands.java'),path.join(root,'TimetableMetrics.java'),file],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',dir,'app.guanke.campus.BandTest'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
