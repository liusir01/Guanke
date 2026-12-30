'use strict'
// Standalone UI contract check. School, course and department records are synthetic.
// The actual bridge and rendered table shapes are tested in academic-bridge.cjs.
const assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const S=require('../web/study.js')
function sample(c){
 const body={term:'校内示例',more:false},phase=c.phase
 const row=entry=>({...body,rows:[entry]})
 const none=notice=>({...body,rows:[],empty:true,notice})
 if(phase==='record')return {...body,rows:[{name:'院系',value:'测试学院'},{name:'专业',value:'数字媒体技术'},{name:'班级',value:'示例 1 班'},{name:'学制',value:'四年'}]}
 if(phase==='verify')return row({name:'院系',status:'审核通过',when:'2026-09-01'})
 if(phase==='status')return row({name:'院系调整',before:'甲学院 · 示例甲班',after:'乙学院 · 示例乙班'})
 if(phase==='graduation')return {...row({name:'培养层次',value:'本科'}),notice:'毕业生信息核对时间未到'}
 if(phase==='progress')return none('不是当前毕业届别或不在查询时间范围内')
 if(phase==='conclusion'){
  const group=c.week||1
  const core=group===2?none('本组暂无课程'):row({name:['数据结构','','工程训练','模拟电子技术'][group-1],code:'SAMPLE',term:'2026-2027-1',credit:'3',score:group===4?'':'88',attr:'必修',nature:'专业课',hours:'48',group:'示例体系'})
  return {...core,group,verdict:'',degree:''}
 }
 if(phase!=='comparison')throw new Error('unsupported phase')
 const choices=c.choices,step=choices.length
 const options=[['测试学院','示例实验学院','现代设计学院','国际交流学院','工程技术学院','数字创意学院'],['2026','2025'],['[2025]数字媒体技术','[2025]数字媒体技术（实验班）']]
 if(step<3)return {...body,step,choices,rows:options[step].map(name=>({name}))}
 const course={name:'数据结构',code:'SAMPLE102',status:'通过',term:'2025-2026-2',credit:'3',score:'88',attr:'必修',degree:'是',nature:'专业课'}
 return {...body,step,choices,rows:[
  {name:'通识教育',need:'28',got:'20',taking:'4',left:'4',status:'',courses:[]},
  {name:'专业基础',need:'40',got:'24',taking:'8',left:'8',status:'',courses:[course]},
  {name:'专业必修',need:'36',got:'12',taking:'6',left:'18',status:'',courses:[]},
  {name:'专业选修',need:'16',got:'4',taking:'4',left:'8',status:'',courses:[]},
  {name:'实践教学',need:'20',got:'10',taking:'0',left:'10',status:'',courses:[]},
  {name:'合计',need:'140',got:'70',taking:'22',left:'48',status:'',courses:[]}
 ]}
}
const academic=['record','verify','status','graduation','progress','conclusion','comparison']
const choices=['测试学院','2025','[2025]数字媒体技术']
for(const phase of academic){
 const data=sample({phase,week:1,choices:[]})
 assert.ok(S.valid(phase,data),phase)
 assert.equal(S.valid(phase,{...data,rows:[{name:'额外列',studentId:'FORBIDDEN'}]}),false)
}
assert.ok(S.valid('comparison',sample({phase:'comparison',choices})))
assert.equal(S.valid('comparison',{...sample({phase:'comparison',choices}),step:1}),false)
assert.equal(S.valid('record',{term:'校内',rows:[{name:'身份证号',value:'FORBIDDEN'}]}),false)
for(const x of [[''],['<a>'],['测试\n选项'],['a'.repeat(91)],['a','b','c','d'],[' 年级'],['年\x85级'],Array(1),null])assert.equal(S.validChoices(x),false)
async function test(engine){
 const ios=engine==='webkit',issues=[]
 const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 try{
  const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
  const ctx=await browser.newContext({serviceWorkers:'block',timezoneId:'Asia/Shanghai'})
  const p=await ctx.newPage()
  await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  p.on('pageerror',e=>issues.push(e.message))
  await p.addInitScript(ios=>{
   window.calls=[];window.links=[]
   const sync=s=>window.calls.push(JSON.parse(s)),layout=s=>window.ui=JSON.parse(s),school=s=>window.links.push(s)
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage:school},dock:{postMessage(){}}}}})
   else window.GuankeDevice={sync,layout,school,theme(){},preview(){}}
  },ios)
  await p.goto(home);await require('./fixtures.cjs').enterTable(p,'ui')
  const model=async()=>p.evaluate(()=>window.ui)
  const flatten=rows=>rows.flatMap(r=>[r,...flatten(r.choices||[])])
  const nodes=async()=>{const m=await model();assert.ok(!m.fault);return flatten(m.modal?.rows||m.rows)}
  const visible=async title=>(await nodes()).some(r=>[r.title,r.sub,r.value].some(t=>String(t||'').includes(title)))
  const emit=async(cmd,key='',value='')=>p.evaluate(([ios,a])=>gkNativeEvent(ios?JSON.stringify(a):a),[ios,[cmd,String(key),value]])
  async function tap(action){
   if(!['tab:school','tab:me','close'].includes(action)){
    const entry=(await nodes()).find(r=>r.action===action)
    assert.ok(entry,action+' should be visible')
    assert.ok(entry.symbol&&entry.glyph,'icon '+action)
   }
   await emit('do',action)
  }
  const starts=async()=>p.evaluate(()=>calls.filter(c=>c.cmd==='start'))
  async function read(action,phase,expectations={}){
   const before=(await starts()).length
   if(action.startsWith('study:')){
    assert.ok(!(await model()).modal,'start from school home')
    assert.equal((await model()).tab,'school')
    assert.ok(!(await nodes()).some(r=>r.action===action),'no duplicate on home')
    assert.equal((await nodes()).filter(r=>r.action==='schoolGroup:graduation').length,1,'one direct entry to student affairs')
    await tap('allServices')
    const directory=(await model()).modal
    assert.equal(directory.title,'全部服务')
    assert.equal(directory.back,false)
    assert.ok(directory.rows.some(r=>r.input==='search'))
    await tap('schoolGroup:graduation')
    assert.equal((await model()).modal.title,'学籍与毕业')
    assert.equal((await model()).modal.back,true)
   }
   await tap(action)
   const history=await starts();assert.equal(history.length,before+1)
   const req=history.at(-1);assert.equal(req.phase,phase)
   for(const [key,value] of Object.entries(expectations))assert.deepEqual(req[key],value)
   const data=sample(req);assert.ok(S.valid(phase,data))
   await p.evaluate(([ticket,phase,data,ios])=>{
    const reply={phase,type:'study',data}
    window.gkSyncReport(ticket,ios?reply:JSON.stringify(reply))
   },[req.ticket,phase,data,ios])
   assert.equal((await nodes()).filter(r=>r.type==='loading').length,0)
   const result=await nodes()
   assert.equal(result.filter(r=>r.action==='studyRefresh').length,1)
   assert.ok(!result.some(r=>r.action==='studyClear'||r.title?.includes('退出教务账号后清除查询记录')))
   assert.equal(result.filter(r=>r.action==='studySource').length,data.rows.length?0:1)
  }
  async function leaveQuery(){
   assert.equal((await model()).modal.back,true)
   await emit('back')
   const parent=(await model()).modal
   assert.equal(parent.title,'学籍与毕业')
   assert.equal(parent.back,true)
   await emit('back')
   const directory=(await model()).modal
   assert.equal(directory.title,'全部服务')
   assert.equal(directory.back,false)
   assert.ok((await nodes()).some(r=>r.action==='schoolGroup:graduation'))
   await tap('close')
   assert.equal((await model()).modal,null)
   assert.equal((await model()).tab,'school')
  }
  async function clearQueries(){
   await leaveQuery()
   await tap('tab:me')
   await tap('centerPrivacy')
   await tap('centerClearQueries')
   assert.equal((await model()).modal,null)
   await tap('tab:school')
  }
  await tap('tab:school')
  for(const [phase,text] of Object.entries({record:'数字媒体技术',verify:'审核通过',status:'示例乙班',graduation:'毕业生信息核对时间未到',progress:'不在查询时间'})){
   await read('study:'+phase,phase);assert.ok(await visible(text),phase)
   if(phase==='record'){
    const facts=(await nodes()).find(x=>x.type==='facts')
    assert.deepEqual(facts.choices.map(x=>[x.title,x.value]),[['院系','测试学院'],['专业','数字媒体技术'],['班级','示例 1 班'],['学制','四年']])
   }
   if(phase==='progress')assert.ok((await nodes()).some(x=>x.type==='warning'&&x.title.includes('不在查询时间')))
   await leaveQuery()
  }
  await read('study:conclusion','conclusion',{week:1})
  assert.ok(await visible('学校尚未公布'));assert.ok(await visible('数据结构'))
  for(const [n,word] of [[2,'本组暂无课程'],[3,'工程训练'],[4,'模拟电子技术'],[1,'数据结构']]){
   await read('graduateGroup:'+n,'conclusion',{week:n});assert.ok(await visible(word))
  }
  await leaveQuery()
  await read('study:comparison','comparison',{choices:[]})
  const search=(await nodes()).find(n=>n.input==='search')
  assert.equal(search.title,'搜索上课院系')
  assert.equal(search.title,search.sub)
  await emit('field',search.id,'创意')
  await p.waitForFunction(()=>ui.modal.rows.some(r=>r.type==='commands'&&r.choices.length===1))
  assert.ok(await visible('数字创意学院'));assert.equal(await visible('工程技术学院'),false)
  await emit('field',search.id,'')
  await p.waitForFunction(()=>ui.modal.rows.some(r=>r.type==='commands'&&r.choices.length===6))
  await read('comparePick:0','comparison',{choices:choices.slice(0,1)})
  await read('comparePick:1','comparison',{choices:choices.slice(0,2)})
  assert.ok(await visible('实验班'))
  await read('comparePick:0','comparison',{choices})
  assert.ok(await visible('正修读'));assert.ok(await visible('专业基础'))
  assert.ok(await visible('未修'));assert.equal(!!(await visible('还需')),false)
  assert.ok((await nodes()).some(r=>r.type==='figure'))
  const courseGroup=(await nodes()).find(r=>r.title==='专业基础'&&r.action)
  await tap(courseGroup.action);assert.ok(await visible('数据结构'));assert.ok(await visible('成绩 88'))
  const count=(await starts()).length
  await emit('back');assert.ok(await visible('实验班'));assert.equal((await starts()).length,count)
  await tap('compareEdit:0');assert.ok(await visible('选择上课院系'))
  await clearQueries()
  await read('study:comparison','comparison',{choices:[]})
  // A child can vanish while the school is rebuilding the next menu.
  // Re-read just that choice, reject the late result and preserve the parent.
  await read('comparePick:0','comparison',{choices:choices.slice(0,1)})
  await tap('comparePick:1')
  const stale=(await starts()).at(-1)
  const deliver=async(req,result)=>p.evaluate(([ticket,reply,ios])=>{
   window.gkSyncReport(ticket,ios?reply:JSON.stringify(reply))
  },[req.ticket,{phase:'comparison',...result},ios])
  await deliver(stale,{type:'invalid',reselect:1})
  const retried=(await starts()).at(-1)
  assert.notEqual(retried.ticket,stale.ticket)
  assert.deepEqual(retried.choices,choices.slice(0,1))
  await deliver(stale,{type:'study',data:sample(stale)})
  assert.equal(await visible('实验班'),false)
  await deliver(retried,{type:'study',data:sample(retried)})
  assert.ok(await visible('选择年级'));assert.ok(await visible('测试学院'))
  await tap('comparePick:1')
  const cancelled=(await starts()).at(-1)
  await emit('back')
  await deliver(cancelled,{type:'study',data:sample(cancelled)})
  assert.ok(await visible('选择年级'));assert.equal(await visible('实验班'),false)
  await tap('compareEdit:0')
  const box=(await nodes()).find(n=>n.input==='search')
  await emit('field',box.id,'创意')
  await p.waitForFunction(()=>ui.modal.rows.some(r=>r.type==='commands'&&r.choices.length===1))
  await tap('studyRefresh')
  const current=(await starts()).at(-1)
  await deliver(current,{type:'study',data:{...sample(current),rows:[{name:'新学院'}]}})
  assert.ok(await visible('新学院'));assert.equal((await nodes()).some(n=>n.input==='search'),false)
  await tap('studyRefresh')
  const empty=(await starts()).at(-1)
  assert.deepEqual(empty.choices,[])
  await deliver(empty,{type:'study',data:{...sample(empty),rows:[],empty:true,notice:'暂无可选学院'}})
  assert.ok(await visible('暂无可选学院'))
  assert.equal((await nodes()).filter(r=>r.action==='studySource').length,1)
  await leaveQuery()
  await read('study:comparison','comparison',{choices:[]})
  assert.ok(await visible('测试学院'))
  await clearQueries()
  assert.deepEqual(await p.evaluate(()=>links),[])
  const stored=await p.evaluate(()=>JSON.stringify(localStorage))
  assert.ok(!/示例乙班|SAMPLE102|测试学院|数字创意学院/.test(stored))
  assert.deepEqual(issues,[])
  console.log(engine+' academic queries: seven native routes, four graduation groups, selection, search, details, back, privacy OK')
 }finally{await browser.close()}
}
;(async()=>{for(const engine of process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit'])await test(engine)})().catch(e=>{console.error(e);process.exitCode=1})
