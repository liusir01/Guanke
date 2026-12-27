'use strict'
// Only generated fixtures. No network, real timers, credentials or account data.
// Virtual time mirrors the study poll delays in web/sync-ui.js. Count expensive
// DOM reads rather than wall time so a slow CI worker cannot change the verdict.
const assert=require('node:assert/strict')
const test=require('node:test')
const path=require('node:path')
const fs=require('node:fs')
const pw=require('playwright-core')
const Q=require('./query-pages.cjs'),F=require('./fixtures.cjs')
const script=fs.readFileSync(path.join(__dirname,'../bridge/school-sync.js'),'utf8')
const compare='/xxwcqk/xxwcqk_idxOnlb.do'
const picks=['示例院系','2026','[2026]示例专业']
const filters=F.doc('<div class="layui-form qz-search">'+['上课院系','年级','专业'].map((name,i)=>
 '<div class="layui-form-item qz-required" '+(i===2?'hidden':'')+'><label class="layui-form-label">'+name+'</label>'+
 '<div class="layui-form-select"><div class="layui-select-title"><input type="text" readonly placeholder="请选择"></div>'+
 '<dl hidden><dd>'+[picks[0],'旧年级','旧专业'][i]+'</dd></dl></div></div>').join('')+
 '<button id="expand" type="button">展开</button><button id="query" type="button">查询</button></div>'+
 '<iframe id="tabIframe" src="'+Q.moduleDetail+'"></iframe>')
const totals=F.doc('<div class="total-list"><div class="list-header-tr">'+
 ['课程体系','要求学分','已修学分','正修读学分','还需学分'].map(t=>'<div class="header-th">'+t+'</div>').join('')+
 '</div><div class="list-tr">'+['旧结果','3','0','0','3'].map(t=>'<div class="list-td">'+t+'</div>').join('')+'</div></div>')

// This whole driver runs in one JS turn to exercise queued, undelivered DOM mutations.
function simulate(run,scenario,opts,choices){
 const counts={td:0,dd:0,courses:0},taps=[],events=[],rows=[]
 const queryAll=Element.prototype.querySelectorAll
 Element.prototype.querySelectorAll=function(sel){
  if(sel==='td')counts.td++
  if(sel==='dl dd')counts.dd++
  if(sel==='.sub-table .list-tr')counts.courses++
  return queryAll.call(this,sel)
 }
 let tick=1000,since=tick,polls=0
 Date.now=()=>tick
 const $=q=>document.querySelector(q)
 const due=(ms,fn)=>events.push({at:tick+ms,fn})
 if(opts.phase==='grade'){
  $('button').onclick=()=>{taps.push('query');draw(1)}
  $('#advance').onclick=()=>{
   taps.push('next')
   due(420,()=>draw(2))
  }
  if(scenario==='rewrite')due(150,()=>{$('#tbody td[data-field="zcjstr"] a').firstChild.data='91'})
 }
 if(opts.phase==='classroom'){
  $('button').onclick=()=>{
   taps.push('query')
   if(scenario!=='staleRoom')refresh()
   if(scenario==='lateRoom')due(1090,()=>{$('#grid tr:last-child td div').className='locked'})
  }
 }
 if(opts.phase==='completion'){
  const line=$('.sub-table .list-tr')
  for(let i=1;i<120;i++)line.parentNode.append(line.cloneNode(true))
  if(scenario==='changed')due(100,()=>{line.firstElementChild.firstChild.data='更新后的课程'})
  if(scenario==='login')due(100,()=>{const input=document.createElement('input');input.type='password';document.body.append(input)})
  if(scenario==='fallback')window.MutationObserver=undefined
 }
 if(opts.phase==='comparison'){
  const fields=[...document.querySelectorAll('.qz-required')]
  $('#expand').onclick=()=>{taps.push('expand');fields[2].hidden=!fields[2].hidden}
  fields.forEach((field,i)=>{
   const input=field.querySelector('input'),list=field.querySelector('dl')
   input.onclick=()=>{list.hidden=false}
   list.onclick=e=>{
    input.value=e.target.textContent
    taps.push(input.value)
    list.hidden=true
    if(i===2)return
    const child=fields[i+1].querySelector('dd')
    // Layui can rebuild dd while its text is still from the old selection.
    if(scenario==='repaint')child.replaceWith(child.cloneNode(true))
    due(scenario==='instant'?10:1680,()=>{fields[i+1].querySelector('dd').firstChild.data=choices[i+1]})
   }
  })
  $('#query').onclick=()=>{
   taps.push('query')
   const old=$('iframe').contentDocument.querySelector('.list-tr'),fresh=old.cloneNode(true)
   fresh.firstChild.textContent='新结果'
   due(420,()=>old.replaceWith(fresh))
  }
 }
 let reply
 while(polls++<60){
  for(const event of events)if(!event.done&&tick>=event.at){event.done=true;event.fn()}
  reply=run(opts)
  if(reply.type==='study'){
   rows.push(...reply.data.rows)
   if(!reply.data.more)break
   opts.page=(opts.page||0)+1;opts.seen=rows.length;since=tick;tick+=60
   continue
  }
  if(reply.type!=='wait'||scenario==='staleRoom'&&tick>=3000)break
  const age=tick-since
  const fallback=opts.phase==='grade'?(age<3800?165:age<9500?310:640):age<2600?215:420
  tick+=Number.isFinite(reply.after)?Math.max(55,Math.min(750,reply.after)):fallback
 }
 return {type:reply.type,rows,week:reply.data?.week,taps,polls,ms:tick-1000,counts,live:window.__gkReadOnlySync?.scans?.size||0}
}

for(const engine of ['chromium','webkit'])test(engine+' · 同步观测和稳定读取',async t=>{
 const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 try{
  const ctx=await browser.newContext({serviceWorkers:'block',offline:engine!=='webkit'})
  await ctx.route('**/*',route=>route.abort())
  const page=await ctx.newPage()
  let current,html,ticket=0
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/*',route=>{
   const url=route.request().url()
   const body=url===F.base+current?html:url===F.base+Q.moduleDetail?totals:null
   if(!body||route.request().method()!=='GET'){errors.push(url);return route.abort()}
   return route.fulfill({contentType:'text/html;charset=utf-8',body})
  })
  async function check(phase,scenario,args={},expected='study'){
   current=phase==='completion'?Q.moduleDetail:phase==='comparison'?compare:Q.routes[phase][3]
   html=phase==='completion'?Q.modules:phase==='comparison'?filters:Q.page(phase,'long')
   await page.goto(F.base+current)
   const result=await page.evaluate('('+simulate+')('+script+','+JSON.stringify(scenario)+','+
    JSON.stringify({phase,ticket:++ticket,...args})+','+JSON.stringify(picks)+')')
   const {type,rows,polls,ms,counts,live}=result
   t.diagnostic(JSON.stringify({phase,scenario,polls,ms,counts}))
   assert.equal(type,expected)
   if(type!=='wait')assert.equal(live,0)
   assert.doesNotMatch(JSON.stringify(rows),/旧年级|旧专业|旧结果|FORBIDDEN/)
   return result
  }
  await t.test('翻页时先等页码，确认轮无需再逐行查 td，成绩文本变更后重新确认',async()=>{
   for(const scenario of ['grade','rewrite']){
    const r=await check('grade',scenario)
    assert.deepEqual(r.taps,['query','next'])
    assert.deepEqual(r.rows.map(row=>row.name),Array.from({length:29},(_,i)=>'模拟课程'+(i+1)))
    assert.equal(r.rows[0].score,scenario==='rewrite'?'91':'89')
    assert.ok(r.counts.td<=(scenario==='rewrite'?49:29))
   }
  })
  await t.test('切周仍须换表和稳定 360 ms，旧表不可用，迟到的占用状态必须计入',async()=>{
   const r=await check('classroom','rooms',{week:18})
   assert.equal(r.week,18)
   assert.equal(r.rows.at(-1).marks,'0'.repeat(42))
   assert.ok(r.ms>=1300&&r.ms<=1400&&r.polls<=4&&r.counts.td===8)
   const late=await check('classroom','lateRoom',{week:18})
   assert.equal(late.rows.at(-1).marks,'1'+'0'.repeat(41))
   assert.ok(late.ms>=1450)
   const stale=await check('classroom','staleRoom',{week:18},'wait')
   for(const sample of [r,late,stale])assert.deepEqual(sample.taps,['query'])
  })
  await t.test('大表只解析一次，文字重绘、登录中断和无观察器时安全重读',async()=>{
   const r=await check('completion','progress')
   assert.equal(r.rows[0].courses.length,120)
   assert.equal(r.counts.courses,2)
   assert.equal((await check('completion','changed')).rows[0].courses[0].name,'更新后的课程')
   assert.deepEqual((await check('completion','fallback')).rows,r.rows)
   await check('completion','login',{},'login')
  })
  await t.test('三级联动即时展开、延迟刷新、旧项克隆重绘和同一 iframe 更新',async()=>{
   for(const scenario of ['instant','delayed','repaint']){
    const list=await check('comparison',scenario,{choices:picks.slice(0,2)})
    assert.deepEqual(list.taps,['expand',...picks.slice(0,2)])
    assert.deepEqual(list.rows,[{name:picks[2]}])
    const report=await check('comparison',scenario,{choices:picks})
    assert.deepEqual(report.taps,['expand',...picks,'query'])
    assert.equal(report.rows[0].name,'新结果')
    if(scenario==='instant')assert.ok(list.polls<=5&&report.polls<=9)
    else assert.ok(list.ms>=3360&&report.ms>=3360)
    // Repainting both dependent lists requires one extra validation each.
    assert.ok(report.counts.dd<=(scenario==='repaint'?13:11))
   }
  })
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
