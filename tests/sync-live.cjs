'use strict'
// Synthetic coordinator, two native transports, real course parser, timetable,
// overlay merger and notification builder. No network access or saved profile.
const test=require('node:test'),a=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const K=require('../web/core.js'),S=require('../web/sync.js'),P=require('../web/planner.js')
const controller=fs.readFileSync(path.join(__dirname,'../web/sync-ui.js'),'utf8')
const term='2026-2027-1'
const source=()=>({term,all:true,bound:true,rows:[
 ['节次','星期一','星期二','星期三','星期四','星期五','星期六','星期日'],
 ['第一节',{text:'',lines:['模拟课 教师：甲；时间：1-18周【1-2节】；地点：A101','模拟课 教师：乙；时间：1-18周【1-2节】；地点：B102']},'','','','','',''],
 ['第三节','','','实验课 教师：丙；时间：1-18周【3-4节】；地点：C103','','','','']
]})
const headers=['课程名称','任课教师','调停课类型','原上课时间','原上课地点','调整后时间','调整后地点','审核状态']
const move=['模拟课','甲','调课','第4周 星期一 1-2节','A101','第4周 周五 3-4节','D104','已通过']
const stop=['实验课','丙','停课','第3周 星期三 3-4节','C103','','','已通过']
const extra=['模拟课','乙','补课','','','2026-09-22 第5至6节','E105','已通过']
const page=(rows,patch={})=>({term,headers,rows,more:false,empty:!rows.length,...patch})
const clone=value=>JSON.parse(JSON.stringify(value))
function harness(ios=false){
 const commands=[],events=[],renders=[],handlers={},timers=new Map()
 let clock=0,sequence=0,closing
 const native=s=>commands.push(JSON.parse(s))
 const g={
  K,GKSchool:S,GKStudy:{kinds:['grade']},DB:'synthetic',uid:()=>('job'+ ++sequence),
  db:{current:'',terms:[]},broken:false,demo:true,t:K.blank(),items:[],w:1,d:1,
  view:'week',tab:'table',modal:'',focusMode:false,
  document:{hidden:false,addEventListener(){}},addEventListener:(key,fn)=>{handlers[key]=fn},
  CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail}},
  dispatchEvent:event=>events.push([event.type,clone(event.detail),g.items.length,g.db.current,commands.at(-1).cmd]),
  setTimeout:(fn,delay)=>{timers.set(++clock,{fn,delay});return clock},
  clearTimeout:id=>timers.delete(id),
  SHADE:{},SHEET:{querySelector:()=>g.editing},
  MutationObserver:class{constructor(fn){this.fn=fn}observe(){closing=this.fn}disconnect(){closing=null}},
  startFull:()=>false,
  close(){g.modal='';g.editing=false;closing?.()},
  toast(){},finish(){},GKStudyUI:{forget(){g.forgot=true}},
  update(fn){if(g.readOnly)return false;fn(g.db);return true},
  selectData(){
   g.GKLink.onTermSelection()
   g.t=g.db.terms.find(x=>x.id===g.db.current)
   g.demo=!g.t;g.items=K.slots(g.t)
  },
  render(){renders.push(P.plan(g.items,10,Date.parse('2026-08-30T00:00:00+08:00'),900,15))}
 }
 if(ios)g.webkit={messageHandlers:{sync:{postMessage:native}}}
 else g.GuankeDevice={sync:native}
 g.window=g;vm.createContext(g)
 vm.runInContext(controller+'\nwindow.GKLink=GKLink;GKLink.init()',g)
 const send=(ticket,value)=>g.gkSyncReport(ticket,ios?value:JSON.stringify(value))
 function start(input=source()){
  g.GKLink.handle('syncNow')
  const job=commands.at(-1)
  a.equal(job.cmd,'start')
  send(job.ticket,{type:'course',phase:'course',source:input})
  return job.ticket
 }
 function changes(id,rows,options){send(id,{type:'changes',phase:'changes',data:page(rows,options)})}
 function edit(fn){
  const next=clone(g.t);fn(next)
  const index=g.db.terms.findIndex(t=>t.id===next.id)
  g.t=g.db.terms[index]=K.cleanTerm(next);g.items=K.slots(g.t)
 }
 return {g,commands,events,renders,timers,handlers,start,send,changes,edit,sheet:()=>g.db.campus.sheets[term]}
}
for(const ios of [false,true]){
 const platform=ios?'iOS':'Android'
 test(platform+' · 展示先于调停课，完整分页后合并保留本地编辑与考试提醒',()=>{
  const {g,events,renders,commands,start,changes,edit,sheet}=harness(ios)
  const id=start()
  a.equal(events.length,1);a.deepEqual(events[0],['gkTimetableReady',{first:true,code:term,termId:g.t.id},54,g.t.id,'start'])
  a.equal(commands.at(-1).cmd,'home');a.equal(commands.at(-1).interactive,false);a.equal(commands.at(-1).bound,true)
  a.equal(sheet().issue,'pending');a.equal(sheet().changesAt,0)
  changes(id,[move],{more:true,total:3,page:0})
  a.equal(g.t.overrides.length,0)
  g.w=7;g.tab='agenda'
  edit(t=>{
   Object.assign(t.courses[0],{short:'选课简称',note:'自定义',color:6,bell:'late'})
   t.events.push({id:'exam',name:'模拟测验',kind:'考试',date:'2026-10-12',begin:'13:30',end:'15:00',room:'F106',color:5,note:''})
   t.courses.push({...t.courses[1],name:'自定活动',school:false,id:'local'})
   t.overrides.push({id:t.courses[1].id,w:6,skip:true})
  })
  changes(id,[stop,extra],{page:1,total:3})
  a.equal(g.GKLink.isBusy(),false);a.equal(g.w,7);a.equal(g.tab,'agenda')
  a.equal(sheet().changes.length,3);a.equal(sheet().issue,'')
  a.equal(g.t.courses[0].short,'选课简称');a.equal(g.t.courses[0].note,'自定义')
  a.equal(g.t.courses[0].color,6);a.equal(g.t.courses[0].bell,'late')
  a.ok(g.t.courses.some(c=>c.id==='local'))
  a.ok(g.t.overrides.some(o=>!o.school&&o.skip&&o.w===6))
  a.ok(g.items.some(x=>x.teacher==='甲'&&x.date==='2026-09-25'&&x.bell==='late'))
  a.ok(g.items.some(x=>x.teacher==='乙'&&x.date==='2026-09-21'))
  a.ok(g.items.some(x=>x.teacher==='乙'&&x.extra&&x.room==='E105'))
  a.ok(renders.at(-1).some(x=>x.title==='考试 · 模拟测验'))
  a.ok(renders.at(-1).some(x=>x.title==='补课 · 模拟课'&&x.body.includes('E105')))
  const again=start()
  a.equal(events[1][1].first,false);a.equal(sheet().changes.length,3)
  a.ok(g.items.some(x=>x.extra&&x.room==='E105'))
  const prior=g.t.courses.find(c=>c.extra)
  edit(t=>Object.assign(t.courses.find(c=>c.extra),{note:'保留',short:'补',bell:'normal'}))
  changes(again,[extra,stop,move])
  const next=g.t.courses.find(c=>c.extra)
  a.equal(next.id,prior.id);a.equal(next.note,'保留');a.equal(next.short,'补');a.equal(next.bell,'normal')
 })
 test(platform+' · 下页不完整、二次认证、丢失门户、异学期和写入失败，保留上次有效记录',()=>{
  for(const failure of ['network','login','session','incomplete','partial','term','storage','duplicate']){
   const {g,start,changes,sheet,send,commands}=harness(ios)
   changes(start(),[move,stop,extra])
   const saved=clone(g.t),oldHistory=clone(sheet().changes),at=sheet().changesAt
   const id=start()
   a.deepEqual(clone(g.t),saved)
   if(failure==='partial')changes(id,[extra],{page:0,total:3})
   else if(failure==='duplicate'){changes(id,[move],{page:0,more:true,total:2});changes(id,[move],{page:1,total:2})}
   else if(failure==='term')changes(id,[],{term:'2025-2026-2'})
   else if(failure==='storage'){g.readOnly=true;changes(id,[])}
   else send(id,{type:failure,phase:'changes'})
   a.equal(g.GKLink.isBusy(),false,failure)
   a.deepEqual(clone(g.t),saved);a.deepEqual(clone(sheet().changes),oldHistory);a.equal(sheet().changesAt,at)
   a.equal(commands.some(c=>c.cmd==='reveal'),false)
   changes(id,[]);a.deepEqual(clone(g.t),saved)
  }
 })
}
test('编辑表单关闭时再合并，已保存内容不被后台结果抹掉',()=>{
 const {g,start,changes,edit,commands,sheet}=harness()
 const id=start()
 g.modal='edit';g.editing=true
 changes(id,[move])
 a.equal(commands.at(-1).cmd,'finish');a.equal(sheet().issue,'pending')
 edit(t=>{t.courses[0].note='改完保存'})
 g.close()
 a.equal(g.t.courses[0].note,'改完保存');a.equal(sheet().changes.length,1)
 a.equal(commands.filter(c=>c.cmd==='finish').length,1)
})
test('取消、学期来回切换、账号退出、版本替换和新查询抢占均拒绝晚到回调',()=>{
 for(const why of ['cancel','switch','logout','replace','grade','course','structural','external']){
  const {g,commands,start,changes,edit,sheet,handlers}=harness()
  const id=start()
  if(why==='cancel')g.GKLink.handle('syncStop')
  if(why==='switch'){
   const other=K.blank(),first=g.t.id;g.db.terms.push(other);g.db.current=other.id;g.selectData()
   g.db.current=first;g.selectData()
  }
  if(why==='logout')g.GKLink.handle('syncDisconnect')
  if(why==='replace')g.db.campus.sheets[term]={...sheet(),courseAt:sheet().courseAt+1}
  if(why==='grade')a.equal(g.GKLink.queryStudy('grade'),true)
  if(why==='course')start()
  if(why==='structural')edit(t=>{t.courses[0].room='人工变更'})
  if(why==='external')handlers.storage({key:'synthetic'})
  const saved=clone(g.db)
  changes(id,[move,extra]);a.deepEqual(clone(g.db),saved,why)
  if(why==='grade')a.equal(commands.at(-1).phase,'grade')
  else if(why!=='course')a.equal(g.GKLink.isBusy(),false)
  if(why==='logout'){
   const old=g.t.id;start();a.notEqual(g.t.id,old)
  }
 }
})
test('已退出的账号再次出现同名学期时保留独立本地副本，不串用旧日程与补课',()=>{
 const {g,start,changes,edit,sheet}=harness()
 changes(start(),[extra])
 edit(t=>{t.title=K.termTitle(term);t.courses[0].note='上一个本地副本'})
 const previous=clone(g.t)
 g.GKLink.handle('syncDisconnect')
 const other='2026-2027-2'
 changes(start({...source(),term:other}),[],{term:other})
 changes(start(),[])
 a.notEqual(g.t.id,previous.id)
 a.equal(sheet().id,g.t.id)
 a.deepEqual(clone(g.db.terms.find(t=>t.id===previous.id)),previous)
 a.equal(g.t.courses.some(c=>c.note||c.extra),false)
})
test('同课同时间新增老师排在第一行，不会抢走原老师的课次标识和备注',()=>{
 const {g,start,changes,edit}=harness()
 changes(start(),[])
 edit(t=>{t.courses.find(c=>c.teacher==='甲').note='仅供甲课'})
 const previous=g.t.courses.find(c=>c.teacher==='甲').id
 const next=source(),lines=next.rows[1][1].lines
 lines.unshift(lines[0].replace('教师：甲','教师：丁'))
 changes(start(next),[])
 const original=g.t.courses.find(c=>c.teacher==='甲'),added=g.t.courses.find(c=>c.teacher==='丁')
 a.equal(original.id,previous);a.equal(original.note,'仅供甲课')
 a.notEqual(added.id,previous);a.equal(!!added.note,false)
})
test('原课有手调冲突、同一补课有本地修改时不强行覆盖',()=>{
 const {g,start,edit,changes,sheet}=harness()
 const id=start()
 edit(t=>t.overrides.push({id:t.courses[0].id,w:4,skip:true}))
 const before=clone(g.t)
 changes(id,[move]);a.deepEqual(clone(g.t),before);a.equal(sheet().issue,'local-conflict')
 const again=start()
 changes(again,[extra])
 const added=g.t.courses.find(c=>c.extra)
 edit(t=>t.overrides.push({id:added.id,w:added.weeks[0],skip:true}))
 const third=start()
 changes(third,[extra]);a.ok(g.t.overrides.some(o=>o.id===added.id&&!o.school&&o.skip))
 const fourth=start()
 changes(fourth,[]);a.equal(sheet().issue,'local-conflict')
 a.ok(g.t.courses.some(c=>c.id===added.id))
})
test('只有明确手动操作能启动，事件唤醒比定时保底快，非全部周次不发布',()=>{
 const {g,commands,start,events,timers,send,handlers}=harness()
 g.gkSyncResume();handlers.online();a.equal(commands.length,0)
 const id=start({...source(),all:false});a.equal(events.length,0)
 a.equal(g.GKLink.isBusy(),false);a.equal(g.db.terms.length,0)
 g.GKLink.handle('syncNow')
 const job=commands.at(-1)
 a.notEqual(job.ticket,id)
 send(job.ticket,{type:'pageReady',phase:'course'})
 a.equal([...timers.values()].at(-1).delay,20)
})
