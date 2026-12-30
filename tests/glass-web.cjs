'use strict'
// The CSS fallback owns its own navigation only when no native layout channel
// exists. Keep every request inside the packaged, local web directory.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const web=path.resolve(__dirname,'../web'),root=pathToFileURL(web+path.sep).href
const read=file=>fs.readFileSync(path.join(web,file),'utf8')
test('网页玻璃 · 沿用底栏透镜及透明度、动效和低性能回退',()=>{
 const css=read('glass.css')
 assert.match(read('index.html'),/href="app\.css"[\s\S]*href="glass\.css"[\s\S]*href="study\.css"/)
 assert.match(read('glass.js'),/GuankeDevice\?\.layout.*messageHandlers\?\.layout\)return null/)
 assert.match(css,/#tabs\.optical\{[^}]*url\(#gkOptics\)/)
 assert.match(css,/prefers-reduced-transparency:reduce[^{}]*prefers-contrast:more[^{}]*forced-colors:active[\s\S]*--bar-optics:none/)
 assert.match(css,/@supports not [^{}]*backdrop-filter:[^{}]*\{\s*:root,:root\.dark\{[^}]*--glass:var\(--surface\)/)
 assert.match(css,/\.reduceMotion [^{]+:active\{transform:none/)
 assert.doesNotMatch(css,/#weekPrint|#semesterPrint|\bcanvas\s*\{/)
})

test('网页玻璃 · 真实首页、设置、周选择、课程详情、分享和表单共用导航材质',async t=>{
 const {chromium}=require('playwright-core')
 const browser=await chromium.launch({headless:true,executablePath:process.env.GK_CHROME})
 t.after(()=>browser.close())
 const ctx=await browser.newContext({serviceWorkers:'block',offline:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',
  colorScheme:'light',viewport:{width:390,height:844}})
 const errors=[]
 await ctx.route('**/*',r=>{
  if(r.request().url().startsWith(root))return r.continue()
  errors.push('unexpected external request');return r.abort()
 })
 const p=await ctx.newPage()
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{
  const term={id:'sample',title:'测试课表',start:'2026-08-31',count:20,events:[],courses:[
   {id:'sample-class',name:'模拟课程',day:1,first:1,last:2,room:'教学楼',teacher:'',color:1,weeks:[2]}]}
  localStorage.setItem('guanke-local-1',JSON.stringify({terms:[term],current:term.id,motion:'reduce',bulletin:'hide'}))
  Date.now=()=>Date.parse('2026-09-07T08:45:00+08:00')
 })
 await p.goto(root+'index.html')
 const tap=key=>p.locator('[data-a="'+key+'"]:visible').first().click()
 const style=(selector,pseudo=null)=>p.locator(selector).first().evaluate((el,part)=>{
  const css=getComputedStyle(el,part)
  return {blur:css.backdropFilter,shadow:css.boxShadow,fill:css.backgroundColor,image:css.backgroundImage,
   color:css.color,content:css.content,radius:css.borderRadius,position:css.position,transform:css.transform}
 },pseudo)
 const bar=await style('#tabs')
 assert.match(bar.blur,/blur\(.+saturate\(/)
 const checkBar=async selector=>assert.equal((await style(selector)).blur,bar.blur,selector)
 const plain=async selector=>{
  const value=await style(selector)
  assert.equal(value.fill,'rgba(0, 0, 0, 0)',selector)
  assert.equal(value.image,'none',selector)
  assert.equal(value.shadow,'none',selector)
  assert.equal(value.blur,'none',selector)
  assert.equal(value.radius,'0px',selector)
  assert.equal((await style(selector,'::before')).content,'none',selector)
 }
 for(const selector of ['.homeHead','.homeHead h1','.homeHead>small','.homeDay .section .text'])await plain(selector)
 for(const selector of ['.homeSync','.homeHead .icon','.homeAll','.homeNew']){
  await checkBar(selector)
  assert.match((await style(selector)).shadow,/inset/,selector)
 }
 const add=p.locator('.homeNew')
 await add.hover()
 const normal=await style('.homeNew')
 await p.mouse.down()
 const down=await style('.homeNew')
 assert.notEqual(down.shadow,normal.shadow)
 assert.equal(down.transform,'none')
 await p.mouse.up()
 await checkBar('#sheet')
 assert.equal((await style('#sheet .sheethead')).fill,'rgba(0, 0, 0, 0)')
 assert.equal((await style('#sheet .sheethead')).blur,'none')
 const sticky=await style('#sheet .sheethead')
 assert.equal(sticky.position,'sticky')
 assert.equal(sticky.radius,'0px')
 assert.equal(sticky.shadow,'none')
 await plain('#subject')
 assert.match((await style('#sheet .sheethead button')).shadow,/inset/)
 assert.match((await style('#sheet .sheethead button')).blur,/blur\(/)
 assert.match((await style('#sheet select')).image,/gradient/)
 assert.match((await style('#sheet [type=submit]')).shadow,/inset/)
 await tap('close');await tap('settings')
 await tap('theme:dark')
 assert.notEqual((await style('#tabs')).fill,bar.fill)
 await checkBar('#sheet .segment')
 assert.notEqual((await style('#sheet .segment .on')).fill,(await style('#sheet .segment button:not(.on)')).fill)
 await p.emulateMedia({contrast:'more'})
 for(const selector of ['#sheet','#sheet .sheethead','#sheet .segment','#tabs','.homeNew']){
  assert.equal((await style(selector)).blur,'none',selector)
 }
 assert.match((await style('#tabs')).fill,/^rgb\(/)
 await p.emulateMedia({contrast:'no-preference'})
 await tap('close');await tap('tab:school')
 for(const selector of ['.pagehead','.pagehead h1','.pagehead small'])await plain(selector)
 assert.equal(await p.locator('button.officeItem').count(),11)
 await checkBar('button.officeItem .badge')
 await tap('tab:me')
 await plain('.pagehead')
 await plain('.pagehead h1')
 await tap('tab:table')
 await plain('.weekHead')
 for(const selector of ['.weekSteps','.weekTools .segment','.quickAdd','.overview'])await checkBar(selector)
 await tap('overview')
 await plain('.weekOverview .pagehead')
 await plain('.weekOverview .subhead')
 // When expanded, the toolbar still owns Add and the overview owns Search.
 await checkBar('.weekTools .quickAdd')
 await checkBar('.weekSteps')
 assert.equal(await p.locator('#main [data-a="add"]').count(),1)
 assert.equal(await p.locator('#main [data-a="find"]').count(),1)
 assert.equal(await p.locator('#main [data-a="free"]').count(),1)
 assert.equal(await p.locator('#main [data-a="bells"]').count(),1)
 await tap('overview')
 await checkBar('#board .days')
 assert.equal((await style('#board .course')).blur,'none')
 await p.locator('#board .course').first().click()
 assert.equal((await style('#sheet .sheethead')).fill,'rgba(0, 0, 0, 0)')
 assert.equal((await style('#sheet .sheethead')).blur,'none')
 assert.equal((await style('#sheet .line')).blur,'none')
 await tap('close');await tap('weeks')
 assert.notEqual((await style('.gridWeeks .chosen')).image,(await style('.gridWeeks button:not(.chosen)')).image)
 await tap('close');await tap('weekImage')
 await checkBar('.pictureSave')
 assert.equal((await style('#weekPrint')).blur,'none')
 assert.ok(await p.locator('#weekPrint').evaluate(canvas=>canvas.width>0&&canvas.height>0))
 await tap('close')
 // These rows normally require a school response. Model both the read-only
 // first page and the final interactive rows without connecting to a school.
 await p.evaluate(()=>show('模拟成绩','<section class="study"><div class="segment progressFilter">'+
  ['done','active','remaining'].map((key,i)=>'<button class="'+(i?'':'on')+'" data-a="studyStatus:'+key+'">'+key+'</button>').join('')+
  '</div><div class="gradeDetail">读取中</div><button class="gradeDetail">查看分项</button></section>','testGrades'))
 const signals=await p.locator('.progressFilter button').evaluateAll(buttons=>buttons.map(el=>getComputedStyle(el).color))
 assert.equal(new Set(signals).size,3)
 await checkBar('#sheet .progressFilter')
 const filter=p.locator('#sheet .progressFilter')
 const lens=()=>filter.evaluate(el=>{
  const glass=getComputedStyle(el,'::before'),target=el.querySelector('button:active')||el.querySelector('.on')
  return {blur:glass.backdropFilter,transition:glass.transitionDuration,shadow:glass.boxShadow,
   shift:new DOMMatrixReadOnly(glass.transform).m41+parseFloat(glass.left)-target.offsetLeft,
   width:parseFloat(glass.width)-target.getBoundingClientRect().width}
 })
 for(const count of [3,4]){
  if(count===4)await filter.evaluate(el=>el.prepend(Object.assign(document.createElement('button'),{textContent:'全部'})))
  for(let i=0;i<count;i++){
   await filter.evaluate((el,i)=>[...el.children].forEach((b,n)=>b.classList.toggle('on',n===i)),i)
   const v=await lens()
   assert.ok(Math.abs(v.shift)<=1&&Math.abs(v.width)<=1,JSON.stringify(v))
   assert.equal(v.transition,'0s')
   assert.match(v.blur,/blur\(/)
   assert.match(v.shadow,/inset/)
   assert.equal((await style('#sheet .progressFilter button.on')).shadow,'none')
  }
 }
 await filter.locator('button').first().hover()
 await p.mouse.down()
 assert.ok(Math.abs((await lens()).shift)<=1)
 await p.mouse.up()
 await p.emulateMedia({contrast:'more'})
 assert.equal((await lens()).blur,'none')
 assert.equal((await style('#sheet .progressFilter')).blur,'none')
 await p.emulateMedia({contrast:'no-preference'})
 await p.locator('div.gradeDetail').hover()
 await plain('div.gradeDetail')
 await p.locator('button.gradeDetail').hover()
 assert.notEqual((await style('button.gradeDetail')).fill,'rgba(0, 0, 0, 0)')
 await tap('close')
 for(const width of [320,1100]){
  await p.setViewportSize({width,height:768})
  await checkBar('#tabs')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 assert.deepEqual(errors,[])
})
