'use strict'
// Synthetic DOM and transport. No browser, live accounts or school requests.
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm')
const source=f=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',f+'.js'),'utf8')
const {base,term}=require('./fixtures.cjs')
const student='009900006789',name='模拟同学'
const fields=[['学生姓名：',name],['学号','００９９００００６７８９'],['所在学院','示例学院'],['所属专业','示例专业'],['当前年级','2026'],['行政班级','模拟二班']]
function school(rows=fields,path='/grxx/xsxx',origin=base){
 let at=1000
 const doc=()=>({readyState:'complete',body:{childElementCount:1,childNodes:[]},getElementById:()=>null,
  querySelector:()=>null,defaultView:{getComputedStyle:()=>({visibility:'visible'})}})
 const root=doc(),card=doc()
 const child={document:card,location:{origin,pathname:path}}
 const el=(ownerDocument,owner)=>({ownerDocument,getClientRects:()=>[{}],
  closest:q=>q==='.layui-form-item'?owner:null,querySelector:()=>null})
 const labels=rows.map(([label,value],i)=>{
  const owner={},input={...el(card,owner),value}
  const kind=i%3===0?'mid':i%3===1?'inline':'block'
  const box={...el(card,owner),innerText:kind==='mid'?value:'',
   matches:q=>q.includes(kind==='mid'?'.layui-form-mid':'.layui-input-'+kind),
   querySelectorAll:q=>q.startsWith('input')&&kind!=='mid'?[input]:[]}
  return {...el(card,owner),innerText:label,nextElementSibling:box}
 })
 card.querySelectorAll=q=>q==='.layui-form-item .layui-form-label'?labels:[]
 root.querySelectorAll=q=>q==='iframe,frame'?[{...el(root),getAttribute:()=>'/old-tab',contentWindow:child}]:[]
 const page={document:root,location:{origin:base,pathname:'/framework/xsMainV.htmlx'}}
 const read=vm.runInNewContext(source('bridge/school-sync'),{...page,window:page,Date:{now:()=>at}})
 return {poll:request=>{at+=1200;return read(request)},sig:()=>child.__gkReadOnlySync?.sig||''}
}
test('学籍卡按同源实际地址及可见标签读取，默认掩码，拒绝账号冲突和相似路径',()=>{
 const req={phase:'record',ticket:'test'}
 const read=s=>{s.poll(req);return s.poll(req)}
 const sample=school([...fields,['家长姓名','不应读取'],['备用学号','209900001234']])
 const result=read(sample)
 a.equal(result.type,'study')
 a.deepEqual(Array.from(result.data.rows,x=>x.value),[name,'•••• 6789','示例学院','示例专业','2026','模拟二班'])
 a.equal(sample.sig().includes(student),false)
 a.equal(read(school([...fields,['学号','209900001234']])).type,'invalid')
 a.equal(read(school(fields,'/grxx/xsxxExtra')).type,'wait')
 a.equal(read(school(fields,'/grxx/xsxx','https://example.invalid')).type,'wait')
})
function app(ios=false,currentWeek=2){
 const calls=[],store=[],timers=new Map()
 let clock=9000000,seq=0
 const t={id:'a',start:'2026-08-31',count:20,courses:[{school:true}]}
 const sheet={id:t.id,courseAt:clock-1000,changes:[],issue:''}
 const db={current:t.id,terms:[t],campus:{active:true,lastCode:term,sheets:{[term]:sheet}}}
 const sync=raw=>calls.push(JSON.parse(raw)),noop=()=>{}
 const g={t,db,demo:false,broken:false,tab:'me',modal:'',items:[],document:{hidden:false,addEventListener:noop},
  Date:{now:()=>clock},week:()=>currentWeek,K:{week:()=>currentWeek},uid:()=>String(++seq),
  setTimeout(f,delay){timers.set(++seq,{f,delay});return seq},clearTimeout:id=>timers.delete(id),
  cancelAnimationFrame:noop,queueMicrotask:f=>f(),render:noop,addEventListener:noop,now:noop,
  update(f){f(db);return true},localStorage:{getItem:()=>null,removeItem:noop,setItem:(...v)=>store.push(v)},
  GKNative:{schedule:noop},GKStudy:require('../web/study.js'),GKSchool:{parseTerm:k=>k},
  GKUpdate:{available:false,summary:()=>'',version:'test'},GKSemester:{build:()=>null},
  row:k=>k,group:s=>s,E:s=>s,show:(_,s)=>{g.content=s}}
 if(ios)g.webkit={messageHandlers:{sync:{postMessage:sync}}}
 else g.GuankeDevice={sync}
 g.window=g
 vm.createContext(g)
 for(const file of ['sync-ui','study-ui','centers'])vm.runInContext(source('web/'+file),g)
 vm.runInContext('window.link=GKLink;GKLink.init()',g)
 function poll(){
  g.link.warmHome()
  for(let i=0;i<2;i++){
   const next=[...timers].find(([,task])=>task.delay<1000)
   if(!next)break
   timers.delete(next[0]);next[1].f()
  }
  return calls.at(-1)
 }
 const reply=(job,r)=>g.gkSyncReport(job.ticket,ios?r:JSON.stringify(r))
 function load(){
  const req=poll()
  a.equal(req?.phase,'record');a.equal(req.cmd,'poll');a.equal(req.interactive,false);a.equal(req.includeStudentNumber,true)
  const s=school()
  s.poll(req)
  const r=s.poll(req)
  a.equal(r.type,'study');a.equal(s.sig().includes(student),false)
  reply(req,r)
  return ()=>reply(req,r)
 }
 return {g,calls,db,sheet,poll,load,reply,account:()=>g.GKCenters.profile().rows[0],
  output:()=>JSON.stringify([db,store,calls,g.GKStudyUI.homeSnapshot(),g.GKStudyUI.academicContext()]),
  expire:()=>{clock+=16*60000}}
}
for(const ios of [false,true])test((ios?'iOS':'Android')+' · 学期外或调停课不完整只取本人学籍，完整学号仅用于当前个人页',()=>{
 for(const mode of ['outside','incomplete','pending']){
  const x=app(ios,mode==='outside'?0:3),{g,sheet}=x
  if(mode!=='outside')sheet.issue=mode
  if(mode==='incomplete')x.db.campus.error='keep-changes'
  g.tab='school';a.equal(x.poll(),undefined)
  g.tab='me';x.load()
  const row=x.account()
  a.deepEqual([row.title,row.studentNumber,row.college,row.major,row.yearLabel,row.classLabel],
   [name,student,'示例学院','示例专业','2026级','模拟二班'])
  a.equal(row.accountTail,'•••• 6789')
  a.equal(x.poll().cmd,'finish')
  a.doesNotMatch(x.output(),/009900006789|模拟同学|示例学院|示例专业|模拟二班/)
  g.modal='centerAccount';g.GKCenters.action('centerAccount')
  a.doesNotMatch(g.content,/study:record/);a.ok(!g.content.includes(student));a.equal(x.account().studentNumber,'')
  g.modal='';g.tab='school';a.equal(g.GKStudyUI.schoolSummary().studentNumber,undefined)
  g.tab='me';g.gkSyncPause();a.equal(x.account().studentNumber,'');a.equal(g.GKStudyUI.schoolSummary(),null)
  g.gkSyncResume();a.equal(x.account().studentNumber,student)
 }
})
test('单项网络故障不阻断进入个人页，清除、到期、登录变化、同步代次变化不复用旧资料',()=>{
 for(const mode of ['interactive','cleared','expired','generation','clear']){
  const x=app(),{g}=x
  g.tab='agenda'
  const grade=x.poll();a.equal(grade.phase,'grade')
  x.reply(grade,{type:'network'})
  g.tab='me'
  const late=x.load();a.equal(x.account().studentNumber,student)
  if(mode==='expired')x.expire()
  else if(mode==='generation')x.sheet.courseAt++
  else if(mode==='clear'){g.link.skipHome();g.GKStudyUI.forget()}
  else g.gkSchoolSession(mode)
  late()
  a.equal(g.GKStudyUI.schoolSummary(),null)
  a.doesNotMatch(JSON.stringify(x.account()),/009900006789|模拟同学|示例学院|示例专业|模拟二班|6789/)
 }
})
test('未确认本人、登录失效、脱离同步、跨学期、后台均不读取资料',()=>{
 for(const mode of ['identityPending','detached','login','changed','other','hidden','archive']){
  const x=app(),c=x.db.campus
  if(mode==='hidden')x.g.document.hidden=true
  else if(mode==='other')x.db.current='b'
  else if(mode==='archive')c.retained=[x.sheet]
  else if(mode==='login'||mode==='changed')c.error=mode
  else c[mode]=true
  a.equal(x.poll(),undefined,mode)
 }
})
test('学籍在途切换身份或换代，随后返回的旧结果均不显示',()=>{
 for(const mode of ['interactive','cleared','generation','pause']){
  const x=app(),request=x.poll(),s=school()
  a.ok(request.includeStudentNumber)
  s.poll(request)
  if(mode==='generation')x.sheet.courseAt++
  else if(mode==='pause')x.g.gkSyncPause()
  else x.g.gkSchoolSession(mode)
  x.reply(request,s.poll(request))
  if(mode==='pause')x.g.gkSyncResume()
  a.equal(x.g.GKStudyUI.schoolSummary(),null)
  a.doesNotMatch(JSON.stringify(x.account()),/009900006789|模拟同学|示例学院|示例专业|模拟二班|6789/)
 }
})
test('同账号历史学期只在个人页补读学籍，清除后不重启，不串读本学期成绩',()=>{
 const x=app(),{g,db}=x,c=db.campus
 c.lastCode='2026-2027-2';c.sheets[c.lastCode]={...x.sheet,id:'b'}
 g.tab='school';a.equal(x.poll(),undefined)
 g.tab='me';x.load();a.equal(x.account().studentNumber,student)
 a.equal(x.poll().cmd,'finish')
 g.link.skipHome();g.GKStudyUI.forget()
 g.tab='agenda';x.poll();g.tab='me';x.poll()
 a.equal(x.calls.filter(q=>q.cmd==='start').length,1)
 a.equal(x.account().studentNumber,'')
 const expired=app()
 expired.db.campus.lastCode=c.lastCode
 expired.db.campus.sheets[c.lastCode]=c.sheets[c.lastCode]
 expired.reply(expired.poll(),{type:'session'})
 a.equal(expired.account().status,'登录已失效')
})
test('未绑定时指明同步或切换入口，不借用其他学期身份',()=>{
 for(const mode of ['guest','local','other']){
  const x=app(),{g,db,sheet}=x
  g.t.courses=[]
  if(mode==='other'){sheet.id='b';db.terms.push({id:'b',title:'已同步学期'})}
  else {g.demo=mode==='guest';db.campus={}}
  a.equal(x.poll(),undefined)
  const row=x.account()
  a.equal(row.studentNumber,'')
  if(mode==='guest'){
   a.equal(row.action,'syncNow');a.match(row.sub,/同步课表.*学籍/)
  }else{
   a.equal(row.action,'centerAccount')
   g.GKCenters.action(row.action)
   a.match(row.status,mode==='other'?/切回已同步学期/:/同步课表.*学籍/)
   a.match(g.content,mode==='other'?/terms/:/syncNow/)
   a.doesNotMatch(g.content,/study:record/)
  }
 }
})

test('系统先恢复而 WebView 仍隐藏时，等可见后重画本人资料，不重复请求',()=>{
 for(const ios of [false,true]){
  const x=app(ios),g=x.g,paint=[]
  x.load()
  const started=x.calls.length
  g.gkReady=true
  g.GKNative.schedule=()=>paint.push(x.account().studentNumber)
  g.document.hidden=true
  g.gkSyncPause()
  g.gkSyncResume()
  a.equal(g.link.isPaused(),true)
  a.equal(x.account().studentNumber,'')
  a.deepEqual(paint,[])
  g.document.hidden=false
  g.gkSyncResume()
  g.gkSyncResume()
  a.equal(g.link.isPaused(),false)
  a.deepEqual(paint,[student])
  a.equal(x.calls.length,started)
 }
})

test('管理账号仅在自动读取学籍失败后提供重试，成功后收起入口',()=>{
 for(const code of ['network','invalid','incomplete']){
  const x=app(),{g}=x
  const panel=()=>{g.GKCenters.action('centerAccount');return g.content}
  a.doesNotMatch(panel(),/study:record/)
  x.reply(x.poll(),{type:code})
  a.match(x.account().status,/重试/)
  a.match(panel(),/study:record/)
  Object.assign(g,{day:()=>1,today:()=>'',TIMES:[],now:()=>({time:'09:00'}),I:()=>'',btn:k=>k,
   $:()=>null,SHEET:{scrollTop:0},md:()=>''})
  g.GKStudyUI.open('record')
  g.modal='study'
  const req=x.poll(),s=school()
  a.equal(req.interactive,true)
  s.poll(req)
  x.reply(req,s.poll(req))
  g.modal=''
  a.doesNotMatch(panel(),/study:record/)
  a.equal(x.account().studentNumber,student)
 }
})
