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
 assert.match(board,/bands\.periodTop\(i \+ 1\)\.toFloat\(\)/)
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
  for(int days:new int[]{5,7})for(int mask=0;mask<4096;mask++){
   int header=65,line=53,gap=49;
   TimetableBands b=new TimetableBands(days,header,line,gap);
   ok(!b.insert(0,0)&&!b.insert(days+1,3)&&!b.insert(1,-1)&&!b.insert(2,12));
   for(int after=11;after>=0;after--)if((mask&(1<<after))!=0){
    ok(b.insert(days,after)&&b.insert(1,after)&&!b.insert(days,after));
   }
   ok(b.extra()==Integer.bitCount(mask)*gap);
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
  const compile=spawnSync(exe('javac'),['--release','8','-encoding','UTF-8','-d',dir,path.join(root,'TimetableBands.java'),file],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',dir,'app.guanke.campus.BandTest'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
