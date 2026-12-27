'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const K=require('../web/core.js')
const cal=require('../web/calendar.js')
const {plan}=require('../web/planner.js')
const at=s=>Date.parse(s+':00+08:00')
const start=at('2026-08-30T20:00')
const lesson={id:'courseA',weeks:[1,2,3],teacher:'Teacher_Private',note:'Note_Private',name:'应用数学',day:1,room:'7A-302',first:3,last:4,bell:'auto'}
const term={start:'2026-08-31',count:20,courses:[lesson],overrides:[{id:lesson.id,w:2,skip:true},{id:lesson.id,w:3,date:'2026-09-18',room:'6A-123',first:1,last:2}],events:[{id:'extra',date:'2026-09-19',begin:'08:00',end:'09:00',name:'Personal'}]}
const slots=K.slots(term)

test('七号楼特别作息、跳过停课、改时间和地点后只保留新的提醒',()=>{
 const rows=plan(slots,10,start)
 assert.deepEqual(rows,[
  {title:'应用数学',body:'10:30–12:05  7A-302',at:at('2026-08-31T10:20'),start:at('2026-08-31T10:30')},
  {title:'调课 · 应用数学',body:'08:30–10:10  6A-123',at:at('2026-09-18T08:20'),start:at('2026-09-18T08:30')}
 ])
 assert.doesNotMatch(JSON.stringify(rows),/Teacher_Private|Note_Private|courseA|Personal/)
 assert.equal(K.times({...lesson,first:4}).begin,'11:20')
 assert.equal(K.times({...lesson,room:'莞城 7A-302'}).begin,'10:25')
})
test('提前分钟按东八区计算，跨年午夜、补课和假期有正式排课时照常提醒',()=>{
 const x={...slots[0],date:'2027-01-01',begin:'00:10',end:'01:00',extra:true}
 for(const lead of [0,5,10,15,20,30]){
  const [p]=plan([x],lead,start)
  assert.equal(p.at,at('2027-01-01T00:10')-lead*60000)
  assert.match(p.title,/^补课/)
  assert.deepEqual(plan([x],lead,p.at),[])
 }
 assert.equal(K.now(plan([x],30,start)[0].at).date,'2026-12-31')
 assert.deepEqual(plan([x],7,start),[])
})
test('同一时段合为一条，过滤失效和异常课次，按时间排序并限制排程数量',()=>{
 const a=slots[0],b={...a,name:'音乐\n鉴赏',room:'8B'}
 const [row]=plan([b,a],0,start)
 assert.equal(row.title,'音乐 鉴赏、应用数学')
 assert.match(row.body,/8B .*7A-302/)
 assert.equal(plan([{...a,skip:true},{...a,date:'2027-02-29'},{...a,begin:'24:00'},{...a,name:'  '},{...a,end:'07:35'},{...a,event:true}],0,start).length,0)
 const many=Array.from({length:121},(_,i)=>({...a,date:K.plus(a.date,i)})).reverse()
 assert.equal(plan(many,0,start).length,60)
 assert.equal(plan(many,0,start,900).length,121)
 assert.equal(plan(many,0,start)[0].at,at('2026-08-31T10:30'))
})
test('新安装不请求通知权限；拒绝、授权、改提前量、清空课表、关闭、乱序回复',()=>{
 for(const isApple of [false,true]){
  const calls=[]
  let cache=null
  const send=x=>calls.push(JSON.parse(x))
  const target={localStorage:{getItem:()=>cache,setItem:(k,v)=>{cache=v}},GKNative:{schedule(){}}}
  if(isApple)target.webkit={messageHandlers:{planner:{postMessage:send}}}
  else target.GuankeDevice={planner:send}
  vm.runInNewContext(fs.readFileSync(require.resolve('../web/planner.js'),'utf8'),{window:target,Date:class extends Date{static now(){return start}}})
  const p=target.GKPlanner
  p.refresh();p.reconcile(slots,false,false)
  assert.equal(calls.length,0)
  assert.equal(p.state.lead,10)
  p.control('enabled','1')
  assert.deepEqual(calls.pop(),{op:'request'})
  p.receive({type:'permission',enabled:false,request:true,denied:true})
  assert.equal(p.state.enabled,false)
  p.control('enabled','1')
  p.receive({type:'permission',enabled:true,request:true})
  p.reconcile(slots,true,false)
  assert.equal(calls.at(-1).rows.length,0)
  p.reconcile(slots,false,true)
  assert.equal(calls.at(-1).rows.length,0)
  p.reconcile(slots,false,false)
  const before=calls.at(-1)
  assert.equal(before.op,'replace')
  assert.equal(before.rows.length,2)
  p.reconcile(slots.slice(),false,false)
  assert.equal(calls.at(-1),before)
  p.control('lead','0')
  p.reconcile(slots,false,false)
  const after=calls.at(-1)
  assert.equal(after.rows[0].at,before.rows[0].at+600000)
  p.receive({type:'scheduled',id:after.id,count:2,next:after.rows[0].at})
  p.receive({type:'scheduled',id:before.id,count:9})
  assert.equal(p.state.count,2)
  p.reconcile([],false,false)
  assert.equal(calls.at(-1).rows.length,0)
  p.control('enabled','0')
  assert.equal(calls.at(-1).op,'cancel')
  assert.deepEqual(JSON.parse(cache),{enabled:false,lead:0,examEnabled:false,examChosen:false,examLead:30})
 }
})
test('官方放假、调休、校运会、考试和寒暑假分别标注',()=>{
 for(const [year,count] of [[2024,36],[2025,33],[2026,39],[2027,34]]){
  assert.equal(cal.validated(cal.local(year),year).days.length,count)
 }
 assert.equal(cal.lookup('2026-10-01').off,true)
 assert.equal(cal.lookup('2026-10-10').work,true)
 assert.equal(cal.lookup('2026-11-04').campus,'校运会')
 assert.equal(cal.lookup('2027-01-16').campus,'寒假')
 assert.equal(cal.lookup('2027-08-29').campus,'暑假')
 assert.equal(cal.lookup('2027-08-30').campus,'')
 assert.match(cal.academic('2026-12-27'),/第 17 周/)
 assert.match(cal.academic('2027-01-04'),/第 19 周 · 复习考试/)
 assert.match(cal.academic('2027-02-22'),/第 1 周/)
 assert.deepEqual(cal.period(term),[2026,2027])
 assert.deepEqual(cal.period({...term,start:'2027-02-22'}),[2027])
 assert.equal(cal.local(2042),null)
})
test('截断、重复日期、虚构日期、错误来源均不能替换节假日',()=>{
 const invalid=[x=>x.days.pop()&&x.days.splice(0,30),x=>x.days.push(x.days[0]),x=>x.days[0].date='2027-02-29',x=>x.papers[0]='https://example.org/zhengce/a.htm',x=>x.year=2030,x=>x.days[1].name='<img>',x=>x.days[2].isOffDay='0']
 for(const change of invalid){
  const data=cal.local(2027)
  change(data)
  assert.equal(cal.validated(data,2027),null)
 }
 assert.equal(cal.lookup('2027-01-01').off,true)
})
test('电脑布局只影响教务主文档，跳过认证、其他域名、子框架与附件',()=>{
 const script=fs.readFileSync(require.resolve('../bridge/desktop.js'),'utf8')
 const origin='https://jwx.dgut.edu.cn'
 function run(pathname,host=origin,frame=false,contentType='text/html'){
  const window={},location={origin:host,pathname}
  window.top=frame?{}:window
  let meta
  const document={contentType,documentElement:{},head:{appendChild:x=>meta=x},createElement:()=>({}),querySelector:()=>meta}
  for(let i=0;i<2;i++)vm.runInNewContext(script,{location,window,document})
  return meta?.content
 }
 assert.match(run('/framework/xsMainV.htmlx'),/width=1280.*user-scalable=yes/)
 assert.equal(run('/login'),undefined)
 assert.equal(run('/','https://auth.dgut.edu.cn'),undefined)
 assert.equal(run('/',origin,true),undefined)
 assert.equal(run('/',origin,false,'application/pdf'),undefined)
})

const exam={id:'unit-exam',name:'组合数学',kind:'考试',date:'2026-09-20',begin:'13:00',end:'15:00',room:'A201',note:'Seat_Private',event:true}
test('仅提醒已添加的考试，提前一天、过点后才添加、同一时刻与课程合并及排程限额',()=>{
 const when=at('2026-09-20T13:00')
 const [e]=plan([...slots,exam],10,start,60,1440,false)
 assert.deepEqual(e,{at:when-86400000,start:when,title:'考试 · 组合数学',body:'13:00–15:00  A201'})
 assert.equal(plan([exam],10,start,60,null).length,0)
 assert.equal(plan([{...exam,kind:'活动'}],10,start,60,30).length,0)
 assert.equal(plan([exam],10,when-1800000,60,30).length,0)
 assert.equal(plan([{...exam,addedAt:when-450000}],10,when-80000,60,30)[0].at,when)
 assert.equal(plan([{...exam,addedAt:when-450000}],10,when,60,30).length,0)
 const other={...slots[0],date:exam.date,begin:'12:40',end:'13:20'}
 const same=plan([other,exam],10,start,60,30)
 assert.equal(same.length,1);assert.match(same[0].title,/^考试.*应用数学/)
 assert.doesNotMatch(JSON.stringify(same),/Seat_Private|Teacher_Private|Note_Private/)
 const many=Array.from({length:100},(_,i)=>({...slots[0],date:K.plus('2026-08-31',i)}))
 const last={...exam,date:'2027-01-05'}
 const out=plan([...many,last],10,start,60,30)
 assert.equal(out.length,60)
 assert.match(out[59].title,/考试/)
 assert.equal(out[0].title,'应用数学')
 assert.ok(out.every((c,i)=>i===0||c.at>out[i-1].at))
})
test('两端第一次添加考试才申请授权，改期、删考、关闭课程、再次打开都保留独立偏好',()=>{
 for(const apple of [true,false]){
  let cache=JSON.stringify({enabled:true,lead:5})
  const calls=[],send=x=>calls.push(JSON.parse(x))
  const load=()=>{
   const target={localStorage:{getItem:()=>cache,setItem:(k,v)=>{cache=v}},GKNative:{schedule(){}}}
   if(apple)target.webkit={messageHandlers:{planner:{postMessage:send}}}
   else target.GuankeDevice={planner:send}
   vm.runInNewContext(fs.readFileSync(require.resolve('../web/planner.js'),'utf8'),{window:target,Date:class extends Date{static now(){return start}}})
   return target.GKPlanner
  }
  const p=load()
  assert.equal(p.state.lead,5)
  p.examAdded({...exam,date:'2026-07-01'});p.examAdded({...exam,kind:'其他'})
  assert.equal(calls.length,0)
  p.examAdded(exam);p.examAdded(exam)
  assert.equal(calls.length,1);assert.equal(calls.at(-1).op,'request')
  p.receive({type:'permission',enabled:true,request:true})
  p.reconcile([...slots,exam],false,false)
  assert.equal(calls.at(-1).rows.length,3);assert.equal(calls.at(-1).rows.at(-1).at,at('2026-09-20T12:30'))
  p.control('enabled','0');p.control('examLead','60');p.control('examLead','38')
  p.reconcile([...slots,exam],false,false)
  assert.equal(calls.at(-1).rows.length,1)
  assert.equal(calls.at(-1).rows[0].at,at('2026-09-20T12:00'))
  const moved={...exam,date:'2026-09-24'}
  p.reconcile([...slots,moved],false,false)
  assert.equal(calls.at(-1).rows[0].at,at('2026-09-24T12:00'))
  p.reconcile(slots,false,false);assert.equal(calls.at(-1).rows.length,0)
  p.control('examEnabled','0');assert.equal(calls.at(-1).op,'cancel')
  const q=load();q.examAdded(moved);assert.equal(calls.at(-1).op,'cancel')
  assert.equal(q.state.examLead,60);assert.equal(q.state.examEnabled,false)
 }
})
test('学年跨年显示，秋春两学期和假期按校历衔接，不把调休误作上课',()=>{
 const check=require('node:assert/strict')
 const halves=cal.schoolYears.flatMap(year=>[0,1].map(half=>cal.semester(year,half)))
 check.equal(halves.length,4)
 for(const [i,p] of halves.entries()){
  check.equal(cal.schoolPeriod(p.start),p)
  check.equal(cal.schoolPeriod(p.until),p)
  check.ok(cal.academic(p.start).includes('第 1 周'))
  check.equal(cal.lookup(p.vacation).campus,p.half?'暑假':'寒假')
  check.equal(cal.academic(p.until),'')
  const groups=cal.holidaysIn(p)
  check.ok(groups.every(g=>g.date>=p.start&&g.end<=p.until))
  check.ok(groups.some(g=>g.name.includes(p.half?'劳动':'国庆')))
  if(!p.half)check.ok(groups.some(g=>g.name.includes('元旦')))
  if(i>0)check.equal(Date.parse(p.start)-Date.parse(halves[i-1].until),86400000)
 }
 check.equal(cal.lookup('2025-11-05').campus,'校运会')
 check.equal(cal.lookup('2026-11-04').campus,'校运会')
 check.equal(cal.schoolPeriod('2027-08-30'),null)
})
