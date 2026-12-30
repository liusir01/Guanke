'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
const all=rows=>(rows||[]).flatMap(r=>[r,...all(r.choices)])
for(const engine of ['chromium','webkit'])test(engine+' · global settings, accessible grid, persistence and local-only wallpaper',async()=>{
 const ios=engine==='webkit',errors=[]
 const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await p.addInitScript(ios=>{
   window.seq=0
   window.calls=[]
   const layout=x=>{window.view=JSON.parse(x);window.seq++},sync=x=>window.calls.push(JSON.parse(x)),noop=()=>{}
   if(ios)Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{layout:{postMessage:layout},sync:{postMessage:sync},school:{postMessage:noop},release:{postMessage:noop}}}})
   else window.GuankeDevice={layout,sync,school:noop,theme:noop,release:noop}
  },ios)
  const state=async()=>{
   await p.waitForFunction(()=>window.gkReady&&window.view)
   const v=await p.evaluate(()=>window.view)
   assert.ok(!v.fault,errors.join(' '))
   return v
  }
  const tap=async code=>{
   const old=await p.evaluate(([ios,code])=>{
    const old=window.seq
    const payload=['do',code,'']
    window.gkNativeEvent(ios?JSON.stringify(payload):payload)
    return old
   },[ios,code])
   await p.waitForFunction(n=>window.seq>n,old,{timeout:2200}).catch(()=>{})
   return state()
  }
  const load=async()=>{await p.reload();return state()}
  await p.goto(home)
  assert.equal((await state()).tab,'agenda')
  await p.evaluate(()=>{
   const term=K.blank()
   term.start=K.monday(K.now().date)
   term.courses=[{id:'only',name:'数字影像实践',short:'数影',day:3,first:1,last:2,teacher:'教师',weeks:[1,2],color:6,room:'松山湖校区6B-203'}]
   localStorage.setItem('guanke-local-1',JSON.stringify({terms:[term],current:term.id,size:'small',grid:{font:1,align:2,frame:0}}))
  })
  assert.equal((await load()).tab,'agenda')
  const settings=(await tap('settings')).modal
  assert.equal(settings.title,'全局设置')
  assert.deepEqual(all(settings.rows).filter(r=>r.action==='bells').map(r=>r.title),['课程时间'])
  assert.equal(all(settings.rows).some(r=>r.action==='grid:open'),false)
  for(const r of all(settings.rows).filter(r=>r.action))assert.ok(r.glyph&&r.symbol,r.action)
  const times=(await tap('bells')).modal
  const periods=times.rows.filter(r=>r.type==='facts').map(r=>r.choices.map(c=>c.value))
  assert.deepEqual(periods.map(r=>r.length),[4,4,3,2])
  assert.deepEqual(periods.at(-1),['10:30 – 11:15','11:20 – 12:05'])
  assert.equal((await tap('close')).modal.title,'全局设置')
  assert.equal((await tap('motion:reduce')).reduceMotion,true)
  assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('reduceMotion')),true)
  assert.equal((await tap('theme:dark')).dark,true)
  await tap('startAt:table')
  await tap('days:all')
  await tap('launch:expanded')
  await tap('bulletin:hide')
  await tap('close')
  const tools=(await tap('tableMenu')).modal
  assert.deepEqual(all(tools.rows).filter(r=>r.action==='grid:open').map(r=>r.title),['课表样式'])
  const empty=(await tap('grid:open')).modal
  const preview=empty.rows[0]
  assert.equal(preview.style.stretch,-1)
  assert.equal(preview.style.align,2)
  assert.equal(preview.choices.length,1)
  assert.equal(preview.choices[0].title,'数影')
  assert.equal(preview.choices[0].sub,'6B203')
  assert.ok(all(empty.rows).some(r=>r.action==='grid:section:wall'))
  let panel=(await tap('grid:section:wall')).modal
  assert.deepEqual(panel.rows.filter(r=>r.type==='slider').map(r=>[r.action,r.min,r.max]),[['grid:veil:',0,100],['grid:fill:',60,100]])
  assert.equal(panel.rows.find(r=>r.type==='wallpaper').rowKey,'grid-photo')
  await tap('grid:wall:4')
  await tap('grid:veil:22')
  await tap('grid:fill:85')
  assert.equal(panel.title,'课表壁纸')
  assert.equal(panel.rows[0].type,'paperPreview')
  assert.equal(panel.rows[0].week.boards[1].courses[0].title,'数影')
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('guanke-local-1')).grid.wall??0),0)
  assert.equal((await tap('grid:paperApply')).modal.title,'课表样式')
  panel=(await tap('grid:section:paint')).modal
  assert.equal(panel.rows.filter(r=>r.type==='courseColors').length,1)
  await tap('grid:color:6:034f9c')
  await tap('grid:section:text')
  await tap('grid:name:1')
  await tap('grid:time:2')
  await tap('grid:meta:1')
  assert.equal((await tap('grid:location:1')).modal.rows[0].choices[0].sub,'松山湖校区6B-203')
  assert.equal((await tap('grid:location:2')).modal.rows[0].choices[0].sub,'203')
  await tap('grid:section:layout')
  await tap('grid:stretch:2')
  await tap('grid:gap:6')
  const before=(await tap('grid:vertical:8')).modal.rows[0]
  assert.equal(before.style.colors[6],'034F9C')
  assert.equal(before.style.palette,'custom')
  assert.equal(before.choices[0].title,'数字影像实践')
  const persisted=await p.evaluate(()=>JSON.parse(localStorage.getItem('guanke-local-1')))
  assert.equal(persisted.bulletin,'hide')
  assert.equal(persisted.terms[0].courses[0].color,6)
  assert.equal(persisted.terms[0].courses[0].room,'松山湖校区6B-203')
  assert.doesNotMatch(JSON.stringify(persisted),/file:|blob:|content:|data:image|base64/i)
  const cold=await load()
  assert.equal(cold.tab,'table')
  assert.equal(cold.reduceMotion,true)
  assert.equal(cold.dark,true)
  assert.deepEqual(cold.week.style,before.style)
  assert.deepEqual([cold.week.style.fill,cold.week.style.veil,cold.week.style.wall,cold.week.style.stretch],[85,22,4,2])
  for(const b of cold.week.boards.filter(Boolean)){
   assert.equal(b.cols,7)
   assert.equal(b.courses[0].title,'数字影像实践')
   assert.equal(b.courses[0].place,'松山湖校区6B-203')
   assert.equal(b.courses[0].sub,'203')
   assert.equal(b.courses[0].tone,6)
  }
  await tap('grid:open')
  const reset=await tap('grid:reset')
  assert.equal(reset.week.style.wall,0)
  assert.equal(reset.week.style.stretch,0)
  assert.equal(reset.reduceMotion,true)
  await tap('grid:section:wall')
  assert.equal((await tap('grid:wall:4')).week.style.wall,0)
  assert.equal((await tap('grid:veil:15')).modal.rows[0].style.veil,15)
  const cancelled=await tap('grid:paperCancel')
  assert.equal(cancelled.modal.title,'课表样式')
  assert.equal(cancelled.week.style.wall,0)
  await tap('grid:section:wall')
  await tap('grid:wall:1')
  assert.equal((await tap('nativeBack')).week.style.wall,0)
  await tap('grid:section:wall')
  await tap('grid:wall:1')
  assert.equal((await tap('grid:paperApply')).week.style.wall,1)
  await tap('grid:section:wall')
  await tap('grid:wall:0')
  await tap('close')
  assert.equal((await tap('grid:wall:4')).week.style.wall,1)
  await tap('settings')
  await tap('launch:full')
  await tap('close')
  assert.equal((await load()).tab,'table')
  await p.evaluate(()=>window.gkBack())
  await p.waitForFunction(()=>window.view.tab==='agenda',null,{timeout:2500})
  await p.evaluate(()=>{
   const d=JSON.parse(localStorage.getItem('guanke-local-1'))
   d.grid.location=2
   const lessons=d.terms[0].courses
   lessons[0].room='A201'
   lessons.push({...lessons[0],id:'next',day:4,room:'体育馆'})
   lessons.push({...lessons[0],id:'clash',day:3,first:2,last:4})
   localStorage.setItem('guanke-local-1',JSON.stringify(d))
  })
  const refreshed=await load()
  const places=refreshed.week.boards[1].courses
  assert.equal(places[0].sub,'201')
  assert.equal(places[0].time.slice(-5),refreshed.week.times[1][1])
  assert.equal(places[0].count,2)
  assert.match(places[0].action,/^overlaps:/)
  assert.equal(places[1].sub,'体育馆')
  await p.evaluate(()=>{
   const d=JSON.parse(localStorage.getItem('guanke-local-1'))
   d.terms=[];d.current=''
   localStorage.setItem('guanke-local-1',JSON.stringify(d))
  })
  assert.equal((await load()).tab,'agenda')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
