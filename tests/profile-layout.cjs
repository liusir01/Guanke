'use strict'
// Synthetic, offline profile data and grade sheets. A profile visit must
// never request a student record or assume a stored timetable is a login.
const test=require('node:test'),a=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
const term='2026-2027-1'
for(const engine of ['chromium','webkit'])test(engine+' · 我的、同步、日历和窄屏双栏成绩',async t=>{
 const ios=engine==='webkit',errors=[]
 const b=await require('playwright-core')[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 t.after(()=>b.close())
 for(const native of [true,false]){
  const p=await b.newPage({viewport:{width:320,height:740},hasTouch:true,serviceWorkers:'block'})
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await p.addInitScript(([ios,native])=>{
   window.starts=[]
   const layout=s=>{window.ui=JSON.parse(s);if(ui.fault)throw Error('model')}
   const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')starts.push(m)}
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},school:{postMessage(){}},...native?{layout:{postMessage:layout}}:{}}}})
   else window.GuankeDevice={sync,school(){},...native?{layout}:{}}
   window.tap=a=>{
    const msg=['do',a,'']
    if(native)gkNativeEvent(ios?JSON.stringify(msg):msg)
    else action(a)
   }
   window.deliver=(rows,term)=>{
    const {ticket,phase}=starts.at(-1)
    const r={phase,type:'study',data:{term,more:false,rows,total:rows.length}}
    gkSyncReport(ticket,ios?r:JSON.stringify(r))
   }
  },[ios,native])
  await p.goto(home)
  const tap=k=>p.evaluate(k=>tap(k),k)
  const reply=rows=>p.evaluate(([rows,term])=>deliver(rows,term),[rows,term])
  const profile=()=>p.evaluate(()=>window.ui?JSON.stringify(ui.rows):document.querySelector('#main').innerText)
  const buttons=key=>p.evaluate(key=>window.ui?ui.modal.rows.find(n=>n.rowKey===key).choices.map(n=>n.action):
   [...document.querySelectorAll('[data-grid="'+key+'"] button')].map(n=>n.dataset.a),key)
  await tap('tab:me')
  a.match(await profile(),/登录教务/)
  await tap('syncPanel')
  a.doesNotMatch(await p.locator('#sheet').innerText(),/已同步/)
  a.deepEqual(await buttons('sync-actions'),['syncNow','syncOfficial'])
  if(!native)a.equal(await p.locator('.actionGrid').evaluate(el=>new Set([...el.children].map(n=>n.offsetTop)).size),1)
  await tap('close');await tap('about')
  a.deepEqual(await buttons('about-services'),['aboutLog','aboutHelp','aboutFeedback','centerPolicy'])
  a.deepEqual(await buttons('about-project'),['aboutSite','aboutGitHub','aboutGitee','aboutCredits'])
  await tap('close')
  await p.evaluate(term=>{
   const local=K.blank()
   local.start=K.TERMS[term];local.title='示例学期'
   db.terms=[local];db.current=local.id
   db.campus={active:true,sheets:{[term]:{id:local.id,courseAt:Date.now()-5000}}}
   selectData();render()
  },term)
  a.doesNotMatch(await profile(),/已同步/)
  a.doesNotMatch(await profile(),/上次同步|已同步\s+\d{1,2}[:/月]/)
  a.doesNotMatch(await profile(),/已登录/)
  await tap('syncPanel')
  a.doesNotMatch(await p.locator('#sheet').innerText(),/已同步/)
  a.deepEqual(await buttons('sync-actions'),['syncNow','syncOfficial'])
  await tap('close')
  a.equal(await p.evaluate(()=>starts.length),0)
  await tap('study:record')
  await reply([{name:'院系',value:'测试学院'},{name:'专业',value:'数字媒体技术'},{name:'班级',value:'不要展示此班级'}])
  await tap('close')
  a.match(await profile(),/测试学院/)
  a.match(await profile(),/数字媒体技术/)
  a.doesNotMatch(await profile(),/不要展示此班级|已登录/)
  a.equal(await p.evaluate(()=>starts.length),1)
  a.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/数字媒体技术|测试学院/)
  await tap('study:record');await tap('studyRefresh')
  await reply([{name:'学院',value:'ABC1234567890'},{name:'专业',value:'姓名 张同学'}])
  await tap('close')
  a.doesNotMatch(await profile(),/ABC123|张同学|测试学院/)
  await tap('study:cal')
  await reply([{name:'第 2 周',week:'2',start:'09-07',end:'09-13',remark:'校历测试备注'}])
  if(native){
   const row=await p.evaluate(()=>ui.modal.rows.find(n=>n.action==='studyWeek:2'))
   a.equal(row.type,'item');a.equal(row.value,'看课表');a.match(row.sub,/校历测试备注/)
  }else{
   const week=p.locator('.teachingWeek .studyTop')
   a.equal(await week.locator('button').count(),1)
   a.ok(await week.evaluate(el=>el.scrollWidth<=el.clientWidth))
  }
  await tap('close')
  if(!native){
   await tap('semesterReport')
   a.equal(await p.locator('.reportHeat').count(),2)
   a.equal(await p.locator('.reportHeat tbody td').count(),(11+3)*7)
   a.equal(await p.locator('.reportHeat thead th').first().innerText(),'时段')
   a.ok(await p.locator('#sheet').evaluate(el=>el.scrollWidth<=el.clientWidth))
   await tap('close')
   const keyboard=p.locator('.profileAccount')
   await keyboard.focus()
   await p.keyboard.press('Tab')
   a.ok(await p.locator('.profileTerm').evaluate(n=>n.matches(':focus-visible')&&getComputedStyle(n).outlineStyle!=='none'))
   await tap('tab:school')
   await p.locator('[data-a="outline"]').click()
   await p.locator('#outlineQuery').fill('大学英语')
   await p.locator('#outlineQuery').press('Enter')
   await p.locator('#webOutline [data-a^="outlinePick:"]').first().click()
   a.match(await p.locator('#webOutline').innerText(),/资料类型/)
   await p.locator('#webOutline [data-a="outlineBack"]').click()
   a.equal(await p.locator('#outlineQuery').inputValue(),'大学英语')
   await tap('close')
   await tap('tab:me')
   await tap('study:grade')
   await reply(Array.from({length:23},(_,i)=>({term,name:'超长课程名称测试跨学科数字媒体艺术与设计'+i,score:i?'优秀':'0',credit:'2',points:i?'4':'0',attribute:'专业选修'})))
   await tap('gradePick')
   const grid=p.locator('.gradeGrid')
   a.ok(await grid.evaluate(el=>{
    const [a,b,c]=el.children
    return a.offsetTop===b.offsetTop&&c.offsetTop>b.offsetTop&&el.scrollWidth<=el.clientWidth
   }))
   const oldSize=p.viewportSize()
   const oldFont=await p.evaluate(()=>document.documentElement.style.fontSize)
   await p.setViewportSize({width:360,height:800})
   await p.evaluate(()=>{document.documentElement.style.fontSize='24px'})
   a.ok(await grid.evaluate(el=>{
    const [a,b,c]=el.children
    return a.offsetTop===b.offsetTop && c.offsetTop>b.offsetTop &&
     [...el.querySelectorAll('.gradeRow,.gradeDetail,.gradeDetail>b')].every(x=>x.clientWidth>=x.scrollWidth && x.clientHeight>=x.scrollHeight)
   }), '360px large grades retain two columns and wrap long names')
   await p.evaluate(value=>{document.documentElement.style.fontSize=value},oldFont)
   await p.setViewportSize(oldSize)
   a.equal(await p.locator('.gradeScore strong').first().innerText(),'0')
   await tap('gradeAnalysis')
   await p.locator('[data-analysis="entries"] summary').click()
   await p.locator('[data-a="analysisMore"]').click()
   a.equal(await p.locator('[data-analysis="entries"][open] .studyTop').count(),23)
   a.ok(await p.locator('#sheet').evaluate(el=>el.scrollWidth<=el.clientWidth))
   await tap('close')
  }
  await p.evaluate(()=>gkSchoolSession('cleared'))
  a.match(await profile(),/已断开教务同步/)
  a.deepEqual(errors,[])
  await p.close()
 }
})
