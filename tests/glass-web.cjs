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
   color:css.color,pointer:css.pointerEvents,transform:css.transform}
 },pseudo)
 const bar=await style('#tabs')
 assert.match(bar.blur,/blur\(.+saturate\(/)
 const checkBar=async(selector,part=null)=>{
  const value=await style(selector,part)
  assert.equal(value.blur,bar.blur,selector)
  if(part)assert.equal(value.pointer,'none',selector)
 }
 await checkBar('.homeHead','::before')
 assert.equal((await style('.homeHead','::before')).shadow,bar.shadow)
 for(const selector of ['.homeSync','.homeHead .icon','.homeAll','.homeNew'])assert.match((await style(selector)).shadow,/inset/,selector)
 const add=p.locator('.homeNew')
 await add.hover()
 const normal=await style('.homeNew')
 await p.mouse.down()
 const down=await style('.homeNew')
 assert.notEqual(down.shadow,normal.shadow)
 assert.equal(down.transform,'none')
 await p.mouse.up()
 await checkBar('#sheet')
 await checkBar('#sheet .sheethead')
 assert.match((await style('#sheet select')).image,/gradient/)
 assert.match((await style('#sheet [type=submit]')).shadow,/inset/)
 await tap('close');await tap('settings')
 await tap('theme:dark')
 assert.notEqual((await style('#tabs')).fill,bar.fill)
 assert.notEqual((await style('#sheet .segment .on')).fill,(await style('#sheet .segment button:not(.on)')).fill)
 await p.emulateMedia({contrast:'more'})
 for(const selector of ['#sheet','#sheet .sheethead','#tabs','.homeNew']){
  assert.equal((await style(selector)).blur,'none',selector)
 }
 assert.match((await style('#tabs')).fill,/^rgb\(/)
 await p.emulateMedia({contrast:'no-preference'})
 await tap('close');await tap('tab:school')
 await checkBar('.pagehead','::before')
 await tap('tab:table')
 await checkBar('.weekHead','::before')
 await checkBar('#board .days')
 assert.equal((await style('#board .course')).blur,'none')
 await p.locator('#board .course').first().click()
 await checkBar('#sheet .sheethead')
 assert.equal((await style('#sheet .line')).blur,'none')
 await tap('close');await tap('weeks')
 assert.notEqual((await style('.gridWeeks .chosen')).image,(await style('.gridWeeks button:not(.chosen)')).image)
 await tap('close');await tap('weekImage')
 await checkBar('.pictureSave')
 assert.equal((await style('#weekPrint')).blur,'none')
 assert.ok(await p.locator('#weekPrint').evaluate(canvas=>canvas.width>0&&canvas.height>0))
 await tap('close')
 for(const width of [320,1100]){
  await p.setViewportSize({width,height:768})
  await checkBar('#tabs')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 assert.deepEqual(errors,[])
})
