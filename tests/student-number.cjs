'use strict'
// Simulated records and a frozen local clock. No real login or school URL.
const test=require('node:test'),a=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const S=require('../web/study.js')
const root=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
const number='209900001234',term='2026-2027-1'
const card=value=>({term:'学籍卡片',more:false,rows:[{name:'教务账号',value}]})
test('学号兼容仅末四位的旧响应，拒绝手机号、非数字、多值和其他字段夹带',()=>{
 for(const value of [number,'009900001234','•••• 1234'])a.ok(S.valid('record',card(value)))
 for(const value of ['13800000000','1234567','12345678901234','12 345678','abc12345678',Number(number)])a.equal(S.valid('record',card(value)),false)
 a.equal(S.valid('record',{...card(number),rows:[...card(number).rows,...card('209900009999').rows]}),false)
 a.equal(S.valid('graduation',card(number)),false)
 for(const key of ['notice','term'])a.equal(S.valid('record',{...card(number),[key]:number}),false)
})
test('预热学号只供本人当前个人页，认证失效、撤销、跨账号、超时和迟到回包不能恢复旧号',async t=>{
 const b=await require('playwright-core').chromium.launch({headless:true,executablePath:process.env.GK_CHROME})
 t.after(()=>b.close())
 const p=await b.newPage({serviceWorkers:'block',timezoneId:'Asia/Shanghai'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.text().includes(number))errors.push('private console output')})
 await p.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort())
 const at=Date.parse('2026-09-07T09:48:00+08:00')
 await p.clock.install({time:new Date(at-5000)})
 await p.clock.pauseAt(new Date(at))
 await p.addInitScript(({term,at})=>{
  const schedule={id:'demo-card',title:'示例学期',start:'2026-08-31',count:20,events:[],courses:[]}
  const sheet={id:schedule.id,courseAt:at-3000,changes:[],issue:''}
  const campus={active:true,lastCode:term,sheets:{[term]:sheet}}
  localStorage.clear();sessionStorage.clear()
  localStorage.setItem('guanke-local-1',JSON.stringify({current:schedule.id,terms:[schedule],campus}))
  window.calls=[];window.output=[]
  const set=Storage.prototype.setItem
  Storage.prototype.setItem=function(k,v){output.push(v);return set.call(this,k,v)}
  window.GuankeDevice={sync:s=>calls.push(JSON.parse(s)),layout:s=>window.model=JSON.parse(s),cache:s=>{output.push(s);return true},preview:s=>output.push(s),theme(){}}
 },{term,at})
 const tap=k=>p.evaluate(k=>gkNativeEvent(['do',k,'']),k)
 const reply=(job,type='study',data=card(number))=>p.evaluate(([job,type,data])=>gkSyncReport(job.ticket,JSON.stringify({phase:job.phase,type,data})),[job,type,data])
 const last=()=>p.evaluate(()=>calls.filter(c=>c.cmd==='start').at(-1))
 const id=()=>p.evaluate(()=>model.rows.find(r=>r.rowKey==='profile-account')?.studentNumber)
 const privateOutput=()=>p.evaluate(()=>JSON.stringify([db,calls,output,localStorage,sessionStorage,GKStudyUI.homeSnapshot(),GKStudyUI.academicContext()]))
 for(const mode of ['expiry','interactive','cleared','session','manual','new-generation']){
  await p.goto(root+'index.html')
  await tap('tab:me')
  await p.clock.runFor(1100)
  const job=await last()
  a.equal(job.phase,'record');a.equal(job.interactive,false)
  a.ok(await p.evaluate(()=>calls.some(c=>c.cmd==='poll'&&c.phase==='record'&&c.includeStudentNumber===true)))
  await reply(job)
  await p.clock.runFor(90)
  a.equal(await id(),number,mode)
  a.ok(!(await privateOutput()).includes(number),mode)
  if(mode==='session'){
   await p.clock.runFor(700)
   const grade=await last()
   a.equal(grade.phase,'grade')
   await reply(grade,'session',{})
  }else if(mode==='manual'){
   await tap('study:record');await tap('studyRefresh')
   await reply(await last(),'session',{})
   await tap('close')
  }else if(mode==='expiry'){
   await p.evaluate(()=>gkSyncPause())
   await p.clock.fastForward(16*60*1000)
   await p.evaluate(()=>gkSyncResume())
  }else if(mode==='new-generation'){
   await p.evaluate(()=>{db.campus.sheets[db.campus.lastCode].courseAt++;render()})
  }else await p.evaluate(mode=>gkSchoolSession(mode),mode)
  await reply(job)
  await p.clock.runFor(120)
  a.ok(!(await privateOutput()).includes(number),mode)
  a.ok(!await p.evaluate(n=>JSON.stringify([model,GKStudyUI.schoolSummary()]).includes(n),number),mode)
 }
 a.deepEqual(errors,[])
})
