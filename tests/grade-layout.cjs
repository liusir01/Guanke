'use strict'
// Only synthetic results cross the two local native model adapters.
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
const term='2026-2027-1'
const marks=Array.from({length:31},(_,i)=>({
 name:'双栏测试课'+(i+1),term,credit:'2',points:'3.5',score:i?'88':'0',attribute:'必修',flag:''
}))
async function test(engine){
 const ios=engine==='webkit',errors=[]
 const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 try{
  const page=await browser.newPage({viewport:{width:320,height:694},hasTouch:true,serviceWorkers:'block'})
  await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(ios=>{
   window.framesSeen=[];window.requests=[]
   const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')requests.push(m)}
   const layout=s=>{
    const m=JSON.parse(s)
    if(m.fault)throw Error('Failed to build native grade model')
    window.viewModel=m
    if(m.modal?.title==='课程成绩')framesSeen.push(m.modal)
   }
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
    sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}
   }}})
   else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  },ios)
  await page.goto(home)
  await require('./fixtures.cjs').enterTable(page,'viewModel')
  const tap=a=>page.evaluate(([action,ios])=>{
   const e=['do',action,'']
   window.gkNativeEvent(ios?JSON.stringify(e):e)
  },[a,ios])
  const count=()=>page.evaluate(()=>requests.length)
  const seen=()=>page.evaluate(()=>framesSeen)
  const current=()=>page.evaluate(()=>viewModel.modal)
  const cards=m=>m.rows.filter(x=>x.type==='grade')
  const deliver=(rows,more=false,total=marks.length)=>page.evaluate(([rows,more,total,term,ios])=>{
   const reply={phase:'grade',type:'study',data:{rows,term,more,total,empty:!rows.length}}
   window.gkSyncReport(requests.at(-1).ticket,ios?reply:JSON.stringify(reply))
  },[rows,more,total,term,ios])
  await tap('tab:school')
  await tap('study:grade')
  const cold=(await seen())[0]
  assert.equal(await count(),1)
  assert.equal(cards(cold).length,6)
  assert.ok(cards(cold).every(r=>r.placeholder&&!r.action&&!r.title&&!r.selectable))
  await deliver(marks.slice(0,3),true)
  const preview=await current()
  assert.equal(preview.key,cold.key)
  assert.equal(cards(preview).length,6)
  assert.equal(cards(preview).filter(r=>r.placeholder).length,3)
  assert.equal(cards(preview)[0].value,'0')
  assert.ok(cards(preview).slice(0,3).every(r=>r.preview&&!r.action&&!r.selectable))
  assert.ok(!preview.rows.some(r=>['stats','figure'].includes(r.type)))
  await deliver(marks.slice(3,22),true)
  assert.deepEqual(cards(await current()),cards(preview))
  await deliver(marks.slice(22))
  const final=await current()
  assert.equal(final.key,cold.key)
  assert.equal(cards(final).length,30)
  assert.ok(cards(final).every((r,i)=>r.action==='parts:'+i&&!r.preview&&!r.placeholder&&!r.selectable))
  assert.ok(final.rows.some(r=>r.type==='stats'))
  for(const m of await seen()){
   assert.ok(cards(m).length,'empty transitional grade sheet')
   assert.ok(!m.rows.some(r=>r.type==='metric'),'single-column mark preview')
  }
  await tap('studyMore')
  assert.equal(cards(await current()).length,31)
  await page.evaluate(async()=>{
   framesSeen=[]
   for(let i=0;i<8;i++){
    GKNative.schedule()
    await new Promise(resolve=>queueMicrotask(resolve))
   }
  })
  assert.equal((await seen()).length,0,'unchanged grade lists must not be delivered to native views again')
  await tap('close')
  await page.setViewportSize({width:1180,height:820})
  await page.evaluate(()=>{framesSeen=[]})
  await tap('study:grade')
  const warm=(await seen())[0]
  assert.equal(await count(),1)
  assert.equal(cards(warm).length,30)
  assert.ok(cards(warm).every(r=>r.action&&!r.placeholder&&!r.preview))
  assert.ok(!warm.rows.some(r=>r.type==='loading'))
  await tap('studyRefresh')
  assert.equal(await count(),2)
  assert.equal(cards(await current()).length,30)
  await deliver(marks.slice(0,3),true)
  assert.equal(cards(await current()).length,30)
  await deliver(marks.slice(3))
  await tap('studyClear')
  await tap('study:grade')
  assert.ok(cards(await current()).every(r=>r.placeholder))
  await deliver([],false,0)
  assert.equal(cards(await current()).length,0)
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/双栏测试课/)
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'cold grade placeholders, paged preview, complete grid, cached reopen, refresh and empty state')
 }finally{await browser.close()}
}
;(async()=>{for(const engine of process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit'])await test(engine)})()
 .catch(e=>{console.error(e);process.exitCode=1})
