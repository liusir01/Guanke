'use strict'
// Standalone offline contract for the native filters. Synthetic rooms only.
const assert=require('node:assert/strict')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const pc=require('playwright-core')
const home=pathToFileURL(resolve(__dirname,'../web/index.html')).href
const term='2026-2027-1'
const rooms=['松山湖校区 7A-101','莞城校区 2号楼 201','【莞城校区】2号楼 202','西楼 D']
const groups=[[1,2],[3,4],[5,6],[7,8],[9,10],[11]]
const longName='特色实验与跨学科专业方向联合选修课程'
const records={
 classroom:{groups,week:12,rows:rooms.map((name,i)=>({name,roomType:i?'普通教室':longName,capacity:'40',marks:'0'.repeat(42)}))},
 plan:{rows:[{name:'示例计划课',term,code:'A',hours:'48',credit:'2',category:longName}]},
 grade:{rows:[{name:'示例课程',term,score:'80',credit:'1',points:'3',attribute:longName}]},
 attendance:{rows:[{name:'示例课程',week:'2',status:'正常',periods:'1-2'},{name:'示例课程',week:'10',status:'请假',periods:'3-4'}]},
 list:{rows:rooms.map((room,i)=>({name:'公开示例课'+i,room,teacher:'演示教师',code:'B'+i,day:String(i+1),week:'3',periods:'1-2',unit:i?'示例学院':longName}))}
}
async function test(engine){
 const ios=engine==='webkit'
 const b=await pc[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 try{
  const p=await b.newPage({serviceWorkers:'block',viewport:{width:320,height:720}})
  const errors=[]
  await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(ios=>{
   window.calls=[]
   const layout=s=>{window.ui=JSON.parse(s);if(ui.fault)throw Error('model fault')}
   const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')calls.push(m)}
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  },ios)
  await p.goto(home);await require('./fixtures.cjs').enterTable(p,'ui')
  const emit=(cmd,k,v='')=>p.evaluate(([ios,m])=>gkNativeEvent(ios?JSON.stringify(m):m),[ios,[cmd,String(k),v]])
  const tap=k=>emit('do',k)
  const rows=()=>p.evaluate(()=>ui.modal.rows)
  const fields=async()=>(await rows()).filter(r=>r.type==='filters').flatMap(r=>r.choices)
  const set=async(key,value)=>{
   const f=(await fields()).find(x=>x.key===key)
   assert.ok(f&&f.choices.some(x=>x.value===value),key+'='+value)
   await emit('field',f.id,value)
  }
  const reply=phase=>p.evaluate(([ios,phase,data])=>{
   if(calls.at(-1)?.phase!==phase)throw Error('unexpected request '+phase)
   const response={phase,type:'study',data}
   gkSyncReport(calls.at(-1).ticket,ios?response:JSON.stringify(response))
  },[ios,phase,{term,more:false,...records[phase]}])
  await tap('tab:school')
  for(const [k,expected] of Object.entries({
   classroom:['roomWeek','roomDay','first','last','campus','building','roomType'],
   grade:['filter','category','order'],attendance:['filter','category'],plan:['filter','category'],
   list:['day','campus','building','unit']
  })){
   await tap('study:'+k)
   if(k==='list'){
    const box=(await rows()).find(r=>r.catalogue)
    assert.equal(box.action,'studyLookup')
    assert.equal((await rows()).filter(r=>r.action==='studyLookup').length,1)
    await emit('field',box.id,'示例');await tap(box.action)
   }
   await reply(k)
   if(k==='grade')await tap('gradePick')
   const options=await fields()
   assert.deepEqual(options.map(f=>f.key),expected,k)
   assert.equal(new Set(options.map(f=>f.id)).size,options.length)
   for(const f of options){
    assert.ok(f.caption&&f.glyph&&f.symbol&&f.display)
    assert.equal(f.choices.filter(x=>x.on).length,1)
    assert.ok(f.choices.every(x=>x.glyph&&x.symbol))
   }
   assert.ok(!(await rows()).some(r=>r.input==='select'))
   const count=await p.evaluate(()=>calls.length)
   if(k==='classroom'){
    for(const width of [320,390,834]){
     await p.setViewportSize({width,height:720})
     const boxes=await p.evaluate(()=>Array.from(document.querySelectorAll('.studyFilter.classroom .studyChoice'),n=>{
      const r=n.getBoundingClientRect();return [Math.round(r.y),r.width,r.height]
     }))
     assert.equal(boxes.length,4)
     assert.equal(new Set(boxes.map(x=>x[0])).size,1,engine+' '+width+' '+JSON.stringify(boxes))
     assert.ok(boxes.every(x=>x[1]>=44&&x[2]>=44))
    }
    await set('first','11')
    assert.equal((await fields()).find(x=>x.key==='last').display,'11节')
    await set('last','3')
    assert.equal((await fields()).find(x=>x.key==='first').display,'3节')
    await set('campus','莞城校区')
    assert.deepEqual((await rows()).filter(r=>r.action?.startsWith('nativeExpand:')).map(r=>r.title),rooms.slice(1,3))
    await set('campus','');await set('roomType',longName)
    assert.equal((await fields()).find(f=>f.key==='roomType').display,longName)
    await p.setViewportSize({width:320,height:720})
    assert.ok(await p.evaluate(()=>{
     document.documentElement.style.fontSize='24px'
     const el=document.querySelector('.studyFilter.places')
     const ok=el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll('b')].every(label=>
      label.scrollWidth<=label.clientWidth+1&&label.scrollHeight<=label.clientHeight+1)
     document.documentElement.style.fontSize=''
     return ok
    }))
   }else if(k==='grade'){
    await set('order','points')
    assert.equal((await fields()).find(f=>f.key==='order').display,'绩点降序')
    assert.equal((await rows()).filter(r=>r.type==='grade').length,1)
   }else if(k==='attendance'){
    await set('filter','请假');assert.ok((await fields())[0].applied)
   }else if(k==='plan'){
    await set('category',longName);assert.equal((await fields())[1].display,longName)
   }else{
    assert.equal((await rows()).filter(r=>r.input==='search').length,1)
    await set('day','2')
    assert.equal((await rows()).filter(r=>r.action?.startsWith('nativeExpand:')).length,1)
   }
   assert.equal(await p.evaluate(()=>calls.length),count,'local filters should not start a school query')
   await tap('close')
  }
  assert.deepEqual(errors,[])
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/特色实验|示例学院|公开示例课|普通教室/)
  console.log('PASS',engine,'five compact query panels, selections, linked periods, 320/390/834, long labels, data privacy')
 }finally{await b.close()}
}
;(async()=>{for(const engine of ['chromium','webkit'])await test(engine)})().catch(e=>{console.error(e);process.exitCode=1})

