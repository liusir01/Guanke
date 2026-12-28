'use strict'
// Replay synthetic in-memory pages under a virtual clock. No external traffic.
const test=require('node:test'),a=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright-core')
const Q=require('./query-pages.cjs'),F=require('./fixtures.cjs')
const script=fs.readFileSync(path.join(__dirname,'../bridge/school-sync.js'),'utf8')
for(const engine of ['chromium','webkit'])test(engine+' · 已展开菜单和即时翻页省去空等，改变数据后重新计时',async t=>{
 const b=await pw[engine].launch({headless:true,executablePath:engine==='webkit'?undefined:process.env.GK_CHROME})
 t.after(()=>b.close())
 const p=await b.newPage({serviceWorkers:'block'})
 const contents=new Map([[F.course,F.timetable()],[F.base+Q.routes.grade[3],Q.page('grade','long')]])
 await p.route('**/*',r=>{
  const body=contents.get(r.request().url())
  return body?r.fulfill({body,contentType:'text/html;charset=utf-8'}):r.abort()
 })
 const poll=(phase,opts={})=>p.evaluate(script+'('+JSON.stringify({phase,ticket:'fixture',...opts})+')')
 for(const phase of ['course','grade']){
  contents.set(F.home,phase==='grade'?Q.portal(phase):F.portal)
  await p.goto(F.home)
  await p.evaluate(()=>{
   window.taps=[]
   document.addEventListener('click',e=>taps.push(e.target.innerText))
  })
  const r=await poll(phase)
  a.equal(r.type,'wait')
  a.equal(r.after,70)
  a.deepEqual(await p.evaluate(()=>taps),phase==='grade'?Q.routes.grade.slice(0,3):['培养服务','我的课表','学期理论课表'])
 }
 const advance=ms=>p.evaluate(ms=>{window.tick+=ms},ms)
 const reset=async url=>{
  await p.goto(url)
  await p.evaluate(()=>{window.tick=1000;Date.now=()=>window.tick})
 }
 await reset(F.course)
 a.equal((await poll('course')).after,505)
 await advance(499)
 a.equal((await poll('course')).type,'wait')
 await p.evaluate(()=>{document.querySelector('input').value='2025-2026-2'})
 await advance(6)
 a.equal((await poll('course')).after,505,'same rows under a new term need a new observation')
 await advance(505)
 a.equal((await poll('course')).source.term,'2025-2026-2')
 for(const rewrite of [false,true]){
  await reset(F.base+Q.routes.grade[3])
  await p.evaluate(()=>{
   window.counts={query:0,next:0}
   document.querySelector('button').onclick=()=>{counts.query++;draw(1)}
   document.querySelector('#advance').onclick=()=>{counts.next++;draw(2)}
  })
  const opened=await poll('grade')
  a.equal(opened.type,'wait')
  a.equal(opened.after,150)
  await advance(144)
  a.equal((await poll('grade')).type,'wait')
  await advance(6)
  const first=await poll('grade')
  a.equal(first.type,'study')
  a.equal(first.after,150)
  a.equal(first.data.rows.length,20)
  a.equal(first.data.more,true)
  a.equal(first.data.rows[0].elective,'')
  await advance(first.after)
  const next={page:1,seen:20}
  if(rewrite){
   await p.evaluate(()=>{document.querySelector('#tbody td[data-field="zcjstr"] a').textContent='96'})
   a.equal((await poll('grade',next)).type,'wait')
   await advance(150)
  }
  const last=await poll('grade',next)
  a.equal(last.type,'study')
  a.equal(last.data.rows.length,9)
  a.equal(last.data.rows[0].score,rewrite?'96':'89')
  a.equal(last.data.more,false)
  a.deepEqual(await p.evaluate(()=>counts),{query:1,next:1})
  const elapsed=await p.evaluate(()=>tick-1000)
  a.equal(elapsed,rewrite?450:300)
  t.diagnostic(JSON.stringify({query:'grade',rows:29,rewrite,elapsed}))
 }
})
