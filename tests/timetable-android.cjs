'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm')
const {spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const source=name=>fs.readFileSync(path.join(root,name),'utf8')
const android='android/app/src/main/java/app/guanke/campus/'
const kt=name=>source(android.replace('/java/','/kotlin/')+'Schedule'+name+'.kt')
const pager=kt('Pager'),board=kt('Board'),card=kt('Tile'),chooser=kt('Special')

test('小屏教室 · 缩放有界，短教室编号保留最后三位，换行不挤掉标题和读屏全名',()=>{
 assert.match(card,/room\.length <= 6 && place\.measureText\(room\) > width/)
 assert.match(card,/place\.textSize \*= [^\n]+\.coerceIn\(\.92f, 1f\)/)
 assert.match(card,/place\.fit\(room, \.85f\)/)
 assert.match(card,/room\.length in 2\.\.6/)
 assert.match(card,/room\.takeLast\(3\)\.all \{ it\.isDigit\(\) \}\) room\.length - 3/)
 assert.match(card,/!room\[at\]\.isLowSurrogate\(\)/)
 assert.match(card,/both\.lineCount == 2 && both\.getEllipsisCount\(1\) == 0 &&\s*both\.height - last\.height <= budget - title\.height/)
 assert.match(card,/card\.optString\("place"\)\.ifBlank \{ card\.optString\("sub"\) \}/)
 const floor=+card.match(/place\.fit\(room, ([.0-9]+)f\)/)[1]
 const min=+card.match(/place\.textSize \*= [^\n]+\.coerceIn\(([.0-9]+)f/)[1]
 for(const width of [68,76,98])for(const natural of [54,73,75.6,85,98,130]){
  const factor=Math.max(min,Math.min(1,(width-1)/(floor*natural)))
  const x=Math.max(floor,Math.min(1,(width-1)/(factor*natural)))
  assert.ok(factor>=.92 && x>=.85)
  if(natural*.92*.85<=width-1)assert.ok(factor*x*natural<=width)
 }
})

test('周课表 · 课程、日期、长按与格线共用实测边界，节次栏不扣除课程间距',()=>{
 assert.match(board,/TimetableMetrics\.dayAt\(x, boardWidth, spec\.axis, cols\)/)
 assert.match(board,/edge\(day\) - edge\(day - 1\) - margin \* 2/)
 assert.match(board,/rect\(0, grid\.bands\.periodTop\(n\), s\.axis, s\.line\)/)
 assert.match(board,/theme\.divider\(c, false, grid\.edge\(i\)\.toFloat\(\)/)
 assert.match(board,/c\.clipRect\(s.axis, s.header, grid.edge\(grid.cols\), bands.bottom\(\)\)/)
 assert.match(board,/theme\.divider\(c, true, grid\.edge\(start\)\.toFloat\(\),\s*rule\.y\.toFloat\(\), grid\.edge\(day - 1\)\.toFloat\(\), rule\.cut\)/)
 assert.match(board,/drawText\(date, size\.width \/ 2, baseline, value\)/)
 assert.match(board,/drawText\(mark, \(size\.width \+ value\.measureText\(date\)\) \/ 2 \+ 1\.dp\.toPx\(\), baseline, badge\)/)
 assert.match(board,/customActions = \(1\.\.11\)\.mapNotNull[\s\S]*?grid\.slot\(index, period\)/)
 assert.match(card,/StaticLayout\.Builder\.obtain\(value, 0, value\.length, paint, width\)/)
 assert.match(card,/while \(lines > 1 && titleLayout\.height > budget - 2 \* padding\)/)
 assert.match(chooser,/if \(active\) LaunchedEffect\(action\)[\s\S]*?request\.bringIntoView\(\)/)
 assert.match(chooser,/repeat\(columns - line\.size\)/)
})

test('切周轻动效 · 整页同步，禁用动画直接落位，选周反馈不拦截点击',()=>{
 const move=pager.slice(pager.indexOf('.graphicsLayer {'),pager.indexOf('ScheduleBoard(ui, grid'))
 assert.match(move,/translationX = \(index - 1\) \* boardWidth \+ offset/)
 assert.match(move,/scaleX = zoom\s*scaleY = zoom/)
 assert.doesNotMatch(move,/requestLayout|\.measure\(|\.setAlpha\(|ScheduleGrid\(/)
 assert.match(pager,/if \(motion && target != offset\)[\s\S]*?animate\(offset, target/)
 assert.match(pager,/e\.changes\.singleOrNull\(\) \?: break[\s\S]*?slop\.roundToInt\(\), !released/)
 assert.match(chooser,/\.iwTap\("选择\$label"\) \{ ui\.send\(action\) \}/)
 assert.match(chooser,/TimetableMetrics\.columns\(/)
 // Exercise the exact drag expressions with the numeric suffixes removed.
 const pull=pager.match(/motion -> (dx \* cap \/ \(2\.4f \* cap \+ abs\(dx\)\))/)[1]
 const zoom=move.match(/(1f - \.064f \* progress \* \(1 - progress\))/)[1]
 const evaluate=(expr,names)=>vm.runInNewContext('('+names+') => '+expr.replace(/(\d)f/g,'$1').replace('abs(','Math.abs('))
 const drag=evaluate(pull,'dx,cap'),scale=evaluate(zoom,'progress')
 for(const width of [263,303,348,387,641,879,1163,1369,2048]){
  const cap=Math.min(48,width*.14)
  let last=0
  for(let x=0;x<=width;x++){
   const delta=drag(x,cap),k=scale(x/width)
   assert.ok(delta>=last && delta<=cap && delta===-drag(-x,cap))
   assert.ok(k>=.984 && k<=1)
   last=delta
  }
  assert.equal(scale(0),1);assert.equal(scale(1),1)
 }
})

test('教学周抽屉 · 每周可到达，跨年、单双周、首尾及不完整的最后一行',()=>{
 const bridge=source('web/native.js'),app=source('web/app.js')
 const core=require('../web/core.js')
 const picker=bridge.slice(bridge.indexOf('function weekPicker()'),bridge.indexOf('function courseLines('))
 const jump=app.match(/function moveWeek\(x\)\{[^\n]+/)[0]
 const presets=app.slice(app.indexOf("case 'toggleWeek':"),app.indexOf("case 'color':"))
 for(const count of [1,2,15,18,19,20,21,29,30]){
  const t={count,title:'跨年学期',start:'2026-12-28'}
  const c={...core,t,items:[{week:1,day:1,first:1,last:2},{week:count,day:7,event:true}],
   demo:false,w:count,actual:()=>1,close(){},render(){},refreshWeeks(){},selectedWeeks:new Set(),
   $:()=>({dataset:{anchor:String(count)}})}
  vm.runInNewContext(picker+'\n'+jump+'\nfunction select(k,v){switch(k){'+presets+'}}',c)
  const weeks=c.weekPicker().choices
  assert.equal(weeks.length,count)
  assert.equal(weeks[0].today,true)
  assert.equal(weeks[0].load[0],2)
  assert.match(weeks[0].sub,/12.28.*1.3/)
  assert.equal(weeks.at(-1).on,true)
  assert.equal(weeks.at(-1).events,1)
  for(let i=1;i<=count;i++){
   assert.equal(weeks[i-1].action,'week:'+i)
   c.moveWeek(+weeks[i-1].action.split(':')[1])
   assert.equal(c.w,i)
  }
  c.moveWeek(count+1);c.moveWeek(0);assert.equal(c.w,count)
  for(const pick of ['odd','even','all','current']){
   c.select('preset',pick)
   const expected=core.range(1,count).filter(i=>pick==='all'||(pick==='current'?i===count:i%2===(pick==='odd'?1:0)))
   assert.deepEqual([...c.selectedWeeks],expected)
  }
  c.select('toggleWeek',String(count));assert.equal(c.selectedWeeks.size,0)
  c.select('toggleWeek','1');assert.deepEqual([...c.selectedWeeks],[1])
 }
})

test('安卓 JVM · 五列七列逐像素命中，快速甩动、反向、取消、首尾回正与选择器列宽',t=>{
 const jdk=process.env.JAVA_HOME
 const exe=name=>jdk?path.join(jdk,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-timetable-'))
 try{
  const file=path.join(dir,'CheckTable.java')
  fs.writeFileSync(file,`package app.guanke.campus;
import static app.guanke.campus.TimetableMetrics.*;
public class CheckTable {
    static void ok(boolean pass){if(!pass)throw new AssertionError();}
    public static void main(String[] args){
        for(int width:new int[]{263,303,348,387,641,879,1163,1369,2048}){
            for(int side:new int[]{38,46,74,97}){
                for(int cols:new int[]{5,7}){
                    ok(edge(width,side,cols,0)==side&&edge(width,side,cols,cols)==width);
                    ok(dayAt(side-.2f,width,side,cols)==0&&dayAt(width,width,side,cols)==0);
                    for(int i=1;i<=cols;i++){
                        int a=edge(width,side,cols,i-1),b=edge(width,side,cols,i);
                        ok(Math.abs(b-a-(width-side)/(float)cols)<1.01f);
                        for(float x=a;x<b;x+=.25f)ok(dayAt(x,width,side,cols)==i);
                    }
                }
            }
            for(int min:new int[]{96,104,115,152,198,249,285}){
                int cols=columns(width,min,8);
                ok(cols>=1&&cols<=4);
                ok(cols==1||(width-8*(cols-1))/cols>=min);
            }
            for(int direction:new int[]{-1,1}){
                int wanted=direction<0?2:0;
                float full=direction*width*.55f,fast=direction*920;
                ok(target(full,0,width,420,8,false,true,true)==wanted);
                ok(target(full,fast,width,420,8,true,true,true)==1);
                ok(target(full,-fast,width,420,8,false,true,true)==1);
                ok(target(full,fast,width,420,8,false,direction<0,direction>0)==1);
                ok(target(24*direction,fast,width,420,8,false,true,true)==wanted);
                ok(target(10*direction,fast,width,420,8,false,true,true)==1);
                ok(target(24*direction,0,width,420,8,false,true,true)==1);
            }
        }
    }
}`)
  const compile=spawnSync(exe('javac'),['-source','8','-target','8','-encoding','UTF-8','-d',dir,path.join(root,android,'TimetableMetrics.java'),file],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',dir,'app.guanke.campus.CheckTable'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
