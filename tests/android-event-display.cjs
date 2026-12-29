'use strict'
const test=require('node:test'), assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const {spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const java=name=>fs.readFileSync(path.join(root,name+'.java'),'utf8')

test('周课表 · 插入日程、日期长按与分隔线共用每周独立的布局',()=>{
 const pager=java('WeekPager')
 assert.match(pager,/if\(daily\)return;\s*JSONArray breaks=b\.optJSONArray\("gaps"\)/)
 assert.match(pager,/bands\.insert\(entry\.optInt\("day"\),entry\.optInt\("after",-1\)\)/)
 assert.match(pager,/int natural=height\+pane\.bands\.extra\(\)/)
 assert.match(pager,/if\(i==1\)center=natural;[\s\S]*?setMeasuredDimension\(width,center\)/)
 assert.match(pager,/int period=bands\.periodAt\(e\.getY\(\)\);\s*if\(!openCell\(day,period\)\)return false/)
 assert.match(pager,/period<1\|\|period>11/)
 assert.match(pager,/card\.optInt\("first"\)<=period&&period<=card\.optInt\("last"\)/)
 assert.match(pager,/bands\.segmentEnd\(day,start,last\)/)
 assert.match(pager,/card\.setTag\(new int\[\]\{day,span==0\?first\+1:first,span,space\}\)/)
 assert.match(pager,/if\(inBreak\)period--;/)
 assert.match(pager,/if\(continuation\)[\s\S]*?card\.setImportantForAccessibility\(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS\)/)
 assert.match(pager,/inBreak\?bands\.gapTop\(period\):bands\.periodTop\(period\)/)
 assert.match(pager,/theme\.divider\(c,true,side,bands\.periodTop\(i\+1\)/)
 const slide=pager.slice(pager.indexOf('void move(float distance)'),pager.indexOf('void releaseVelocity()'))
 assert.doesNotMatch(slide,/requestLayout|\.measure\(|\.insert\(|new /)
 assert.match(java('PaperPreview'),/valid\(board,times\)\?new WeekPager\(ui,week\):null/)
})

test('日程卡 · 真实时间、同格项数、读屏和点击信息不依赖课程时间开关',()=>{
 const card=java('EventTile'),pager=java('WeekPager')
 assert.match(card,/optBoolean\("event"\)\|\|item\.optBoolean\("hasEvent"\)/)
 assert.match(pager,/boolean event=span==0\|\|EventTile\.matches\(c\)/)
 assert.match(card,/item\.optString\("begin",range\[0\]\)/)
 assert.match(card,/String suffix=multiple&&detail==null\?"×"\+count:""/)
 assert.match(card,/while\(lines>1&&text\.getLineBottom\(lines-1\)>roomForText\)lines--/)
 assert.match(card,/card\.addView\(clock,[\s\S]*?card\.addView\(name,/)
 assert.doesNotMatch(card,/style\.optInt\("time"/)
 assert.match(card,/card\.setContentDescription\(description\)/)
 assert.match(card,/if\(!action\.isEmpty\(\)\)\{\s*ui\.tap\(card,action\);\s*card\.setTooltipText\(description\)/)
})

test('手机和平板首页 · 当天出现日程后更新标题、类型和原详情入口',()=>{
 for(const file of ['HomePane','TabletOverview']){
  const pane=java(file)
  assert.match(pane,/data\.optBoolean\("hasEvents"\)\?"今日时间轴":"课程时间轴"/)
  assert.match(pane,/key=data\.optBoolean\("hasEvents"\)\+"\|"\+data\.optString\("timeline"\)/)
  assert.match(pane,/optBoolean\("event"\)\)where=.*"kind".*where/)
  assert.match(pane,/(?:ui\.tap|action)\(row,.*"action"\)/)
 }
})

test('个人中心 · 长昵称与院系资料可换行，登录状态和管理按钮按实际字宽排列',()=>{
 const pane=java('ProfilePane'),card=pane.slice(pane.indexOf('private View account('),pane.indexOf('private View term('))
 assert.match(card,/naturalWidth\(school\)>beside/)
 assert.match(card,/if\(fullSchool\)ui\.place\(content,school,8\)/)
 assert.match(card,/identityLines\(sub,available,school\.getPaint\(\)::measureText\)/)
 assert.match(card,/identityLines\(status,available,login\.getPaint\(\)::measureText\)/)
 assert.match(card,/if\(below\)portrait\.bottomMargin/)
 assert.match(card,/accountStack\(available,\s*Math\.max\(naturalWidth\(login\),naturalWidth\(updated\)\),dp\(8\),naturalWidth\(link\)\)/)
 assert.match(card,/detail=stack\?ui\.column\(\):ui\.row\(\)/)
 assert.doesNotMatch(card,/setSingleLine|setMaxLines|setEllipsize|\.substring\(|\.bounded\(/)
})

test('JVM · 穷举 12 处课间组合，跨节课程、长按和个人中心窄屏边界',t=>{
 const exe=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gk-event-display-'))
 try{
  const file=path.join(dir,'BandTest.java')
  const stack=java('ProfilePane').match(/static boolean accountStack\([\s\S]*?\n    \}/)[0]
  const identity=java('ProfilePane').match(/static String identityLines\([\s\S]*?\n    \}/)[0]
  fs.writeFileSync(file,`package app.guanke.campus;
public class BandTest {
 ${stack}
 ${identity}
 static void ok(boolean value){if(!value)throw new AssertionError();}
 public static void main(String[] args){
  for(int room=188;room<=780;room++)for(int state:new int[]{92,125,150,205,296,450})
   for(int button:new int[]{99,130,163,201})
    ok(accountStack(room,state,8,button)==(state+8+button>room));
  ok(!accountStack(250,0,8,288)&&!accountStack(250,278,8,0));
  String info="文创学院 · 广播电视学 · 2026级 · 2班";
  ok(identityLines(info,60,String::length).equals(info));
  ok(identityLines(info,14,String::length).equals("文创学院 · 广播电视学\\n2026级 · 2班"));
  ok(identityLines(info,8,String::length).equals("文创学院\\n广播电视学\\n2026级\\n2班"));
  ok(identityLines("已登录 · •••• 1234",10,String::length).equals("已登录\\n•••• 1234"));
  for(int available=1;available<=70;available++){
   String grouped=identityLines(info,available,String::length);
   ok(grouped.replace("\\n"," · ").equals(info));
   ok(!grouped.contains("·\\n")&&!grouped.contains("\\n·"));
  }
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
