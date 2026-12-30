'use strict'
// Exercise the real package in compatibility mode. All records are synthetic.
const {test}=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
for(const engine of ['chromium','webkit'])test(engine+' · 面板可中断、成绩回退定位与课程色块',async t=>{
 const ios=engine==='webkit',errors=[]
 const b=await require('playwright-core')[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 t.after(()=>b.close())
 const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block',reducedMotion:'no-preference'})
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 await p.addInitScript(ios=>{
  const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')window.request=m}
  if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},school:{postMessage(){}}}}})
  else window.GuankeDevice={sync,school(){}}
 },ios)
 await p.goto(home)
 const course=await p.evaluate(()=>{
  const c=items.find(x=>!x.event)
  action('detail:'+c.key)
  const swatch=document.querySelector('.courseHero')
  const rect=s=>swatch.querySelector('.periodLocation '+s).getBoundingClientRect()
  const together=Math.abs(rect('span').top-rect('strong').top)<5
  const matches=together&&swatch.classList.contains('c'+c.color)&&swatch.offsetWidth>220&&swatch.querySelector('b').textContent.includes(c.begin)&&swatch.querySelector('strong').textContent.includes(c.room||'地点待定')&&getComputedStyle(swatch).backgroundColor!=='rgba(0, 0, 0, 0)'
  const entered=SHEET.getAnimations().some(x=>x.playState==='running')
  gkBack()
  const exiting=SHADE.hidden&&SHADE.inert&&SHADE.classList.contains('retiring')
  action('detail:'+c.key)
  return {matches,entered,exiting}
 })
 assert.deepEqual(course,{matches:true,entered:true,exiting:true})
 await p.evaluate(()=>Promise.all(SHEET.getAnimations().map(a=>a.finished)))
 assert.equal(await p.evaluate(()=>!SHADE.hidden&&!SHADE.inert&&!!SHEET.querySelector('.courseHero')),true)
 assert.equal(await p.evaluate(()=>{
  show('列表','<div style="height:105px">列表内容</div>','about')
  show('详情','<div style="height:260px">详情内容</div>','aboutLog')
  const frames=SHEET.getAnimations().flatMap(a=>a.effect.getKeyframes())
  return frames.some(f=>f.height)&&!frames.some(f=>f.transform||f.opacity)&&
   SHEET.firstElementChild.getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.translate))
 }),true)
 await p.evaluate(ios=>{
  close()
  const term='2026-2027-1',local=K.blank()
  local.start=K.TERMS[term];local.title='示例学期'
  db.terms=[local];db.current=local.id
  db.campus={active:true,sheets:{[term]:{id:local.id,courseAt:Date.now()-5000}}}
  selectData();render();action('tab:school');action('study:grade')
  const rows=Array.from({length:26},(_,i)=>({term,name:'超长课程名称测试跨学科数字媒体艺术与设计实习与现场调研'+i,score:i?'优秀':'0',credit:'2',points:i?'4':'0',attribute:'专业必修'}))
  const {ticket,phase}=window.request
  const reply={phase,type:'study',data:{term,rows,more:false,total:rows.length}}
  gkSyncReport(ticket,ios?reply:JSON.stringify(reply))
 },ios)
 for(const [width,height,font] of [[320,640,16],[640,320,22],[320,640,28]]){
  await p.setViewportSize({width,height})
  const layout=await p.evaluate(font=>{
   document.documentElement.style.fontSize=font+'px'
   const card=SHEET.querySelector('.gradeDetail')
   const blocks=['b','.gradeScore','.gradeValues','.gradeAttribute'].map(s=>card.querySelector(s))
   return blocks.every((el,i)=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1&&(!i||el.offsetTop>=blocks[i-1].offsetTop+blocks[i-1].offsetHeight-1))
  },font)
  assert.equal(layout,true,width+'px, font '+font)
 }
 const offsets=await p.evaluate(()=>{
  SHEET.scrollTop=477
  const y=SHEET.scrollTop
  action('gradeAnalysis')
  const child=SHEET.scrollTop
  gkBack()
  return [y,child,SHEET.scrollTop]
 })
 assert.deepEqual(offsets,[477,0,477])
 const bar=await p.locator('#subject').boundingBox()
 await p.mouse.move(bar.x+12,bar.y+8)
 await p.mouse.down()
 await p.mouse.move(bar.x+12,bar.y+104,{steps:5})
 await p.mouse.up()
 assert.equal(await p.evaluate(()=>SHADE.hidden),true)
 await p.emulateMedia({reducedMotion:'reduce'})
 assert.equal(await p.evaluate(()=>{
  action('about')
  return SHEET.getAnimations().length===0&&!SHADE.classList.contains('retiring')
 }),true)
 assert.deepEqual(errors,[])
})
