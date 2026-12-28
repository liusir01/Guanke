'use strict'
// Local model only. The school is simulated by fixed authentication events
// and a timetable containing no names, account numbers or login material.
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
const term='2026-2027-1'
const source={term,all:true,bound:true,rows:[
 ['节次','星期一','星期二','星期三','星期四','星期五','星期六','星期日'],
 ['第一节','测试课堂 教师：示例；时间：1-18周【1-2节】；地点：A101','','','','','','']
]}
for(const engine of ['chromium','webkit']){
 test(engine+' · 交互认证后确认原账号、取消重开、换号和清除查询缓存',async t=>{
  const ios=engine==='webkit'
  const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
  t.after(()=>browser.close())
  const context=await browser.newContext({serviceWorkers:'block',locale:'zh-CN'})
  await context.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  const p=await context.newPage(),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(ios=>{
   const now=Date.now
   window.delta=0;Date.now=()=>now()+delta
   window.calls=[];window.readyEvents=0
   window.addEventListener('gkTimetableReady',()=>readyEvents++)
   const sync=raw=>window.calls.push(JSON.parse(raw)),layout=raw=>window.model=JSON.parse(raw)
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  },ios)
  const ready=demo=>require('./fixtures.cjs').enterTable(p,'model',demo)
  await p.goto(home);await ready()
  const tap=(key,cmd='do')=>p.evaluate(([ios,args])=>window.gkNativeEvent(ios?JSON.stringify(args):args),[ios,[cmd,key,'']])
  const last=()=>p.evaluate(()=>calls.filter(c=>c.cmd==='start').at(-1).ticket)
  const send=(ticket,type,data={},phase='course')=>p.evaluate(([ios,ticket,r])=>window.gkSyncReport(ticket,ios?r:JSON.stringify(r)),[ios,ticket,{type,phase,...data}])
  const login=async(ticket,interacted=true,phase='course')=>{
   await send(ticket,'login',{},phase)
   await p.evaluate(()=>delta+=1700)
   await send(ticket,'login',{},phase)
   if(interacted)await send(ticket,'authInteraction',{},phase)
   await send(ticket,'trusted',{},phase)
  }
  const sync=async interactive=>{
   await tap('syncNow')
   const id=await last()
   if(interactive!=null)await login(id,interactive)
   await send(id,'course',{source})
   return id
  }
  const finish=id=>send(id,'network',{},'changes')
  const modal=()=>p.evaluate(()=>model.modal)
  const ask=async id=>{
   const ui=await modal()
   assert.equal(ui.title,'确认本次登录')
   for(const code of ['syncSame:','syncOther:']){
    const option=ui.rows.find(r=>r.action===code+id)
    assert.ok(option&&option.glyph&&option.symbol)
   }
  }
  const first=await sync(true)
  assert.equal(await p.evaluate(()=>readyEvents),1)
  await finish(first)
  const initial=await p.evaluate(()=>{modify(t=>t.courses[0].note='本机备注');render();return t.id})
  await finish(await sync(false))
  assert.equal(await p.evaluate(()=>readyEvents),2)
  const pending=await sync(true)
  await ask(pending);await tap('','back')
  assert.equal(await p.evaluate(()=>GKLink.isBusy()),false)
  await p.reload();await ready(false)
  const same=await sync()
  await ask(same);await tap('syncSame:'+same)
  await finish(same)
  assert.deepEqual(await p.evaluate(()=>[t.id,t.courses[0].note,readyEvents]),[initial,'本机备注',1])
  await tap('study:grade')
  const grade=await last()
  await login(grade,true,'grade')
  await send(grade,'study',{data:{term,more:false,total:1,rows:[{name:'课程示例',credit:'1',term,points:'3.5',score:'良'}]}},'grade')
  assert.ok((await modal()).rows.some(r=>r.type==='grade'))
  await tap('close')
  const other=await sync()
  await ask(other);await tap('syncOther:'+other)
  await finish(other)
  assert.notEqual(await p.evaluate(()=>t.id),initial)
  assert.deepEqual(await p.evaluate(()=>[db.terms.length,t.courses[0].note,readyEvents]),[2,'',2])
  await tap('terms')
  assert.ok((await modal()).rows.some(r=>r.action==='use:'+initial&&r.sub.includes('本机保留')))
  await tap('close')
  await p.evaluate(()=>window.gkSchoolSession('cleared'))
  await tap('study:grade')
  assert.ok((await modal()).rows.some(r=>r.type==='loading'))
  assert.notEqual(await last(),grade)
  assert.equal(await p.evaluate(()=>GKLink.active()),false)
  assert.deepEqual(errors,[])
 })
}
