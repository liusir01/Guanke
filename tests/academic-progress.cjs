'use strict'
// Offline parser and native-model regression. No account, network or live site.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const browser=require('playwright-core')
const {base}=require('./fixtures.cjs'),{moduleDetail}=require('./query-pages.cjs')
const home=pathToFileURL(resolve(__dirname,'../web/index.html')).href
const bridge=readFileSync(resolve(__dirname,'../bridge/school-sync.js'),'utf8')
const sample=['已修读','修读中','未修读','未通过','待核对','正在修读','已修','尚未修读']
const table='<div class="mod-curriculum-system"><div class="mod-item-detail">'+
 '<div class="header-content"><div class="header-content-title">\ue615课程体系：示例课程组</div>'+
 '<div class="study-info-label">学分要求：１０.５</div><div class="study-numbers">已修学分：5.5 正修读学分：2 还需学分：3</div>'+
 '<div class="result-tag-text">\ue123修读中</div></div><div class="sub-table">'+
 '<div class="sub-table-header-tr"><div>课程名称</div><div>修读情况</div><div>课程成绩</div></div>'+
 sample.map((status,i)=>'<div class="list-tr"><div>示例课'+i+'</div><div>\ue011'+status+'</div><div>FORBIDDEN</div></div>').join('')+'</div></div></div>'
async function run(engine){
 const ios=engine==='webkit'
 const b=await browser[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 try{
  const context=await b.newContext({serviceWorkers:'block',viewport:{width:320,height:740}})
  const errors=[],site=await context.newPage(),page=await context.newPage()
  for(const p of [site,page])p.on('pageerror',e=>errors.push(e.message))
  await context.route('**/*',r=>{
   const url=r.request().url()
   if(url===base+moduleDetail)return r.fulfill({body:'<!doctype html><meta charset="utf-8">'+table,contentType:'text/html;charset=utf-8'})
   if(url.startsWith(home.slice(0,-10)))return r.continue()
   return r.abort()
  })
  await site.goto(base+moduleDetail)
  await site.evaluate(()=>{window.tick=5000;Date.now=()=>window.tick})
  const poll=()=>site.evaluate('window.tick+=1000;'+bridge+'({phase:"completion",ticket:1})')
  await poll()
  const result=await poll()
  assert.equal(result.type,'study')
  const record=result.data.rows[0]
  assert.deepEqual([record.name,record.need,record.got,record.taking,record.left,record.status],['示例课程组','10.5','5.5','2','3','修读中'])
  assert.deepEqual(record.courses.map(x=>x.status),sample)
  assert.doesNotMatch(JSON.stringify(record),/[\uE000-\uF8FF]|FORBIDDEN/)
  await page.addInitScript(ios=>{
   window.requests=[]
   const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')requests.push(m)}
   const layout=s=>{window.model=JSON.parse(s);if(model.fault)throw Error('native protocol fault')}
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  },ios)
  await page.goto(home)
  await require('./fixtures.cjs').enterTable(page,'model')
  const emit=(cmd,key,value='')=>page.evaluate(([ios,event])=>gkNativeEvent(ios?JSON.stringify(event):event),[ios,[cmd,String(key),value]])
  const tap=key=>emit('do',key)
  const panel=()=>page.evaluate(()=>model.modal)
  await tap('tab:school');await tap('study:completion')
  const key=(await panel()).key
  await page.evaluate(([ios,data])=>{
   data.rows=Array.from({length:32},(_,i)=>({...data.rows[0],name:'示例课程组'+(i%2)}))
   const reply={type:'study',phase:'completion',data}
   gkSyncReport(requests.at(-1).ticket,ios?reply:JSON.stringify(reply))
  },[ios,result.data])
  const rows=async()=>{
   const sheet=await panel()
   assert.equal(sheet.key,key);assert.ok(sheet.query)
   assert.equal(new Set(sheet.rows.map(r=>r.rowKey)).size,sheet.rows.length)
   return sheet.rows
  }
  const before=await rows(),cards=before.filter(r=>r.credit)
  assert.equal(cards.length,30)
  // Related pages have their own strip. The filter and refresh stay unique.
  const strips=before.filter(r=>r.type==='strip')
  assert.equal(strips.length,2)
  assert.deepEqual(strips[0].choices.map(c=>[c.title,c.action]),
   [['学业对比','study:comparison'],['毕业预检','academic:review']])
  assert.equal(strips[1].rowKey,'credit-filter')
  assert.deepEqual(before.filter(r=>r.action==='studyRefresh').map(r=>r.type),['inline'])
  assert.equal(before.flatMap(r=>[r,...(r.choices||[])]).filter(r=>r.action==='studySource').length,0)
  assert.equal(before.filter(r=>r.action==='studyMore').length,1)
  assert.ok(before.indexOf(cards.at(-1))<before.findIndex(r=>r.action==='studyMore'))
  assert.deepEqual(cards[0].choices.map(c=>[c.title,c.signal]),[['已修',1],['修读中',0],['未修',2]])
  assert.deepEqual(['need','got','taking','left','count'].map(k=>cards[0][k]),['10.5','5.5','2','3','8'])
  const query=before.find(r=>r.input==='search')
  const expand=cards[2].action
  await tap(expand)
  const open=await rows(),courses=open.filter(r=>r.course)
  assert.deepEqual(courses.map(r=>r.signal),[1,0,2,4,7,0,1,2])
  assert.deepEqual(open.filter(r=>r.credit).map(r=>r.rowKey),cards.map(r=>r.rowKey))
  assert.ok(open.find(r=>r.action===expand).open)
  const icons=await page.evaluate(()=>Object.keys(GKIcons))
  for(const r of open.flatMap(r=>[r,...(r.choices||[])])){
   if(!r.credit&&!r.course&&!r.action&&!['note','figure'].includes(r.type)&&!r.signal&&r.signal!==0)continue
   assert.ok(r.symbol&&icons.includes(r.glyph)&&r.glyph!=='grid-2x2','icon '+r.title)
  }
  await tap('studyMore')
  assert.equal((await rows()).filter(r=>r.credit).length,32)
  assert.ok((await rows()).find(r=>r.rowKey==='module-2').open)
  for(const [filter,tone] of [['active',0],['done',1],['remaining',2]]){
   await tap('studyStatus:'+filter)
   const selected=(await rows()).filter(r=>r.course)
   assert.ok(selected.length>0&&selected.every(r=>r.signal===tone))
  }
  await tap('studyStatus:all')
  await emit('field',query.id,'示例课5')
  await page.waitForFunction(()=>model.modal.rows.some(r=>r.course)&&model.modal.rows.filter(r=>r.course).every(r=>r.title==='示例课5'))
  await emit('field',query.id,'不存在的课程')
  await page.waitForFunction(()=>!model.modal.rows.some(r=>r.credit))
  assert.equal((await rows()).find(r=>r.input==='search').rowKey,query.rowKey)
  await emit('field',query.id,'')
  await page.waitForFunction(()=>model.modal.rows.some(r=>r.rowKey==='module-2'&&r.open))
  for(let i=0;i<6;i++)await tap(expand)
  assert.ok((await rows()).find(r=>r.rowKey==='module-2').open)
  assert.equal(await page.evaluate(()=>requests.length),1)
  // Starting a new search resets pagination. Expand it again before leaving.
  if((await rows()).some(r=>r.action==='studyMore'))await tap('studyMore')
  assert.equal((await rows()).filter(r=>r.credit).length,32)
  await tap(strips[0].choices[0].action)
  assert.equal((await panel()).title,'学业对比')
  assert.deepEqual(await page.evaluate(()=>requests.map(r=>r.phase)),['completion','comparison'])
  await tap('close')
  const returned=await panel()
  assert.equal(returned.title,'学业进度')
  assert.ok(returned.rows.find(r=>r.rowKey==='module-2')?.open)
  assert.equal(returned.rows.filter(r=>r.credit).length,32)
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/示例课程组|示例课5|FORBIDDEN/)
  assert.deepEqual(errors,[])
  console.log('PASS',engine,'credit parsing, states, icons, stable keys, disclosure, pagination, filtering, local privacy')
 }finally{await b.close()}
}
;(async()=>{for(const engine of ['chromium','webkit'])await run(engine)})().catch(e=>{console.error(e);process.exitCode=1})

