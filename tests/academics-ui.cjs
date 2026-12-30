'use strict'
// Isolated school cache, no network access or credentials.
const test=require('node:test'),a=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
for(const engine of ['chromium','webkit'])test(engine+' · 学业概览、试算、预检、趋势、时间提醒与官方操作边界',async t=>{
 const ios=engine==='webkit',errors=[]
 const b=await require('playwright-core')[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 t.after(()=>b.close())
 const p=await b.newPage({viewport:{width:350,height:800},hasTouch:true,serviceWorkers:'block'})
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 await p.addInitScript(ios=>{
  window.calls=[];window.opened=[];window.downloads=[]
  const sync=s=>calls.push(JSON.parse(s)),school=s=>opened.push(s)
  const layout=s=>{window.model=JSON.parse(s);if(model.fault)throw Error('native view')}
  const save=(name,data)=>downloads.push({name,data})
  if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
   sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage:school},save:{postMessage:({name,data})=>save(name,data)}
  }}})
  else window.GuankeDevice={sync,layout,school,save}
  window.emit=msg=>window.gkNativeEvent(ios?JSON.stringify(msg):msg)
 },ios)
 await p.goto(home)
 await require('./fixtures.cjs').enterTable(p,'model')
 const tap=action=>p.evaluate(a=>emit(['do',a,'']),action)
 const field=(id,v)=>p.evaluate(([id,v])=>emit(['field',String(id),String(v)]),[id,v])
 const rows=()=>p.evaluate(()=>(model.modal||model).rows)
 const view=async()=>JSON.stringify(await rows())
 const form=async values=>{
  for(const [name,v]of Object.entries(values)){
   const control=(await rows()).find(x=>x.type==='field'&&x.name===name)
   a.ok(control,name+' field missing')
   await field(control.id,v)
  }
  await tap('nativeSubmit')
 }
 await tap('tab:school')
 a.match(await view(),/学业概览/);a.deepEqual((await rows())[0].choices.map(c=>c.value),['—','—','—'])
 a.equal((await rows())[0].choices[2].required,'')
 a.equal((await rows())[0].progress,-1)
 a.equal((await rows()).some(x=>x.rowKey==='school-trend'),false)
 a.ok(!(await rows()).some(x=>x.rowKey==='school-tasks'))
 await tap('allServices')
 a.ok((await rows()).flatMap(r=>r.choices||[]).some(x=>x.action==='academic:plans'))
 await tap('academic:plans');a.match(await view(),/毕业预检/)
 await tap('academic:forecast');a.match(await view(),/查询课程成绩/)
 a.equal(await p.evaluate(()=>model.modal.back),true)
 await tap('nativeBack')
 a.equal(await p.evaluate(()=>model.modal.title),'学业规划')
 await tap('close')
 a.equal(await p.evaluate(()=>model.modal.title),'全部服务')
 await tap('close')
 a.equal(await p.evaluate(()=>model.modal),null)
 await p.evaluate(()=>{
  const z=K.blank();z.title='测试学期';z.start=K.monday(K.now().date);z.count=15
  z.courses=[{name:'模拟课甲',school:true,id:'abc',day:1,weeks:[1,3,5],teacher:'',room:'',first:1,last:2,color:1,note:''}]
  db.terms=[z];db.current=z.id;selectData()
  const grades=[{name:'模拟课甲',method:'闭卷',score:'80',points:'3',credit:'2',term:'2025-2026-1'},
    {name:'模拟课乙',score:'良好',points:'3.5',credit:'2',term:'2025-2026-2'},
    {name:'模拟课丙',score:'42',points:'0',credit:'1',term:'2025-2026-2'}]
  const exams=[{name:'模拟考试',date:K.plus(K.now().date,1),begin:'09:00',end:'10:00'},
   {name:'模拟补考',date:K.plus(K.now().date,2),begin:'10:00',end:'11:00'}]
  GKStudyUI.academicContext=()=>({term:'2025-2026-1',grades,progress:[{name:'合计',need:'100',got:'75'},{name:'测试模块',need:'20',got:'15'}],
   exams,updatedAt:Date.now()})
  // Home consumes the verified exam summary separately from the grades
  // and course details supplied to the academic planning pages.
  const snapshot={...GKStudyUI.homeSnapshot(),exams}
  GKStudyUI.homeSnapshot=()=>snapshot
  GKNative.schedule()
 })
 await p.waitForFunction(()=>model.rows.some(row=>row.rowKey==='school-tasks'))
 const current=await view()
 const tasks=(await rows()).find(x=>x.rowKey==='school-tasks')
 a.deepEqual(tasks.choices.map(x=>x.action),['academic:risk'])
 a.match(tasks.choices[0].title,/未通过/)
 const overview=(await rows()).find(x=>x.rowKey==='school-overview')
 a.deepEqual(overview.choices.map(c=>[c.title,c.value,c.action]),[
  ['平均学分绩点','2.600','study:grade'],['加权平均分','67.33','study:grade'],['已修学分','4','study:completion']])
 a.equal(overview.choices[2].required,'100');a.equal(overview.progress,4/100)
 a.doesNotMatch(current,/75 \/ 100|模拟考试/)
 const trend=(await rows()).find(x=>x.rowKey==='school-trend')
 a.equal(trend.action,'academic:history')
 a.deepEqual(trend.choices.map(c=>[c.title,c.value]),[['2025-2026-1','3.000'],['2025-2026-2','2.333']])
 await tap(trend.action)
 a.equal(await p.evaluate(()=>model.modal.title),'学期趋势')
 await tap('close')
 await tap('tab:agenda')
 const exam=await p.evaluate(()=>model.home.metrics.find(x=>x.id==='exam'))
 a.equal(exam.value,'模拟考试');a.equal(exam.action,'study:exam')
 await tap('tab:school')
 await tap('academic:plans');await tap('academic:forecast')
 await form({target:'3',credits:'5',score:'90'})
 a.match(await view(),/3\.4/);a.match(await view(),/3\.3/)
 await tap('academic:plans');await tap('academic:review')
 a.match(await view(),/仅供参考/);a.match(await view(),/学校正式审核结果/);a.match(await view(),/测试模块/)
 a.match(await view(),/已出成绩且通过/);a.match(await view(),/还差 96 学分/)
 await tap('academic:history')
 a.equal((await rows()).filter(r=>r.type==='figure'&&r.choices.length===2).length,2)
 await tap('academic:risk')
 a.match(await view(),/模拟课丙/);a.match(await view(),/重修报名/)
 a.match(await view(),/模拟补考/);a.doesNotMatch(await view(),/模拟考试/)
 a.match(await view(),/需进入学校系统自行确认/)
 await tap('academic:assessment');a.match(await view(),/闭卷/);a.match(await view(),/模拟课甲/)
 await p.evaluate(()=>{
  const current=GKStudyUI.academicContext()
  GKStudyUI.academicContext=()=>({...current,term:'2026-2027-1'})
  GKAcademics.invalidate('grade')
 })
 a.doesNotMatch(await view(),/闭卷/);a.match(await view(),/模拟课甲/)
 await tap('academic:history')
 await p.evaluate(()=>{
  GKStudyUI.academicContext=()=>({grades:null,progress:null})
  GKAcademics.invalidate()
 })
 a.doesNotMatch(await view(),/2025-2026/);a.match(await view(),/查询课程成绩/)
 await tap('academic:remind')
 const tomorrow=await p.evaluate(()=>K.plus(K.now().date,2))
 await form({title:'复习计划',date:tomorrow,time:'15:35',lead:'5'})
 const saved=await p.evaluate(()=>downloads.at(-1))
 a.match(saved.name,/\.ics$/);a.match(saved.data,/TRIGGER:-PT5M/)
 a.deepEqual(await p.evaluate(()=>opened),[])
 a.equal(await p.evaluate(()=>calls.filter(c=>c.cmd==='start').length),0)
 a.deepEqual(errors,[])
})
