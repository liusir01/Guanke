'use strict'
// Dual-engine, fully offline browser integration for the school query pages.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core'),Q=require('./query-pages.cjs'),F=require('./fixtures.cjs')
const home=path.resolve(__dirname,'../web')
const script=fs.readFileSync(path.join(home,'../bridge/school-sync.js'),'utf8')
async function test(engine){
 const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
 const panel=await ctx.newPage(),site=await ctx.newPage()
 const failures=[],traffic=[],snap=async n=>{if(process.env.GK_TEST_OUT)await panel.screenshot({path:path.join(process.env.GK_TEST_OUT,'qa-'+engine+'-'+n+'.png'),animations:'disabled'})}
 let active='',mode='normal',job='',turn=Promise.resolve(),prompt=false
 try{
  for(const page of [site,panel]){
   page.setDefaultTimeout(45000)
   page.on('pageerror',error=>failures.push(error.message))
   await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.protocol==='file:'&&u.href.startsWith(pathToFileURL(home+'/').href))return route.continue()
    const send=body=>route.fulfill({body,contentType:'text/html;charset=utf-8'})
    if(u.origin===F.base){
     if(u.href===F.home)return send(Q.portal(active))
     if(Q.routes[active]?.[3]===u.pathname)return send(Q.page(active,mode))
     if(u.pathname==='/kbcx/kbxx_kc')return send(Q.catalogue())
     if(u.pathname===Q.scoreRoute)return send(Q.components(mode))
     if(u.pathname===Q.moduleDetail)return send(Q.modules)
    }
    if(u.hostname==='auth.dgut.edu.cn')return send('<input type="password">')
    failures.push('unexpected destination '+u.origin)
    return route.abort()
   })
  }
  async function deliver(c,result){
   if(job!==c.ticket)return
   const data=JSON.stringify({...result,phase:c.phase})
   assert.ok(!data.includes('FORBIDDEN'),'non-allowlisted data')
   traffic.push(c.phase+'/'+result.type)
   if(process.env.GK_TRACE)console.log(Date.now(),c.cmd,c.phase,result.type,site.frames().map(f=>f.url().split('?')[0]))
   await panel.evaluate(([t,r,ios])=>window.gkSyncReport(t,ios?JSON.parse(r):r),[c.ticket,data,engine==='webkit'])
  }
  async function command(c){
   if(c.cmd==='start'){
    active=c.phase;job=c.ticket
    if(prompt){await site.goto('https://auth.dgut.edu.cn/authserver/login');return deliver(c,{type:'login'})}
    return site.goto(F.home)
   }
   if(c.ticket!==job)return
   if(c.cmd==='reveal'){prompt=false;await site.goto(F.home);return deliver(c,{type:'trusted'})}
   if(c.cmd==='finish'){job='';return}
   if(c.cmd==='poll'){
    if(new URL(site.url()).hostname==='auth.dgut.edu.cn')return deliver(c,{type:'login'})
    const reply=await site.evaluate(script+'('+JSON.stringify(c)+')')
    return deliver(c,reply)
   }
  }
  await panel.exposeFunction('readFixture',s=>{turn=turn.then(()=>command(JSON.parse(s))).catch(e=>failures.push(e.message))})
  await panel.addInitScript(ios=>{
   const sync=s=>void window.readFixture(s),layout=s=>window.model3=JSON.parse(s)
   if(ios)Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  },engine==='webkit')
  const invoke=async(cmd,key='',value='')=>{
   await panel.evaluate(([cmd,k,v,ios])=>window.gkNativeEvent(ios?JSON.stringify([cmd,k,v]):[cmd,k,v]),[cmd,String(key),value,engine==='webkit'])
   await panel.waitForTimeout(36)
  }
  const tap=key=>invoke('do',key)
  const update=(id,text)=>invoke('field',id,text)
  const find=async(fn,what)=>{
   try{await panel.waitForFunction(fn,null,{timeout:54000})}
   catch(e){
    console.log('missing',what,await panel.evaluate(()=>window.model3?.modal?.rows.map(n=>[n.type,n.input,n.title?.slice(0,15),n.action]).slice(0,18)))
    throw e
   }
  }
  const card=async()=>panel.evaluate(()=>window.model3.modal)
  await panel.goto(pathToFileURL(path.join(home,'index.html')).href)
  await require('./fixtures.cjs').enterTable(panel,'model3')
  await panel.evaluate(()=>{
   const term=K.blank();term.id='fixture1';term.start='2026-08-31';term.count=20
   term.title='测试学期';db.terms=[term];db.current=term.id;save();selectData();render()
  })
  await tap('tab:school')
  prompt=true;mode='long'
  await tap('study:grade')
  await find(()=>model3.modal?.rows.filter(n=>n.type==='grade').length===29,'29 grades')
  const first=await card(),grades=first.rows.filter(n=>n.type==='grade')
  assert.ok(first.rows.some(r=>r.type==='figure'&&r.title==='成绩分布'))
  assert.ok(grades[28].action==='parts:28'&&grades[28].title.includes('模拟课程29'))
  assert.ok(grades.every(x=>!x.selectable&&x.id==null))
  const oldRequests=traffic.length
  await tap('gradeAnalysis')
  assert.equal((await card()).title,'成绩分析')
  assert.ok(!(await card()).rows.some(x=>x.input==='textarea'))
  await tap('analysisGroup:2')
  const points=(await card()).rows.find(r=>r.rowKey==='analysis-points')
  assert.ok(points&&!points.open&&points.action.startsWith('nativeExpand:'))
  assert.ok(!(await card()).rows.some(r=>r.type==='stats'&&r.choices.some(x=>x.title==='平均绩点')))
  await tap(points.action)
  assert.ok((await card()).rows.some(r=>r.type==='stats'&&r.choices.some(x=>x.title==='平均绩点')))
  assert.equal(traffic.length,oldRequests,'local analysis needs no new requests')
  await invoke('back')
  await tap('gradePick')
  assert.ok((await card()).rows.some(x=>x.type==='grade'&&x.selectable&&x.id!=null))
  const search=(await card()).rows.find(n=>n.type==='field'&&n.input==='search')
  assert.ok(search,'grade search')
  await update(search.id,'模拟课程29')
  await find(()=>model3.modal.rows.filter(n=>n.type==='grade').length===1,'grade filter')
  const filtered=(await card()).rows.find(n=>n.type==='grade')
  await update(filtered.id,'0')
  await find(()=>model3.modal.rows.some(n=>n.type==='grade'&&n.on===false),'grade excluded')
  await tap('parts:0')
  await find(()=>model3.modal.rows.filter(n=>n.type==='part').length===3,'three components with nonzero weights')
  const gradeParts=await card()
  assert.equal(gradeParts.title,'成绩明细')
  const parts=gradeParts.rows.filter(n=>n.type==='part')
  assert.equal(parts[0].value,'未公布')
  assert.match(parts[0].sub,/10%/)
  assert.ok(!parts.some(p=>/预留|空置/.test(p.title)))
  assert.equal(parts[2].value,'85')
  assert.ok(parts.every(p=>p.title!=='期中成绩'&&!/^占比\s*0%$/.test(p.sub)))
  assert.ok(parts.some(p=>p.sub.includes('50%')))
  await invoke('back')
  await find(()=>model3.modal?.rows.filter(n=>n.type==='grade').length===1 && model3.modal.rows.some(n=>n.type==='grade'&&n.title==='模拟课程29'&&!n.on),'restore grade list')
  const oldTraffic=traffic.length
  await tap('parts:0')
  assert.equal((await card()).rows.filter(n=>n.type==='part').length,3)
  await invoke('back');await tap('close');await tap('study:grade')
  assert.equal((await card()).rows.filter(n=>n.type==='grade').length,29)
  assert.equal(traffic.length,oldTraffic,'cached results issued a network request')
  await tap('close')
  mode='normal'
  for(const [phase,criterion] of [
   ['exam',()=>model3.modal.rows.some(n=>n.action==='studyExam:0')],
   ['attendance',()=>JSON.stringify(model3.modal).includes('出勤 23')],
   ['completion',()=>model3.modal.rows.some(n=>n.type==='meter')],
   ['classroom',()=>model3.modal.rows.some(n=>n.action?.startsWith('nativeExpand:'))]]){
   await tap('study:'+phase);await find(criterion,phase)
   if(phase==='classroom'){
    const row=(await card()).rows.find(n=>n.action?.startsWith('nativeExpand:'))
    await tap(row.action)
    await find(()=>model3.modal.rows.some(n=>n.action==='studySeat:0'),'room detail')
   }
   await tap('close')
  }
  for(const [phase,criterion] of [
   ['plan',()=>JSON.stringify(model3.modal).includes('虚构计划课27')],
   ['result',()=>JSON.stringify(model3.modal).includes('选课结果测试')],
   ['teach',()=>JSON.stringify(model3.modal).includes('授课任务测试')],
   ['level',()=>JSON.stringify(model3.modal).includes('模拟等级考试')],
   ['cal',()=>JSON.stringify(model3.modal).includes('模拟校历备注')],
   ['inclass',()=>JSON.stringify(model3.modal).includes('模拟随堂考试')]]){
   await tap('service:'+phase);await find(criterion,phase)
   const modal=await card()
   if(phase==='plan')assert.equal(modal.rows.find(x=>x.type==='figure').choices.length,4)
   if(phase==='level'){
    const pairs=modal.rows.find(n=>n.type==='facts').choices
    assert.equal(pairs.find(x=>x.title==='笔试分数').value,'0')
    assert.equal(pairs.find(x=>x.title==='笔试等级').value,'合格')
    assert.equal(pairs.find(x=>x.title==='机试分数').value,'96')
    assert.equal(pairs.find(x=>x.title==='总评等级').value,'通过')
   }
   if(phase==='cal')assert.ok(JSON.stringify(modal).includes('8月31日'))
   if(phase==='inclass')assert.ok(modal.rows.some(x=>x.action==='studyExam:0'))
   await tap('close')
  }
  const previous=traffic.length
  await tap('study:list');await tap('studyLookup')
  assert.equal(traffic.length,previous)
  const box=(await card()).rows.find(x=>x.input==='search')
  await update(box.id,'模拟课表');await tap('studyLookup')
  await find(()=>JSON.stringify(model3.modal).includes('模拟课表课程'),'filtered course catalogue')
  await tap('close')
  assert.equal(await panel.evaluate(()=>GKLink.isBusy()),false)
  const disk=await panel.evaluate(()=>localStorage.getItem('guanke-local-1'))
  assert.doesNotMatch(disk,/FORBIDDEN|请假|建筑与摄影|西楼 D|素描基础|模拟课程29|技能成绩|模拟等级考试|虚构计划课|模拟校历备注|模拟课表|"score":/)
  assert.deepEqual(failures,[])
  console.log('PASS',engine,'native query controls, 29 results, selection, parts, back, exams, attendance, progress, room detail, grade caching and seven new school queries')
 }catch(err){
  console.log('FAILED',engine,err.message.slice(0,370),traffic.slice(-12),failures.slice(0,4))
  console.log(await Promise.all(site.frames().map(f=>f.evaluate(()=>[document.title,document.body.innerText.slice(0,110)]).catch(()=>'-'))))
  console.log(await panel.locator('#sheet').innerText({timeout:1300}).then(s=>s.slice(0,290)).catch(()=>'-'))
  await snap('query-error').catch(()=>{});process.exitCode=1
 }finally{await browser.close()}
}
Promise.all((process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit']).map(test))
