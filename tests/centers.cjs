'use strict'
// Local fixtures only. Auth and school actions stop at the test transport.
const test=require('node:test'),a=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
const term='2026-2027-1'
// Invented identifiers, including a leading zero to catch numeric coercion.
const firstNumber='209900009876',secondNumber='009900004321'
const privateNumbers=/209900009876|009900004321/
const timetable={term,all:true,bound:true,rows:[
 ['节次','星期一','星期二','星期三','星期四','星期五','星期六','星期日'],
 ['第一节','模拟课程 教师：示例；时间：1-18周【1-2节】；地点：A101','','','','','','']
]}
const major=['study:grade','study:level','outline','study:completion']
const services=calendar=>['study:classroom','study:exam','study:attendance',calendar,'schoolGroup:enrollment','schoolGroup:graduation','allServices']
test('chromium · 网页教务四项学业管理与七项服务，原目录各项可查且返回保留关键词',async t=>{
 const b=await require('playwright-core').chromium.launch({headless:true,executablePath:process.env.GK_CHROME})
 t.after(()=>b.close())
 const p=await b.newPage({viewport:{width:340,height:710},serviceWorkers:'block'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 await p.goto(home)
 await p.evaluate(()=>go('school'))
 const actions=selector=>p.locator(selector).evaluateAll(nodes=>nodes.map(n=>n.dataset.a))
 const matching=()=>actions('#matchingServices [data-a]')
 const back=()=>p.evaluate(()=>gkBack())
 const accessible=await p.locator('#studyHome .officeGrid').first().locator('.officeItem').evaluateAll(nodes=>nodes.map(n=>n.dataset.a))
 a.deepEqual(accessible,major)
 a.deepEqual(await actions('#studyHome .officeItem'),[...major,...services('study:cal')])
 a.deepEqual(await actions('#studyHome .academicStat'),['study:grade','study:grade','study:completion'])
 a.deepEqual(await actions('#main .pagehead [data-a]'),['allServices'])
 a.equal(await p.locator('#studyHome [data-a="allServices"]').count(),1)
 a.equal(await p.locator('#main input[type="search"]').count(),0)
 a.equal(await p.locator('#studyHome .emptyTasks').count(),0)
 await p.locator('#studyHome [data-a="allServices"]').click()
 const roots=await matching()
 a.deepEqual(roots,['schoolGroup:common','academic:plans','schoolGroup:classes','schoolGroup:enrollment','schoolGroup:graduation','schoolGroup:campus'])
 for(const code of roots.filter(x=>x.startsWith('schoolGroup:'))){
  await p.locator('#matchingServices [data-a="'+code+'"]').click()
  accessible.push(...await actions('#sheet .group [data-a]'))
  await back()
  a.deepEqual(await matching(),roots)
 }
 a.equal(new Set(accessible).size,accessible.length)
 // The local timetable and its change log live together on the Schedule tab.
 const timetable=await p.evaluate(()=>{
  const view=document.createElement('div')
  overviewOpen=true;focusMode=false
  view.innerHTML=tablePage()
  return [...document.querySelectorAll('[data-a="tab:table"]'),...view.querySelectorAll('[data-a="changes"]')].map(x=>x.dataset.a)
 })
 a.deepEqual(timetable,['tab:table','changes'])
 for(const action of timetable)a.ok(!accessible.includes(action))
 accessible.push(...timetable)
 const originals=await p.evaluate(()=>GKServices.map(([id,,,name])=>{
  const expected=id==='schedule'?'tab:table':id==='reschedule'?'changes':GKStudy.kinds.includes(id)?'study:'+id:'service:'+id
  const result=document.createElement('div')
  result.innerHTML=GKCenters.serviceResults(name)
  return {name,expected,results:[...result.querySelectorAll('[data-a]')].map(n=>n.dataset.a)}
 }))
 a.equal(originals.length,41)
 for(const {name,expected,results} of originals){
  a.ok(accessible.includes(expected),name+' · 分类')
  a.equal(results.filter(x=>x===expected).length,1,name+' · 搜索')
  a.equal(new Set(results).size,results.length,name+' · 重复')
 }
 const query=p.locator('#allNativeServices')
 await query.fill('空教室')
 a.deepEqual(await matching(),['study:classroom'])
 await p.locator('#matchingServices [data-a="study:classroom"]').click()
 await back()
 a.equal(await query.inputValue(),'空教室')
 a.deepEqual(await matching(),['study:classroom'])
 await query.fill('没有此功能的模拟输入')
 a.deepEqual(await matching(),[])
 await query.fill('')
 a.deepEqual(await matching(),roots)
 a.deepEqual(errors,[])
})
for(const engine of ['chromium','webkit'])test(engine+' · 自愿资料、学期报告、搜索、重登与换号隔离',async t=>{
 const ios=engine==='webkit',errors=[]
 const b=await require('playwright-core')[engine].launch({
  headless:true,executablePath:ios?undefined:process.env.GK_CHROME
 })
 t.after(()=>b.close())
 const p=await require('./webkit-canvas.cjs').blankCanvasPage(b,{
  viewport:{width:320,height:728},hasTouch:true,serviceWorkers:'block'
 },message=>t.diagnostic(message))
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',msg=>{if(privateNumbers.test(msg.text()))errors.push('student number in console')})
 await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 await p.addInitScript(ios=>{
  window.calls=[];window.opened=[];window.downloads=[];window.widgets=[];window.leaks=0
  const sync=s=>calls.push(JSON.parse(s)),school=s=>opened.push(s)
  const layout=s=>{
   window.model=JSON.parse(s);if(model.fault)throw Error('native view')
   const copy=JSON.parse(s)
   if(copy.tab==='me'&&!copy.modal){
    const row=copy.rows.find(r=>r.rowKey==='profile-account')
    if(row)delete row.studentNumber
   }
   if(/209900009876|009900004321/.test(JSON.stringify(copy)))leaks++
  }
  const save=(name,data)=>downloads.push({name,data:name.endsWith('.json')?data:data.length})
  if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
   sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage:school},save:{postMessage:({name,data})=>save(name,data)},
   widget:{postMessage:s=>widgets.push(s)}
  }}})
  else window.GuankeDevice={sync,layout,school,save,preview:s=>widgets.push(s)}
  window.emit=msg=>window.gkNativeEvent(ios?JSON.stringify(msg):msg)
  window.deliver=(type,body,phase)=>{
   const start=calls.filter(c=>c.cmd==='start').at(-1)
   const result={type,phase:phase||start.phase,...body}
   gkSyncReport(start.ticket,ios?result:JSON.stringify(result))
  }
 },ios)
 await p.goto(home)
 await require('./fixtures.cjs').enterTable(p,'model')
 const tap=action=>p.evaluate(a=>emit(['do',a,'']),action)
 const field=(id,v)=>p.evaluate(([id,v])=>emit(['field',String(id),String(v)]),[id,v])
 const rows=()=>p.evaluate(()=>(model.modal||model).rows)
 const byKey=async key=>(await rows()).find(r=>r.rowKey===key)
 const send=(type,body={},phase)=>p.evaluate(args=>deliver(...args),[type,body,phase])
 const query=rows=>send('study',{data:{term,more:false,rows,total:rows.length}})
 const starts=()=>p.evaluate(()=>calls.filter(c=>c.cmd==='start').length)
 const write=async values=>{
  await tap('centerEdit')
  const fields=(await rows()).filter(r=>r.type==='field')
  a.equal(fields.some(r=>/学号|密码/.test(r.title)),false)
  for(const [name,v] of Object.entries(values))await field(fields.find(r=>r.name===name).id,v)
  await tap('nativeSubmit')
 }
 await tap('tab:me')
 a.equal((await byKey('profile-account')).guest,true)
 a.equal((await byKey('profile-account')).studentNumber,'')
 await tap('study:record')
 await p.waitForFunction(()=>calls.some(c=>c.phase==='record'&&c.cmd==='poll'))
 a.ok(await p.evaluate(()=>calls.every(c=>!c.includeStudentNumber)))
 await query([{name:'教务账号',value:firstNumber}])
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,GKStudyUI.schoolSummary()])),privateNumbers)
 await tap('close')
 await p.evaluate(()=>{calls.length=0})
 if(ios)a.equal(await p.evaluate(()=>typeof window.gkRefreshWidget),'undefined')
 else{
  a.deepEqual(await p.evaluate(()=>[gkRefreshWidget(),widgets.at(-1)]),[true,''])
  await tap('widget')
  const actions=(await rows()).flatMap(r=>r.choices||[r])
  a.ok(actions.some(r=>r.action==='pinWidget'))
  a.equal(actions.find(r=>r.action==='refreshWidget')?.glyph,'refresh-cw')
  for(const id of ['widgetHome','widgetLauncher','widgetApp'])a.ok(actions.some(r=>r.action===id),id)
  await tap('close')
 }
 await write({icon:2,tone:4})
 a.equal((await byKey('profile-account')).glyph,'star')
 a.equal(await starts(),0)
 await tap('syncNow');await send('course',{source:timetable});await send('network',{},'changes')
 await tap('tab:me')
 a.equal((await byKey('profile-account')).customAvatar,false)
 const payload=await p.evaluate(()=>{
  const original=items,clock=Date.now
  const publish=list=>{items=list;publishWidget();return widgets.at(-1)}
  try{
   // 00:30 on 2 January in Shanghai, while UTC is still 1 January.
   Date.now=()=>Date.UTC(2026,0,1,16,30)
   const record=(date,begin,end,label)=>({date,begin,end,name:label+'录'.repeat(104)+'😀',room:'教'.repeat(98),day:K.day(date)})
   const past=Array.from({length:1400},(_,i)=>record('2026-01-01','18:00','23:59','旧'+i))
   const current=record('2026-01-02','00:00','00:45','正在上课')
   const ended=record('2026-01-02','00:20','00:30','刚结束')
   const future=Array.from({length:1550},(_,i)=>record('2026-01-03','09:00','10:00','新'+i))
   const all=[...past,current,ended,...future]
   const raw=xs=>JSON.stringify(xs.map(x=>[x.date,x.begin,x.end,x.name,x.room,DAYS[x.day-1]]))
   const bytes=s=>new TextEncoder().encode(s).length
   const full=raw(all)
   const out=publish(all),rows=JSON.parse(out)
   const tail=[...past,current,ended,future[0]]
   const trimmed=JSON.parse(publish(tail))
   const small=[past[0],current,ended,future[0]]
   return {units:full.length,bytes:bytes(full),sent:bytes(out),count:rows.length,
    exact:out===raw([current,...future.slice(0,rows.length-1)]),fields:rows.every(r=>r.length===6),
    history:JSON.stringify(trimmed)===raw(tail.slice(-trimmed.length)),normal:publish(small)===raw(small)}
  }finally{Date.now=clock;items=original;publishWidget()}
 })
 a.ok(payload.units<850*1024&&payload.bytes>1024*1024)
 a.ok(payload.sent<850*1024&&payload.sent>840*1024&&payload.count>1)
 a.ok(payload.exact&&payload.fields&&payload.history&&payload.normal)
 if(!ios){
  a.match(await p.evaluate(()=>widgets.at(-1)),/模拟课程/)
  a.deepEqual(await p.evaluate(()=>{
   const count=widgets.length
   render()
   const automatic=widgets.length-count
   const ok=gkRefreshWidget(),saved=GuankeDevice.preview
   GuankeDevice.preview=()=>{throw Error('unavailable')}
   const failed=gkRefreshWidget()
   GuankeDevice.preview=saved
   return [automatic,ok,failed,widgets.length-count,widgets.at(-1)===widgets.at(-2)]
  }),[0,true,false,1,true])
 }
 await tap('study:record')
 await p.waitForFunction(()=>calls.some(c=>c.phase==='record'&&c.cmd==='poll'&&c.includeStudentNumber===true))
 await query([{name:'学院',value:'测试学院'},{name:'专业',value:'示例专业'},{name:'年级',value:'2026级'},{name:'班级',value:'示例 2 班'},
  {name:'姓名',value:'测试学生'},{name:'教务账号',value:firstNumber}])
 a.match(JSON.stringify(await rows()),/•••• 9876/)
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,GKStudyUI.schoolSummary(),document.querySelector('#sheet')?.textContent])),privateNumbers)
 await tap('close')
 const identity=await byKey('profile-account')
 a.deepEqual([identity.college,identity.major,identity.yearLabel,identity.classLabel],['测试学院','示例专业','2026级','示例 2 班'])
 a.equal(identity.title,'测试学生')
 a.equal(identity.sub,'')
 a.equal(identity.accountTail,'•••• 9876')
 a.equal(identity.studentNumber,firstNumber)
 await tap('centerAccount')
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(model)),privateNumbers)
 await tap('close')
 await tap('tab:school')
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,GKStudyUI.schoolSummary()])),privateNumbers)
 await tap('tab:me')
 a.equal((await byKey('profile-account')).studentNumber,firstNumber)
 a.doesNotMatch(identity.status,/9876|••••/)
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/测试学生|•••• 9876/)
 await write({name:'123456789123'})
 a.ok(await p.evaluate(()=>!!document.querySelector('#centerForm .error')?.textContent))
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/123456789123|测试学院/)
 await tap('close')
 await write({name:'名'.repeat(19)+'😀'})
 a.equal((await byKey('profile-account')).title,'名'.repeat(19))
 await write({name:'名'.repeat(18)+'😀'})
 a.equal((await byKey('profile-account')).title,'名'.repeat(18)+'😀')
 a.ok(await p.evaluate(()=>db.centerProfiles.every(p=>!/[\uD800-\uDFFF]/u.test(p.name))))
 await write({name:'模拟同学',major:'自填方向',icon:5,tone:2})
 const profile=await byKey('profile-account')
 a.equal(profile.title,'模拟同学');a.equal(profile.tone,2)
 a.deepEqual([profile.college,profile.major,profile.yearLabel,profile.classLabel],['测试学院','自填方向','2026级','示例 2 班'])
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/测试学院|示例专业|示例 2 班/)
 await tap('backup')
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([db,localStorage,sessionStorage,downloads,widgets,calls,opened,GKStudyUI.homeSnapshot(),GKStudyUI.academicContext()])),privateNumbers)
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(downloads)),/模拟同学|自填方向|测试学院|测试学生|•••• 9876/)
 await p.evaluate(()=>{
  const old=K.blank()
  old.title='历史模拟学期';old.start='2025-09-01';old.count=12
  db.terms.push(old);save()
 })
 const id=await p.evaluate(()=>db.current)
 await tap('semesterReport')
 a.equal((await byKey('report-history')).choices.length,2)
 const select=await byKey('report-select')
 await field(select.id,select.choices.find(x=>x.title==='历史模拟学期').value)
 a.equal((await byKey('report-summary')).title,'历史模拟学期')
 a.deepEqual((await byKey('report-stats')).choices.map(x=>x.value),['0','0','0','0'])
 a.equal(await p.evaluate(()=>db.current),id)
 // Inspect the actual poster text. Random base64 in a PNG can contain "A101".
 await p.evaluate(()=>{
  const proto=CanvasRenderingContext2D.prototype,paint=proto.fillText,labels=[]
  proto.fillText=function(text,...rest){
   labels.push(String(text))
   return paint.call(this,text,...rest)
  }
  window.finishPoster=()=>{proto.fillText=paint;return labels}
 })
 await tap('shareSemester')
 await p.waitForFunction(()=>model.modal?.title==='分享学期报告')
 const preview=(await rows()).find(x=>x.type==='weekPreview')
 a.equal(preview?.title,'匿名学期报告预览')
 a.ok(preview.width>0&&preview.height>preview.width&&preview.png.startsWith('iVBOR'))
 const labels=await p.evaluate(()=>{const labels=finishPoster();delete window.finishPoster;return labels})
 a.ok(labels.includes('每周计划课次'))
 a.doesNotMatch(JSON.stringify([labels,(await rows()).map(({png,...metadata})=>metadata)]),/模拟同学|自填方向|模拟课程|A101/)
 await tap('saveImage')
 a.equal(await p.evaluate(()=>downloads.at(-1).name),'i莞大-学期报告.png')
 await tap('close');await tap('tab:school')
 a.deepEqual(await p.evaluate(()=>[model.title,model.sub]),['教务','东莞理工学院'])
 a.deepEqual(await p.evaluate(()=>[model.action,model.actionLabel]),['allServices','搜索教务服务'])
 for(const [name,expected] of [['school-major',major],['school-services',services('calendarInfo')]]){
  const row=await byKey(name)
  a.equal(row.type,'tiles')
  a.deepEqual(row.choices.map(x=>x.action),expected)
 }
 a.ok((await rows()).every(x=>['school-overview','school-tasks','school-major','school-services'].includes(x.rowKey)))
 await tap(await p.evaluate(()=>model.action))
 const search=(await rows()).find(r=>r.input==='search')
 const entries=async()=>(await rows()).flatMap(r=>r.choices||[]).map(r=>r.action)
 a.deepEqual(await entries(),['schoolGroup:common','academic:plans','schoolGroup:classes','schoolGroup:enrollment','schoolGroup:graduation','schoolGroup:campus'])
 for(const [value,act] of [['GPA','study:grade'],['空教室','study:classroom'],['评教','service:eval'],
  ['ＣＥＴ４','study:level'],['学业对比','study:comparison'],['调停课查询','changes'],['学期理论课表','tab:table'],
  ['绩点试算','academic:forecast'],['教学大纲','outline'],['课时统计','semesterReport']]){
  await field(search.id,value)
  const actions=await entries()
  a.equal(actions.filter(x=>x===act).length,1,value)
  a.equal(actions.length,new Set(actions).size,value)
  a.ok(!actions.some(x=>['service:classroom','service:grade','service:reschedule','service:schedule'].includes(x)))
 }
 await field(search.id,'');await tap('schoolGroup:enrollment')
 a.ok((await rows()).flatMap(r=>r.choices||[]).some(c=>c.action==='service:delay'))
 await tap('service:delay')
 a.equal(await p.evaluate(()=>opened.length),0)
 a.ok((await rows()).flatMap(r=>r.choices||[r]).some(r=>r.action==='live:delay'))
 await tap('live:delay')
 a.equal(await p.evaluate(()=>opened.length),1)
 a.equal(await p.evaluate(()=>model.modal.back),true)
 await tap('nativeBack')
 a.equal(await p.evaluate(()=>model.modal.title),'选课与申请')
 a.equal(await p.evaluate(()=>model.modal.back),true)
 await tap('nativeBack')
 a.equal(await p.evaluate(()=>model.modal.title),'全部服务')
 a.equal(await p.evaluate(()=>model.modal.back),false)
 await tap('close')
 a.equal(await p.evaluate(()=>model.modal),null)
 a.equal(await starts(),2)
 const summary=async()=>(await byKey('school-overview')).choices.map(c=>c.value)
 a.deepEqual(await summary(),['—','—','—'])
 const overviewRow=await byKey('school-overview')
 a.equal(overviewRow.action,undefined);a.equal(overviewRow.label,undefined)
 a.deepEqual(overviewRow.choices.map(c=>c.title),['平均学分绩点','加权平均分','已修学分'])
 a.deepEqual(overviewRow.choices.map(c=>c.action),['study:grade','study:grade','study:completion'])
 a.equal(overviewRow.choices[2].required,'')
 a.equal(overviewRow.progress,-1)
 await tap(overviewRow.choices[0].action)
 await query([{term,name:'模拟成绩',score:'良好',credit:'2',points:'3.75'}])
 a.equal(await p.evaluate(()=>model.modal.title),'课程成绩')
 await tap('gradeAnalysis')
 a.equal(await p.evaluate(()=>model.modal.title),'成绩分析')
 a.equal(await p.evaluate(()=>GKStudyUI.academicContext().grades[0].points),'3.75')
 await p.evaluate(()=>{window.selectedGrade=GKStudyUI.academicContext().grades[0]})
 const parts=()=>p.evaluate(()=>GKStudyUI.academicParts(selectedGrade))
 a.deepEqual(await parts(),[])
 await tap('partsBack');await tap('parts:0')
 await send('gradeParts',{data:{term,name:'模拟成绩',index:1,code:'',score:'良好',total:'良好',parts:[
  {name:'预留',weight:'0%',score:'99'},{name:'期末',weight:'100%',score:'0'}]}})
 a.deepEqual(await parts(),[{name:'期末',weight:'100%',score:'0'}])
 a.deepEqual(await p.evaluate(()=>GKStudyUI.academicParts({...selectedGrade})),[])
 await tap('close')
 a.deepEqual(await summary(),['3.750','—','2'])
 a.equal((await byKey('school-overview')).choices[2].required,'')
 a.equal((await byKey('school-overview')).progress,-1)
 a.ok(!(await rows()).some(r=>r.rowKey==='school-trend'))
 a.equal(await p.evaluate(()=>GKStudyUI.homeSnapshot().earned),2)
 const count=await starts()
 await tap('academic:analysis')
 a.equal(await p.evaluate(()=>model.modal.title),'成绩分析')
 a.equal(await starts(),count)
 await tap('close')
 await tap(overviewRow.choices[2].action)
 await p.evaluate(()=>{
  window.tClock=Date.now()
  window.nowReal=Date.now
  Date.now=()=>tClock
  window.realTimeout=window.setTimeout
  window.setTimeout=(fn,delay,...args)=>{
   // The school record cache can expire a little earlier than graduation data.
   if(delay>600000&&delay<=900080)window.expirePreview=fn
   return realTimeout(fn,delay,...args)
  }
 })
 await query([{name:'合计',need:'140',got:'70',taking:'22',left:'48',status:'',courses:[]}])
 a.equal((await byKey('credit-overview')).choices.find(c=>c.title==='已修').value,'70')
 await tap('close')
 a.deepEqual(await summary(),['3.750','—','2'])
 a.equal((await byKey('school-overview')).choices[2].required,'140')
 a.equal((await byKey('school-overview')).progress,2/140)
 await tap((await byKey('school-services')).choices[6].action)
 a.ok((await entries()).includes('academic:plans'))
 await tap('academic:plans')
 a.ok((await rows()).flatMap(r=>r.choices||[r]).some(c=>c.action==='academic:forecast'&&c.glyph==='calculator'))
 await tap('academic:forecast')
 a.equal((await rows()).filter(r=>r.type==='field'&&r.decimal&&r.glyph).length,3)
 await tap('academic:review')
 a.match(JSON.stringify(await rows()),/毕业要求/)
 await p.evaluate(()=>{window.setTimeout=realTimeout;tClock+=900081;expirePreview()})
 await p.waitForFunction(()=>JSON.stringify(model.modal?.rows).includes('查询学业进度'))
 a.doesNotMatch(JSON.stringify(await rows()),/毕业要求/)
 a.ok((await rows()).flatMap(r=>r.choices||[]).some(c=>c.title==='已修学分'&&c.value==='2'))
 await p.evaluate(()=>{Date.now=nowReal})
 await tap('close');await tap('tab:me')
 await tap('centerAccount');await tap('centerReauth');await tap('centerContinue')
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,GKStudyUI.schoolSummary()])),privateNumbers)
 a.deepEqual(await p.evaluate(()=>calls.filter(x=>x.cmd==='start'||x.cmd==='logout').slice(-2).map(x=>x.cmd)),['logout','start'])
 a.equal(await p.evaluate(()=>GKStudyUI.academicContext().grades),null)
 a.deepEqual(await parts(),[])
 a.doesNotMatch(JSON.stringify(await rows()),/模拟同学|测试学院/)
 await send('course',{source:timetable})
 const same=(await rows()).find(r=>r.action?.startsWith('syncSame:'))
 a.ok(same)
 await tap(same.action);await send('network',{},'changes');await tap('tab:me')
 a.equal((await byKey('profile-account')).title,'模拟同学')
 a.equal((await byKey('profile-account')).studentNumber,'')
 // Returning from the school's interactive login must invalidate offscreen
 // profile views even when both snapshots have no grades or exam results.
 const beforeLogin=await p.evaluate(()=>model.session)
 await tap('tab:school')
 a.equal(await p.evaluate(()=>model.session),beforeLogin)
 await p.evaluate(()=>window.gkSchoolSession('interactive'))
 await p.waitForFunction(old=>model.session>old,beforeLogin,{timeout:5000})
 a.equal(await p.evaluate(()=>GKLink.canAttach()),false)
 await tap('tab:me')
 a.doesNotMatch(JSON.stringify(await rows()),/模拟同学|自填方向|测试学院|测试学生|•••• 9876/)
 await tap('centerAccount');await tap('centerSwitch');await tap('centerContinue')
 a.ok(await p.evaluate(()=>!db.centerAvatar))
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,localStorage])),/模拟同学|自填方向|测试学院|测试学生|•••• 9876/)
 await send('course',{source:timetable});await send('network',{},'changes');await tap('tab:me')
 a.notEqual(await p.evaluate(()=>db.current),id)
 await tap('tab:school')
 a.deepEqual(await summary(),['—','—','—'])
 await tap('tab:me')
 a.equal((await byKey('profile-account')).customAvatar,false)
 await write({name:'新用户'})
 await tap('study:record')
 await query([{name:'学院',value:'另一个学院'},{name:'教务账号',value:secondNumber}]);await tap('close')
 a.equal((await byKey('profile-account')).studentNumber,secondNumber)
 a.doesNotMatch(JSON.stringify(await rows()),/209900009876|9876/)
 a.equal((await byKey('profile-account')).college,'另一个学院')
 await tap('centerPrivacy');await tap('centerClearQueries')
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,GKStudyUI.schoolSummary()])),privateNumbers)
 a.doesNotMatch(JSON.stringify(await byKey('profile-account')),/另一个学院/)
 a.equal((await byKey('profile-account')).title,'新用户')
 await tap('use:'+id);await tap('tab:me')
 a.doesNotMatch(JSON.stringify(await rows()),/新用户|另一个学院|模拟同学/)
 a.equal((await byKey('profile-account')).editAction,'')
 await tap('use:'+await p.evaluate(()=>db.terms.at(-1).id));await tap('tab:me')
 a.equal((await byKey('profile-account')).title,'新用户')
 await tap('centerPrivacy');await tap('centerRemove');await tap('centerRemoveConfirm')
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([model,localStorage])),/新用户/)
 a.equal(await p.evaluate(()=>db.terms.length),3)
 await write({name:'替换前'})
 await p.evaluate(()=>{
  const replacement=clone(t)
  replacement.title='恢复本机学期'
  preview([replacement],[],true)
  const form=document.getElementById('previewForm')
  form.elements.how.value='replace'
  form.requestSubmit()
  document.getElementById('confirmReplace').checked=true
  form.requestSubmit()
 })
 a.deepEqual(await p.evaluate(()=>[t.title,db.terms.length,GKLink.accountState().linked,!!GKLink.entry(t.id)]),['恢复本机学期',3,false,false])
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/替换前/)
 a.equal(await p.evaluate(()=>leaks),0)
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify([db,model,localStorage,sessionStorage,downloads,widgets,calls,opened])),privateNumbers)
 a.deepEqual(errors,[])
})
