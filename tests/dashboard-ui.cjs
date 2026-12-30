'use strict'
// The application, both native transports and the local PWA run in isolated
// browser contexts. Only synthetic imported data and explicit replies are used.
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const dir=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
const term='2026-2027-1'
const course=(id,name,day,first,room)=>({id,name,day,first,last:first+1,room,weeks:[2],teacher:'模拟教师',color:first%7})
const schedule={id:'local',title:'离线测试学期',start:'2026-08-31',count:20,events:[],courses:[
 course('pm','光影实践与数字影像后期剪辑工作坊',1,5,'莞城校区 教学实验中心 A-102'),
 course('am','合成课堂',1,1,'松山湖校区 6A-303'),
 course('tomorrow','次日课堂',2,3,'6B-301')
]}
const stamp=time=>Date.parse('2026-09-'+time+':00+08:00')

async function open(browser,engine,native,modelTerm=schedule){
 const context=await browser.newContext({serviceWorkers:'block',locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width:390,height:844}})
 const unexpected=[]
 await context.route('**/*',r=>{
  const url=r.request().url()
  if(url.startsWith(dir))return r.continue()
  unexpected.push(url);return r.abort()
 })
 const page=await context.newPage()
 page.on('pageerror',e=>unexpected.push(e.message))
 page.setDefaultTimeout(engine==='webkit'?30000:8000)
 await page.addInitScript(({native,ios,at,schedule})=>{
  const key='guanke-local-1'
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({current:schedule.id,terms:[schedule]}))
  window.clock=at;Date.now=()=>clock
  if(!native)return
  window.requests=[];window.framesSent=0
  const sync=raw=>{const cmd=JSON.parse(raw);if(cmd.cmd==='start')requests.push(cmd)}
  const layout=raw=>{window.model=JSON.parse(raw);framesSent++;if(model.fault)throw Error('dashboard bridge fault')}
  const noop=()=>{}
  const preview=raw=>{window.widgetRows=raw?JSON.parse(raw):[]}
  if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
    layout:{postMessage:layout},sync:{postMessage:sync},school:{postMessage:noop},dock:{postMessage:noop},widget:{postMessage:preview}
  }}})
  else window.GuankeDevice={layout,sync,preview,theme:noop,school:noop}
  window.dispatchHome=args=>window.gkNativeEvent(ios?JSON.stringify(args):args)
  window.complete=(phase,data)=>{
   const req=requests.at(-1)
   if(req.phase!==phase)throw Error('expected '+phase+', received '+req.phase)
   const event={phase,type:'study',data}
   window.gkSyncReport(req.ticket,ios?event:JSON.stringify(event))
  }
 },{native,ios:engine==='webkit',schedule:modelTerm,at:stamp('07T09:48')})
 await page.goto(dir+'index.html')
 await page.waitForFunction(native=>window.gkReady&&(!native||window.model?.home),native,{polling:30})
 return {page,unexpected}
}

async function runNative(page){
 const state=()=>page.evaluate(()=>window.model)
 const emit=async(cmd,key='',v='')=>{
  assert.notEqual(key,undefined)
  await page.evaluate(args=>dispatchHome(args),[cmd,key,v])
  const m=await state()
  assert.ok(!m.fault)
  return m
 }
 const tap=action=>{assert.ok(action);return emit('do',action)}
 const back=()=>emit('back')
 const metric=(m,id)=>m.home.metrics.find(x=>x.id===id)
 const advance=async time=>{
  await page.evaluate(at=>{clock=at;tick()},stamp(time))
  return state()
 }
 const starts=()=>page.evaluate(()=>requests.map(x=>x.phase))
 let m=await state()
 assert.equal(m.tab,'agenda')
 assert.equal(m.home.demo,false)
 assert.equal(m.home.term,schedule.title)
 assert.deepEqual(m.home.timeline.map(r=>[r.name,r.state]),[['合成课堂','active'],[schedule.courses[0].name,'next']])
 assert.equal(m.home.hero.action,m.home.timeline[0].action)
 assert.equal(m.home.hero.state,'active')
 assert.equal(m.home.hero.campus,'松山湖校区')
 assert.deepEqual(m.home.metrics.map(x=>x.value),['2 节','—'])
 assert.deepEqual(await starts(),[])
 const first=m
 for(const item of [first.home.hero,first.home.timeline[1]]){
  const detail=(await tap(item.action)).modal
  assert.equal(detail.title,item.name)
  assert.equal(detail.rows[0].type,'classHero')
  assert.ok(detail.rows[0].place.includes(item.room))
  assert.deepEqual((await back()).home,first.home)
 }
 m=await tap(metric(first,'today').action)
 assert.equal(m.tab,'table');assert.equal(m.week.daily,true)
 assert.equal(m.week.boards[1].day,1)
 assert.equal(m.week.boards[1].week,2)
 assert.ok(m.rows.some(r=>r.title==='合成课堂'))
 await tap('tab:agenda')
 m=await tap('homeTable')
 assert.equal(m.week.daily,false)
 assert.ok(m.week.boards[1].courses.some(c=>c.title==='合成课堂'))
 assert.equal((await back()).tab,'agenda')
 const reply=async(id,phase,rows)=>{
  const request=await tap(id==='exam'?metric(await state(),id).action:'study:'+phase)
  assert.ok(request.modal.rows.some(x=>x.type==='loading'))
  await page.evaluate(([phase,data])=>complete(phase,data),[phase,{rows,term,total:rows.length,more:false}])
  const closed=await back()
  assert.equal(closed.tab,'agenda');assert.equal(closed.modal,null)
  return closed
 }
 m=await reply('exam','exam',[{name:'合成考试',room:'测试考场',when:'2026-09-09 08:30-10:10',seat:'不得外带的座位号'}])
 assert.equal(metric(m,'exam').value,'合成考试')
 assert.doesNotMatch(JSON.stringify(m.home),/不得外带的座位号/)
 m=await reply('credits','completion',[{name:'合计',got:'36',need:'144',left:'108',status:'修读中',courses:[]}])
 // The degree plan supplies only the requirement. Wait for a completed
 // results query before reporting an earned amount or progress.
 const overview=()=>page.evaluate(()=>GKCenters.school().rows[0])
 assert.equal((await overview()).progress,-1)
 assert.equal((await overview()).choices[2].value,'—')
 assert.equal((await overview()).choices[2].required,'144')
 m=await reply('gpa','grade',[{term,name:'试验甲',credit:'3',score:'90',points:'4'},{term,name:'试验乙',credit:'1',score:'0',points:'0'}])
 assert.equal((await overview()).choices[2].value,'3')
 assert.equal((await overview()).choices[2].required,'144')
 assert.equal((await overview()).progress,3/144)
 assert.equal((await overview()).choices[0].value,'3.000')
 assert.deepEqual(m.home.metrics.map(x=>x.id),['today','exam'])
 assert.deepEqual((await tap('tab:me')).tab,'me')
 assert.deepEqual((await tap('tab:agenda')).home,m.home)
 for(const id of ['exam','credits','gpa']){
  const cached=await tap(id==='exam'?metric(m,id).action:id==='gpa'?'study:grade':'study:completion')
  assert.ok(cached.modal&&!cached.modal.rows.some(r=>r.type==='loading'))
  await back()
 }
 assert.deepEqual(await starts(),['exam','completion','grade'])
 assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/试验甲|试验乙|合成考试|不得外带的座位号/)

 m=await tap('homePlans')
 assert.equal(m.home.expanded,true)
 assert.equal(m.filter,'courses')
 assert.equal(m.rows.filter(r=>r.type==='agendaSlot').length,3)
 assert.equal((await back()).home.expanded,false)
 const field=async name=>(await state()).modal.rows.find(x=>x.type==='field'&&x.name===name)
 const set=async(name,value)=>emit('field',String((await field(name)).id),value)
 const button=(m,prefix)=>m.modal.rows.flatMap(x=>x.choices||[x]).find(x=>x.action?.startsWith(prefix)).action
 const slot=m=>m.rows.find(r=>r.type==='agendaSlot')
 await tap('homeAdd')
 assert.equal((await field('date')).value,'2026-09-07')
 assert.equal((await field('kind')).value,'活动')
 await set('name','拍摄准备');await set('begin','12:00');await set('end','13:00')
 m=await tap('nativeSubmit')
 assert.equal(m.filter,'plans');assert.equal(slot(m).title,'拍摄准备')
 assert.equal(m.home.hasEvents,true)
 assert.deepEqual(m.home.timeline.map(x=>[x.name,x.state]),[['合成课堂','active'],['拍摄准备','next'],[schedule.courses[0].name,'later']])
 assert.equal(m.home.metrics[0].value,'2 节')
 const widget=()=>page.evaluate(()=>widgetRows.filter(x=>x[0]==='2026-09-07').map(x=>x.slice(1,4)))
 assert.deepEqual(await widget(),m.home.timeline.map(x=>[x.begin,x.end,x.name]))
 const original=slot(m).editAction
 await tap(original);await set('name','配音准备')
 m=await tap('nativeSubmit')
 assert.equal(slot(m).editAction,original)
 assert.equal(slot(m).title,'配音准备')
 assert.equal(m.home.timeline[1].name,'配音准备')
 assert.deepEqual(await widget(),m.home.timeline.map(x=>[x.begin,x.end,x.name]))
 await tap('tab:table');m=await tap('tab:agenda')
 if(!m.home.expanded)m=await tap('homePlans')
 m=await tap('filter:plans')
 assert.equal(slot(m).title,'配音准备')
 m=await tap(slot(m).editAction)
 m=await tap(button(m,'delEvent:'))
 assert.equal(m.modal.title,'确认删除')
 m=await tap(button(m,'remove:delEvent:'))
 assert.equal(slot(m),undefined)
 assert.equal(m.home.hasEvents,false)
 assert.deepEqual(m.home.timeline,first.home.timeline)
 assert.deepEqual(await widget(),m.home.timeline.map(x=>[x.begin,x.end,x.name]))
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('guanke-local-1')).terms[0].events.length),0)
 assert.equal((await back()).home.expanded,false)
 const before=await advance('07T09:49')
 assert.equal(before.home.hero.state,'active')
 const unchanged=await page.evaluate(()=>{
  const start=framesSent
  for(let i=0;i<10;i++)tick()
  return new Promise(resolve=>queueMicrotask(()=>resolve(framesSent-start)))
 })
 assert.equal(unchanged,0)
 const next=await advance('07T09:50')
 assert.equal(next.session,before.session)
 assert.equal(next.home.dateLabel,before.home.dateLabel)
 assert.notEqual(next.home.hero.countdown,before.home.hero.countdown)
 const evening=await advance('07T23:59')
 assert.equal(evening.home.hero.state,'ended')
 const morning=await advance('08T00:00')
 assert.notEqual(morning.home.dateLabel,evening.home.dateLabel)
 assert.equal(morning.session,evening.session)
 assert.equal(morning.home.hero.name,'次日课堂')
 assert.deepEqual(morning.home.timeline.map(x=>x.name),['次日课堂'])
 assert.deepEqual(morning.home.metrics.map(x=>x.value),['1 节','—'])
 assert.deepEqual(await starts(),['exam','completion','grade'])
}

async function runWeb(page){
 const focus=page.locator('.homeFocus')
 assert.equal(await focus.locator('strong').innerText(),'合成课堂')
 assert.equal(await page.locator('.homeRow').count(),2)
 for(const [width,height,dark,size] of [[320,660,false,16],[390,844,true,22],[844,390,true,16],[1024,768,false,20]]){
  await page.setViewportSize({width,height})
  await page.emulateMedia({colorScheme:dark?'dark':'light'})
  await page.waitForFunction(dark=>document.documentElement.classList.contains('dark')===dark,dark)
  const overflow=await page.evaluate(size=>{
   document.documentElement.style.fontSize=size+'px'
   const viewport=document.documentElement.clientWidth
   const bad=[...document.querySelectorAll('.homeBoard button')].filter(el=>{
    const rect=el.getBoundingClientRect()
    return rect.left< -1||rect.right>viewport+1||el.scrollWidth>el.clientWidth+1
   }).map(el=>el.className)
   if(document.documentElement.scrollWidth>viewport+1)bad.push('viewport')
   return bad
  },size)
  assert.deepEqual(overflow,[],width+' x '+height+' @ '+size+'px '+overflow)
 }
 await focus.click()
 assert.equal(await page.locator('#subject').innerText(),'合成课堂')
 await page.locator('[data-a="close"]').click()
 await page.locator('#shade').waitFor({state:'hidden'})
 await page.locator('.homeRow').last().click()
 assert.equal(await page.locator('#subject').innerText(),schedule.courses[0].name)
 await page.locator('[data-a="close"]').click()
 await page.locator('[data-a="homePlans"]').click()
 assert.equal(await page.locator('[data-a^="filter:"]').count(),4)
 await page.locator('[data-a="homeTable"]').click()
 assert.ok(await page.locator('#board').isVisible())
}

for(const engine of ['chromium','webkit'])test(engine+' · 首页课程、缓存、日程、跨日更新与网页布局',async t=>{
 const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 t.after(()=>browser.close())
 for(const native of [true,false]){
  const {page,unexpected}=await open(browser,engine,native)
  await (native?runNative:runWeb)(page)
  assert.deepEqual(unexpected,[])
  await page.context().close()
 }
 const event={id:'club',kind:'活动',date:'2026-09-07',name:'社团例会',room:'活动中心',begin:'17:30',end:'18:30',color:2}
 const term={...schedule,events:[event],courses:schedule.courses.filter(c=>c.day===2)}
 for(const native of [true,false]){
  const {page,unexpected}=await open(browser,engine,native,term)
  if(native){
   const h=await page.evaluate(()=>window.model.home)
   assert.equal(h.metrics[0].value,'0 节')
   assert.equal(h.hasEvents,true)
   assert.equal(h.hero.action,'detail:club')
   assert.equal(h.hero.kind,'活动')
   assert.deepEqual(h.timeline.map(x=>x.action),[h.hero.action])
   await page.evaluate(action=>dispatchHome(['do',action,'']),h.timeline[0].action)
   await page.waitForFunction(()=>window.model.modal?.title==='社团例会')
  }else{
   assert.equal(await page.locator('.homeRow').count(),1)
   assert.match(await page.locator('.homeDay').innerText(),/今日时间轴/)
   assert.match(await page.locator('.homeRow').innerText(),/活动 · 活动中心/)
   assert.equal(await page.locator('.homeFocus strong').innerText(),event.name)
   await page.locator('.homeRow').click()
   assert.equal(await page.locator('#subject').innerText(),event.name)
  }
  assert.deepEqual(unexpected,[])
  await page.context().close()
 }
})
