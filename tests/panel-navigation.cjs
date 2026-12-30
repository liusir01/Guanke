'use strict'
// Synthetic, offline profile data and grade sheets. A profile visit must
// never request a student record or assume a stored timetable is a login.
const test=require('node:test'),a=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
for(const engine of ['chromium','webkit'])test(engine+' · nested panels restore context, no lost filters or duplicate account links',async t=>{
 const ios=engine==='webkit',errors=[]
 const b=await require('playwright-core')[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 t.after(()=>b.close())
 const native=true
  const p=await b.newPage({viewport:{width:320,height:740},hasTouch:true,serviceWorkers:'block'})
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await p.addInitScript(([ios,native])=>{
   window.starts=[]
   const layout=s=>{window.ui=JSON.parse(s);if(ui.fault)throw Error('model')}
   const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')starts.push(m)}
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},school:{postMessage(){}},notices:{postMessage(){}},...native?{layout:{postMessage:layout}}:{}}}})
   else window.GuankeDevice={sync,school(){},notices(){},...native?{layout}:{}}
   window.tap=a=>{
    const msg=['do',a,'']
    if(native)gkNativeEvent(ios?JSON.stringify(msg):msg)
    else action(a)
   }
  },[ios,native])
  await p.goto(home)
 const act=async code=>{
  const state=await p.evaluate(async code=>{
   if(code==='BACK')window.gkBack()
   else tap(code)
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   return [modal,ui.modal||null]
  },code)
  a.deepEqual(errors,[])
  return state
 }
 const open=async(code,key,back=true,dir)=>{
  const [name,row]=await act(code)
  a.equal(name,key,code)
  if(key){
   a.ok(row,key)
   a.equal(row.back,back,code+' back')
   if(dir!=null)a.equal(row.direction,dir,code+' direction')
  }else a.equal(row,null)
  return row
 }
 await act('tab:me')
 const links=await p.evaluate(()=>ui.rows.find(x=>x.rowKey==='profile-links').choices.map(x=>x.action))
 a.deepEqual(links,['version','about'])
 const about=await open('about','about',false)
 a.equal(about.rows[0].type,'aboutBrand')
 a.equal(about.rows[0].value,'3.2.10')
 const site=about.rows.flatMap(x=>x.choices||[]).filter(x=>x.action==='aboutSite')
 a.deepEqual(site.map(x=>x.title),['i莞大官网'])
 a.deepEqual(about.rows.filter(x=>x.type==='commands').flatMap(x=>x.choices.map(o=>o.action)),
  ['aboutLog','aboutHelp','aboutFeedback','centerPolicy','aboutSite','aboutGitHub','aboutGitee','aboutCredits'])
 const log=await open('aboutLog','aboutLog',true,1)
 const versions=log.rows.filter(x=>x.action?.startsWith('nativeExpand:'))
 a.deepEqual(versions.map(x=>x.title),['i莞大 '+about.rows[0].value+' · 个人中心与校历','i莞大 3.2.9','i莞大 3.2.8'])
 a.deepEqual(versions.map(x=>x.open),[true,false,false])
 a.equal(log.rows.find(x=>x.title==='本版更新')?.sub,'• 个人中心自动读取学籍资料，支持查看完整学号。\n• 优化校历与假期的玻璃效果，统一账号和学期管理的操作列表。')
 a.doesNotMatch(JSON.stringify(log.rows),/学业进度|绩点和学分移至教务/)
 const expanded=await open(versions[1].action,'aboutLog')
 a.match(JSON.stringify(expanded.rows),/学业进度/)
 a.doesNotMatch(JSON.stringify(expanded.rows),/绩点和学分移至教务/)
 const oldest=await open(expanded.rows.filter(x=>x.action?.startsWith('nativeExpand:'))[2].action,'aboutLog')
 a.match(JSON.stringify(oldest.rows),/绩点和学分移至教务/)
 await open('BACK','about',false,-1)
 for(const code of ['aboutHelp','centerPolicy','aboutCredits']){
  const sheet=await open(code,code,true,1)
  a.ok(sheet.rows.length>=3)
  if(code==='aboutCredits'){
   await p.evaluate(()=>{gkLicense('SheetJS','example');GKNative.schedule()})
   await p.waitForFunction(()=>ui.modal?.title==='SheetJS')
   await open('BACK','aboutCredits',true,-1)
  }
  await open('close','about',false,-1)
 }
 await open('BACK','')
 await p.evaluate(()=>window.gkLicense('SheetJS','late'))
 a.equal(await p.evaluate(()=>modal),'')
 await act('tab:table')
 await open('tableMenu','tableMenu',false)
 await open('free','freeTime',true,1)
 const free=await open('freeDay:7','freeTime')
 a.match(JSON.stringify(free.rows),/freeRoom/)
 await open('freeRoom','study',true,1)
 const restored=await open('BACK','freeTime',true,-1)
 a.deepEqual(restored.rows,free.rows)
 await open('BACK','tableMenu',false,-1)
 await open('BACK','')
 await act('tab:school')
 const school=await p.evaluate(()=>ui)
 const quick=school.rows.find(x=>x.rowKey==='school-services').choices
 const graduation=await open(quick.find(x=>x.action==='schoolGroup:graduation').action,'schoolGroup',false)
 const comparison=graduation.rows.flatMap(row=>[row,...(row.choices||[])]).find(x=>x.action==='study:comparison')
 a.ok(comparison)
 await open(comparison.action,'study',true,1)
 await open('BACK','schoolGroup',false,-1)
 await open('BACK','')
 const overview=school.rows.find(x=>x.rowKey==='school-overview')
 a.deepEqual(overview.choices.map(x=>x.action),['study:grade','study:grade','study:completion'])
 for(const choice of overview.choices){
  const result=await open(choice.action,'study',false)
  a.equal(result.title,choice.action==='study:grade'?'课程成绩':'学业进度')
  await open('BACK','')
 }
 await open(school.action,'nativeServices',false)
 await open('schoolGroup:common','schoolGroup',true,1)
 await open('study:exam','study',true,1)
 await open('BACK','schoolGroup',true,-1)
 await open('BACK','nativeServices',false,-1)
 await p.evaluate(()=>{
  const e=document.getElementById('allNativeServices')
  e.value='考试';e.dispatchEvent(new Event('input'))
 })
 await open('study:exam','study',true,1)
 await open('BACK','nativeServices',false,-1)
 a.equal(await p.inputValue('#allNativeServices'),'考试')
 await open('BACK','')
 await open('academic:plans','academicPlans',false)
 await open('academic:forecast','academicForecast',true,1)
 await open('BACK','academicPlans',false,-1)
 await open('BACK','')
 // Two occurrences of one course have the same title, but are different destinations.
 const [id,aKey,bKey]=await p.evaluate(()=>{
  const one=items.find(x=>!x.event&&items.some(y=>x.id===y.id&&x.key!==y.key))
  const two=items.find(y=>y.id===one.id&&y.key!==one.key)
  return [one.id,one.key,two.key]
 })
 const lesson=await open('detail:'+aKey,'itemDetail',false)
 a.equal(lesson.rows.filter(x=>x.type==='facts').length,1)
 a.equal(lesson.rows[0].type,'classHero')
 const dates=await open('rule:'+id,'courseDates',true,1)
 a.equal(dates.rows[0].type,'classHero')
 a.match(dates.rows[0].period,/^第 .+ 节$/)
 a.match(dates.rows[0].title,/^\d{1,2}:\d{2} – \d{1,2}:\d{2}$/)
 a.ok(dates.rows[0].place&&dates.rows[0].style&&Number.isInteger(dates.rows[0].tone))
 await open('detail:'+bKey,'itemDetail',true,1)
 const currentKey=()=>p.evaluate(()=>document.querySelector('[data-course-key]')?.dataset.courseKey)
 a.equal(await currentKey(),bKey)
 a.deepEqual((await open('BACK','courseDates',true,-1)).rows,dates.rows)
 await open('BACK','itemDetail',false,-1)
 a.equal(await currentKey(),aKey)
 await open('syllabus:'+aKey,'outline')
 await open('BACK','itemDetail',false,-1)
 await open('BACK','')
 await open('academic:plans','academicPlans',false)
 await open('academic:assessment','academicAssessment')
 await open('syllabus:'+aKey,'outline')
 await open('BACK','academicAssessment',true,-1)
 await open('BACK','academicPlans',false,-1)
 await open('BACK','')
 await open('academic:notices','academicNotices',false)
 await open('academic:office','noticeList')
 // An incoming article can be opened from a list or the academic front page.
 await p.evaluate(()=>{show('通知详情','','noticeArticle');GKNative.schedule()})
 await p.waitForFunction(()=>ui.modal?.title==='通知详情')
 await open('BACK','noticeList',true,-1)
 await open('BACK','academicNotices',false,-1)
 await open('BACK','')
 await open('academic:notices','academicNotices',false)
 await p.evaluate(()=>{show('通知详情','','noticeArticle');GKNative.schedule()})
 await p.waitForFunction(()=>ui.modal?.title==='通知详情')
 await open('BACK','academicNotices',false,-1)
 await open('BACK','')
 await open('syncPanel','syncPanel',false)
 await open('terms','我的学期',true,1)
 await open('newTerm','新建个人课表',true,1)
 await open('BACK','我的学期',true,-1)
 await open('BACK','syncPanel',false,-1)
 await open('BACK','')
 a.deepEqual(errors,[])
})
