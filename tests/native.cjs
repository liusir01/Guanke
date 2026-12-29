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
  let page=await ctx.newPage()
  if(ios&&process.platform==='win32'){
   // Some Windows WebKit pages start without a working canvas backend.
   // Retry that exact failure on about:blank only, before any app code runs.
   const unavailable=()=>page.evaluate(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.fillStyle='#00ff00';ctx.fillRect(0,0,1,1)
    try{ctx.getImageData(0,0,1,1)}
    catch(e){
     if(e.name==='InvalidStateError'&&canvas.toDataURL('image/png')==='data:,')return true
     throw e
    }
    return false
   })
   if(await unavailable()){
    console.warn('Windows WebKit failed blank-page canvas readback and PNG encoding. Replacing the blank page once.')
    await page.close()
    page=await ctx.newPage()
    assert.equal(await unavailable(),false,'Windows WebKit cannot read a 1×1 canvas on either blank page')
   }
  }
  page.on('pageerror',e=>issues.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await page.addInitScript(ios=>{
   window.calls=[];window.campus=[];window.dock=[];window.requests=[];window.outlines=[];window.saves=[]
   const release=x=>window.requests.push(JSON.parse(x))
   const sync=x=>window.calls.push(JSON.parse(x)),layout=x=>window.view=JSON.parse(x)
   if(ios)Object.defineProperty(window,'webkit',{configurable:true,value:{messageHandlers:{save:{postMessage:x=>window.saves.push(x)},outline:{postMessage:x=>window.outlines.push(x)},sync:{postMessage:sync},release:{postMessage:release},layout:{postMessage:layout},school:{postMessage:x=>window.campus.push(x.page)},dock:{postMessage:x=>window.dock.push(x)}}}})
   else window.GuankeDevice={save:(name,data)=>window.saves.push({name,data}),sync,layout,release,outline:x=>window.outlines.push(JSON.parse(x)),school(){},campusPage:x=>window.campus.push(x),theme(){},preview(){}}
  },ios)
  await page.goto(home)
  const enterTable=demo=>require('./fixtures.cjs').enterTable(page,'view',demo)
  await enterTable(true)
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
  assert.equal(first.week.boards[1].days.filter(day=>day.today).length,1)
  assert.equal(first.week.boards.filter((b,i)=>b&&i!==1).flatMap(b=>b.days).some(day=>day.today),false)
  assert.equal(first.theme,'auto')
  assert.equal(first.week.welcome,true)
  assert.equal(await page.evaluate(()=>window.calls.length),0)
  assert.equal((await tap('dismissWelcome')).week.welcome,false)
  await page.reload()
  await enterTable(true)
  assert.equal((await state()).week.welcome,false)
  const profile=await tap('tab:me')
  assert.equal(buttons(profile.rows).filter(x=>x.action==='campusLinks').length,1)
  assert.equal(buttons(profile.rows).filter(x=>x.action.startsWith('official:')).length,0)
  const sites=buttons((await tap('campusLinks')).modal.rows)
  assert.equal(sites.length,16)
  assert.equal(new Set(sites.map(x=>x.action)).size,16)
  await tap('official:library');await tap('official:__proto__')
  assert.deepEqual(await page.evaluate(()=>window.campus),['https://lib.dgut.edu.cn/'])
  await close();await tap('tab:table')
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
  assert.equal(first.week.style.frame,1)
  const palette=(await tap('grid:section:paint')).modal
  const border=palette.rows.find(x=>x.action==='grid:frame:0')
  assert.ok(border.on&&border.glyph&&border.symbol&&border.action==='grid:frame:0')
  const clean=await tap(border.action)
  assert.equal(clean.week.style.frame,0)
  assert.equal(clean.modal.rows[0].style.frame,0)
  assert.equal((await tap('grid:preset:solid')).week.style.frame,0)
  assert.equal((await tap('grid:frame:11')).week.style.frame,0)
  assert.equal((await tap('grid:frame:1')).week.style.frame,1)
  assert.deepEqual(buttons(prefs.rows).filter(x=>x.action.startsWith('grid:section:')).map(x=>x.title),['排版','内容','配色','壁纸'])
  const tweaked=await tap('grid:section:layout')
  assert.equal(tweaked.modal.rows.filter(r=>r.type==='slider').length,3)
  const roomy=(await tap('grid:spacing:roomy')).week.style
  assert.deepEqual([roomy.gap,roomy.vertical,roomy.inset,roomy.frame],[7,8,6,1])
  assert.equal((await tap('grid:spacing:compact')).week.style.vertical,2)
  assert.equal((await tap('grid:spacing:normal')).week.style.gap,5)
  assert.equal((await tap('grid:palette:grove')).week.style.palette,'grove')
  assert.equal((await tap('grid:palette:lavender')).week.style.palette,'lavender')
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
  assert.equal((await close()).modal.title,'课表样式')
  assert.equal((await close()).modal.title,'全局设置')
  await close()
  // Apple may open these directly from the system Menu, without an Android panel behind them.
  for(const direct of ['alerts','calendarInfo']){
   assert.equal((await tap(direct)).modal.back,false)
   assert.equal((await close()).modal,null)
  }
  const menu=await tap('tableMenu')
  assert.deepEqual(buttons(menu.modal.rows).map(x=>x.action),['add','free','changes','weekImage','grid:open'])
  assert.equal((await tap('free')).modal.back,true)
  assert.equal((await close()).modal.title,'课表选项')
  await close()
  const alert=(await tap('alerts')).modal
  assert.equal(alert.title,'课程与考试提醒')
  assert.equal(alert.rows[0].on,false)
  assert.ok(alert.rows.some(x=>x.type==='styleSwitch'&&x.title==='考试提醒'&&x.action==='remind:examEnabled:1'))
  assert.equal(buttons(alert.rows).filter(r=>r.action.startsWith('remind:lead:')).length,6)
  assert.ok(buttons(alert.rows).some(r=>r.action==='remind:lead:10'&&r.on))
  assert.equal((await close()).modal,null)
  const calendar=(await tap('calendarInfo')).modal
  assert.equal(calendar.title,'校历与节假日')
  assert.ok(buttons(calendar.rows).some(r=>r.action==='calendarUpdate'))
  for(const [year,half,date,holiday] of [[2025,0,'2025/9/8','2026/1/24'],[2025,1,'2026/3/9','2026/7/25'],[2026,0,'2026/8/31','2027/1/16'],[2026,1,'2027/2/22','2027/7/10']]){
   await tap('calendarYear:'+year)
   const rows=(await tap('semester:'+half)).modal.rows
   const facts=rows.find(row=>row.type==='facts').choices
   assert.ok(facts.find(x=>x.title==='教学时间').value.startsWith(date))
   assert.ok(facts.find(x=>x.title===(half?'暑假':'寒假')).value.startsWith(holiday))
   assert.equal(facts.some(x=>x.title==='校运会'),!half)
   assert.ok(buttons(rows).some(x=>x.action==='official:'+(year===2025?'calendarPrevious':'calendar')))
  }
  assert.equal((await close()).modal,null)
  await tap('tableMenu');await tap('grid:open')
  assert.equal((await close()).modal.title,'课表选项')
  await close()
  assert.equal((await tap('grid:open')).modal.back,false)
  assert.equal((await close()).modal,null)
  await page.evaluate(()=>{
   const sample={name:'模拟调停',kind:'停课',from:{date:K.dateOf(t,1,1)},to:null}
   db.campus={sheets:{legacy:null,sample:{id:t.id,changes:[null,sample]}}}
  })
  assert.ok((await tap('week:1')).week.boards[1].change.includes('模拟调停'))
  assert.equal(await page.evaluate(()=>db.campus.sheets.sample.changes.length),2)
  await page.evaluate(()=>{db.campus.sheets.sample.changes={}})
  assert.equal((await tap('week:2')).week.problem,true)
  await page.evaluate(()=>{delete db.campus})
  await tap('today')
  const grid=(await tap('weeks')).modal.rows.find(r=>r.type==='weekPicker')
  assert.ok(grid.choices.length>=16&&grid.choices.every(x=>x.sub.includes(' – ')&&x.load.length===7))
  assert.equal(grid.choices.filter(x=>x.on).length,1)
  // Both range boundaries contain a null neighbor. Exercise real picker and swipe actions.
  const nWeeks=grid.choices.length
  for(const choice of grid.choices){
   const selected=await tap(choice.action)
   assert.equal(selected.modal,null)
   const [prev,b,next]=selected.week.boards
   assert.equal(b.week,choice.number)
   assert.equal(b.count,choice.count)
   assert.equal(b.days.length,b.cols)
   assert.equal(!prev,choice.number===1)
   assert.equal(!next,choice.number===nWeeks)
   if(next)assert.equal((await tap(next.action)).week.boards[1].week,choice.number+1)
   if(prev)assert.equal((await tap(prev.action)).week.boards[1].week,choice.number-1)
   await tap('weeks')
  }
  await tap('week:1')
  await tap('view:day')
  const begin=(await tap('day:1')).week.boards
  assert.equal(begin[0],null)
  assert.equal(begin[1].week,1)
  assert.equal((await tap(begin[2].action)).week.boards[1].day,2)
  await tap('weeks');await tap('week:'+nWeeks)
  const end=(await tap('day:7')).week.boards
  assert.equal(end[2],null)
  assert.equal(end[1].day,7)
  assert.equal((await tap(end[0].action)).week.boards[1].day,6)
  // A dense, synthetic make-up date must never overflow the native transport.
  await page.evaluate(()=>{
   window.oldSlots=items
   items=Array.from({length:4000},(_,i)=>({...items[0],name:'模拟加课'+i,key:'sim-'+i,week:w,day:d,first:1,last:2,event:false,begin:'08:30',end:'10:10'}))
  })
  const large=await tap('day:6')
  assert.ok(JSON.stringify(large).length<300000)
  assert.ok(buttons(large.rows).some(x=>x.action==='eventPage:1'))
  const nextBatch=await tap('eventPage:1')
  assert.ok(buttons(nextBatch.rows).some(x=>x.action==='detail:sim-80'))
  await page.evaluate(()=>{items=window.oldSlots;delete window.oldSlots})
  await tap('view:week');await tap('today')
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
    assert.equal(m.home.expanded,false)
    assert.equal(m.home.demo,true)
    assert.deepEqual(m.home.timeline,[])
    // The dashboard must not use the demo timetable. Instead, place an
    // actual synthetic term in memory for the paging/detail scenario.
    await page.evaluate(()=>{
     window.savedAgenda={t,items,demo}
     const term=K.blank()
     term.start=K.plus(K.monday(today()),7);term.count=12
     term.courses=Array.from({length:5},(_,i)=>({
      id:uid(),name:'分页课程'+i,day:i+1,first:1,last:2,room:'测试教室',teacher:'',color:i,
      weeks:Array.from({length:term.count},(_,j)=>j+1),note:'',bell:'auto'
     }))
     t=term;items=K.slots(t);demo=false;render()
    })
    const plans=await tap('homePlans')
    assert.equal(plans.home.expanded,true)
    assert.equal(plans.filter,'courses')
    for(const key of ['exams','tasks','courses','plans','courses']){
     const screen=await tap('filter:'+key)
     assert.equal(screen.filter,key)
     const filters=screen.rows.find(r=>r.choices?.some(x=>x.action==='filter:courses'))
     assert.deepEqual(filters.choices.filter(x=>x.on).map(x=>x.action),['filter:'+key])
     if(key==='courses'){
      const slots=screen.rows.filter(x=>x.type==='agendaSlot')
      assert.ok(slots.length>0&&slots.every(x=>x.begin&&x.end&&x.date))
      const next=await tap('agendaMore')
      const after=next.rows.filter(x=>x.type==='agendaSlot')
      assert.equal(after.length,60)
      assert.ok(after.length>slots.length)
      assert.deepEqual(after.slice(0,slots.length),slots)
      assert.ok((await tap(after[0].action)).modal.rows.some(x=>x.type==='classHero'))
      assert.equal((await close()).filter,key)
     }
    }
    await page.evaluate(()=>{({t,items,demo}=window.savedAgenda);delete window.savedAgenda;render()})
   }
  }
  // A ruled export must keep both the dates and the time gutter clear.
  // Sample blank, solid pixels so results are independent of text and font rendering.
  const checks=await page.evaluate(()=>{
   const samples=[],dates=['2026-08-31','2026-09-01','2026-09-02','2026-09-03','2026-09-04','2026-09-05','2026-09-06']
   const canvas=document.createElement('canvas')
   for(const theme of ['light','dark'])for(const days of [5,7])for(const frame of [0,1]){
    window.drawWeek(canvas,{theme,frame,days,dates,week:1,courses:[],events:[]})
    const ctx=canvas.getContext('2d')
    const pixel=(x,y)=>ctx.getImageData(x,y,1,1).data.join(',')
    const bg=pixel(52,320),y=324+4*168
    samples.push({top:pixel(315,324)===bg,axis:pixel(52,y)===bg,rule:pixel(315,y)!==bg,enabled:!!frame})
   }
   canvas.width=canvas.height=0
   return samples
  })
  for(const check of checks){
   assert.ok(check.top && check.axis,'no rule under dates or behind the clock')
   assert.equal(check.rule,check.enabled)
  }
  const preview=(await tap('weekImage')).modal
  const image=preview.rows.find(x=>x.type==='weekPreview')
  assert.match(image.png,/^iVBORw0KGgo/)
  assert.ok(image.width<=1050&&image.height<=2250&&image.png.length<=810000)
  assert.equal(await page.evaluate(()=>window.saves.length),0)
  const print=await page.locator('#weekPrint').elementHandle()
  await close()
  assert.equal(await print.evaluate(c=>c.width*c.height),0)
  await print.dispose()
  assert.equal(await page.evaluate(()=>window.saves.length),0)
  await tap('weekImage')
  const original=await page.evaluate(()=>document.querySelector('#weekPrint').toDataURL('image/png').split(',')[1])
  await tap('saveImage')
  assert.equal(await page.evaluate(v=>window.saves.length===1&&window.saves[0].data===v,original),true)
  await close()
  // WebKit can reject one blit or return an empty PNG under pressure. Keep the
  // original intact, release each scratch surface, and retry at a smaller size.
  await page.evaluate(()=>{
   const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage
   const output=HTMLCanvasElement.prototype,url=output.toDataURL
   const scratch=[]
   proto.drawImage=function(src,...rest){
    if(src?.id==='weekPrint'){
     scratch.push(this.canvas)
     if(scratch.length===1)throw new DOMException('test','InvalidStateError')
    }
    return draw.call(this,src,...rest)
   }
   output.toDataURL=function(...args){
    if(scratch.length===2&&scratch[1]===this)return 'data:,'
    return url.apply(this,args)
   }
   window.finishPreviewTest=()=>{
    proto.drawImage=draw;output.toDataURL=url
    const original=document.querySelector('#weekPrint')
    return [scratch.length,scratch.every(x=>!x.width&&!x.height),original.width,original.toDataURL().startsWith('data:image/png;base64,iVBOR')]
   }
  })
  const reduced=(await tap('weekImage')).modal.rows.find(x=>x.type==='weekPreview')
  assert.deepEqual(await page.evaluate(()=>{const v=finishPreviewTest();delete window.finishPreviewTest;return v}),[3,true,1260,true])
  assert.ok(reduced?.width>0&&reduced.width<image.width&&reduced.png.startsWith('iVBOR'))
  await close()
  const setField=async(name,value)=>{
   const x=(await state()).modal.rows.find(el=>el.type==='field'&&el.title===name)
   assert.ok(x,'field '+name)
   return emit('field',String(x.id),value)
  }
  await tap('newCourse')
  await setField('学期名称','原生测试学期')
  const course=await tap('nativeSubmit')
  assert.equal(course.modal?.title,'添加安排')
  assert.equal(course.modal.rows.find(x=>x.name==='kind')?.value,'课程')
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
  const free=(await tap('free')).modal
  assert.equal(free.title,'查空闲')
  const chart=free.rows[0]
  assert.equal(chart.type,'freeChart')
  assert.ok(chart.choices.length===7&&chart.choices.every(x=>x.cells.length===11))
  assert.deepEqual(chart.choices[1].cells.slice(0,5),[true,true,false,false,true])
  assert.ok(free.rows.some(x=>x.type==='tools'&&x.choices.length===3))
  await tap('freeDay:2')
  const slots=(await tap('freeSlot:5')).modal.rows.find(x=>x.type==='freeRanges')
  assert.ok(slots.choices.find(x=>x.first===5&&x.last===8&&x.on))
  const eventDraft=(await tap('freeEvent')).modal
  const times=eventDraft.rows.filter(x=>x.input==='time').map(x=>x.value)
  const clock=m.week.times
  assert.deepEqual(times,[clock[4][0],clock[7][1]])
  await close()
  await tap('free')
  const moved=await tap(chart.next||chart.prev)
  assert.notEqual(moved.modal.rows[0].title,chart.title)
  assert.equal(moved.week.boards[1].week,m.week.boards[1].week)
  await close()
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
  await enterTable(false)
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
  assert.ok(query)
  assert.deepEqual(buttons(services.rows).map(r=>r.action).filter(Boolean),['schoolGroup:common','academic:plans','schoolGroup:classes','schoolGroup:enrollment','schoolGroup:graduation','schoolGroup:campus'])
  const result=await emit('field',String(query.id),'考试')
  const filtered=buttons(result.modal.rows).map(r=>r.action).filter(Boolean)
  assert.ok(filtered.includes('study:exam')&&filtered.includes('study:level'))
  assert.ok(!filtered.includes('service:exam')&&!filtered.includes('service:level'))
  assert.equal(new Set(filtered).size,filtered.length)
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
  assert.deepEqual(buttons((await state()).modal.rows).map(r=>r.action),['versionCheck'])
  await close()
  assert.ok(buttons((await state()).rows).some(r=>r.action==='version'&&r.sub.includes('已是最新版')))
  await tap('version')
  await tap('versionCheck')
  await page.evaluate(()=>gkRelease(JSON.stringify({id:window.requests.at(-1).id,type:'timeout'})))
  await page.waitForFunction(()=>window.view.modal?.rows.some(r=>r.title==='检查超时'),null,{timeout:5100})
  assert.ok((await state()).modal.rows.some(r=>r.action==='versionCheck'))
  // Drive the actual rows returned to both hosts. All release commands stop at
  // the recording bridge above. Only the About panel links to the website.
  const retry=(await state()).modal.rows.find(r=>r.action==='versionCheck')
  assert.equal(retry.value,'重新检查')
  assert.ok((await tap(retry.action)).modal.rows.some(r=>r.type==='loading'))
  const checkJob=await page.evaluate(()=>window.requests.at(-1))
  assert.equal(checkJob.cmd,'check')
  const newer=version.replace(/\d+$/,n=>String(Number(n)+1))
  const assets=['android.apk','ios-unsigned.ipa'].map((ext,i)=>{
   const name='Guanke-'+newer+'-'+ext
   return {id:910+i,name,state:'uploaded',size:1048576*(i+1),digest:'sha256:'+(i?'b':'a').repeat(64),
    browser_download_url:'https://github.com/spark-official701/Guanke/releases/download/v'+newer+'/'+name}
  })
  const body='## 本次更新\n- 新增横屏课表\n- 改进[考试提醒](https://example.invalid/help)\n## 安装说明\n- 安装前先备份'
  const reply={id:checkJob.id,type:'metadata',origin:ios?'github':'gitee',release:{tag_name:'v'+newer,draft:false,prerelease:false,body,assets}}
  await page.evaluate(data=>gkRelease(data),ios?JSON.stringify(reply):reply)
  const update=(await state()).modal
  assert.equal(update.title,'应用更新')
  const metric=update.rows.find(r=>r.type==='metric')
  assert.equal(metric.title,'发现新版本 '+newer)
  assert.equal(metric.value,ios?'2.00 MB':'1.00 MB')
  const notes=update.rows.find(r=>r.type==='note'&&r.title==='更新日志')
  assert.equal(notes.sub,'• 新增横屏课表\n• 改进考试提醒')
  assert.ok(!notes.action&&notes.glyph&&notes.symbol)
  assert.equal(update.rows.some(r=>r.title==='下载后请自行签名安装。'),ios)
  const refresh=update.rows.find(r=>r.action==='versionCheck')
  assert.equal(refresh.value,'立即检查');assert.ok(refresh.title.endsWith(ios?'GitHub':'Gitee'))
  const controls=update.rows.find(r=>r.type==='actions').choices
  assert.deepEqual(controls.map(r=>[r.title,r.action]),[['稍后','close'],[ios?'下载未签名 IPA':'下载并安装','versionDownload']])
  assert.deepEqual(buttons(update.rows).map(r=>r.action),['close','versionDownload','versionCheck','versionHash'])
  const verify=update.rows.find(r=>r.action==='versionHash')
  assert.deepEqual([verify.type,verify.title,verify.value],['inline','安装包校验','查看 SHA-256'])
  const later=await tap(controls[0].action)
  assert.equal(later.modal,null)
  const reopen=buttons(later.rows).find(r=>r.action==='version')
  assert.ok(reopen.sub.includes('发现新版本 '+newer))
  assert.ok((await tap(reopen.action)).modal.rows.some(r=>r.sub===notes.sub))
  assert.ok(await page.evaluate(()=>window.requests.every(r=>r.cmd==='check')))
  const digest=(await tap(verify.action)).modal
  const target=assets[ios?1:0],hash=target.digest.slice(7)
  assert.equal(digest.title,'校验信息')
  assert.ok(digest.rows.some(r=>r.title==='SHA-256')&&digest.rows.some(r=>r.title===hash))
  const back=buttons(digest.rows).find(r=>r.title==='返回应用更新')
  assert.ok((await tap(back.action)).modal.rows.some(r=>r.sub===notes.sub))
  assert.ok(await page.evaluate(()=>window.requests.every(r=>r.cmd==='check')),'viewing SHA-256 stays in the app')
  const downloading=(await tap(controls[1].action)).modal
  assert.ok(downloading.rows.some(r=>r.type==='loading'&&r.title==='正在下载并校验…'))
  const job=await page.evaluate(()=>window.requests.at(-1))
  assert.deepEqual(job,{cmd:'download',id:checkJob.id+1,v:newer,size:target.size,hash,assetId:target.id})
  await page.evaluate(id=>gkRelease({id,type:'verify'}),job.id)
  const failed=(await state()).modal.rows
  assert.ok(failed.some(r=>r.type==='warning'&&r.title==='安装包校验失败，请重新下载。'))
  await tap(buttons(failed).find(r=>r.action==='versionDownload').action)
  const second=await page.evaluate(()=>window.requests.at(-1))
  assert.deepEqual(second,{...job,id:job.id+1})
  await page.evaluate(id=>gkRelease({id,type:'ready'}),second.id)
  const prompt=ios?'请在分享菜单中保存或打开 IPA。':'请在系统提示中确认安装。'
  assert.ok((await state()).modal.rows.some(r=>r.type==='note'&&r.title===prompt))
  await close()
  await tap('tab:table')
  await tap('syncMain')
  const start=await page.evaluate(()=>window.calls.find(c=>c.cmd==='start'))
  assert.ok(start&&start.interactive)
  await page.evaluate(t=>gkSyncReport(t,{type:'blocked'}),start.ticket)
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.cmd==='recover').length),1)
  await page.evaluate(t=>gkSyncReport(t,{type:'cancel'}),start.ticket)
  // Route two synthetic school replies through the same bridge as a device.
  // Only explicit notices move classes. The original date is not a second alarm.
  await tap('syncMain')
  await page.evaluate(()=>{
   const job=window.calls.filter(x=>x.cmd==='start').at(-1)
   const term='2026-2027-1'
   const source={term,all:true,rows:[
    ['节次','星期一','星期二','星期三','星期四','星期五','星期六','星期日'],
    ['第一节','示例设计 老师:甲;时间:1-18周[1-2节];地点:6A-102','','','','','',''],
    ['备注','9月20日（周日）补9月21日（周一）的课']
   ]}
   gkSyncReport(job.ticket,{type:'course',source})
   gkSyncReport(job.ticket,{type:'changes',data:{term,more:false,
    headers:['课程名称','任课教师','调课类型','原上课时间','原上课地点','调整后时间','调整后地点','审核状态'],
    rows:[['示例设计','甲','补课','第5周 星期一 1-2节','6A-102','第3周 星期六 3-4节','7B-105','通过']]}})
  })
  const supplement=(await tap('week:3')).week.boards[1]
  assert.equal(supplement.cols,7)
  assert.deepEqual(supplement.days.slice(-2).map(x=>x.badge),['补','补'])
  assert.equal(supplement.courses.filter(x=>x.flag==='补课').length,2)
  const sunday=supplement.courses.find(x=>x.day===7)
  assert.ok(sunday&&sunday.first===1&&sunday.last===2)
  const details=(await tap(sunday.action)).modal
  assert.ok(all(details.rows).some(x=>x.title==='调整前的上课日期'))
  await close()
  const freeChart=(await tap('free')).modal.rows.find(x=>x.type==='freeChart')
  assert.deepEqual(freeChart.choices[6].cells.slice(0,3),[false,false,true])
  await close()
  assert.equal((await tap('week:4')).week.boards[1].courses.length,0)
  assert.ok((await tap('week:5')).week.boards[1].courses.some(x=>x.day===1))
  await tap('tab:school');await tap('study:cal')
  await page.evaluate(()=>{
   const job=window.calls.filter(x=>x.cmd==='start').at(-1)
   const rows=K.range(1,20).map(n=>({week:String(n),name:'第'+n+'周',start:K.md(K.dateOf(t,n,1),true),
     end:K.md(K.dateOf(t,n,7),true),remark:n===6?'10月10日上10月5日的课':''}))
   gkSyncReport(job.ticket,{type:'study',data:{term:'2026-2027-1',more:false,rows}})
  })
  await close();await tap('tab:table')
  const afterCalendar=(await tap('week:6')).week.boards[1]
  assert.deepEqual(afterCalendar.courses.map(x=>[x.day,x.first,x.flag]),[[6,1,'补课']])
  const count=await page.evaluate(()=>window.calls.filter(c=>c.cmd==='start').length)
  await page.reload()
  await enterTable(false)
  assert.equal((await tap('week:6')).week.boards[1].days[5].badge,'补')
  assert.equal(await page.evaluate(()=>window.calls.filter(c=>c.cmd==='start').length),0)
  assert.equal(count,3)
  assert.deepEqual(issues,[])
  console.log('PASS',engine,'native timetable, time pairs, adjacent week, panels, four tabs, update status and retry, release notes, installer verification, manual sync and protected login return')
 }catch(e){console.error('bridge issues',issues);throw e}finally{await browser.close()}
}
;(async()=>{for(const name of ['chromium','webkit'])await check(name)})().catch(e=>{console.error(e);process.exitCode=1})
