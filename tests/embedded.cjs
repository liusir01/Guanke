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
