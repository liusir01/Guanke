'use strict'
// Test the two app bridges with synthetic school pages, with networking disabled.
const assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
async function check(engine){
 const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 const issues=[],ios=engine==='webkit'
 try{
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
  const page=await ctx.newPage()
  page.on('pageerror',e=>issues.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await page.addInitScript(ios=>{
   window.calls=[];window.dock=[];window.requests=[];window.outlines=[]
   const release=x=>window.requests.push(JSON.parse(x))
   const sync=x=>window.calls.push(JSON.parse(x)),layout=x=>window.view=JSON.parse(x)
   if(ios)Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{outline:{postMessage:x=>window.outlines.push(x)},sync:{postMessage:sync},release:{postMessage:release},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage:x=>window.dock.push(x)}}}})
   else window.GuankeDevice={sync,layout,release,outline:x=>window.outlines.push(JSON.parse(x)),school(){},theme(){},preview(){}}
  },ios)
  await page.goto(home)
  await page.waitForFunction(()=>window.view,null,{timeout:8000})
  const all=rows=>(rows||[]).flatMap(r=>[r,...all(r.choices)])
  const buttons=rows=>all(rows).filter(r=>r.action)
  const state=async()=>{const v=await page.evaluate(()=>window.view);assert.equal(!!v.fault,false,issues.join(' '));for(const item of buttons([...v.rows,...(v.modal?.rows||[])]))assert.ok(item.glyph&&item.symbol,'missing icons for '+item.action);return v}
  const emit=async(cmd,code='',v='')=>{
   await page.evaluate(([ios,arg])=>window.gkNativeEvent(ios?JSON.stringify(arg):arg),[ios,[cmd,code,v]])
   await page.waitForTimeout(22);const m=await state()
   if(process.env.GK_TRACE)console.log(code,m.tab,m.title,m.modal?.title,m.modal?.rows.slice(0,8).map(n=>n.action||n.input||n.type).join(),m.toast)
   return m
  }
  const tap=code=>emit('do',code),close=()=>emit('back')
  const first=await state();assert.equal(first.tab,'table');assert.equal(first.week.times.length,11)
  assert.ok(first.week.times.every(pair=>pair.length===2&&pair.every(t=>/^\d\d:\d\d$/.test(t))))
  assert.equal(await page.locator('#board').count(),0)
  assert.equal(first.week.boards.length,3)
  assert.equal(first.theme,'auto')
  for(const mode of [true,false]){
   await page.evaluate(n=>window.gkSystemNight(n),mode)
   assert.equal((await state()).dark,mode)
  }
  await tap('settings');await tap('theme:light')
  await page.evaluate(()=>window.gkSystemNight(true));assert.equal((await state()).dark,false)
  await tap('theme:auto');assert.equal((await state()).dark,true);await close()
  await page.evaluate(()=>window.gkSystemNight(false))
  await tap('settings')
  const prefs=(await tap('grid:open')).modal
  assert.equal(prefs.title,'课表样式')
  assert.ok(prefs.rows.some(x=>x.type==='preview')&&!prefs.rows.some(x=>x.type==='filters'))
  let chosen=await tap('grid:preset:coast')
  assert.equal(chosen.week.style.palette,'coast')
  assert.equal(first.week.style.lines,0);assert.equal('edge' in first.week.style,false)
  const tweaked=await tap('grid:expand')
  assert.equal(tweaked.modal.rows.filter(r=>r.type==='slider').length,3)
  assert.equal((await tap('grid:section:text')).modal.rows.filter(r=>r.type==='filters').length,2)
  assert.equal((await tap('grid:section:paint')).modal.rows.filter(r=>r.type==='slider').length,1)
  await tap('grid:section:layout')
  for(const [k,v] of Object.entries({gap:7,vertical:11,align:1,anchor:2,inset:7,bold:0,time:1,radius:0,room:0,font:1,teacher:1,palette:'coast',lines:1,depth:2})){
   const v1=await tap('grid:'+k+':'+v)
   assert.equal(v1.week.style[k],v)
   assert.equal(v1.modal.rows[0].style[k],v)
  }
  assert.equal((await tap('grid:gap:999')).week.style.gap,7)
  assert.equal((await tap('grid:preset:bad')).week.style.gap,7)
  assert.equal((await tap('grid:reset')).week.style.gap,first.week.style.gap)
  assert.equal((await close()).modal.title,'外观与布局')
  await close()
  const grid=(await tap('weeks')).modal.rows.find(r=>r.type==='weekPicker')
  assert.ok(grid.choices.length>=16&&grid.choices.every(x=>x.sub.includes(' – ')&&x.load.length===7))
  assert.equal(grid.choices.filter(x=>x.on).length,1)
  await close()
  const picked=(await tap('sideDay:1')).week
  assert.equal(picked.daily,false)
  assert.equal(picked.boards[1].day,1)
  assert.equal(picked.boards[1].load.length,7)
  assert.ok(picked.boards[1].available.every(n=>n>=1&&n<=11))
  const other=first.week.boards[0]||first.week.boards[2]
  assert.equal((await tap(other.action)).week.boards[1].week,other.week)
  assert.equal((await tap('view:day')).week.daily,true)
  assert.equal((await tap('view:week')).week.daily,false)
  const model=(await state()).week.boards[1]
  if(model.courses[0]){
   const detail=(await tap(model.courses[0].action)).modal
   assert.ok(detail.rows.some(x=>x.type==='classHero'&&x.place&&x.title.includes(' – ')))
   assert.ok(detail.rows.some(x=>x.type==='facts'&&x.choices.some(p=>p.title==='任课教师')))
   const hit=detail.rows.find(r=>r.type==='outlineLink')
   assert.ok(hit?.action.startsWith('syllabus:'))
   const auto=(await tap(hit.action)).modal
   assert.equal(auto.title,'教学大纲');assert.ok(auto.rows[0].value)
   assert.equal((await close()).modal.title,detail.title)
   await close()
  }
  const directory=(await tap('outline')).modal
  assert.ok(directory.rows.some(r=>r.input==='search'))
  await emit('field','0','机械原理')
  const results=(await tap('outlineResults')).modal
  const row=results.rows.find(x=>x.action?.startsWith('outlinePick:'))
  assert.equal(row.title,'机械原理')
  const file=(await tap(row.action)).modal
  const read=buttons(file.rows).find(r=>r.action.startsWith('outlineFile:'))
  const article=buttons(file.rows).find(r=>r.action.startsWith('outlinePage:'))
  await tap('outlineFile:999999');await tap('outlinePage:-1')
  assert.deepEqual(await page.evaluate(()=>window.outlines),[])
  await tap(read.action);await tap(article.action)
  assert.deepEqual(await page.evaluate(()=>window.outlines),[read,article].map((b,i)=>({cmd:i?'page':'read',id:+b.action.split(':')[1]})))
  await close()
  const depts=buttons((await tap('outlineAll')).modal.rows).filter(x=>x.action.startsWith('outlineSchool:'))
  assert.ok(depts.length>=17)
  await tap(depts[0].action);await close();await close();await close()
  assert.equal((await state()).modal,null)
  for(const code of ['weeks','tableMenu','settings','bells','add','find','changes','terms','syncPanel','summaryPanel','newCourse','newEvent','free','import','about','version','allServices']){
   const m=await tap(code)
   assert.ok(m.modal?.title&&m.modal.rows.length,code+': modal missing')
   if(['newCourse','newEvent'].includes(code)){
    assert.ok(m.modal.rows.some(x=>x.type==='field'),code+' input')
    assert.ok(m.modal.rows.some(x=>x.action==='nativeSubmit'),code+' submit')
   }
   await close()
  }
  for(const name of ['agenda','school','me','table']){
   const m=await tap('tab:'+name)
   assert.equal(m.tab,name)
   if(name==='school')assert.ok(m.rows.some(row=>row.choices?.some(x=>x.action==='study:grade')))
   if(name==='agenda'){
    for(const key of ['exams','other','all','next','all']){
     const screen=await tap('filter:'+key)
     assert.equal(screen.filter,key)
     assert.equal(screen.rows[0].choices.filter(x=>x.on).length,1)
     if(key==='all'){
      const slots=screen.rows.filter(x=>x.type==='agendaSlot')
      assert.ok(slots.length>0&&slots.every(x=>x.begin&&x.end&&x.date))
      const next=await tap('agendaMore')
      const after=next.rows.filter(x=>x.type==='agendaSlot')
      assert.ok(after.length>=slots.length)
      assert.deepEqual(after.slice(0,slots.length),slots)
      assert.ok((await tap(after[0].action)).modal.rows.some(x=>x.type==='classHero'))
      assert.equal((await close()).filter,key)
     }
    }
   }
  }
  const setField=async(name,value)=>{
   const x=(await state()).modal.rows.find(el=>el.type==='field'&&el.title===name)
   assert.ok(x,'field '+name)
   return emit('field',String(x.id),value)
  }
  await tap('newCourse')
  await setField('学期名称','原生测试学期')
  const course=await tap('nativeSubmit')
  assert.equal(course.modal?.title,'添加课程')
  await setField('课程名称','交互测试课')
  await setField('上课地点','科教楼 203')
  await setField('星期','2')
  await setField('开始节次','3')
  await setField('结束节次','4')
  await tap('preset:current')
  const swatch=await tap('color:3')
  assert.ok(swatch.modal.rows.some(r=>r.choices?.some(c=>c.action==='color:3'&&c.on)))
  let m=await tap('nativeSubmit')
  assert.equal(m.modal,null)
  const event=m.week.boards[1].courses.find(c=>c.title==='交互测试课')
  assert.deepEqual([event.day,event.first,event.last,event.tone],[2,3,4,3])
  await tap(event.action)
  assert.ok(JSON.stringify((await state()).modal).includes('科教楼'))
  await close()
  const createEvent=await tap('newEvent')
  assert.equal(createEvent.modal.rows.filter(n=>n.input==='time').length,2)
  assert.equal(createEvent.modal.rows.filter(n=>n.input==='date').length,1)
  await setField('名称','自习安排')
  await setField('开始','16:20')
  await setField('结束','15:00')
  assert.ok((await tap('nativeSubmit')).modal.rows.some(x=>x.type==='warning'))
  await setField('结束','17:10')
  m=await tap('nativeSubmit')
  assert.ok(m.week.daily&&m.rows.some(x=>x.title==='自习安排'&&x.sub.includes('16:20')&&x.sub.includes('17:10')))
  await page.reload()
  await page.waitForFunction(()=>window.view?.week,null,{timeout:9000})
  assert.equal((await state()).week.demo,false)
  assert.equal(await page.evaluate(()=>t.events[0].name),'自习安排')
  assert.equal(await page.evaluate(()=>t.courses[0].name),'交互测试课')
  await tap('view:week')
  const saved=await page.evaluate(()=>JSON.stringify({format:'guanke-1',terms:db.terms}))
  await tap('import')
  await emit('restore','',Buffer.from(saved,'utf8').toString('base64'))
  await page.waitForFunction(()=>window.view.modal?.title==='确认导入',null,{timeout:5100})
  assert.ok((await state()).modal.rows.some(x=>x.type==='stats'))
  await close()
  assert.equal(await page.evaluate(()=>db.terms.length),1,'cancel restores original')
  await tap('allServices')
  const services=(await state()).modal
  const query=services.rows.find(x=>x.input==='search')
  assert.ok(query&&buttons(services.rows).filter(r=>r.action.startsWith('service:')).length===41)
  const result=await emit('field',String(query.id),'考试')
  const filtered=buttons(result.modal.rows).filter(r=>r.action.startsWith('service:'))
  assert.ok(filtered.length<41&&filtered.length>0)
  await close()
  await page.evaluate(()=>{window.gkSyncResume();window.dispatchEvent(new Event('online'))})
  assert.equal(await page.evaluate(()=>window.calls.some(c=>c.cmd==='start')),false)
  await tap('tab:me')
  const version=await page.evaluate(()=>GKUpdate.summary().match(/\d+\.\d+\.\d+/)?.[0])
  assert.ok(version)
  await tap('version')
  await page.waitForFunction(()=>window.requests.some(x=>x.cmd==='check'))
  await page.evaluate(v=>gkRelease({id:window.requests.at(-1).id,type:'metadata',release:{tag_name:'v'+v,draft:false,prerelease:false,assets:[]}}),version)
  await page.waitForFunction(()=>window.view.modal?.rows.some(r=>r.title==='已是最新版'),null,{timeout:5100})
  assert.ok((await state()).modal.rows.some(r=>r.action==='versionCheck'))
  await close()
  assert.ok(buttons((await state()).rows).some(r=>r.action==='version'&&r.sub.includes('已是最新版')))
  await tap('version')
  await tap('versionCheck')
  await page.evaluate(()=>gkRelease(JSON.stringify({id:window.requests.at(-1).id,type:'timeout'})))
  await page.waitForFunction(()=>window.view.modal?.rows.some(r=>r.title==='检查超时'),null,{timeout:5100})
  assert.ok((await state()).modal.rows.some(r=>r.action==='versionCheck'))
  await close()
  await tap('tab:table')
  await tap('syncMain')
  const start=await page.evaluate(()=>window.calls.find(c=>c.cmd==='start'))
  assert.ok(start&&start.interactive)
  await page.evaluate(t=>gkSyncReport(t,{type:'blocked'}),start.ticket)
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.cmd==='recover').length),1)
  await page.evaluate(t=>gkSyncReport(t,{type:'cancel'}),start.ticket)
  assert.deepEqual(issues,[])
  console.log('PASS',engine,'native timetable, time pairs, adjacent week, panels, four tabs, update status and retry, manual sync and protected login return')
 }catch(e){console.error('bridge issues',issues);throw e}finally{await browser.close()}
}
;(async()=>{for(const name of ['chromium','webkit'])await check(name)})().catch(e=>{console.error(e);process.exitCode=1})
