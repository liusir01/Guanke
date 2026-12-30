'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright-core')
const {home,form,report,pages,choices}=require('./comparison-school.cjs')
const {base}=require('./fixtures.cjs'),S=require('../web/study.js')
const script=fs.readFileSync(path.join(__dirname,'../bridge/school-sync.js'),'utf8')
for(const engine of process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit']){
 test(engine+' · 学业对比表单与培养方案归属',async t=>{
  const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
  t.after(()=>browser.close())
  const ctx=await browser.newContext({serviceWorkers:'block',offline:engine==='chromium',viewport:{width:390,height:844}})
  const page=await ctx.newPage(),errors=[]
  let fixture,seq=0
  page.on('pageerror',e=>errors.push(e.message))
  await ctx.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin!==base||!fixture[url.pathname]||r.request().method()!=='GET'){errors.push('unexpected request');return r.abort()}
   return r.fulfill({body:fixture[url.pathname],contentType:'text/html;charset=utf-8'})
  })
  async function run(changes={},step=3){
   fixture={...pages,...changes}
   await page.goto(base+home)
   await page.evaluate(()=>{
    let time=1000
    const tasks=[]
    Date.now=()=>time
    window.later=(delay,run)=>tasks.push({at:time+delay,run})
    window.advance=()=>{time+=250;for(const task of tasks)if(!task.done&&task.at<=time){task.done=true;task.run()}}
   })
   const args={ticket:'sample-'+(++seq),phase:'comparison',choices:choices.slice(0,step)}
   let result
   for(let i=0;i<125;i++){
    result=await page.evaluate('advance();'+script+'('+JSON.stringify(args)+')')
    if(result.type!=='wait')break
    if(!page.frames().some(f=>f.url()===base+form)||step===3&&!page.frames().some(f=>f.url()===base+report))await page.waitForTimeout(6)
   }
   const actions=await page.evaluate(()=>window.actions)
   assert.deepEqual(errors,[])
   assert.doesNotMatch(JSON.stringify(result),/school-only-|PRIVATE|旧专业/)
   if(result.type==='study')assert.ok(S.valid('comparison',result.data))
   t.diagnostic(JSON.stringify({step,actions,type:result.type,rows:result.data?.rows.length}))
   return {result,actions}
  }
  await t.test('院系、年级、专业按学校标签依次选择，保留重名汇总、空明细与计划外',async()=>{
   for(let step=0;step<=3;step++){
    const {result,actions}=await run({},step)
    assert.equal(result.type,'study')
    assert.deepEqual(actions,['open',...choices.slice(0,step),...step===3?['query']:[]])
    if(step!==3){assert.equal(result.data.rows.at(-1).name,choices[step]);continue}
    assert.equal(result.data.plan,'广播电视学人才培养方案')
    assert.deepEqual(result.data.rows.map(x=>[x.name,x.need,x.courses.length]),[
     ['通识','2',0],['通识','3',0],['专业基础','3',1],['合计','8',0],
     ['通识 · 课程明细','',1],['选修 · 课程明细','',0],['计划外 · 课程明细','',1]
    ])
    assert.equal(result.data.rows[5].status,'暂无课程明细')
    assert.equal(result.data.rows[2].courses[0].degree,'否')
   }
  })
  await t.test('学校改用行内文字，按同一查询表单内的三个固定 ID 配对',async()=>{
   const {result}=await run({[form]:pages[form].replaceAll('<label ','<span ').replaceAll('</label>','</span>')})
   assert.equal(result.type,'study')
  })
  await t.test('原生和可见列表不同步期间不收旧项',async()=>{
   const edited=pages[form].replace('if(i===1)top.later(650',`
    if(i===1){
     fill(2,['[2025]旧专业'])
     fields[2].options[1].textContent='[2025]示例专业'
    }
    if(i===1)top.later(2650`)
   const {result}=await run({[form]:edited},2)
   assert.equal(result.type,'study')
   assert.equal(result.data.rows.at(-1).name,choices[2])
  })
  await t.test('汇总和第一组先返回，完整明细在 2 秒后挂载',async()=>{
   const staged=pages[report].replace('</body>',`<script>
    const groups=Array.from(document.querySelectorAll('.mod-item-detail')).slice(1)
    groups.forEach(g=>g.remove())
    top.later(2000,()=>document.querySelector('.mod-curriculum-system').append(...groups))
   </script></body>`)
   const {result}=await run({[report]:staged})
   assert.equal(result.type,'study')
   assert.equal(result.data.rows.flatMap(x=>x.courses).length,3)
  })
  await t.test('专业标题不符不采信，查询后选择被重置也不能沿用旧结果',async()=>{
   for(const change of [
    {[report]:pages[report].replaceAll('广播电视学人才培养方案','其他专业人才培养方案')},
    {[report]:pages[report].replaceAll('广播电视学人才培养方案','[2024]广播电视学人才培养方案')},
    {[form]:pages[form].replace("top.actions.push('query')","top.actions.push('query');fields[2].selectedIndex=0")}
   ]){
    const {result,actions}=await run(change)
    assert.equal(result.type,'invalid');assert.equal(result.reselect,2)
    if(change[report])assert.equal(result.stage,'identity')
    assert.equal(actions.filter(x=>x==='query').length,1)
   }
  })
  await t.test('结果 iframe 导航过程中外层表单重载，不重放查询',async()=>{
   const change=pages[form].replace("top.actions.push('query')","top.actions.push('query');if(top.actions.filter(x=>x==='query').length===1){location.reload();return}")
   const {result,actions}=await run({[form]:change})
   assert.equal(result.type,'incomplete')
   assert.equal(result.stage,'frame')
   assert.equal(actions.filter(x=>x==='query').length,1)
  })
 })
}
