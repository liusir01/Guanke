'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const root=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href

test('iOS · 校历与节假日加厚原生材质，教学日历和其他弹层保持原样',()=>{
 const swift=fs.readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
 const source=fs.readFileSync(path.resolve(__dirname,'../web/native.js'),'utf8')
 assert.match(source,/key==='calendarInfo'[\s\S]*?show\('校历与节假日','','holidays'\)/)
 assert.match(swift,/CampusSheetMaterial\(holidays:app\.scene\.group\("modal"\)\["key"\]\.hasPrefix\("holidays\|"\)\)/)
 const sheet=swift.slice(swift.indexOf('private struct CampusSheetMaterial:'),swift.indexOf('private struct WidgetGuide:'))
 assert.match(sheet,/if opaque .*systemGroupedBackground[\s\S]*else if holidays .*presentationBackground\(\.regularMaterial\)[\s\S]*else .*presentationBackground\(\.thinMaterial\)/)
 const rows=source.slice(source.indexOf('function calendarRows()'),source.indexOf('function reminderRows()'))
 assert.match(rows,/options\(book\.schoolYears[\s\S]*options\(\[\['秋季学期'/)
 const options=swift.slice(swift.indexOf('private struct Options:'),swift.indexOf('private struct PreferenceGroup:'))
 assert.match(options,/if #available\(iOS 26\.0, \*\), !opaque[\s\S]*control\.glassEffect\(\.regular\.tint[\s\S]*control\.glassEffect\(\.regular\.interactive\(\)[\s\S]*actionMaterial\(prominent:on\)/)
})

test('兼容页 · 校历单独提高衬底遮盖度，保留模糊、深浅色和增强对比度回退',async t=>{
 const browser=await require('playwright-core').chromium.launch({headless:true,executablePath:process.env.GK_CHROME})
 t.after(()=>browser.close())
 const p=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',timezoneId:'Asia/Shanghai',
  serviceWorkers:'block',offline:true})
 p.setDefaultTimeout(5000)
 const errors=[],samples=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
 await p.addInitScript(()=>{
  // A local response channel without the native layout channel renders the compatibility UI.
  window.GuankeDevice={sync(){}}
  const term={id:'sample',title:'示例学期',start:'2026-08-31',count:20,courses:[],events:[]}
  localStorage.setItem('guanke-local-1',JSON.stringify({terms:[term],current:term.id,motion:'reduce',bulletin:'hide'}))
  Date.now=()=>Date.parse('2026-09-07T08:45:00+08:00')
 })
 await p.goto(root+'index.html')
 const cdp=await p.context().newCDPSession(p)
 const snapshot=()=>p.locator('#sheet').evaluate(el=>{
  const css=getComputedStyle(el)
  return {fill:css.backgroundColor,blur:css.backdropFilter,width:el.scrollWidth,viewport:el.clientWidth}
 })
 for(const theme of ['light','dark']){
  await p.evaluate(theme=>{
   db.theme=theme;paint();go('school')
   GKLink.queryStudy=key=>{
    if(key!=='cal')throw Error('unexpected query')
    const rows=Array.from({length:8},(_,i)=>({
     name:'第'+(i+1)+'周',week:String(i+1),start:md(dateOf(t,i+1,1)),end:md(dateOf(t,i+1,7)),
     remark:['开学周','课程教学','课程教学','课堂实践','课程教学','课程教学','课程教学','期中复习'][i]
    }))
    queueMicrotask(()=>GKStudyUI.loaded(key,{term:'2026-2027-1',at:Date.now(),rows,total:rows.length,more:false}))
    return true
   }
  },theme)
  await p.locator('#studyHome [data-a="study:cal"]').click()
  await p.locator('.teachingWeek').first().waitFor()
  assert.equal(await p.locator('#subject').textContent(),'教学日历')
  assert.equal(await p.locator('.teachingWeek').count(),8)
  const calendar=await snapshot()
  if(process.env.GK_TEST_OUT)await p.screenshot({path:path.join(process.env.GK_TEST_OUT,'calendar-'+theme+'.png'),animations:'disabled'})
  await p.emulateMedia({contrast:'more'})
  const accessible=await snapshot()
  await p.emulateMedia({contrast:'no-preference'})
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]})
  const reduced=await snapshot()
  await cdp.send('Emulation.setEmulatedMedia',{features:[]})
  await p.evaluate(()=>go('school'))
  await p.locator('#studyHome [data-a="allServices"]').click()
  const services=await snapshot()
  await p.evaluate(()=>gkBack())
  samples.push({theme,calendar,services,accessible,reduced})
 }
 t.diagnostic(JSON.stringify(samples))
 assert.deepEqual(errors,[])
 for(const {theme,calendar,services,accessible,reduced} of samples){
  assert.equal(calendar.width,calendar.viewport)
  assert.equal(calendar.blur,services.blur)
  assert.match(calendar.blur,/blur\(.+saturate\(/)
  assert.match(accessible.fill,/^rgb\(/)
  assert.equal(accessible.blur,'none')
  assert.equal(reduced.fill,accessible.fill)
  assert.equal(reduced.blur,'none')
  const alpha=fill=>Number(fill.match(/,\s*([\d.]+)\)$/)[1])
  assert.ok(alpha(calendar.fill)>alpha(services.fill)&&alpha(calendar.fill)<1,theme)
 }
})
