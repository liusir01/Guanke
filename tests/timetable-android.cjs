'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm')
const {spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const source=name=>fs.readFileSync(path.join(root,name),'utf8')
const android='android/app/src/main/java/app/guanke/campus/'
const pager=source(android+'WeekPager.java')
const panels=source(android+'Panels.java')

test('小屏教室 · 只在短地点超宽时调整，换行不减少标题行数并保留读屏全名',()=>{
 const card=panels.slice(panels.indexOf('LinearLayout course('),panels.indexOf('TextView courseText('))
 assert.match(card,/shortRoom=place!=null&&!wide&&room.length\(\)<=6/)
 assert.match(card,/if\(shortRoom\)fitRoom\(place,room,inner\)/)
 assert.match(card,/int left=cellHeight-reserved-text\.getLineBottom\(lines-1\)-added/)
 assert.match(card,/if\(left>=0&&place\.getLayout\(\)\.getLineCount\(\)==2/)
 assert.match(card,/budget=cellHeight-2\*py-reserved-added/)
 assert.match(card,/String location=c\.optString\("place"\)[\s\S]*card\.setContentDescription\(.*location/)
})

test('周课表 · 课程、日期、长按与格线共用实测边界，节次栏不扣除课程间距',()=>{
 assert.match(pager,/TimetableMetrics\.dayAt\(e\.getX\(\),boardWidth,side,cols\)/)
 assert.match(pager,/edge\(day\)-edge\(day-1\)-2\*gap/)
 assert.match(pager,/int space=col==0\?0:gapY/)
 assert.match(pager,/theme\.divider\(c,false,edge\(i\),header,header\+11\*line,false\)/)
 assert.match(pager,/theme\.divider\(c,true,side,header\+i\*line,edge\(cols\)/)
 assert.match(pager,/drawText\(date,center,dateY,number\)/)
 assert.match(pager,/drawText\(mark,badgeX,dateY,badge\)/)
 assert.match(pager,/slotActions\(strip,i\+1\)/)
 assert.match(pager,/if\(index==1\|\|cancelled\|\|!isAttachedToWindow\(\)\)\{move\(0\)/)
 const course=source(android+'Panels.java')
 assert.match(course,/heading\.measure\(exact,natural\)/)
 assert.match(course,/detail\.measure\(exact,natural\)/)
 assert.match(course,/getLineBottom\(lines-1\)>budget/)
 assert.match(course,/String location=c\.optString\("place"\);\s*if\(location\.isEmpty\(\)\)location=room/)
 const chooser=source(android+'TermViews.java')
 assert.match(chooser,/if\(selected\)tile\.post\(/)
 assert.match(chooser,/scroll\.offsetDescendantRectToMyCoords\(tile,bounds\)/)
})

test('切周轻动效 · 整页同步，禁用动画直接落位，选周反馈不拦截点击',()=>{
 const move=pager.slice(pager.indexOf('void move(float distance)'),pager.indexOf('void releaseVelocity()'))
 assert.match(move,/animateDrag&&isHardwareAccelerated\(\)/)
 assert.match(move,/panes\[i\]\.setScaleX\(zoom\);panes\[i\]\.setScaleY\(zoom\)/)
 assert.doesNotMatch(move,/requestLayout|new |\.measure\(|\.setAlpha\(|\.setLayerType\(/)
 assert.match(pager,/if\(!ui\.motion\(\)\|\|offset==target\)\{\s*finishSettle\(index,target,false\);return;/)
 assert.match(pager,/ACTION_POINTER_DOWN\|\|kind==MotionEvent\.ACTION_POINTER_UP[\s\S]*?if\(offset!=0\)settle\(1,0\)/)
 const term=source(android+'TermViews.java')
 const touch=term.slice(term.indexOf('private void weekTouch('),term.indexOf('View chooser('))
 assert.match(touch,/MotionEvent\.ACTION_CANCEL/)
 assert.match(touch,/if\(!ui\.motion\(\)\)/)
 assert.match(touch,/motion\.start\(\);return false;/)
 assert.doesNotMatch(touch,/return true|ui\.send\(/)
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
    ${pager.slice(pager.indexOf('static float edgePull('),pager.indexOf('void move(float distance)'))}
    ${panels.slice(panels.indexOf('static float roomScale('),panels.indexOf('private void fitRoom('))}
    static void ok(boolean pass){if(!pass)throw new AssertionError();}
    public static void main(String[] args){
        // 320dp, seven days, 360dpi, 1.12x. Exercise the fitting bounds with
        // synthetic advances for 6B203, 体育馆, and a six-character identifier.
        for(float width:new float[]{73f,75.6f,85f}){
            float size=roomSize(25.2f,2.25f,width,68);
            float adjusted=width*size/25.2f,scale=roomScale(adjusted,68);
            ok(size>=25.2f*.92f&&size<=25.2f&&scale>=.85f&&scale<=1);
            ok(adjusted*scale<=68);
        }
        ok(roomSize(25.2f,2.25f,75,98)==25.2f&&roomScale(75,98)==1);
        ok(roomSize(22.5f,2.25f,140,30)>=9.5f*2.25f);
        ok(roomBreak("6B203")==2&&roomBreak("10B203")==3&&roomBreak("体育馆")==2);
        ok(roomBreak("A")==-1&&roomBreak("超过六个字的场地")==-1);
        ok(returnProgress(0)==0&&returnProgress(1)==1);
        ok(paneScale(0,0)==1&&edgePull(0,0)==0);
        float previous=0;
        for(int step=1;step<=1000;step++){
            float t=step/1000f,next=returnProgress(t);
            ok(next>=previous&&next<=1);previous=next;
        }
        for(int width:new int[]{263,303,348,387,641,879,1163,1369,2048}){
            ok(paneScale(0,width)==1&&paneScale(width,width)==1);
            float cap=Math.min(48,width*.14f),last=0;
            for(int x=0;x<=width;x++){
                float pull=edgePull(x,cap),scale=paneScale(x,width);
                ok(pull>=last&&pull<=cap&&pull==-edgePull(-x,cap));
                ok(scale>=.984f&&scale<=1&&scale==paneScale(-x,width));
                last=pull;
            }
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
