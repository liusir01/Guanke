'use strict'
// No service or login request is permitted in these iPad cold-start tests.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {execFileSync}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFileSync}=require('node:fs')
const pw=require('playwright-core')
const root=resolve(__dirname,'..')
const code=execFileSync(process.platform==='win32'?'python':'python3',['-B',resolve(root,'ios/pack_runtime.py'),'--javascript'],{encoding:'utf8',maxBuffer:6000000})
const pagePath=resolve(root,'web/native-shell.html')
const shell=readFileSync(pagePath,'utf8')
assert.doesNotMatch(shell,/<script|<link|<iframe/i)
const data={current:'testId',theme:'auto',revision:4,terms:[{id:'testId',title:'自助测试',start:'2026-08-31',count:20,notes:[],overrides:[],courses:[],events:[]}]}
for(const type of ['webkit','chromium'])test(type+' · 内嵌课表离线冷启动、无文件恢复、延迟、保留备份与手动登录',async()=>{
 const browser=await pw[type].launch({headless:true,executablePath:type==='chromium'?process.env.GK_CHROME:undefined})
 try{
  for(const memory of [false,true])for(const restore of [false,true]){
   const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1376,height:1032},serviceWorkers:'block',offline:memory})
   try{
    await ctx.route(/^https?:\/\//,route=>route.abort())
    const page=await ctx.newPage()
    const extra=[],errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(r.url()!==pathToFileURL(pagePath).href)extra.push(r.url())})
    if(memory)await page.setContent(shell)
    else await page.goto(pathToFileURL(pagePath).href)
    await page.evaluate(({snapshot,blocked})=>{
     if(blocked)Object.defineProperty(window,'localStorage',{configurable:true,get(){throw Error('no storage')}})
     window.events=[]
     const messageHandlers={}
     for(const name of ['layout','cache','sync','school','planner','release','outline','save','license']){
      messageHandlers[name]={postMessage(body){
       if(name==='layout')window.view=JSON.parse(body)
       else window.events.push(name)
      }}
     }
     Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers}})
     window.gkBootSnapshot=snapshot
    },{snapshot:restore?JSON.stringify(data):'',blocked:memory})
    if(memory)await page.waitForTimeout(120)
    const loaded=await page.evaluate(code)
    assert.equal(loaded,true)
    await require('./fixtures.cjs').enterTable(page,'view',!restore)
    const check=await page.evaluate(()=>[window.gkEmbedded,window.gkReady,window.gkBootPart,window.view?.tab,window.view?.week?.boards?.length,!!window.view?.fault,!!window.view?.week?.demo,window.gkBootSnapshot===undefined])
    assert.deepEqual(check,[true,true,99,'table',3,false,!restore,true])
    const actions=()=>page.evaluate(()=>window.events.filter(x=>x==='school'||x==='sync'||x==='cache'))
    assert.deepEqual(await actions(),[])
    await page.evaluate(()=>window.gkNativeEvent(['do','tab:agenda','']))
    assert.equal(await page.evaluate(()=>window.view.tab),'agenda')
    await page.evaluate(()=>window.gkNativeEvent(['do','tab:table','']))
    await page.evaluate(()=>window.gkNativeEvent(['do','weeks','']))
    assert.ok(await page.evaluate(()=>window.view.modal?.title?.includes('教学周')))
    await page.evaluate(()=>window.gkNativeEvent(['back','','']))
    assert.deepEqual(await actions(),[])
    assert.deepEqual(errors,[])
    assert.deepEqual(extra,[])
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})

// Mirror SimulatorSmoke.h's gkSmokeEmptyStyle gate. Reboot with the exact
// cache bytes emitted by the packed runtime, never a reconstructed fixture.
function emptyStyle(raw){
 assert.equal(typeof raw,'string')
 assert.ok(raw.length>0&&raw.length<=8192)
 const model=JSON.parse(raw)
 assert.deepEqual(model.terms,[])
 assert.equal(model.current,'')
 assert.ok(model.grid&&typeof model.grid==='object'&&!Array.isArray(model.grid))
 const allowed=new Set(['terms','current','view','days','size','theme','alarm','revision','grid'])
 assert.deepEqual(Object.keys(model).filter(key=>!allowed.has(key)),[])
 return model
}
for(const type of ['webkit','chromium'])test(type+' · iOS 空课表访客壁纸、日周切换、恢复默认与缓存重启',async()=>{
 const browser=await pw[type].launch({headless:true,executablePath:type==='chromium'?process.env.GK_CHROME:undefined})
 const errors=[],requests=[]
 async function boot(snapshot=''){
  const ctx=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width:390,height:844},serviceWorkers:'block',offline:true})
  await ctx.route('**/*',route=>route.abort())
  const page=await ctx.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>requests.push(r.url()))
  await page.setContent(shell)
  await page.evaluate(raw=>{
   Object.defineProperty(window,'localStorage',{configurable:true,get(){throw Error('no storage')}})
   window.gkBootSnapshot=raw
   window.writes=[]
   window.external=[]
   const messageHandlers={}
   for(const name of ['layout','cache','sync','school','planner','release','outline','save','license']){
    messageHandlers[name]={postMessage(payload){
     if(name==='layout')window.view=JSON.parse(payload)
     else if(name==='cache')window.writes.push(payload)
     else if(name==='sync'||name==='school')window.external.push(name)
    }}
   }
   Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers}})
  },snapshot)
  assert.equal(await page.evaluate(code),true)
  await require('./fixtures.cjs').enterTable(page,'view',true)
  const read=async()=>{
   const view=await page.evaluate(()=>window.view)
   assert.ok(!view.fault&&view.week?.demo&&view.week.boards[1].week>0)
   return view
  }
  async function tap(action){
   await page.evaluate(a=>window.gkNativeEvent(JSON.stringify(['do',a,''])),action)
   return read()
  }
  async function clean(){
   assert.deepEqual(await page.evaluate(()=>[window.writes,window.external]),[[],[]])
  }
  async function ack(ok=true){
   const writes=await page.evaluate(()=>window.writes.splice(0))
   assert.equal(writes.length,1)
   const {raw,revision}=writes[0]
   const model=emptyStyle(raw)
   assert.equal(revision,model.revision)
   await page.evaluate(([r,s])=>window.gkCacheResult(r,s),[revision,ok])
   return raw
  }
  assert.equal((await read()).week.welcome,true)
  assert.equal((await tap('dismissWelcome')).week.welcome,false)
  await clean()
  return {read,tap,ack,clean,close:async()=>{await clean();await ctx.close()}}
 }
 const checkStyle=(view,wall,veil,daily=false)=>{
  assert.deepEqual([view.week.style.wall,view.week.style.veil,view.week.daily],[wall,veil,daily])
 }
 try{
  const run=await boot()
  const initial=(await run.read()).week.style
  const row=async(action,kind)=>{
   const view=await run.tap(action)
   assert.ok(view.modal?.rows.some(r=>r.type===kind),action)
   return view
  }
  await row('settings','styleSwitch')
  await row('grid:open','preview')
  await row('grid:section:layout','slider')
  await row('grid:section:paint','courseColors')
  await row('grid:section:wall','wallpaper')
  await run.tap('grid:wall:3')
  const draft=await row('grid:veil:12','paperPreview')
  const preview=draft.modal.rows.find(r=>r.type==='paperPreview')
  assert.deepEqual([preview.style.wall,preview.style.veil],[3,12])
  checkStyle(draft,0,50)
  await run.clean()
  assert.equal((await run.tap('grid:paperApply')).modal.paperSaving,true)
  const applied=await run.ack()
  const week=await run.read()
  assert.ok(week.modal.rows.some(r=>r.type==='preview'))
  checkStyle(week,3,12)
  assert.deepEqual(emptyStyle(applied).grid,week.week.style)
  assert.equal((await run.tap('close')).modal,null)
  const day=await run.tap('view:day')
  checkStyle(day,3,12,true)
  assert.equal(day.modal,null)
  assert.equal(emptyStyle(await run.ack()).view,'day')
  checkStyle(await run.tap('view:week'),3,12)
  assert.equal(emptyStyle(await run.ack()).view,'week')
  await row('grid:open','preview')
  const reset=await row('grid:reset','preview')
  assert.deepEqual(reset.week.style,initial)
  const saved=await run.ack()
  assert.deepEqual(emptyStyle(saved).grid,initial)
  assert.equal((await run.tap('close')).modal,null)
  await run.close()
  for(const raw of [applied,saved]){
   const cold=await boot(raw)
   assert.deepEqual((await cold.read()).week.style,emptyStyle(raw).grid)
   if(raw===applied){
    await cold.tap('grid:open')
    await cold.tap('grid:section:wall')
    const before=await cold.tap('grid:wall:1')
    assert.equal((await cold.tap('grid:paperApply')).modal.paperSaving,true)
    const rejected=await cold.ack(false)
    assert.equal(emptyStyle(rejected).grid.wall,1)
    const failed=await cold.read()
    assert.equal(failed.modal.key,before.modal.key)
    assert.equal(failed.modal.paperSaving,false)
    assert.equal(failed.modal.paperError,before.modal.paperError+1)
    assert.deepEqual(failed.week.style,before.week.style)
    checkStyle(await cold.tap('grid:paperCancel'),3,12)
   }
   await cold.close()
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
 }finally{await browser.close()}
})
