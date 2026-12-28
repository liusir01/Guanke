'use strict'
// Run the shipped JS with an isolated native transport and a controlled clock.
const test=require('node:test'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core'),path=require('node:path'),{pathToFileURL}=require('node:url')
const dir=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
const term='2026-2027-1',at=Date.parse('2026-09-07T09:48:00+08:00')
const rows={
 exam:[{name:'合成考试',when:'2026-09-09 08:30-10:10',room:'测试考场',seat:'不应外带的座位'}],
 completion:[{name:'合计',got:'36',need:'144',left:'108',status:'修读中',courses:[]}],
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
  const sheet={id:schedule.id,courseAt:at-2000,changesAt:at-1000,changes:[],issue:''}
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
  localStorage.clear();sessionStorage.clear()
  localStorage.setItem('guanke-local-1',JSON.stringify({current:schedule.id,terms:[schedule],campus}))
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
 const values=async()=>(await state()).home.metrics.slice(1).map(x=>x.value)
 const tap=key=>p.evaluate(k=>gkNativeEvent(['do',k,'']),key)
 const back=()=>p.evaluate(()=>gkNativeEvent(['back','','']))
 const open=async(mode='linked')=>{
  await p.goto(dir+'index.html?'+mode)
  assert.equal((await state()).tab,'agenda')
  assert.equal((await state()).home.demo,false)
  assert.deepEqual(await commands(),[])
  assert.deepEqual(await values(),['—','—','—'])
 }
 const reply=({ticket,phase},type='study',data={rows:rows[phase],term,total:rows[phase].length,more:false})=>
  p.evaluate(([id,event])=>gkSyncReport(id,JSON.stringify(event)),[ticket,{phase,type,data}])

 await t.test('first frame precedes sequential, noninteractive reads and reusable volatile results',async()=>{
  await open()
  await advance(500)
  assert.deepEqual(await commands(),[])
  await advance(1000)
  const expected=['—','—','—'],kinds=['exam','completion','grade']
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
   const credits=(await state()).home.metrics.find(x=>x.id==='credits')
   if(phase!=='exam')assert.match(credits.detail,/144/)
   assert.equal(credits.progress,phase==='grade'?3/144:-1)
   assert.equal((await starts()).length,i+1)
   await advance(1000)
  }
  assert.deepEqual((await commands()).filter(x=>x.cmd!=='poll').map(x=>x.cmd+':'+x.phase),
   kinds.flatMap(k=>['start:'+k,'finish:'+k]))
  assert.doesNotMatch(JSON.stringify((await state()).home),/不应外带的座位|模拟甲|模拟乙/)
  await tap('tab:me');await tap('tab:agenda');await advance(5000)
  assert.deepEqual(await values(),expected)
  for(const metric of (await state()).home.metrics.slice(1)){
   await tap(metric.action)
   assert.ok((await state()).modal.rows.every(r=>r.type!=='loading'))
   await back()
  }
  await advance(5000)
  assert.equal((await starts()).length,3)
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,writes])),/合成考试|测试考场|不应外带的座位|模拟甲|模拟乙|修读中/)
 })

 await t.test('leaving home before or during a read and making an explicit query take priority',async()=>{
  await open();await tap('tab:table');await advance(3000)
  assert.deepEqual(await commands(),[])
  await tap('tab:agenda');await advance(1500)
  const [old]=await starts()
  assert.equal(old.phase,'exam')
  await tap('tab:table');await reply(old);await advance(3000)
  assert.equal((await commands()).at(-1).cmd,'finish')
  assert.equal((await starts()).length,1)
  await tap('tab:agenda')
  assert.deepEqual(await values(),['—','—','—'])
  await advance(2000)
  assert.deepEqual((await starts()).map(x=>x.phase),['exam','exam'])
  await p.evaluate(()=>gkSyncPause());await advance(3000)
  assert.equal((await commands()).at(-1).cmd,'finish')
  assert.equal((await starts()).length,2)
  await p.evaluate(()=>gkSyncResume());await advance(2000)
  assert.deepEqual((await starts()).map(x=>x.phase),['exam','exam','completion'])
  await open();await advance(1500)
  const [idle]=await starts()
  await tap((await state()).home.metrics.find(x=>x.id==='gpa').action)
  const manual=(await starts()).at(-1)
  assert.equal(manual.phase,'grade');assert.equal(manual.interactive,true)
  assert.notEqual(manual.ticket,idle.ticket)
  await reply(idle);await advance(3000)
  assert.equal((await starts()).length,2)
  await reply(manual);await back()
  assert.deepEqual(await values(),['—','3','3.000'])
  assert.equal((await state()).home.metrics.find(x=>x.id==='credits').progress,-1)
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
  }
 })

 await t.test('auth change discards both cached data and late replies',async()=>{
  for(const status of ['interactive','cleared']){
   await open();await advance(1500)
   await reply((await starts())[0]);await advance(1000)
   const old=(await starts())[1]
   assert.equal(old.phase,'completion')
   assert.equal((await values())[0],'合成考试')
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

 await t.test('school prefetch pauses after one batch and hands the same ticket to a manual query',async()=>{
  await open();await tap('tab:school');await advance(500)
  assert.deepEqual(await commands(),[])
  await advance(300)
  const [job]=await starts()
  assert.equal(job.phase,'grade');assert.equal(job.interactive,false)
  await reply(job,'study',{term,rows:rows.grade.slice(0,1),total:2,more:true})
  const count=(await commands()).length
  await p.evaluate(()=>gkSyncResume())
  await reply(job,'pageReady');await advance(2000)
  assert.equal((await commands()).length,count)
  assert.equal(await p.evaluate(()=>GKStudyUI.homeSnapshot().gpa),null)
  assert.doesNotMatch(JSON.stringify(await state()),/模拟甲/)
  await tap('study:grade');await advance(100)
  assert.equal((await starts()).length,1)
  const poll=(await commands()).at(-1)
  assert.deepEqual([poll.cmd,poll.ticket,poll.page,poll.seen],['poll',job.ticket,1,1])
  assert.match(JSON.stringify((await state()).modal),/模拟甲/)
  await reply(job,'study',{term,rows:rows.grade.slice(1),total:2,more:false})
  assert.equal(await p.evaluate(()=>GKStudyUI.homeSnapshot().gpa),3)
  await back();await p.evaluate(()=>{gkSyncPause();gkSyncResume()});await advance(1500)
  await tap('study:grade')
  assert.equal((await starts()).length,1)
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage,writes])),/模拟甲|模拟乙/)
 })
 await t.test('school prefetch yields to other work and ignores expired or abandoned tickets',async()=>{
  for(const mode of ['pause','leave','session','auth','timeout','manual','cancel','term']){
   await open();await tap('tab:school');await advance(800)
   const [job]=await starts()
   if(mode==='session')await reply(job,'session')
   else{
    await reply(job,'study',{term,rows:rows.grade.slice(0,1),total:2,more:true})
    if(mode==='pause')await p.evaluate(()=>gkSyncPause())
    if(mode==='leave')await tap('tab:table')
    if(mode==='auth')await p.evaluate(()=>gkSchoolSession('interactive'))
    if(mode==='timeout')await advance(16000)
    if(mode==='manual')await tap('study:exam')
    if(mode==='cancel'){await tap('study:grade');await tap('studyCancel')}
    if(mode==='term')await p.evaluate(()=>GKLink.onTermSelection())
   }
   await reply(job,'study',{term,rows:rows.grade.slice(1),total:2,more:false})
   assert.equal(await p.evaluate(()=>GKStudyUI.homeSnapshot().gpa),null,mode)
   assert.equal((await commands()).filter(x=>x.ticket===job.ticket&&x.cmd==='finish').length,1,mode)
   assert.ok(!(await commands()).some(x=>['reveal','recover'].includes(x.cmd)),mode)
   assert.equal((await starts()).length,mode==='manual'?2:1,mode)
  }
 })
 await t.test('abandoned school preview does not consume the dashboard pass or cross a login',async()=>{
  await open();await tap('tab:school');await advance(800)
  const [job]=await starts()
  await reply(job,'study',{term,rows:rows.grade.slice(0,1),total:2,more:true})
  await advance(16000);await tap('tab:agenda');await advance(1500)
  for(const phase of ['exam','completion']){
   const next=(await starts()).at(-1)
   assert.equal(next.phase,phase);await reply(next);await advance(600)
  }
  const pending=(await starts()).at(-1)
  assert.equal(pending.phase,'grade');assert.notEqual(pending.ticket,job.ticket)
  await tap('study:grade')
  assert.equal((await starts()).length,4)
  await reply(pending,'login')
  const manual=(await starts()).at(-1)
  assert.equal(manual.interactive,true);assert.notEqual(manual.ticket,pending.ticket)
  await reply(pending)
  assert.equal(await p.evaluate(()=>GKStudyUI.homeSnapshot().gpa),null)
  assert.ok(!(await commands()).some(x=>x.cmd==='reveal'))
 })
 await t.test('single page grades reuse the cache, even across suspension, until expiry',async()=>{
  await open();await tap('tab:school');await advance(800)
  const [job]=await starts()
  await reply(job)
  await p.evaluate(()=>{gkSyncPause();gkSyncResume()});await advance(1500)
  await tap('study:grade')
  assert.equal((await starts()).length,1)
  assert.match(JSON.stringify((await state()).modal),/模拟甲/)
  await back();await p.clock.fastForward(3600100);await advance(1000)
  assert.equal((await starts()).length,2)
  await tap('study:grade')
  assert.equal((await starts()).length,2)
  assert.ok((await state()).modal.rows.some(x=>x.type==='loading'))
  await reply((await starts())[1])
  assert.match(JSON.stringify((await state()).modal),/模拟甲/)
 })
 await t.test('silent SSO tolerates a transient redirect only before any grades arrive',async()=>{
  for(const mode of ['transient','expired','session','mismatch','partial']){
   await open();await advance(1300)
   await reply((await starts())[0])
   await tap('tab:school');await advance(800)
   const job=(await starts()).at(-1)
   assert.equal(job.phase,'grade')
   const exams=()=>p.evaluate(()=>GKStudyUI.homeSnapshot().exams.length)
   assert.equal(await exams(),1)
   if(mode==='partial')await reply(job,'study',{term,rows:rows.grade.slice(0,1),total:2,more:true})
   await reply(job,['session','mismatch'].includes(mode)?mode:'login')
   if(mode==='transient'||mode==='expired'){
    await advance(800)
    assert.equal(await exams(),1)
    assert.equal((await commands()).at(-1).cmd,'poll')
    if(mode==='transient'){await reply(job,'trusted');await reply(job)}
    else{await advance(6000);await reply(job,'login')}
   }
   assert.equal((await commands()).at(-1).cmd,'finish',mode)
   await reply(job);await advance(2000)
   assert.equal(await exams(),mode==='transient'?1:0,mode)
   assert.equal(await p.evaluate(()=>GKStudyUI.homeSnapshot().gpa),mode==='transient'?3:null,mode)
   assert.equal((await starts()).length,2)
   assert.ok((await commands()).every(x=>!x.interactive&&!['reveal','recover'].includes(x.cmd)))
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
 assert.deepEqual(unexpected,[])
})
