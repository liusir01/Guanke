'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const K=require('../web/core.js'),S=require('../web/sync.js'),G=require('../web/study.js')

function source(day,teacher='甲',weeks='1-5周(单)、第8周'){
 return S.readTerm({term:'2026-2027-1',all:true,rows:[
  ['节次',...Array.from(K.DAYS,s=>'星期'+s)],
  ['第一节',...Array.from({length:7},(_,i)=>i+1===day?
   '摄影 老师:'+teacher+';时间:'+weeks+'[1-2节];地点:6A-305':'')]
 ]})
}
test('单周、双周标记只作用于当前分段，保留临时加开的周次',()=>{
 assert.deepEqual(source(1).term.courses[0].weeks,[1,3,5,8])
 assert.deepEqual(K.parseWeeks('1-5周（单），8-10周'),[1,3,5,8,9,10])
 assert.deepEqual(K.parseWeeks('第3周、6-10周(双)'),[3,6,8,10])
 assert.deepEqual(K.parseWeeks('1-5周(单双)'),[])
})
test('唯一同教师、同周次的排课整体移动时保留自定义资料，不转给另一位教师或另一班',()=>{
 const first=S.stage(source(1)).term,c=first.courses[0]
 Object.assign(c,{short:'摄影课',color:7,note:'周三交作业'})
 const moved=S.stage(source(2),first).term.courses[0]
 assert.deepEqual(moved,{...c,day:2})
 assert.equal(S.stage(source(2,'乙'),first).term.courses[0].note,'')
 const ambiguous=source(2)
 ambiguous.term.courses.push({...ambiguous.term.courses[0],day:3,id:'second'})
 assert.ok(S.stage(ambiguous,first).term.courses.every(r=>!r.note))
})
test('带成绩前缀的待审和撤销状态不占用课号、学分、均分或绩点',()=>{
 const valid={term:'2026-2027-1',name:'摄影',score:'90',points:'4',credit:'2',code:'A'}
 for(const flag of ['成绩待审核','成绩审核中','成绩未审核','成绩撤销','撤销成绩','撤销']){
  const r={...valid,flag}
  assert.equal(G.creditSummary([r]).earned,null,flag)
  assert.equal(G.metrics([r]).weighted,null,flag)
  assert.equal(G.metrics([r]).gpa,null,flag)
  assert.deepEqual(G.metrics([valid,r]),G.metrics([valid]),flag)
 }
})

test('本地课表 · 并发页面、调课检索、跨端大备份与满容量替换',async t=>{
 const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
 const b=await require('playwright-core').chromium.launch({headless:true,executablePath:process.env.GK_CHROME})
 t.after(()=>b.close())
 const ctx=await b.newContext({serviceWorkers:'block'})
 await ctx.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 const errors=[]
 const open=async(native=false)=>{
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  if(native)await p.addInitScript(()=>{
   window.GuankeDevice={layout:s=>window.model=JSON.parse(s),save:(name,data)=>{window.backed=data},
     loadCached(){throw Error('unavailable')}}
  })
  await p.goto(home)
  await p.waitForFunction(()=>window.gkReady)
  return p
 }
 const a=await open()
 await a.evaluate(term=>{
  term.overrides=[{id:term.courses[0].id,w:1,school:true,date:'2026-09-03',first:3,last:4,teacher:'乙',room:'7B-012'}]
  update(s=>{s.terms=[K.cleanTerm(term)];s.current=term.id})
  selectData()
 },S.stage(source(1)).term)
 const other=await open()
 assert.equal(await a.evaluate(()=>modify(term=>term.events.push({
  id:'exam',date:'2026-09-05',name:'期末',begin:'10:00',end:'12:00',room:'',kind:'考试',color:4
 }))),true)
 assert.equal(await other.evaluate(()=>update(s=>{s.theme='dark'})),false)
 await other.reload()
 assert.deepEqual(await other.evaluate(()=>[db.revision,t.events.length,t.events[0].name]),[2,1,'期末'])
 const p=await open(true)
 assert.equal(await p.evaluate(()=>!broken&&t.events.length===1),true)
 for(const q of ['乙','7b-012','周四']){
  const result=await p.evaluate(q=>rules(q),q)
  assert.match(result,/data-a="detail:[^"]+_1"/)
  assert.match(result,/7B-012/)
  assert.doesNotMatch(result,/没找到相关课程/)
 }
 const counts=await p.evaluate(async()=>{
  const terms=Array.from({length:3},(_,n)=>{
   const v=K.blank('2026-09-01');v.title='备份'+n
   v.events=Array.from({length:310},(_,j)=>({
    name:'活动'+j,kind:'其他',date:K.plus(v.start,j%120),id:'a'+j,begin:'08:00',end:'10:00',note:'课'.repeat(1500),room:'A102',color:3
   }))
   return K.cleanTerm(v)
  })
  if(!update(s=>{s.terms=terms;s.current=terms[0].id}))throw Error('fixture save')
  selectData();backup()
  const data=await new Promise(resolve=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result.split(',')[1])
   reader.readAsDataURL(new Blob([window.backed]))
  })
  // Clear only the synthetic in-memory working copy, then restore through
  // the same base64 event used by the Android and iOS file pickers.
  db.terms=[];selectData();importSheet();window.gkNativeEvent(['restore','',data])
  return [atob(data).length]
 })
 assert.ok(counts[0]>4194304)
 await p.waitForFunction(()=>modal==='preview',null,{timeout:6000})
 assert.deepEqual(await p.evaluate(()=>{
  savePreview({how:'keep'})
  return [db.terms.length,db.terms.reduce((n,v)=>n+v.events.length,0),db.terms[2].events[309].note.length]
 }),[3,930,1500])
 assert.deepEqual(await p.evaluate(()=>{
  db.terms=Array.from({length:16},()=>K.blank('2026-09-01'));db.current=db.terms[0].id;selectData()
  const incoming=K.blank('2026-09-01');incoming.title='替换样例'
  preview([incoming],[],true)
  savePreview({...incoming,how:'keep'})
  const rejected=db.terms.length===16&&modal==='preview'
  savePreview({...incoming,how:'replace'})
  $('#confirmReplace').checked=true
  savePreview({...incoming,how:'replace'})
  return [rejected,db.terms.length,t.title]
 }),[true,16,'替换样例'])
 assert.deepEqual(errors,[])
})
