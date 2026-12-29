'use strict'
// Dual-engine, fully offline browser integration for the five read-only pages.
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
    if(mode==='pending')return deliver(c,{type:'wait'})
    if(new URL(site.url()).hostname==='auth.dgut.edu.cn')return deliver(c,{type:'login'})
    const reply=await site.evaluate(script+'('+JSON.stringify(c)+')')
    return deliver(c,reply)
   }
  }
  await panel.exposeFunction('readFixture',s=>{turn=turn.then(()=>command(JSON.parse(s))).catch(e=>failures.push(e.message))})
  await panel.addInitScript(ios=>{
   const sync=s=>void window.readFixture(s)
   if(ios)Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{sync:{postMessage:sync},school:{postMessage(){}},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,school(){},theme(){},preview(){}}
  },engine==='webkit')
  const tap=k=>panel.locator('[data-a="'+k+'"]:visible').first().click()
  const wait=selector=>panel.locator(selector).first().waitFor({state:'visible'})
  const visibleText=()=>panel.locator('#studyResults').innerText()
  const sheetAction=key=>panel.locator('#sheet [data-a="'+key+'"]:visible').click()
  const actions=key=>panel.locator('#sheet [data-a="'+key+'"]').count()
  const switchTab=tab=>engine==='webkit'?panel.evaluate(tab=>window.gkNativeTab(tab),tab):tap('tab:'+tab)
  async function openCommon(action){
   await panel.locator('#studyHome [data-a="allServices"]:visible').click()
   await sheetAction('schoolGroup:common')
   assert.equal(await panel.locator('#sheet #subject').innerText(),'常用查询')
   await sheetAction(action)
  }
  async function leaveCommon(){
   await sheetAction('close')
   assert.equal(await panel.locator('#sheet #subject').innerText(),'常用查询')
   await sheetAction('close')
   assert.equal(await panel.locator('#sheet #subject').innerText(),'全部服务')
   await sheetAction('close')
   await wait('#studyHome [data-a="allServices"]')
  }
  await panel.goto(pathToFileURL(path.join(home,'index.html')).href)
  await panel.waitForFunction(()=>window.gkReady)
  await F.enterDomTable(panel)
  await panel.evaluate(()=>{
   const term=K.blank();term.id='fixture1';term.start='2026-08-31';term.count=20
   term.title='测试学期';db.terms=[term];db.current=term.id;save();selectData();render()
  })
  await switchTab('school')
  await snap('home')
  prompt=true
  await tap('study:grade');await wait('[data-a="parts:0"]')
  assert.equal(await actions('studyClear'),0)
  assert.equal(await actions('studySource'),0)
  assert.equal(await actions('studyRefresh'),1)
  assert.equal(await panel.locator('.gradeRow').count(),3)
  assert.match(await visibleText(),/3\.35/)
  assert.equal(await panel.locator('[data-include]').count(),0)
  await snap('grades')
  await tap('gradePick')
  assert.equal(await panel.locator('[data-include]').count(),3)
  await panel.locator('[data-study=filter]').selectOption(F.term)
  assert.equal(await panel.locator('.gradeRow').count(),2)
  await panel.locator('[data-include="0"]').uncheck()
  assert.match(await visibleText(),/2\.6/)
  await tap('studyReset');mode='partial';await tap('studyRefresh')
  await wait('.study .note.warn');assert.equal(await panel.locator('.gradeRow').count(),2)
  assert.equal(await actions('studySource'),1)
  assert.equal(await actions('studyRefresh'),1)
  await tap('close');mode='normal'
  await openCommon('study:exam');await wait('[data-a="studyExam:0"]')
  assert.match(await visibleText(),/模拟考场/)
  await tap('studyExam:0');await wait('#studyResults [data-a^="detail:"]')
  assert.equal(await panel.evaluate(()=>t.events.length),1)
  await snap('exam');await leaveCommon()
  await openCommon('study:attendance');await wait('#studyResults .studyBadges')
  assert.match(await visibleText(),/出勤 23/)
  await panel.locator('[data-study=filter]').selectOption('请假')
  assert.equal(await panel.locator('#studyResults article').count(),1)
  await snap('attendance');await leaveCommon()
  await tap('study:completion');await wait('#studyResults progress')
  assert.equal(await panel.locator('progress').count(),2)
  await panel.locator('#studySearch').fill('素描')
  await wait('.moduleLine');assert.match(await visibleText(),/素描基础/)
  await snap('progress');await tap('close')
  await openCommon('study:classroom');await wait('.roomRow')
  assert.equal(await panel.locator('.roomRow').count(),1)
  assert.match(await visibleText(),/南楼 A/)
  await panel.locator('[data-study=roomWeek]').selectOption('13')
  await panel.waitForFunction(()=>document.getElementById('studyResults').innerText.includes('西楼 D'))
  await panel.locator('.roomRow summary').click();await snap('rooms')
  await tap('studySeat:0');await wait('#eventForm');assert.equal(await panel.locator('#eventForm [name=room]').inputValue(),'西楼 D')
  await tap('close')
  await wait('.roomRow')
  assert.match(await visibleText(),/西楼 D/)
  assert.equal(await panel.locator('[data-study=roomWeek]').inputValue(),'13')
  await leaveCommon()
  await panel.evaluate(()=>GKStudyUI.forget());mode='empty'
  await openCommon('study:exam');await wait('#studyResults .empty')
  assert.match(await visibleText(),/暂未查到记录/)
  assert.equal(await actions('studySource'),1)
  await leaveCommon();mode='normal'
  mode='long';await tap('study:grade');await wait('[data-a="parts:28"]')
  assert.equal(await panel.locator('.gradeRow').count(),29)
  await panel.locator('#studySearch').fill('模拟课程29')
  await panel.waitForFunction(()=>document.querySelectorAll('.gradeRow').length===1)
  mode='pending';await tap('parts:0');await wait('.studyLoading')
  assert.equal(await actions('partsBack'),1)
  assert.equal(await actions('partRefresh'),0)
  assert.equal(await actions('studySource'),0)
  await tap('partsBack');await wait('.gradeRow')
  assert.equal(await panel.evaluate(()=>GKLink.isBusy()),false)
  mode='long';await tap('parts:0');await wait('.component')
  assert.equal(await actions('studySource'),0)
  assert.equal(await panel.locator('.component').count(),3);assert.match(await visibleText(),/模拟课程29/)
  assert.match(await visibleText(),/93/);assert.match(await visibleText(),/50%/)
  assert.equal(await panel.locator('.component strong').nth(0).textContent(),'未公布')
  assert.equal(await panel.locator('.component strong').nth(2).textContent(),'85')
  assert.doesNotMatch(await panel.locator('.gradeParts').innerText(),/期中成绩|占比\s*0%/)
  assert.doesNotMatch(await visibleText(),/预留成绩|空置成绩/)
  await snap('parts')
  mode='noParts';await tap('partRefresh')
  await panel.getByText('学校暂未公布分项得分或占比。',{exact:true}).waitFor({state:'visible'})
  assert.equal(await actions('studySource'),1)
  assert.equal(await panel.locator('.component').count(),0)
  assert.match(await visibleText(),/模拟课程29/)
  mode='mismatch';await tap('partRefresh');await wait('.note.warn')
  assert.equal(await actions('studySource'),1)
  assert.match(await visibleText(),/记录发生变化/)
  await tap('partsBack');await wait('.gradeRow')
  // Hold the simulated school reply until cancellation. A fast local page
  // can otherwise finish during the system sheet's entrance animation.
  await tap('close');await switchTab('me')
  await tap('centerPrivacy');await tap('centerClearQueries')
  await switchTab('school');mode='pending'
  await tap('study:grade')
  assert.equal(await panel.evaluate(()=>GKLink.isBusy()),true)
  await tap('studyCancel');mode='normal'
  assert.equal(await panel.evaluate(()=>GKLink.isBusy()),false)
  const disk=await panel.evaluate(()=>localStorage.getItem('guanke-local-1'))
  assert.doesNotMatch(disk,/FORBIDDEN|请假|建筑与摄影|西楼 D|素描基础|模拟课程29|技能成绩|"score":/)
  assert.ok(traffic.includes('grade/login')&&traffic.includes('grade/trusted'))
  assert.deepEqual(failures,[])
  console.log('PASS',engine,'five app queries, two pagers, false empty, incomplete recovery, exam, grades, study room, cancellation, privacy')
 }catch(err){
  console.log('FAILED',engine,err.message.slice(0,370),traffic.slice(-12),failures.slice(0,4))
  console.log(await Promise.all(site.frames().map(f=>f.evaluate(()=>[document.title,document.body.innerText.slice(0,110)]).catch(()=>'-'))))
  console.log(await panel.locator('#sheet').innerText({timeout:1300}).then(s=>s.slice(0,290)).catch(()=>'-'))
  await snap('query-error').catch(()=>{});process.exitCode=1
 }finally{await browser.close()}
}
Promise.all((process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit']).map(test))
