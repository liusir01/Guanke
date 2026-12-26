'use strict'
// Test the two app bridges with synthetic school pages, with networking disabled.
const assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
async function check(engine){
 const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 const issues=[],ios=engine==='webkit'
 try{
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
  const page=await ctx.newPage()
  page.on('pageerror',e=>issues.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await page.addInitScript(ios=>{
   window.calls=[];window.dock=[]
   const sync=x=>window.calls.push(JSON.parse(x)),layout=x=>window.view=JSON.parse(x)
   if(ios)Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{sync:{postMessage:sync},release:{postMessage(){}},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage:x=>window.dock.push(x)}}}})
   else window.GuankeDevice={sync,layout,release(){},school(){},theme(){},preview(){}}
  },ios)
  await page.goto(home)
  await page.waitForFunction(()=>window.view,null,{timeout:8000})
  const state=async()=>{const v=await page.evaluate(()=>window.view);assert.equal(!!v.fault,false,issues.join(' '));return v}
  const emit=async(cmd,code='',v='')=>{
   await page.evaluate(([ios,arg])=>window.gkNativeEvent(ios?JSON.stringify(arg):arg),[ios,[cmd,code,v]])
   await page.waitForTimeout(22);const m=await state()
   if(process.env.GK_TRACE)console.log(code,m.tab,m.title,m.modal?.title,m.modal?.rows.slice(0,8).map(n=>n.action||n.input||n.type).join(),m.toast)
   return m
  }
  const tap=code=>emit('do',code),close=()=>emit('back')
  const first=await state();assert.equal(first.tab,'table');assert.equal(first.week.times.length,11)
  assert.ok(first.week.times.every(pair=>pair.length===2&&pair.every(t=>/^\d\d:\d\d$/.test(t))))
  assert.equal(await page.locator('#board').count(),0)
  assert.equal(first.week.boards.length,3)
  const other=first.week.boards[0]||first.week.boards[2]
  assert.equal((await tap(other.action)).week.boards[1].week,other.week)
  assert.equal((await tap('view:day')).week.daily,true)
  assert.equal((await tap('view:week')).week.daily,false)
  const model=(await state()).week.boards[1]
  if(model.courses[0]){
   assert.ok((await tap(model.courses[0].action)).modal.rows.length)
   await close()
  }
  for(const code of ['weeks','tableMenu','settings','bells','add','find','changes','terms','syncPanel','summaryPanel','newCourse','newEvent','free','import','about','version','allServices']){
   const m=await tap(code)
   assert.ok(m.modal?.title&&m.modal.rows.length,code+': modal missing')
   if(['newCourse','newEvent'].includes(code)){
    assert.ok(m.modal.rows.some(x=>x.type==='field'),code+' input')
    assert.ok(m.modal.rows.some(x=>x.action==='nativeSubmit'),code+' submit')
   }
   await close()
  }
  for(const name of ['agenda','school','me','table']){
   const m=await tap('tab:'+name)
   assert.equal(m.tab,name)
   if(name==='school')assert.ok(m.rows.some(row=>row.choices?.some(x=>x.action==='study:grade')))
  }
  await page.evaluate(()=>{window.gkSyncResume();window.dispatchEvent(new Event('online'))})
  assert.equal(await page.evaluate(()=>window.calls.some(c=>c.cmd==='start')),false)
  await tap('syncMain')
  const start=await page.evaluate(()=>window.calls.find(c=>c.cmd==='start'))
  assert.ok(start&&start.interactive)
  await page.evaluate(t=>gkSyncReport(t,{type:'blocked'}),start.ticket)
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.cmd==='recover').length),1)
  await page.evaluate(t=>gkSyncReport(t,{type:'cancel'}),start.ticket)
  assert.deepEqual(issues,[])
  console.log('PASS',engine,'native timetable, time pairs, adjacent week, panels, four tabs, manual sync and protected login return')
 }catch(e){console.error('bridge issues',issues);throw e}finally{await browser.close()}
}
;(async()=>{for(const name of ['chromium','webkit'])await check(name)})().catch(e=>{console.error(e);process.exitCode=1})
