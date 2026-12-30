'use strict'
// Run the shipped JS with an isolated native transport and a controlled clock.
const test=require('node:test'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core'),path=require('node:path'),{pathToFileURL}=require('node:url')
const dir=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
const term='2026-2027-1',at=Date.parse('2026-09-07T09:48:00+08:00')
const rows={
 exam:[{name:'合成考试',when:'2026-09-09 08:30-10:10',room:'测试考场',seat:'不应外带的座位'}],
 completion:[{name:'培养方案总计',got:'36',need:'144',left:'108',status:'修读中',courses:[]}],
 record:[{name:'学院',value:'合成学院'},{name:'姓名',value:'测试同学'},{name:'教务账号',value:'•••• 4321'}],
 grade:[{term,name:'模拟甲',credit:'3',score:'90',points:'4'},{term,name:'模拟乙',credit:'1',score:'0',points:'0'}]
}

test('dashboard idle study requests',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.GK_CHROME})
 t.after(()=>browser.close())
 const ctx=await browser.newContext({serviceWorkers:'block',timezoneId:'Asia/Shanghai',locale:'zh-CN'})
 const unexpected=[]
 await ctx.route('**/*',r=>{
  if(r.request().url().startsWith(dir))return r.continue()
  unexpected.push('external request');return r.abort()
 })
 const p=await ctx.newPage()
 p.on('pageerror',e=>unexpected.push(e.message))
 await p.clock.install({time:new Date(at-10000)})
 await p.clock.pauseAt(new Date(at))
 await p.addInitScript(({term,at})=>{
  const mode=location.search.slice(1)
  if(mode==='offline')Object.defineProperty(navigator,'onLine',{value:false,configurable:true})
  const course={id:'one',name:'模拟课堂',room:'模拟教室',day:1,first:1,last:2,weeks:[2],teacher:'模拟教师',color:1,school:true}
  const schedule={id:'sheet',title:'合成测试学期',start:'2026-08-31',count:20,events:[],courses:[course]}
  const sheet={id:schedule.id,courseAt:at-2*86400000,changesAt:at-1000,changes:[],issue:''}
  const campus={active:true,lastCode:term,sheets:{[term]:sheet}}
  if(mode==='local'){course.school=false;campus.sheets={}}
  if(mode==='inactive')campus.active=false
  if(mode==='detached')campus.detached=true
  if(mode==='pending')campus.identityPending=true
  if(mode==='error')campus.error='network'
  if(mode==='issue')sheet.issue='incomplete'
  if(mode==='other')campus.lastCode='2025-2026-2'
  if(mode==='old')schedule.start='2025-08-25'
  if(mode==='unsynced')sheet.courseAt=0
  if(mode!=='resume'){
   localStorage.clear();sessionStorage.clear()
   localStorage.setItem('guanke-local-1',JSON.stringify({current:schedule.id,terms:[schedule],campus,startAt:mode==='table'?'table':'agenda'}))
  }
  window.calls=[];window.writes=[];window.frameCount=0
  const save=Storage.prototype.setItem
  Storage.prototype.setItem=function(k,v){writes.push(v);return save.call(this,k,v)}
  window.GuankeDevice={
   layout(raw){window.model=JSON.parse(raw);frameCount++;if(model.fault)throw Error('native layout fault')},
   sync(raw){calls.push({...JSON.parse(raw),frameCount})},
   cache(raw){writes.push(raw);return true},
   preview(){},theme(){},school(){throw Error('unexpected school UI')}
  }
 },{term,at})
 const advance=ms=>p.clock.runFor(ms)
 const state=()=>p.evaluate(()=>model)
 const commands=()=>p.evaluate(()=>calls)
 const starts=async()=>(await commands()).filter(x=>x.cmd==='start')
 const values=()=>p.evaluate(()=>{
  const [grade,,credits]=GKCenters.school().rows[0].choices
  return [model.home.metrics[1].value,credits.value.split(' / ')[0],grade.value]
 })
 const tap=key=>p.evaluate(k=>gkNativeEvent(['do',k,'']),key)
 const back=()=>p.evaluate(()=>gkNativeEvent(['back','','']))
 const open=async(mode='linked')=>{
  await p.goto(dir+'index.html?'+mode)
  assert.equal((await state()).tab,mode==='table'?'table':'agenda')
  assert.deepEqual(await commands(),[])
  if(mode!=='table'){
   assert.equal((await state()).home.demo,false)
   assert.deepEqual(await values(),['—','—','—'])
  }
 }
 const reply=({ticket,phase},type='study',data={rows:rows[phase],term,total:rows[phase].length,more:false})=>
  p.evaluate(([id,event])=>gkSyncReport(id,JSON.stringify(event)),[ticket,{phase,type,data}])

 await t.test('first frame precedes sequential, noninteractive reads and reusable volatile results',async()=>{
  await open()
  const foreign=await p.evaluate(()=>{
   GKStudyUI.acceptHome('comparison',{at:Date.now(),more:false,rows:[{name:'合计',need:'190'}]})
   GKStudyUI.acceptHome('completion',{at:Date.now(),more:true,rows:[{name:'毕业要求',need:'180'}]})
   return [GKStudyUI.homeSnapshot().required,GKStudyUI.academicContext().progress,GKCenters.school().rows[0].choices[2].required]
  })
  assert.deepEqual(foreign,[null,null,''])
  const [,exam]=(await state()).home.metrics
  assert.equal((await state()).home.metrics.length,2)
  assert.match(await p.evaluate(()=>GKCenters.school().rows[0].sub),/正在查询/)
  assert.doesNotMatch(exam.detail,/没有考试|无考试/)
  await advance(500)
  assert.deepEqual(await commands(),[])
  await advance(1000)
  const expected=['—','—','—'],kinds=['grade','completion','exam','record']
  for(const [i,phase] of kinds.entries()){
   const requests=await starts(),job=requests.at(-1)
   assert.deepEqual(requests.map(x=>x.phase),kinds.slice(0,i+1))
   assert.ok(job.frameCount>0)
   assert.equal(job.interactive,false)
   assert.equal((await state()).modal,null)
   assert.equal((await state()).home.busy,false)
   if(phase==='grade'){
    await reply(job,'study',{term,rows:rows.grade.slice(0,1),total:2,more:true})
    await advance(800)
    assert.deepEqual(await values(),expected)
    assert.equal((await commands()).at(-1).seen,1)
    await reply(job,'study',{term,rows:rows.grade.slice(1),total:2,more:false})
   }else await reply(job)
   // Programme requirements and completed results arrive separately.
   if(phase==='exam')expected[0]='合成考试'
   if(phase==='grade'){expected[1]='3';expected[2]='3.000'}
   assert.deepEqual(await values(),expected)
   const credits=await p.evaluate(()=>GKCenters.school().rows[0])
   assert.equal(credits.choices[2].value,'3')
   assert.equal(credits.choices[2].required,phase==='grade'?'':'144')
   assert.equal(credits.choices[2].action,'study:completion')
   assert.equal(credits.progress,phase==='grade'?-1:3/144)
   assert.equal((await starts()).length,i+1)
   await advance(1000)
  }
  assert.deepEqual((await commands()).filter(x=>x.cmd!=='poll').map(x=>x.cmd+':'+x.phase),
   kinds.flatMap(k=>['start:'+k,'finish:'+k]))
  assert.doesNotMatch(JSON.stringify((await state()).home),/不应外带的座位|模拟甲|模拟乙/)
  await tap('tab:me');await tap('tab:agenda');await advance(5000)
  assert.deepEqual(await values(),expected)
  for(const metric of [(await state()).home.metrics[1],{action:'study:completion'},{action:'study:grade'}]){
   await tap(metric.action)
   assert.ok((await state()).modal.rows.every(r=>r.type!=='loading'))
   await back()
  }
  await advance(5000)
  assert.equal((await starts()).length,4)
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,writes])),/合成考试|测试考场|不应外带的座位|模拟甲|模拟乙|修读中|合成学院|测试同学|4321/)
 })

 const snapshot=()=>p.evaluate(()=>GKStudyUI.homeSnapshot())
 const previewKey='guanke-home-summary-1'
 const preview=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),previewKey)
 const priorOverview=()=>p.evaluate(()=>{
  const r=GKCenters.school().rows[0]
  return {values:r.choices.map(c=>c.value),required:r.choices[2].required,sub:r.sub,progress:r.progress}
 })
 const resume=()=>p.goto(dir+'index.html?resume')
 const preparePreview=async()=>{
  await open();await advance(700)
  for(const phase of ['grade','completion','exam','record']){
   const job=(await starts()).at(-1)
   assert.equal(job.phase,phase)
   await reply(job);await advance(300)
  }
 }
 await t.test('cold launch shows a strictly bounded preview while actual results refresh independently',async()=>{
  await preparePreview()
  const data=await preview()
  assert.deepEqual(Object.keys(data).sort(),['binding','exam','grade','plan'])
  assert.deepEqual(Object.keys(data.grade).sort(),['at','earned','gpa','partial','weighted'])
  assert.deepEqual(Object.keys(data.plan).sort(),['at','required'])
  assert.deepEqual(Object.keys(data.exam).sort(),['at','begin','date','end'])
  assert.equal(data.exam.begin,'08:30')
  assert.doesNotMatch(JSON.stringify(data),/合成|模拟|测试|座位|4321|课堂|修读中/)
  assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem('guanke-local-1')),/earned|gpa|合成考试|测试同学|4321/)
  await resume()
  assert.deepEqual(await commands(),[])
  assert.deepEqual(await values(),['9月9日 08:30','3','3.000'])
  const metrics=async()=>(await state()).home.metrics.slice(1)
  for(const item of await metrics())assert.match(item.detail,/上次结果/)
  assert.equal((await snapshot()).gpa,null)
  assert.deepEqual(await priorOverview(),{values:['3.000','67.5','3'],required:'144',sub:'上次结果 · 正在刷新',progress:3/144})
  assert.equal(await p.evaluate(()=>GKCenters.school().rows.some(r=>r.rowKey==='school-trend')),false)
  assert.deepEqual(await p.evaluate(()=>Object.values(GKStudyUI.academicContext()).filter(Array.isArray)),[])
  await advance(700)
  const [job]=await starts()
  assert.equal(job.phase,'grade')
  assert.deepEqual(await values(),['9月9日 08:30','3','3.000'])
  await reply(job,'study',{term:'全部学期',rows:rows.grade.slice(0,1),total:1,more:false})
  assert.deepEqual(await values(),['9月9日 08:30','3','4.000'])
  assert.deepEqual((await priorOverview()).values,['4.000','90','3'])
  assert.equal((await priorOverview()).required,'144')
  assert.match((await priorOverview()).sub,/上次结果/)
  assert.ok(!await p.evaluate(()=>GKStudyUI.dashboardSnapshot(GKStudyUI.homeSnapshot()).previousGrade))
  assert.ok(await p.evaluate(()=>GKStudyUI.dashboardSnapshot(GKStudyUI.homeSnapshot()).previousPlan))
  await advance(300)
  await reply((await starts()).at(-1))
  assert.ok(!await p.evaluate(()=>GKStudyUI.dashboardSnapshot(GKStudyUI.homeSnapshot()).previousPlan))
  assert.doesNotMatch((await priorOverview()).sub,/上次结果/)
  await advance(300)
  await reply((await starts()).at(-1),'study',{term,rows:[],empty:true,more:false})
  assert.equal((await metrics())[0].value,'—')
  assert.equal((await preview()).exam,undefined)
  await resume();await advance(700)
  await reply((await starts())[0],'study',{term:'全部学期',rows:[],empty:true,more:false})
  assert.deepEqual(await values(),['—','—','—'])
  assert.equal((await preview()).grade,undefined)
  assert.deepEqual((await priorOverview()).values,['—','—','—'])
  assert.equal((await priorOverview()).required,'144')
 })
 await t.test('stale, future, malformed and differently bound previews never fill the dashboard',async()=>{
  await preparePreview()
  const original=await preview()
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('guanke-local-1')))
  for(const mode of ['expired','future','corrupt','resynced','unlinked','login','pending','term']){
   await p.evaluate(([key,data,mode,term,db])=>{
    const campus=db.campus
    if(mode==='expired'||mode==='future'){
     for(const part of ['grade','plan','exam'])data[part].at=Date.now()+(mode==='expired'?-86400000:1000)
    }
    if(mode==='resynced')campus.sheets[term].courseAt++
    if(mode==='unlinked')campus.active=false
    if(mode==='login'){campus.active=true;campus.error='login'}
    if(mode==='pending'){campus.error='';campus.identityPending=true}
    if(mode==='term')db.current=db.terms[0].id=campus.sheets[term].id='another-sheet'
    localStorage.setItem('guanke-local-1',JSON.stringify(db))
    localStorage.setItem(key,mode==='corrupt'?'{':JSON.stringify(data))
   },[previewKey,original,mode,term,saved])
   await resume()
   assert.deepEqual(await values(),['—','—','—'],mode)
   assert.equal(await preview(),null,mode)
   assert.deepEqual((await priorOverview()).values,['—','—','—'],mode)
  }
 })
 await t.test('independent preview timestamps keep an ended exam and an expired plan off the home screen',async()=>{
  await preparePreview()
  await p.evaluate(key=>{
   const data=JSON.parse(localStorage.getItem(key))
   data.exam.date=K.now().date
   data.exam.begin='00:01';data.exam.end='00:02'
   data.plan.at=Date.now()-86400000
   localStorage.setItem(key,JSON.stringify(data))
  },previewKey)
  await resume()
  assert.deepEqual(await values(),['—','3','3.000'])
  assert.deepEqual(Object.keys(await preview()).sort(),['binding','grade'])
  await advance(600)
  await reply((await starts())[0],'network')
  assert.deepEqual(await values(),['—','3','3.000'])
  assert.match((await priorOverview()).sub,/上次结果/)
 })
 await t.test('session changes, logout, query clearing and term removal erase the stored preview',async()=>{
  for(const mode of ['interactive','cleared','expired','clearQueries','remove','logout']){
   await preparePreview();await resume()
   assert.ok(await preview(),mode)
   if(mode==='clearQueries')await tap('centerClearQueries')
   else if(mode==='logout')await tap('syncDisconnect')
   else if(mode==='remove'){
    await tap('delTerm')
    await tap('remove:delTerm:')
   }else if(mode==='expired'){
    await advance(700)
    await reply((await starts())[0],'session')
   }else await p.evaluate(s=>gkSchoolSession(s),mode)
   assert.equal(await preview(),null,mode)
  }
 })
 const profile=()=>p.evaluate(()=>GKStudyUI.schoolSummary())
 const firstPage={term,rows:rows.grade.slice(0,1),total:2,more:true}
 const lastPage={term,rows:rows.grade.slice(1),total:2,more:false}
 const overview=async()=>(await state()).rows.find(x=>x.rowKey==='school-overview')
 await t.test('timetable launch loads both school and home before either is opened',async()=>{
  await open('table');await advance(600)
  for(const phase of ['grade','completion','exam']){
   const job=(await starts()).at(-1)
   assert.equal(job.phase,phase)
   assert.equal(job.interactive,false)
   assert.equal((await state()).tab,'table')
   const heading=phase==='grade'?'全部学期':phase==='completion'?'培养方案':term
   await reply(job,'study',{term:heading,rows:rows[phase],total:rows[phase].length,more:false})
   await advance(300)
  }
  await tap('tab:school')
  assert.equal((await overview()).progress,3/144)
  await tap('tab:agenda')
  assert.deepEqual(await values(),['合成考试','3','3.000'])
  assert.deepEqual((await state()).home.timeline.map(x=>x.name),['模拟课堂'])
  assert.deepEqual((await starts()).map(x=>x.phase),['grade','completion','exam','record'])
 })
 await t.test('timetable launch and tab changes share the full read, including pagination',async()=>{
  await open('table');await advance(350);await tap('tab:agenda');await advance(250)
  const [job]=await starts()
  assert.equal(job.phase,'grade')
  await tap('tab:table');await reply(job,'study',firstPage)
  await tap('tab:school');await advance(500)
  assert.match((await overview()).sub,/正在查询成绩/)
  assert.doesNotMatch(JSON.stringify(await state()),/模拟甲/)
  assert.equal((await snapshot()).gpa,null)
  const poll=(await commands()).at(-1)
  assert.deepEqual([poll.cmd,poll.ticket,poll.page,poll.seen],['poll',job.ticket,1,1])
  await tap('tab:table');await reply(job,'study',lastPage)
  assert.equal((await snapshot()).earned,3)
  assert.equal((await snapshot()).gpa,3)
  await advance(500);await tap('tab:school')
  const stats=await overview()
  assert.equal(stats.progress,-1)
  assert.match(stats.choices[0].value,/^3(?:\.0+)?$/)
  assert.equal(stats.choices[2].value,'3')
  assert.equal(stats.choices[2].required,'')
  const plan=(await starts()).at(-1)
  assert.equal(plan.phase,'completion')
  await reply(plan)
  assert.equal((await overview()).progress,3/144)
  await advance(500);await tap('tab:agenda')
  await reply((await starts()).at(-1))
  assert.deepEqual(await values(),['合成考试','3','3.000'])
  assert.deepEqual((await starts()).map(x=>x.phase),['grade','completion','exam'])
 })
 await t.test('a different manual request preempts the pass and stale replies cannot fill the overview',async()=>{
  await open();await advance(1500)
  const [idle]=await starts()
  await tap('study:exam')
  const manual=(await starts()).at(-1)
  assert.equal(manual.phase,'exam');assert.equal(manual.interactive,true)
  assert.notEqual(manual.ticket,idle.ticket)
  await reply(idle);await advance(3000)
  assert.equal((await starts()).length,2)
  assert.equal((await snapshot()).gpa,null)
  await reply(manual);await back()
  assert.deepEqual(await values(),['合成考试','—','—'])
  await advance(1000)
  assert.deepEqual((await starts()).map(x=>x.phase),['grade','exam','grade'])
 })

 await t.test('login expiry is silent and does not loop on return',async()=>{
  for(const type of ['login','session']){
   await open();await advance(1500)
   const [job]=await starts()
   for(let i=0;i<12;i++){
    await reply(job,type)
    if((await commands()).at(-1).cmd==='finish')break
    await advance(800)
   }
   assert.equal((await commands()).at(-1).cmd,'finish')
   assert.equal((await state()).modal,null)
   await tap('tab:table');await tap('tab:agenda');await advance(65000)
   assert.equal((await starts()).length,1)
   assert.ok((await commands()).every(x=>!x.interactive&&['start','poll','finish'].includes(x.cmd)))
   assert.deepEqual(await values(),['—','—','—'])
   assert.equal((await state()).home.sync,'登录已失效')
   await tap('tab:me')
   assert.equal((await state()).rows.find(r=>r.rowKey==='profile-account').status,'登录已失效')
   await tap('centerAccount')
   assert.match(JSON.stringify((await state()).modal.rows),/登录已失效/)
   assert.equal((await starts()).length,1)
  }
 })

 await t.test('silent expiry stays on the linked sheet until verified manual data or sign-out',async()=>{
  await preparePreview();await resume();await advance(700)
  const [stale]=await starts()
  const saved=await p.evaluate(()=>JSON.stringify(db.campus))
  await reply(stale,'session')
  await reply(stale);await advance(500)
  assert.equal((await state()).home.sync,'登录已失效')
  assert.deepEqual(await values(),['—','—','—'])
  assert.equal(await preview(),null)
  assert.equal(await p.evaluate(()=>JSON.stringify(db.campus)),saved)
  await p.evaluate(()=>db.terms.push({...K.blank(),id:'another',title:'独立本地学期'}))
  await tap('use:another');await advance(700)
  assert.equal(await p.evaluate(()=>GKLink.accountState().status),'本机课表')
  await tap('use:sheet');await tap('tab:agenda');await advance(700)
  assert.equal((await state()).home.sync,'登录已失效')
  await tap('syncPanel')
  assert.match(JSON.stringify((await state()).modal.rows),/登录并同步/)
  await tap('close')
  assert.equal((await starts()).length,1)
  await tap('study:grade')
  const manual=(await starts()).at(-1)
  assert.equal(manual.interactive,true)
  await reply(manual,'trusted')
  assert.equal(await p.evaluate(()=>GKLink.accountState().status),'登录已失效')
  await reply(manual);await tap('close')
  assert.equal((await state()).home.sync,'')
  assert.deepEqual(await values(),['—','3','3.000'])
  assert.equal(await p.evaluate(()=>GKLink.accountState().status),'已同步')
  await open();await advance(700);await reply((await starts())[0],'session')
  await tap('syncOff');await tap('syncDisconnect')
  assert.equal((await commands()).at(-1).cmd,'logout')
  assert.equal(await p.evaluate(()=>GKLink.accountState().status),'已断开教务同步')
  assert.equal(await p.evaluate(()=>t.courses[0].name),'模拟课堂')
 })

 await t.test('a transport fault or unverifiable data alone does not declare login expiry',async()=>{
  for(const type of ['network','blocked','mismatch','authInteraction','incomplete']){
   await open();await advance(700)
   await reply((await starts())[0],type)
   assert.equal((await state()).home.sync,'',type)
   assert.equal(await p.evaluate(()=>GKLink.accountState().status),'已同步',type)
   assert.equal((await state()).modal,null)
  }
 })

 await t.test('auth change discards both cached data and late replies',async()=>{
  for(const status of ['interactive','cleared']){
   await open();await advance(1500)
   await reply((await starts())[0]);await advance(1000)
   const old=(await starts())[1]
   assert.equal(old.phase,'completion')
   assert.deepEqual(await values(),['—','3','3.000'])
   await p.evaluate(s=>gkSchoolSession(s),status)
   await reply(old);await advance(5000)
   assert.deepEqual(await values(),['—','—','—'])
   assert.equal((await starts()).length,2)
   assert.equal((await commands()).at(-1).cmd,'finish')
   await tap('study:completion')
   const fresh=(await starts()).at(-1)
   assert.equal(fresh.interactive,true)
   assert.notEqual(old.ticket,fresh.ticket)
   await reply(old)
   assert.ok((await state()).modal.rows.some(r=>r.type==='loading'))
   await reply(fresh,'study',{term,rows:[{...rows.completion[0],got:'60',left:'84'}],total:1,more:false})
   assert.ok((await state()).modal.rows.every(r=>r.type!=='loading'))
   assert.match(JSON.stringify((await state()).modal),/\b60\b/)
  }
 })

 await t.test('opening grades adopts the silent ticket and never exposes a partial GPA',async()=>{
  await open();await tap('tab:school');await advance(800)
  const [job]=await starts()
  assert.equal(job.phase,'grade');assert.equal(job.interactive,false)
  await reply(job,'study',firstPage)
  await p.evaluate(()=>gkSyncResume())
  await reply(job,'pageReady');await advance(200)
  const poll=(await commands()).at(-1)
  assert.deepEqual([poll.cmd,poll.ticket,poll.page,poll.seen],['poll',job.ticket,1,1])
  assert.equal((await snapshot()).gpa,null)
  assert.doesNotMatch(JSON.stringify(await state()),/模拟甲/)
  await tap('study:grade');await advance(100)
  assert.equal((await starts()).length,1)
  assert.match(JSON.stringify((await state()).modal),/模拟甲/)
  await reply(job,'study',lastPage)
  assert.equal((await snapshot()).gpa,3)
  await back();await tap('study:grade')
  assert.equal((await starts()).length,1)
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,writes])),/模拟甲|模拟乙/)
 })
 await t.test('abandoned and incomplete reads cannot fill the cache or open a login screen',async()=>{
  for(const mode of ['pause','session','auth','timeout','manual','cancel','term','blocked','duplicate','total','badrow','mismatch']){
   await open();await tap('tab:school');await advance(800)
   const [job]=await starts()
   if(['session','blocked','mismatch'].includes(mode))await reply(job,mode)
   else{
    await reply(job,'study',firstPage)
    if(mode==='pause')await p.evaluate(()=>gkSyncPause())
    if(mode==='auth')await p.evaluate(()=>gkSchoolSession('interactive'))
    if(mode==='timeout')await advance(24500)
    if(mode==='manual')await tap('study:exam')
    if(mode==='cancel'){await tap('study:grade');await tap('studyCancel')}
    if(mode==='term')await p.evaluate(()=>GKLink.onTermSelection())
    if(mode==='duplicate')await reply(job,'study',firstPage)
    if(mode==='total')await reply(job,'study',{...lastPage,total:3})
    if(mode==='badrow')await reply(job,'study',{...lastPage,rows:[{name:'不完整成绩'}]})
   }
   await reply(job,'study',lastPage)
   assert.equal((await snapshot()).gpa,null,mode)
   assert.equal((await commands()).filter(x=>x.ticket===job.ticket&&x.cmd==='finish').length,1,mode)
   assert.ok(!(await commands()).some(x=>['reveal','recover'].includes(x.cmd)),mode)
   assert.equal((await starts()).length,mode==='manual'?2:1,mode)
  }
 })
 await t.test('a verified empty landing gets one silent recovery before the first page only',async()=>{
  await open();await advance(700)
  let [job]=await starts()
  await reply(job,'emptyHome');await advance(900)
  await reply(job,'emptyHome');await advance(2000)
  let sent=await commands()
  assert.equal(sent.filter(x=>x.cmd==='recover').length,1)
  assert.equal(sent.at(-1).cmd,'finish')
  assert.ok(sent.every(x=>x.cmd!=='reveal'&&!x.interactive))
  await open();await advance(700)
  ;[job]=await starts()
  await reply(job,'study',firstPage);await advance(300)
  await reply(job,'emptyHome');await advance(1200)
  assert.equal((await commands()).filter(x=>x.cmd==='recover').length,0)
  assert.equal((await snapshot()).gpa,null)
 })
 await t.test('pause halts polling, foreground retries once and a manual login starts a fresh ticket',async()=>{
  await open();await advance(800)
  const [job]=await starts()
  await reply(job,'study',firstPage)
  await p.evaluate(()=>gkSyncPause())
  const count=(await commands()).length
  await advance(60000);await reply(job,'study',lastPage)
  assert.equal((await commands()).length,count)
  assert.equal((await snapshot()).gpa,null)
  await p.evaluate(()=>gkSyncResume());await advance(1000)
  const pending=(await starts()).at(-1)
  assert.equal(pending.phase,'grade');assert.notEqual(pending.ticket,job.ticket)
  await tap('study:grade')
  assert.equal((await starts()).length,2)
  await reply(pending,'login')
  const manual=(await starts()).at(-1)
  assert.equal(manual.interactive,true);assert.notEqual(manual.ticket,pending.ticket)
  await reply(pending)
  assert.equal((await snapshot()).gpa,null)
  assert.ok(!(await commands()).some(x=>x.cmd==='reveal'))
 })
 await t.test('single page grades reuse volatile results until expiry, with no periodic refresh',async()=>{
  await open();await tap('tab:school');await advance(800)
  for(const phase of ['grade','completion','exam','record']){
   const job=(await starts()).at(-1)
   assert.equal(job.phase,phase)
   await reply(job);await advance(500)
  }
  await p.evaluate(()=>{gkSyncPause();gkSyncResume()});await advance(1500)
  await tap('study:grade')
  assert.equal((await starts()).length,4)
  assert.match(JSON.stringify((await state()).modal),/模拟甲/)
  await back();await p.clock.fastForward(3600100);await advance(1000)
  assert.equal((await starts()).length,4)
  assert.equal(await profile(),null)
  assert.equal((await snapshot()).gpa,null)
  await tap('study:grade')
  assert.equal((await starts()).length,5)
  assert.ok((await state()).modal.rows.some(x=>x.type==='loading'))
  await reply((await starts())[4])
  assert.match(JSON.stringify((await state()).modal),/模拟甲/)
 })
 await t.test('silent SSO tolerates only transient redirects before receiving rows',async()=>{
  for(const mode of ['transient','expired','session','mismatch','partial']){
   await open();await advance(1300)
   const [job]=await starts()
   if(mode==='partial')await reply(job,'study',firstPage)
   await reply(job,['session','mismatch'].includes(mode)?mode:'login')
   if(mode==='transient'||mode==='expired'){
    await advance(800)
    assert.equal((await commands()).at(-1).cmd,'poll')
    if(mode==='transient'){await reply(job,'trusted');await reply(job)}
    else{await advance(6000);await reply(job,'login')}
   }
   assert.equal((await commands()).at(-1).cmd,'finish',mode)
   await reply(job);await advance(2000)
   assert.equal((await snapshot()).gpa,mode==='transient'?3:null,mode)
   assert.equal((await starts()).length,mode==='transient'?2:1)
   assert.ok((await commands()).every(x=>!x.interactive&&!['reveal','recover'].includes(x.cmd)))
  }
  await open();await advance(700);await reply((await starts())[0]);await advance(500)
  await reply((await starts())[1],'session')
  assert.equal((await snapshot()).gpa,null)
 })
 await t.test('profile is prioritized once, stays in memory and clears on account changes',async()=>{
  for(const mode of ['interactive','cleared']){
   await open();await tap('tab:me');await advance(800)
   const [job]=await starts()
   assert.equal(job.phase,'record')
   await reply(job)
   const info=await profile()
   assert.equal(info?.name,'测试同学')
   assert.equal(info?.account,'•••• 4321')
   await tap('tab:school');await tap('tab:me');await advance(500)
   assert.deepEqual((await starts()).map(x=>x.phase),['record','grade'])
   await p.evaluate(s=>gkSchoolSession(s),mode)
   await reply(job);await advance(1000)
   assert.equal(await profile(),null)
   assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,localStorage,sessionStorage,writes])),/测试同学|4321|合成学院/)
  }
  await open();await advance(800)
  const [grade]=await starts()
  await reply(grade,'study',firstPage)
  await tap('tab:me');await advance(500)
  assert.equal((await starts()).length,1)
  await reply(grade,'study',lastPage)
  await advance(500)
  assert.deepEqual((await starts()).map(x=>x.phase),['grade','record'])
  assert.equal((await snapshot()).gpa,3)
 })

 await t.test('explicitly clearing queries stops the pass and rejects late replies',async()=>{
  await open();await tap('tab:me');await advance(700)
  const [card]=await starts()
  await reply(card,'study',{term:'学籍卡片',rows:[rows.record[0]],more:false})
  assert.equal((await profile()).college,'合成学院')
  assert.equal((await profile()).name,undefined)
  await advance(500)
  const grade=(await starts()).at(-1)
  await tap('centerClearQueries')
  await reply(grade)
  await tap('tab:school');await tap('tab:me');await advance(5000)
  assert.equal(await profile(),null)
  assert.equal((await snapshot()).gpa,null)
  assert.deepEqual((await starts()).map(x=>x.phase),['record','grade'])
 })
 const switchAwayAndBack=async()=>{
  await p.evaluate(()=>db.terms.push({...K.blank(),id:'other',title:'本地学期'}))
  await tap('use:other');await advance(700)
  assert.equal(await p.evaluate(()=>t.id),'other')
  assert.equal((await snapshot()).gpa,null)
  assert.equal(await preview(),null)
  await tap('use:sheet');await advance(800)
  assert.equal(await p.evaluate(()=>t.id),'sheet')
 }
 const connection=event=>p.evaluate(name=>window.dispatchEvent(new Event(name)),event)
 await t.test('a fresh pass follows a return from a different local term',async()=>{
  await preparePreview()
  await switchAwayAndBack()
  assert.deepEqual((await starts()).map(x=>x.phase),['grade','completion','exam','record','grade'])
  assert.equal((await snapshot()).gpa,null)
  await reply((await starts()).at(-1))
  await tap('tab:agenda')
  assert.deepEqual(await values(),['—','3','3.000'])
 })
 await t.test('offline and transport interruptions wait for reconnection and restart the interrupted page set',async()=>{
  for(const mode of ['offline','network']){
   await open();await advance(700)
   const [old]=await starts()
   await reply(old,'study',firstPage)
   if(mode==='network')await reply(old,'network')
   await connection('offline')
   await reply(old,'study',lastPage)
   await advance(3000)
   assert.equal((await starts()).length,1)
   assert.equal((await snapshot()).gpa,null)
   await connection('online');await connection('online');await advance(800)
   const next=(await starts()).at(-1)
   assert.deepEqual((await starts()).map(x=>x.phase),['grade','grade'])
   assert.notEqual(next.ticket,old.ticket)
   assert.deepEqual([next.page,next.seen,next.interactive],[0,0,false])
   await reply(next);await advance(500)
   assert.equal((await snapshot()).gpa,3)
   assert.equal((await starts()).at(-1).phase,'completion')
  }
 })
 await t.test('viewing and dismissing the sync panel does not consume the grade pass or request a timetable',async()=>{
  await open();await advance(700)
  await tap('syncPanel');await advance(2000)
  assert.equal((await starts()).length,1)
  await back();await advance(800)
  assert.deepEqual((await starts()).map(x=>x.phase),['grade','grade'])
 })
 await t.test('only an explicit visit renews expired data for that screen',async()=>{
  await preparePreview()
  await p.clock.fastForward(16*60000);await advance(1000)
  assert.equal((await starts()).length,4)
  assert.equal(await profile(),null)
  await tap('tab:me');await advance(800)
  assert.deepEqual((await starts()).slice(4).map(x=>x.phase),['record'])
  await reply((await starts()).at(-1));await advance(1000)
  assert.equal((await profile()).name,'测试同学')
  assert.equal((await starts()).length,5)
  await tap('tab:school');await advance(500)
  assert.equal((await starts()).at(-1).phase,'completion')
  await reply((await starts()).at(-1));await advance(500)
  assert.equal((await starts()).at(-1).phase,'exam')
  await reply((await starts()).at(-1))
  await tap('tab:me');await tap('tab:school');await advance(1000)
  assert.deepEqual((await starts()).slice(4).map(x=>x.phase),['record','completion','exam'])
 })
 await t.test('clearing queries and login failures survive a term round trip, online event and profile visit',async()=>{
  for(const mode of ['clear','session','mismatch','blocked','interactive','cleared']){
   await open();await advance(700)
   if(mode==='clear')await tap('centerClearQueries')
   else if(mode==='interactive'||mode==='cleared')await p.evaluate(s=>gkSchoolSession(s),mode)
   else await reply((await starts())[0],mode)
   await switchAwayAndBack()
   await connection('offline');await connection('online')
   await tap('tab:school');await tap('tab:me');await advance(5000)
   assert.equal((await starts()).length,1,mode)
   assert.equal(await profile(),null)
   assert.equal((await snapshot()).gpa,null)
  }
 })
 await t.test('only the active, synchronized current term can initiate reads',async()=>{
  for(const mode of ['offline','local','inactive','detached','pending','error','issue','other','old','unsynced']){
   await open(mode);await advance(5000)
   assert.deepEqual(await commands(),[],mode)
   await tap('tab:school');await advance(2000)
   assert.deepEqual(await commands(),[],mode)
  }
 })
 await t.test('manual results on a local timetable match on both cards only for this session',async()=>{
  await open('local');await advance(2000)
  assert.deepEqual(await starts(),[])
  for(const phase of ['grade','completion']){
   await tap('study:'+phase)
   const request=(await starts()).at(-1)
   assert.equal(request.phase,phase)
   assert.equal(request.interactive,true)
   await reply(request)
   await tap('close')
  }
  assert.deepEqual(await values(),['—','3','3.000'])
  assert.deepEqual((await priorOverview()).values,['3.000','67.5','3'])
  assert.equal((await priorOverview()).required,'144')
  assert.equal((await priorOverview()).sub,'本次查询')
  assert.equal(await preview(),null)
  assert.equal(await p.evaluate(()=>GKStudyUI.academicContext().grades),null)
  await tap('tab:school');await advance(1000)
  assert.equal((await starts()).length,2)
  await resume()
  assert.deepEqual((await priorOverview()).values,['—','—','—'])
  assert.equal(await preview(),null)
 })
 const accountDetail=async()=>{
  await open();await tap('tab:me');await advance(800)
  const [job]=await starts()
  assert.equal(job.phase,'record')
  await reply(job)
  await tap('centerAccount')
  const sheet=(await state()).modal
  assert.match(JSON.stringify(sheet),/测试同学/)
  assert.match(JSON.stringify(sheet),/•••• 4321/)
  return sheet
 }
 await t.test('an open account sheet expires with the profile, even before a suspended timer fires',async()=>{
  for(const suspended of [false,true]){
   const sheet=await accountDetail()
   if(suspended){
    await p.evaluate(()=>gkSyncPause())
    await p.clock.setSystemTime(new Date(await p.evaluate(()=>Date.now()+16*60000)))
    await p.evaluate(()=>gkSyncResume())
   }else await p.clock.fastForward(16*60000)
   const after=await state()
   assert.equal(after.modal.key,sheet.key)
   assert.equal(after.modal.back,false)
   assert.doesNotMatch(JSON.stringify(after),/测试同学|4321|合成学院/)
   assert.doesNotMatch(await p.evaluate(()=>SHEET.textContent),/测试同学|4321/)
   assert.equal((await starts()).length,1)
   await back()
   assert.equal((await state()).modal,null)
  }
 })
 await t.test('profile expiry leaves a draft or authentication confirmation in place',async()=>{
  for(const action of ['centerEdit','centerSwitch','centerReauth','syncOff']){
   await accountDetail()
   await tap(action)
   const sheet=(await state()).modal
   assert.ok(sheet.key.startsWith((action==='syncOff'?'退出教务账号':action)+'|'),sheet.key)
   if(action==='centerEdit')await p.evaluate(()=>{
    const field=SHEET.querySelector('input[name=name]')
    field.value='手填昵称'
    field.focus()
   })
   await p.clock.fastForward(16*60000)
   assert.equal((await state()).modal.key,sheet.key)
   if(action==='centerEdit')assert.equal(await p.evaluate(()=>document.activeElement.value),'手填昵称')
   await back()
   assert.ok((await state()).modal.key.startsWith('centerAccount|'))
   assert.doesNotMatch(JSON.stringify(await state()),/测试同学|4321|合成学院/)
   assert.equal((await starts()).length,1)
  }
 })
 assert.deepEqual(unexpected,[])
})
