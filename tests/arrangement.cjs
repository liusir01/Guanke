'use strict'
// Exercise the native form protocol with local, synthetic terms only.
const assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
async function check(engine){
  const ios=engine==='webkit',errors=[]
  const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
  try{
    const page=await browser.newPage({viewport:{width:320,height:680},hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
    await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(ios=>{
      const layout=s=>{window.view=JSON.parse(s)},noop=()=>{}
      if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
        layout:{postMessage:layout},sync:{postMessage:noop},school:{postMessage:noop},dock:{postMessage:noop}
      }}})
      else window.GuankeDevice={layout,sync:noop,school:noop,theme:noop,preview:noop}
    },ios)
    await page.goto(home)
    await require('./fixtures.cjs').enterTable(page,'view')
    await page.evaluate(()=>{
      const term=K.blank()
      term.start='2026-08-31';term.count=18
      db.terms=[term];db.current=term.id;save();selectData();w=3;d=2;render()
      window.newExamCount=0
      window.GKPlanner={...window.GKPlanner,examAdded(){window.newExamCount++}}
    })
    let modal
    const emit=async(cmd,code,value='')=>{
      const state=await page.evaluate(async([ios,args])=>{
        window.gkNativeEvent(ios?JSON.stringify(args):args)
        await Promise.resolve()
        return {fault:window.view.fault,modal:window.view.modal,action:window.view.action}
      },[ios,[cmd,code,value]])
      assert.ok(!state.fault,JSON.stringify(errors))
      modal=state.modal
      return state
    }
    const tap=code=>emit('do',code)
    const field=name=>modal.rows.find(r=>r.type==='field'&&r.name===name)
    const set=(name,value)=>emit('field',String(field(name).id),value)
    const expand=label=>tap(modal.rows.find(r=>r.type==='inline'&&r.title.startsWith(label)).action)
    const data=()=>page.evaluate(()=>({events:t.events,courses:t.courses,count:newExamCount}))
    const weeks=()=>page.evaluate(()=>[...selectedWeeks].sort((a,b)=>a-b))
    // Empty and invalid long presses must not mutate the displayed week.
    for(const code of ['addSlot:0:1:2','addSlot:5:0:4','addSlot:5:2:12','addSlot:5:1:x']){
      await tap(code);assert.equal(modal,null)
    }
    await tap('add')
    const key=modal.key
    assert.equal(modal.title,'添加安排')
    assert.equal(field('kind').value,'活动')
    assert.deepEqual(field('kind').choices.map(x=>x.value),['活动','考试','作业','其他','课程'])
    assert.ok(field('kind').choices.every(c=>c.glyph&&c.symbol))
    assert.deepEqual(modal.rows.filter(x=>x.pair).map(x=>x.pair),['type','type','time','time'])
    assert.equal(field('date').min,'2026-08-31')
    assert.equal(field('date').max,'2027-01-03')
    assert.ok(!field('day')&&!field('first')&&!field('note'))
    await set('name','课程与考试 <A>')
    await set('room','7A-201')
    await set('date','2026-10-21')
    await set('begin','10:30');await set('end','12:05')
    await expand('备注');await set('note','课堂 & 考试')
    await set('kind','课程')
    assert.equal(modal.key,key)
    assert.equal(field('name').value,'课程与考试 <A>')
    assert.equal(field('room').value,'7A-201')
    assert.equal(field('note').value,'课堂 & 考试')
    assert.ok(!field('begin')&&!field('date'))
    assert.deepEqual(['day','first','last'].map(k=>field(k).value),['3','3','4'])
    assert.equal(field('first').pair,'period')
    assert.deepEqual(await weeks(),[8])
    await set('teacher','演示教师');await set('short','示例');await tap('color:4')
    await expand('上课周次');await tap('preset:none');await tap('nativeSubmit')
    assert.ok(modal.rows.some(x=>x.type==='warning'))
    await tap('preset:odd');assert.deepEqual(await weeks(),[1,3,5,7,9,11,13,15,17])
    await tap('preset:current');await tap('toggleWeek:9')
    assert.deepEqual(await weeks(),[8,9])
    await set('kind','考试')
    assert.deepEqual(['date','begin','end'].map(k=>field(k).value),['2026-10-21','10:30','12:05'])
    await set('kind','课程')
    assert.equal(field('teacher').value,'演示教师')
    assert.deepEqual(await weeks(),[8,9])
    await tap('nativeSubmit')
    assert.equal(modal,null)
    let snapshot=await data(),course=snapshot.courses[0]
    assert.equal(snapshot.events.length,0)
    assert.equal(snapshot.count,0)
    assert.equal(course.color,4)
    assert.equal(course.short,'示例')
    assert.deepEqual(course.weeks,[8,9])
    await tap('addSlot:8:3:4');assert.equal(modal,null)
    await tap('edit:'+course.id)
    assert.ok(!field('kind')&&field('day'))
    await set('room','改了未保存');await emit('back','')
    assert.deepEqual(await data(),snapshot)
    await tap('edit:'+course.id);await set('room','第二教学楼');await tap('nativeSubmit')
    snapshot=await data();assert.equal(snapshot.courses.length,1)
    assert.equal(snapshot.courses[0].room,'第二教学楼')
    assert.equal(snapshot.courses[0].id,course.id)
    // Empty timetable slots prefill their own date, not the selected day.
    await tap('addSlot:10:5:6')
    assert.deepEqual(['day','first','last'].map(k=>field(k).value),['5','6','6'])
    assert.deepEqual(await weeks(),[10])
    await set('kind','考试')
    assert.deepEqual(['date','begin','end'].map(k=>field(k).value),['2026-11-06','15:25','16:10'])
    await set('name','示例考试');await tap('nativeSubmit')
    snapshot=await data()
    const exam=snapshot.events[0]
    assert.equal(exam.kind,'考试');assert.ok(exam.addedAt>0);assert.equal(snapshot.count,1)
    await tap('editEvent:'+exam.id)
    assert.ok(!field('kind').choices.some(c=>c.value==='课程'))
    await set('room','试室 3');await tap('nativeSubmit')
    snapshot=await data()
    assert.equal(snapshot.events.length,1);assert.equal(snapshot.count,1)
    assert.equal(snapshot.events[0].addedAt,exam.addedAt)
    await tap('editEvent:'+exam.id);await set('begin','15:15');await tap('nativeSubmit')
    assert.equal((await data()).count,2)
    // Switching to a different week inside availability must preserve that context.
    await tap('free');await tap('freeMove:1');await tap('freeDay:4');await tap('freeSlot:5')
    await tap('freeEvent')
    assert.equal(field('date').value,'2026-11-12')
    await set('kind','课程')
    assert.deepEqual(['day','first','last'].map(k=>field(k).value),['4','5','8'])
    assert.deepEqual(await weeks(),[11])
    await tap('close')
    for(const [action,type] of [['newCourse','课程'],['addCourse','课程'],['newEvent','活动'],['addEvent','活动'],['addExam','考试']]){
      await tap(action);assert.equal(field('kind').value,type);assert.equal(field('name').value,'');await tap('close')
    }
    await tap('tab:agenda')
    assert.equal((await tap('homePlans')).action,'add')
    assert.equal(await page.evaluate(()=>window.view.home.expanded),true)
    assert.equal((await tap('filter:exams')).action,'addExam')
    // In a new profile, creating the term must preserve the chosen section.
    await page.evaluate(()=>{db.terms=[];db.current='';save();selectData();render()})
    const taskHome=await tap('filter:tasks')
    await tap(taskHome.action)
    assert.equal(modal.title,'新建个人课表')
    await tap('nativeSubmit')
    assert.equal(modal.title,'添加安排')
    assert.equal(field('kind').value,'作业')
    await set('name','写作业')
    await tap('nativeSubmit')
    assert.equal((await data()).events[0].kind,'作业')
    assert.deepEqual(errors,[])
    console.log('PASS',engine,'unified add, dates, paired fields, week presets, cancel, edit, exam reminders, free periods')
  }finally{await browser.close()}
}
;(async()=>{for(const engine of ['chromium','webkit'])await check(engine)})().catch(e=>{console.error(e);process.exitCode=1})
