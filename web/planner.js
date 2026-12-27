'use strict'
// Only dates, bell times, course titles and locations enter the on-device scheduler.
// No account, teacher, notes or seat numbers enter notification payloads.
;(function(root){
 const android=!!root.GuankeDevice?.planner
 const apple=!!root.webkit?.messageHandlers?.planner
 const available=android||apple
 const allowed=[0,5,10,15,20,30]
 const examTimes=[0,15,30,60,120,1440]
 const examDefaults={examEnabled:false,examLead:30,examChosen:false}
 const key='guanke-local-reminders-v1'
 function settings(){
  try{
   const v=JSON.parse(root.localStorage.getItem(key))
   if(v&&typeof v.enabled==='boolean'&&allowed.includes(v.lead))return {enabled:v.enabled,lead:v.lead,
    examEnabled:v.examEnabled===true,examLead:examTimes.includes(v.examLead)?v.examLead:30,examChosen:v.examChosen===true}
  }catch(_){}
  return {enabled:false,lead:10,...examDefaults}
 }
 const state={...settings(),permission:'unknown',precise:true,pending:false,count:0,error:'',next:0}
 const active=()=>state.enabled||state.examEnabled
 let requesting=''
 function send(packet){
  try{
   const raw=JSON.stringify(packet)
   if(android)root.GuankeDevice.planner(raw)
   else if(apple)root.webkit.messageHandlers.planner.postMessage(raw)
   else return false
   return true
  }catch(_){return false}
 }
 function single(value,length){
  return Array.from(String(value||'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').trim()).slice(0,length).join('')
 }
 function plan(lessons,lead,instant,limit=60,exams=null,classes=true){
  if(!allowed.includes(lead)||!Array.isArray(lessons))return []
  const grouped=new Map(),examAt=new Set()
  for(const c of lessons){
   if(!c||typeof c!=='object')continue
   const exam=c.event===true&&c.kind==='考试'
   if(exam?!examTimes.includes(exams):c.event||!classes)continue
   if(c.skip||!c.name||!/^20\d\d-\d\d-\d\d$/.test(c.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.begin)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.end)||c.begin>=c.end)continue
   const start=Date.parse(c.date+'T'+c.begin+':00+08:00')
   let at=start-(exam?exams:lead)*60000
   // An exam saved after the chosen lead time gets a single at-start reminder.
   // Only use the recorded addition time, never re-arm on a later foreground wake.
   if(exam&&c.addedAt>0&&c.addedAt<start&&at<=c.addedAt+5000)at=start
   if(!Number.isFinite(at)||at<=instant+2000||new Date(start+28800000).toISOString().slice(0,10)!==c.date)continue
   const room=single(c.room,48)
   const title=single(c.name,56)
   if(!title)continue
   const name=(exam?'考试 · ':c.extra?'补课 · ':c.change?'调课 · ':'')+title
   const detail=c.begin+'–'+c.end+(room?'  '+room:'')
   const group=grouped.get(at)
   const firstExam=exam&&!examAt.has(at)
   if(exam)examAt.add(at)
   if(!group)grouped.set(at,{at,start,title:name,body:detail})
   else{
    group.title=single(firstExam?name+'、'+group.title:group.title+'、'+name,88)
    group.body=single(firstExam?detail+' / '+group.body:group.body+' / '+detail,165)
    group.start=Math.max(group.start,start)
   }
  }
  const rows=Array.from(grouped.values()).sort((a,b)=>a.at-b.at)
  if(rows.length<=limit||!examAt.size)return rows.slice(0,limit)
  // Retain upcoming exams even when regular lessons fill the iOS request budget.
  const priority=rows.filter(r=>examAt.has(r.at)).slice(0,limit)
  return priority.concat(rows.filter(r=>!examAt.has(r.at)).slice(0,limit-priority.length)).sort((a,b)=>a.at-b.at)
 }
 let changed=null,sample=false,last='',lastCheck=0,retry=0,serial=0
 function persist(){
  try{
   root.localStorage.setItem(key,JSON.stringify({enabled:state.enabled,lead:state.lead,
    examEnabled:state.examEnabled,examLead:state.examLead,examChosen:state.examChosen}))
   return true
  }catch(_){state.error='无法保存提醒偏好，请检查设备空间。';return false}
 }
 function publish(){root.GKNative?.schedule()}
 function summary(){
  if(state.pending)return '等待授权'
  if(!active())return '已关闭'
  if(state.permission==='denied')return '通知未允许'
  if(state.error)return '请检查'
  if(state.examEnabled)return state.enabled?'课程和考试':'仅考试'
  return state.lead===0?'上课时':'提前 '+state.lead+' 分钟'
 }
 function readPermission(){
  if(!available||!send({op:'status'}))return
  lastCheck=Date.now()
 }
 function refresh(){
  changed=null
  if(active())readPermission()
  publish()
 }
 function cancel(){
  last='';changed=null
  state.count=state.next=0
  if(!send({op:'cancel',id:++serial}))state.error='无法清除系统提醒，请重试。'
 }
 function control(field,value){
  state.error=''
  if(!available){state.error='当前版本没有连接到系统通知。';publish();return}
  if(field==='enabled'||field==='examEnabled'){
   if(!['0','1'].includes(value))return
   if(state.pending&&field!==requesting)return
   if(field==='examEnabled')state.examChosen=true
   if(value==='0'){
    requesting='';state.pending=false;state[field]=false;persist()
    changed=null;last='';retry=0
    if(!active())cancel()
   }else if(!state.pending){
    requesting=field;state.pending=true
    if(!send({op:'request'})){requesting='';state.pending=false;state.error='请在系统设置中检查通知权限。'}
   }
  }else if((field==='lead'||field==='examLead')&&(field==='lead'?allowed:examTimes).some(i=>String(i)===value)){
   state[field]=+value;persist();changed=null;last='';retry=0
  }else if(field==='settings'||field==='exact')send({op:field})
  else if(field==='preview')send({op:'preview'})
  publish()
 }
 function examAdded(e){
  if(!available||e?.kind!=='考试'||state.examChosen||state.examEnabled||state.pending)return
  const start=Date.parse(e.date+'T'+e.begin+':00+08:00')
  if(!Number.isFinite(start)||start<=Date.now()+2000)return
  control('examEnabled','1')
 }
 function receive(m){
  if(!m||typeof m!=='object')return
  if(m.type==='holidays'){root.GKCalendar?.result(m);return}
  if(m.type==='permission'){
   state.permission=m.enabled?'granted':m.denied?'denied':'unknown'
   state.precise=m.precise!==false
   if(m.request&&state.pending){
    const key=requesting
    state.pending=false;requesting=''
    state[key]=!!m.enabled
    if(!persist())state[key]=false
    if(!m.enabled)state.error='还未允许通知，可在系统设置中开启。'
   }
   if(!state.pending){
    if(!m.enabled&&active())cancel()
    else if(m.enabled){state.error='';changed=null}
   }
  }else if(m.type==='scheduled'&&m.id===serial){
   state.count=+m.count||0;state.next=+m.next||0
   if(m.precise!=null)state.precise=m.precise
   if(m.error){state.error='部分提醒没有排入系统，请检查权限或稍后重试。';last='';retry=Date.now()+30000}
  }else if(m.type==='preview'){root.GKNative?.toast(m.ok?'已发送一条测试通知':'请检查通知权限与免打扰设置。')}
  else return
  publish()
 }
 function reconcile(lessons,demo,bad){
  if(!available||bad||!active()||state.pending)return
  if(state.permission!=='granted'){
   if(!lastCheck)readPermission()
   return
  }
  if(changed===lessons&&sample===demo&&(!state.next||state.next+10000>Date.now())&&!retry)return
  if(retry&&Date.now()<retry)return
  changed=lessons;sample=demo;retry=0
  const rows=demo?[]:plan(lessons,state.lead,Date.now(),android?900:60,state.examEnabled?state.examLead:null,state.enabled)
  const fingerprint=JSON.stringify(rows)
  if(fingerprint===last)return
  last=fingerprint
  state.next=rows[0]?.at||0
  if(!send({op:'replace',id:++serial,rows})){last='';state.error='无法连接系统提醒。'}
 }
 const api={available,android,allowed,examTimes,examAdded,active,state,summary,control,refresh,receive,reconcile,plan,send,readPermission}
 if(typeof module!=='undefined')module.exports=api
 else{root.GKPlanner=api;root.gkPlanner=receive}
})(typeof window!=='undefined'?window:globalThis)
