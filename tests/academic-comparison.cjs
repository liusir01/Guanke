'use strict'
// Synthetic portal -> same-origin filters -> report. All requests are intercepted.
// Option IDs intentionally differ from their display labels.
const assert=require('node:assert/strict'),test=require('node:test')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core'),F=require('./fixtures.cjs')
const script=fs.readFileSync(process.env.GK_COMPARE_BRIDGE||path.join(__dirname,'../bridge/school-sync.js'),'utf8')
const formPath='/xxwcqk/xxwcqk_idxOnlb.do',reportPath='/xxwcqk/xxwcqkOnkctx.do'
const sets=[20,26,9].map((n,j)=>Array.from({length:n},(_,i)=>['示例学院'+(i+1),String(2000+i),'[2025]示例专业'+(i+1)][j]))
const picks=sets.map(a=>a.at(-1))
// These two tests run without a browser. Use the actual bridge and dispatcher
// with tiny, local DOM and native-channel stand-ins, never a real session.
for(const apple of [false,true])test((apple?'iOS':'Android')+' · 校内权限、会话过期、空结果和站外拦截分开处理',()=>{
 const vm=require('node:vm'),controller=fs.readFileSync(path.join(__dirname,'../web/sync-ui.js'),'utf8')
 const ticket='sample-ticket',phase='comparison'
 let now=1000
 const Date={now:()=>now}
 function school(text,report=false,empty=false){
  const origin=F.base
  function context(pathname,notice){
   const doc={readyState:'complete',body:{childElementCount:1,childNodes:notice?[{nodeType:3,nodeValue:notice}]:[]},
    querySelectorAll:()=>[],querySelector:()=>null,defaultView:{getComputedStyle:()=>({visibility:'visible'})}}
   return {document:doc,location:{origin,pathname}}
  }
  const page=context(formPath,report?'':text),choices=report?picks:[]
  const visible=doc=>({ownerDocument:doc,closest:()=>null,getClientRects:()=>[{}]})
  if(report){
   const result=context(reportPath,text),doc=result.document
   const frame={...visible(page.document),contentDocument:doc,contentWindow:result}
   page.document.querySelectorAll=q=>q.includes('iframe#tabIframe')?[frame]:[]
   if(empty)doc.querySelectorAll=q=>q.includes('.no-data')?[{...visible(doc),innerText:'未查询到相关记录'}]:[]
   page.__gkReadOnlySync={ticket:ticket+'-'+phase,sent:now}
  }
  const run=vm.runInNewContext(script,{...page,window:page,Date})
  const read=()=>run({ticket,phase,choices})
  const reply=read()
  if(!empty)return reply
  assert.equal(reply.type,'wait');now+=1200;return read()
 }
 function app(choices){
  const events=[],errors=[],loaded=[]
  const receive=raw=>events.push(JSON.parse(raw).cmd)
  const doc={hidden:false,addEventListener(){}}
  const g={Date,document:doc,db:{},uid:()=>ticket,addEventListener(){},setTimeout:()=>1,clearTimeout(){},
   GKStudy:require('../web/study.js'),GKStudyUI:{forget(){},loaded:(k,v)=>loaded.push(v),failed:(k,hint,code)=>errors.push({hint,code})}}
  if(apple)g.webkit={messageHandlers:{sync:{postMessage:receive}}}
  else g.GuankeDevice={sync:receive}
  g.window=g
  vm.runInNewContext(controller+'\nGKLink.init();window.link=GKLink',g)
  assert.ok(g.link.queryStudy(phase,0,0,'',choices))
  const send=reply=>g.gkSyncReport(ticket,apple?{phase,...reply}:JSON.stringify({phase,...reply}))
  return {events,errors,loaded,send}
 }
 for(const report of [false,true]){
  const refused=school('无查询权限 FORBIDDEN',report)
  assert.equal(JSON.stringify(refused),'{"type":"denied"}')
  const x=app(report?picks:[])
  x.send(refused);x.send(refused)
  assert.deepEqual(x.events,['start','finish'])
  assert.equal(x.errors.length,1);assert.equal(x.errors[0].code,'denied')
  assert.match(x.errors[0].hint,/学业对比查询权限/)
  assert.doesNotMatch(x.errors[0].hint,/校外|FORBIDDEN/)
  const expired=school('登录已过期，请重新登录。无查询权限',report)
  assert.equal(expired.type,'login')
  assert.equal(school('未登录或无访问权限',report).type,'login')
  assert.equal(school('身份认证已过期，请重新认证',report).type,'login')
  const y=app(report?picks:[])
  y.send(expired);now+=1500;y.send(expired)
  assert.deepEqual(y.events,['start','reveal'])
  assert.deepEqual(y.errors,[])
 }
 const empty=app(picks)
 empty.send(school('如无查询权限请咨询学院',true,true))
 assert.equal(empty.loaded[0].empty,true);assert.deepEqual(empty.errors,[])
 const blocked=app([])
 blocked.send({type:'blocked'});blocked.send({type:'blocked'})
 assert.deepEqual(blocked.events,['start','recover','finish'])
 assert.equal(blocked.errors[0].code,'blocked')
 for(const [stage,word] of Object.entries({menu:'菜单',form:'学业对比页面',yx:'院系',nj:'年级',zy:'专业',query:'查询按钮',frame:'培养方案页面',report:'课程明细'})){
  const failed=app(picks)
  failed.send({type:'wait',stage})
  failed.send({type:'incomplete',stage:'FORBIDDEN'})
  assert.deepEqual(failed.events,['start','finish'])
  assert.ok(failed.errors[0].hint.includes(word))
  assert.doesNotMatch(failed.errors[0].hint,/FORBIDDEN/)
 }
 const wrong=app(picks)
 wrong.send({type:'study',data:{choices:picks,step:3,plan:'其他专业人才培养方案',term:'对比学业情况',more:false,empty:true,notice:'暂无',rows:[]}})
 assert.deepEqual(wrong.loaded,[])
 assert.equal(wrong.errors[0].code,'incomplete')
})
const home=F.doc(`
 <div class="menu-one-label" onclick="area.hidden=false"><span>学籍毕业</span></div>
 <div id="area" hidden><div class="menu-two-label" onclick="group.hidden=false"><span>学业达成情况</span></div>
 <ul id="group" hidden><li class="menu-three" onclick="launch()"><span>对比学业情况</span></li></ul></div>
 <script>window.tick=1000;window.actions=[];Date.now=()=>window.tick
 function launch(){
  actions.push('open')
  const f=document.createElement('iframe')
  f.style.width='calc(100vw - 232px)'
  f.id='NEW_XSD_XJCJ_XJGL_XXWCQKLB';f.name='contentWindow';f.src='${formPath}';document.body.append(f)
 }</script>`)
const form=mode=>F.doc(`
 <style>select,dl{display:none}.layui-form-selected dl{display:block}</style>
 <div class="layui-form qz-search">
 ${mode==='collapsed'?'<button type="button" onclick="this.parentNode.querySelectorAll(&quot;.layui-form-item&quot;).forEach(n=>n.hidden=false)">展开</button>':''}
 ${['yx','nj','zy'].map((id,i)=>`
 <div class="layui-form-item qz-required" ${mode==='collapsed'?'hidden':''}><label class="layui-form-label">${['上课院系','年级','专业'][i]}</label>
 <div class="layui-input-block"><select id="${id}" name="${id}" lay-filter="${id}"></select>
 <div class="layui-unselect layui-form-select"><div class="layui-select-title">
 <input class="layui-input layui-unselect" readonly placeholder="请选择"></div><dl></dl></div></div></div>`).join('')}
 <button class="layui-btn" id="search" type="button">查询</button><button type="reset" onclick="top.actions.push('reset')">重置</button>
 </div><iframe id="tabIframe" name="tabIframe"></iframe>
 <script>
 const data=${JSON.stringify(sets)},mode=${JSON.stringify(mode)},jobs=[]
 const fields=Array.from(document.querySelectorAll('select'))
 const later=(delay,run)=>jobs.push({due:top.tick+delay,run})
 top.advance=()=>{for(const job of jobs)if(!job.done&&top.tick>=job.due){job.done=true;job.run()}}
 function populate(i,names){
  const sel=fields[i],box=sel.nextElementSibling,dl=box.querySelector('dl')
  sel.length=0;dl.replaceChildren()
  for(const [j,label] of ['请选择',...names].entries()){
   const value=j?String(i+1)+String(j).padStart(31,'0'):''
   sel.add(new Option(label,value))
   const dd=document.createElement('dd');dd.setAttribute('lay-value',value);dd.textContent=label
   if(!j)dd.className='layui-this layui-select-tips'
   dl.append(dd)
  }
 }
 fields.forEach((sel,i)=>{
  const box=sel.nextElementSibling,title=box.firstElementChild,dl=box.lastElementChild
  populate(i,!i&&mode!=='slow'?data[0]:i===2&&mode==='stale'?['旧专业']:[])
  if(mode==='mixed'||mode==='stuck'){
   if(i===1)populate(i,data[1])
   if(i===2)populate(i,['没有选项'])
  }
  if(mode==='mount'&&!i){sel.style.display='block';later(800,()=>{sel.style.display='none'})}
  if(mode==='preset'&&!i){
   sel.selectedIndex=sel.length-1
   dl.firstElementChild.classList.remove('layui-this')
   dl.lastElementChild.classList.add('layui-this')
   title.querySelector('input').value=sel.selectedOptions[0].label
  }
  if(mode==='disabled'&&i===0){sel.disabled=true;populate(0,['过时院系']);later(2700,()=>{sel.disabled=false;populate(0,data[0])})}
  if(mode==='unavailable'&&i===0)title.querySelector('input').disabled=true
  title.onclick=()=>box.classList.toggle('layui-form-selected')
  dl.onclick=e=>{
   const dd=e.target
   if(!box.classList.contains('layui-form-selected')||!dd.getAttribute('lay-value'))throw Error('invalid option')
   sel.value=dd.getAttribute('lay-value')
   dl.querySelector('.layui-this').classList.remove('layui-this');dd.classList.add('layui-this')
   box.classList.remove('layui-form-selected')
   top.actions.push(dd.textContent)
   if(mode!=='title')title.querySelector('input').value=dd.textContent
   if(i===2&&mode==='ghost')sel.selectedIndex=0
   if(mode==='mixed'||mode==='stuck'){
    if(i===0)later(650,()=>populate(2,[...data[2],'[2024]旧专业','[2023]旧专业']))
    if(i===1&&mode==='mixed')later(6450,()=>populate(2,data[2]))
   }else if(i<2)later(mode==='stale'&&i===1?3250:400,()=>populate(i+1,data[i+1]))
  }
 })
 if(mode==='slow')later(3800,()=>populate(0,data[0]))
 document.getElementById('search').onclick=()=>{
  if(fields.some((sel,i)=>!sel.value||sel.selectedOptions[0].label!==data[i].at(-1)))throw Error('wrong choice')
  top.actions.push('query')
  document.querySelector('#tabIframe').src='${reportPath}'
 }
 </script>`)
const total=F.doc(`<div class="mod-curriculum-system"><div class="mod-total-area">
 <div class="total-list"><div class="list-header-tr">${['课程体系','要求学分','已修学分','正修读学分','还需学分'].map(v=>
 '<div class="header-th"><span class="header-th-cell">'+v+'</span></div>').join('')}</div>
 ${Array.from({length:7},(_,j)=>'<div class="list-tr">'+(j===6?['合计','60','30','12','18']:['示例体系'+(j+1),'10','5','2','3']).map((v,i)=>
 '<div class="list-td"><div class="list-td-cell'+(i?'':' jClass-item')+'">'+v+'</div></div>').join('')+'</div>').join('')}
 </div></div></div>`,'示例专业9人才培养方案')
for(const engine of process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit']){
 test(engine+' · 学业对比同源菜单、联动、查询和渲染',async t=>{
  const ios=engine==='webkit'
  const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
  t.after(()=>browser.close())
  const ctx=await browser.newContext({serviceWorkers:'block',offline:!ios,viewport:{width:390,height:844}})
  await ctx.route('**/*',r=>r.abort())
  const school=await ctx.newPage(),app=await ctx.newPage(),errors=[]
  let mode,requests,seq=0,landing=''
  school.on('pageerror',err=>errors.push(err.message))
  app.on('pageerror',err=>errors.push(err.message))
  await school.route('**/*',r=>{
   const url=r.request().url()
   requests.push(url)
   if(mode==='abort'&&url===F.base+formPath)return r.abort()
   if(url===F.base+'/'||url===F.base+'/?elsewhere')return r.fulfill({body:'<!doctype html>'+landing,contentType:'text/html;charset=utf-8'})
   const body=url===F.home?home:url===F.base+formPath?(mode==='blank'?F.doc(''):form(mode)):url===F.base+reportPath?total:null
   if(!body||r.request().method()!=='GET'){errors.push(url);return r.abort()}
   return r.fulfill({body,contentType:'text/html;charset=utf-8'})
  })
  const main=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
  await app.route('**/*',r=>r.request().url().startsWith(main.slice(0,-10))?r.continue():r.abort())
  await app.addInitScript(ios=>{
   window.calls=[]
   const sync=s=>calls.push(JSON.parse(s)),layout=s=>window.ui=JSON.parse(s)
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,layout,theme(){},preview(){}}
  },ios)
  await app.goto(main);await F.enterTable(app,'ui')
  async function read(req,scenario){
   mode=scenario;requests=[]
   await school.goto(F.home)
   let reply,delay=0
   for(let i=0;i<100;i++){
    reply=await school.evaluate('tick+='+delay+';window.advance?.();'+script+'('+JSON.stringify(req)+')')
    if(reply.type!=='wait')break
    delay=Math.max(55,Math.min(750,reply.after||215))
    if(school.frames().length<2||requests.length===3&&school.frames().every(f=>!f.url().endsWith(reportPath)))await school.waitForTimeout(15)
   }
   const {actions,tick}=await school.evaluate(()=>({actions,tick}))
   t.diagnostic(JSON.stringify({scenario,step:req.choices.length,type:reply.type,ms:tick-1000,actions}))
   if(scenario==='blank'||scenario==='abort'){
    assert.deepEqual(actions,['open'])
    assert.equal(reply.type,'emptyComparison')
    assert.deepEqual(requests,[F.home,F.base+formPath])
    return reply
   }
   if(scenario==='ghost'||scenario==='stuck'||scenario==='unavailable'){
    assert.equal(reply.type,scenario==='unavailable'?'incomplete':'invalid')
    if(scenario!=='unavailable')assert.equal(reply.reselect,scenario==='ghost'?2:1)
    assert.deepEqual(actions,['open',...req.choices])
    assert.equal(requests.length,2)
    assert.deepEqual(errors,[])
    return reply
   }
   assert.equal(reply.type,'study')
   const inner=school.frames().find(f=>f.url().endsWith(formPath))
   assert.ok(inner&&await inner.evaluate(()=>innerWidth)>=1024,'the comparison frame needs a usable width on phones')
   const step=req.choices.length
   assert.deepEqual(actions,['open',...req.choices,...step===3?['query']:[]])
   assert.deepEqual(requests,[F.home,F.base+formPath,...step===3?[F.base+reportPath]:[]])
   if(step<3)assert.deepEqual(reply.data.rows.map(n=>n.name),sets[step])
   else{
    assert.equal(reply.data.rows.length,7)
    assert.equal(reply.data.rows.at(-1).need,'60')
   }
   assert.deepEqual(errors,[])
   return reply
  }
  const tap=code=>app.evaluate(([ios,code])=>gkNativeEvent(ios?JSON.stringify(['do',code,'']):['do',code,'']),[ios,code])
  const deliver=(req,reply)=>app.evaluate(([ticket,result,ios])=>gkSyncReport(ticket,ios?result:JSON.stringify(result)),[req.ticket,{phase:req.phase,...reply},ios])
  await t.test('按真实数量点选最后一项，跨两层 iframe 查询并显示汇总',async()=>{
   await tap('tab:school')
   for(const action of ['allServices','schoolGroup:graduation','study:comparison']){
    const shown=await app.evaluate(action=>JSON.stringify(ui.modal?.rows||ui.rows).includes(JSON.stringify(action)),action)
    assert.equal(shown,true,action+' should be offered')
    await tap(action)
   }
   for(let i=0;i<=3;i++){
    const req=await app.evaluate(()=>calls.filter(c=>c.cmd==='start').at(-1))
    assert.equal(req.phase,'comparison')
    assert.deepEqual(req.choices,picks.slice(0,i))
    // Wait on the coordinator's timer, not an animation frame in a separate
    // window (headless WebKit can defer painting a background page).
    await app.waitForFunction(ticket=>calls.some(c=>c.cmd==='poll'&&c.ticket===ticket),req.ticket,{polling:50,timeout:12000})
    const poll=await app.evaluate(()=>calls.filter(c=>c.cmd==='poll').at(-1))
    assert.deepEqual(poll.choices,req.choices)
    const reply=await read(poll,'normal')
    await deliver(req,reply)
    const rows=await app.evaluate(()=>ui.modal.rows)
    if(i<3){
     const options=rows.find(n=>n.choices?.[0]?.action==='comparePick:0')
     assert.equal(options.type,i===1?'tools':'commands')
     assert.deepEqual(options.choices.map(x=>x.title),sets[i])
     await tap(options.choices.at(-1).action)
    }else{
     assert.match(JSON.stringify(rows),/示例体系6/)
     assert.match(JSON.stringify(rows),/正修读/)
     assert.match(JSON.stringify(rows),/示例专业9人才培养方案/)
    }
   }
  })
  for(const [scenario,step,name] of [['slow',0,'院系延迟 3.8 秒挂载'],['stale',2,'专业保留旧值 3.25 秒'],['title',3,'选中标记和原生选择一致，标题暂未回填']]){
   await t.test(name,()=>read({ticket:'demo-'+(++seq),phase:'comparison',choices:picks.slice(0,step)},scenario))
  }
  for(const [scenario,step,name] of [
   ['mixed',2,'年级联动超过六秒，忽略没有选项和临时跨年级列表'],
   ['mixed',3,'即使旧列表包含同名专业也等正确年级到达才查询'],
   ['stuck',2,'学校持续返回混合年级，回到年级而不提交'],
   ['ghost',3,'专业标题未清、底层已取消时禁止查询'],
   ['disabled',0,'学校下拉框已禁用、外层仍可见时不取旧选项'],
   ['unavailable',0,'首个筛选一直不可用时结束等待'],
   ['mount',0,'系统下拉框和自定义下拉框短暂共存时等待挂载'],
   ['preset',1,'院系默认已选而年级尚未加载时触发一次联动'],
   ['collapsed',0,'首个院系也折叠时只展开学校的查询表单']
  ])await t.test(name,()=>read({ticket:'case-'+(++seq),phase:'comparison',choices:picks.slice(0,step)},scenario))
  await t.test('空白同源根页面可恢复，重定向、登录、非空内容与参数地址不能触发恢复',async()=>{
   for(const [suffix,body,type] of [['/','','emptyHome'],['/','<main>学生服务</main>','wait'],['/','<meta http-equiv="refresh" content="3600">','wait'],['/?elsewhere','','wait'],['/','<input type="password">','wait']]){
    landing=body;requests=[]
    await school.goto(F.base+suffix)
    const command=script+'('+JSON.stringify({phase:'comparison',ticket:'landing'+(++seq),choices:[]})+')'
    assert.equal((await school.evaluate('window.testClock=1000;Date.now=()=>testClock;'+command)).type,'wait')
    assert.equal((await school.evaluate('testClock=5000;'+command)).type,type)
    assert.deepEqual(requests,[F.base+suffix])
   }
  })
  await t.test('初次子页面请求中断或空白，只重进一次固定主页',async()=>{
   await tap('studyRefresh')
   const req=await app.evaluate(()=>calls.filter(c=>c.cmd==='start').at(-1))
   await deliver(req,await read(req,'abort'))
   const commands=()=>app.evaluate(ticket=>calls.filter(c=>c.ticket===ticket).map(c=>c.cmd),req.ticket)
   assert.ok((await commands()).includes('recover'))
   await deliver(req,await read(req,'blank'))
   const queue=await commands()
   assert.equal(queue.filter(c=>c==='recover').length,1)
   assert.equal(queue.at(-1),'finish')
   assert.deepEqual(errors,[])
  })
 })
}
