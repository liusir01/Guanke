'use strict'
// Isolated, headless integration only. All web requests are routed to local fixtures.
const {chromium,webkit}=require('playwright-core')
const F=require('./fixtures.cjs'),fs=require('node:fs'),path=require('node:path'),url=require('node:url')
const assert=require('node:assert/strict')
const web=path.resolve(__dirname,'../web')
const inspector=fs.readFileSync(path.join(web,'../bridge/school-sync.js'),'utf8')
const local='https://appassets.androidplatform.net/'
const out=process.env.GK_TEST_OUT
const trace=process.env.GK_TRACE
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png'}
const snap=async(page,name)=>{if(out)await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})}
async function run(engine){
 const browser=await ({chromium,webkit})[engine].launch({headless:true,executablePath:engine==='webkit'?webkit.executablePath():process.env.GK_CHROME||chromium.executablePath()})
 const errors=[],seen=[],calls=[]
 try{
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',timezoneId:'Asia/Shanghai'})
  let mode='two',expired=false,broken=false,auth=0,pass=0,blankHomes=1
  const android=engine==='chromium'
  const a=await ctx.newPage(),p=await ctx.newPage()
  for(const page of [p,a]){
   page.on('pageerror',e=>errors.push(e.message))
   page.setDefaultTimeout(40000)
   await page.route('**/*',async route=>{
    const u=new URL(route.request().url())
    if(u.protocol==='file:'&&u.pathname.startsWith(new URL(url.pathToFileURL(web+'/').href).pathname))return route.continue()
    if(u.origin+'/'===local&&/^[a-zA-Z0-9_.-]+$/.test(u.pathname.slice(1))){
     const f=path.join(web,u.pathname.slice(1))
     if(fs.existsSync(f))return route.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'text/plain'})
    }
    if(u.href===F.home&&blankHomes>0){
     blankHomes--
     return route.fulfill({body:F.doc(''),contentType:'text/html;charset=utf-8'})
    }
    const content=u.href===F.home?F.portal:u.href===F.course?F.wrapper:u.href===F.course+'?fixture=inner'?F.timetable(broken):u.href===F.detail?F.changes(mode):null
    if(content&&u.origin===F.base)return route.fulfill({body:content,contentType:'text/html;charset=utf-8'})
    if(u.hostname==='auth.dgut.edu.cn')return route.fulfill({body:F.doc('<p>测试登录</p>'),contentType:'text/html'})
    if(u.hostname==='other.example')return route.fulfill({body:F.timetable(),contentType:'text/html'})
    if(!u.pathname.endsWith('favicon.ico'))errors.push('unexpected network origin '+u.origin)
    return route.abort()
   })
  }
  let job=null,chain=Promise.resolve()
  async function report(c,reply){
   if(trace)console.log(engine,c.cmd,c.phase,reply.type)
   seen.push(reply.type)
   await p.evaluate(([id,data])=>window.gkSyncReport(id,data),[c.ticket,android?JSON.stringify({...reply,phase:c.phase}):reply])
  }
  async function receive(c){
   calls.push(c.cmd)
   if(c.cmd==='start'){
    job=c
    if(expired||!auth){
     await a.goto('https://auth.dgut.edu.cn/authserver/login')
     await report(c,{type:'login'})
    }else await a.goto(F.home)
   }else if(c.cmd==='reveal'){
    assert.ok(c.interactive)
    auth++;expired=false
    await a.goto(F.home);await report(c,{type:'trusted'})
   }else if(c.cmd==='course')await a.goto(F.course)
   else if(c.cmd==='recover'){
    assert.equal(a.url(),F.home)
    await a.goto(F.home)
   }
   else if(c.cmd==='home'&&a.url()!==F.home)await a.goto(F.home)
   else if(c.cmd==='finish')job=null
   else if(c.cmd==='poll'&&job){
    if(mode==='offline'){await report(c,{type:'network'});return}
    if(new URL(a.url()).hostname==='auth.dgut.edu.cn'){await report(c,{type:'login'});return}
    const reply=await a.evaluate(inspector+'('+JSON.stringify(c)+')')
    if(reply.type==='course')assert.equal(reply.source.all,true)
    await report(c,reply)
   }
  }
  await p.exposeFunction('fixtureNative',s=>{
   chain=chain.then(()=>receive(JSON.parse(s))).catch(e=>{errors.push(e.message);console.error(engine,e.message.slice(0,120))})
  })
  await p.addInitScript(isAndroid=>{
   const sync=s=>void window.fixtureNative(s)
   if(isAndroid)window.GuankeDevice={school:()=>{},sync,theme:()=>{},preview:()=>{}}
   else Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{school:{postMessage(){}},sync:{postMessage:sync},save:{postMessage(){}}}}})
  },android)
  for(const host of ['https://other.example/','https://auth.dgut.edu.cn/authserver/login']){
   await a.goto(host)
   assert.equal((await a.evaluate(inspector+'({phase:"course",ticket:"test"})')).type,'wait')
  }
  const open=android?local+'index.html':url.pathToFileURL(path.join(web,'index.html')).href
  const get=async()=>p.evaluate(()=>JSON.parse(localStorage.getItem('guanke-local-1')||'null'))
  const wait=async(f,ms=43000)=>p.waitForFunction(f,null,{timeout:ms})
  const press=async key=>p.locator('[data-a="'+key+'"]:visible').first().click()
  await p.goto(open)
  // Windows WebKit can suspend animation frames when another test page is
  // foregrounded. The bridge is installed during script loading, independent of RAF.
  await p.waitForFunction(()=>typeof window.gkSyncReport==='function',null,{polling:50,timeout:5000})
  await F.enterDomTable(p)
  await snap(p,'welcome-'+engine)
  assert.ok(await p.locator('.firstSync').isVisible())
  await p.evaluate(()=>window.addEventListener('gkTimetableReady',event=>{
   const sheet=db.campus.sheets[event.detail.code]
   window.gkReadyPhase=[event.detail.first,event.detail.termId===t.id,!!sheet.courseAt,sheet.changesAt,
    sheet.issue,!!items.length,GKLink.isBusy(),demo,modal]
  },{once:true}))
  await press('syncNow')
  await wait(()=>!!JSON.parse(localStorage.getItem('guanke-local-1')||'null')?.campus?.active)
  const first=await p.evaluate(()=>window.gkReadyPhase)
  assert.deepEqual(first,[true,true,true,0,'pending',true,true,false,''])
  await p.evaluate(()=>moveWeek(6))
  await wait(()=>!GKLink.isBusy())
  assert.equal(await p.evaluate(()=>w),6)
  let db=await get()
  assert.equal(auth,1)
  assert.ok(calls.includes('reveal')&&calls.includes('home'))
  assert.equal(calls.filter(x=>x==='recover').length,1)
  assert.equal(seen.filter(x=>x==='emptyHome').length,1)
  assert.equal(db.terms[0].courses.length,11)
  assert.equal(db.terms[0].overrides.length,2)
  assert.equal(db.campus.sheets[F.term].changes.length,2)
  assert.equal(db.campus.sheets[F.term].issue,'')
  await chain
  assert.equal((await a.evaluate(inspector+'({phase:"changes",bound:true,ticket:"unrelated"})')).type,'session')
  pass++
  await p.evaluate(()=>moveWeek(4))
  await snap(p,'linked-'+engine)
  await p.evaluate(()=>{const slot=items.find(x=>x.change&&!x.event);changeCourse(slot.key)})
  assert.equal(await p.locator('#sheet [data-a^="undo:"]').count(),0)
  await p.evaluate(()=>close())
  assert.equal(await p.locator('.weekChanges').count(),1)
  await press('changes')
  assert.equal(await p.locator('.linkedChanges article').count(),2)
  await snap(p,'changes-'+engine)
  await press('syncJump:0')
  assert.deepEqual(await p.evaluate(()=>[w,d,view]),[4,5,'day'])
  await p.evaluate(()=>{view='week';render()})
  pass++
  await p.evaluate(()=>{window.gkSyncReport('outdated',{type:'cancel'});window.gkSyncResume()})
  assert.equal((await get()).campus.error,'')
  await p.reload()
  await wait(()=>!!window.gkSyncReport)
  await F.enterDomTable(p,false)
  await p.evaluate(()=>moveWeek(7))
  const old=db.campus.sheets[F.term].courseAt
  await p.waitForTimeout(1200)
  assert.equal((await get()).campus.sheets[F.term].courseAt,old,'reopening the app must not refresh the schedule')
  await p.evaluate(()=>GKLink.handle('syncNow'))
  await p.waitForFunction(val=>JSON.parse(localStorage.getItem('guanke-local-1')).campus.sheets['2026-2027-1'].courseAt>val,old,{timeout:43000})
  assert.equal(await p.evaluate(()=>w),7)
  await wait(()=>!GKLink.isBusy())
  db=await get()
  assert.equal(auth,1)
  assert.equal(db.terms[0].overrides.length,2)
  assert.equal(db.campus.sheets[F.term].changes.length,2)
  pass++
  mode='partial'
  await p.evaluate(()=>GKLink.handle('syncNow'))
  await wait(()=>!GKLink.isBusy())
  const incomplete=await get()
  assert.equal(incomplete.campus.error,'keep-changes')
  assert.deepEqual(incomplete.terms,db.terms)
  pass++
  // A second blank response stops. Never loop, resubmit a form, or replace saved courses.
  blankHomes=2
  await p.evaluate(()=>GKLink.handle('syncNow'))
  await wait(()=>!GKLink.isBusy())
  assert.equal(blankHomes,0)
  assert.equal(calls.filter(x=>x==='recover').length,2)
  assert.equal(auth,1)
  assert.equal((await get()).campus.error,'network')
  assert.deepEqual((await get()).terms,db.terms)
  pass++
  mode='offline'
  await p.evaluate(()=>GKLink.handle('syncNow'))
  await wait(()=>!GKLink.isBusy())
  assert.equal((await get()).campus.error,'network')
  assert.deepEqual((await get()).terms,db.terms)
  mode='empty';expired=true
  const initial=calls.filter(x=>x==='start').length
  await p.reload()
  await wait(()=>window.gkReady)
  await F.enterDomTable(p,false)
  await p.evaluate(()=>{window.gkSyncResume();window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'))})
  await p.waitForTimeout(1200)
  assert.equal(calls.filter(x=>x==='start').length,initial,'no automatic timetable sync')
  assert.equal(auth,1);assert.deepEqual((await get()).terms,db.terms)
  pass++
  await p.evaluate(()=>GKLink.handle('syncNow'))
  await wait(()=>!GKLink.isBusy())
  assert.equal(auth,2)
  const clear=await get()
  assert.equal(clear.terms[0].overrides.length,0)
  assert.equal(clear.campus.sheets[F.term].changes.length,0)
  pass++
  broken=true
  await p.evaluate(()=>GKLink.handle('syncNow'))
  await wait(()=>!GKLink.isBusy())
  assert.deepEqual((await get()).terms,clear.terms)
  assert.equal((await get()).campus.error,'course')
  await p.evaluate(()=>{GKLink.handle('syncOff');GKLink.handle('syncDisconnect')})
  assert.equal((await get()).campus.active,false)
  assert.deepEqual((await get()).terms,clear.terms)
  pass++
  for(const width of [320,360,390,412,430,844]){
   await p.setViewportSize({width,height:width===844?390:800})
   for(const id of ['table','agenda','school','me']){
    await p.evaluate(page=>go(page),id)
    const metrics=await p.evaluate(()=>({width:document.documentElement.clientWidth,actual:document.documentElement.scrollWidth}))
    assert.ok(metrics.actual<=metrics.width+1,engine+' '+id+' '+JSON.stringify(metrics))
   }
   await p.evaluate(()=>{go('table');moveWeek(4)})
   if(width===320||width===844)await snap(p,engine+'-'+width)
   pass++
  }
  await p.setViewportSize({width:393,height:852})
  await p.emulateMedia({colorScheme:'dark'})
  await p.evaluate(()=>{db.theme='dark';go('table');moveWeek(4)})
  await snap(p,engine+'-dark')
  const pos=await p.locator('#tabs button').first().boundingBox()
  if(android){
   const y=pos.y+24,x=pos.x+25
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+pos.width*2,y,{steps:6})
   assert.ok(await p.locator('#tabs.tracking').count())
   assert.ok(await p.locator('feDisplacementMap').count())
   await snap(p,'liquid-press')
   await p.mouse.up()
   await wait(()=>tab==='school',2400)
   pass++
  }
  await p.evaluate(()=>go('me'))
  await press('syncPanel')
  await snap(p,engine+'-sync')
  assert.deepEqual(errors,[])
  // Explicitly release routed pages before closing the browser process.
  // A late Windows WebKit network callback may otherwise keep node:test alive.
  await ctx.close()
  console.log('PASS',engine,pass,'flows, events',seen.length,'permission-free local fixtures only')
 }catch(e){
  console.error(engine,'FAILED',e.message.slice(0,290),'events',seen.slice(-15).join(','),'commands',calls.slice(-13).join(','),'errors',errors.slice(0,3))
  for(const c of browser.contexts())for(const p of c.pages()){
   if(p.url().startsWith(local)||p.url().startsWith('file:')){
    console.log(engine,await p.evaluate(()=>[document.body.innerText.slice(0,105),JSON.parse(localStorage.getItem('guanke-local-1')||'null')?.campus?.error]).catch(()=>null))
    await snap(p,'failure-'+engine).catch(()=>{})
   }
  }
  process.exitCode=1
 }finally{await browser.close()}
}
Promise.all((process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit']).map(run))
