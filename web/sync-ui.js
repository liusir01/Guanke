'use strict'
const GKLink=(()=>{
const available=!!(window.GuankeDevice?.sync||window.webkit?.messageHandlers?.sync)
let current=null,online=true,paused=false
const active=()=>db.campus?.active===true
// An old or interrupted change-history write must not take down a valid timetable.
// Sanitize only the read view; leave the original backup and authoritative term alone.
function entry(id){
 const sheet=Object.values(db.campus?.sheets||{}).find(x=>x&&x.id===id)
 if(!sheet||sheet.changes==null)return sheet
 const place=p=>p==null||typeof p==='object'&&(!p.date||typeof p.date==='string'&&K.validDate(p.date))
 const safe=x=>x&&typeof x.name==='string'&&typeof x.kind==='string'&&(x.from||x.to)&&place(x.from)&&place(x.to)
 if(Array.isArray(sheet.changes)&&sheet.changes.every(safe))return sheet
 return {...sheet,changes:Array.isArray(sheet.changes)?sheet.changes.filter(safe):[],issue:sheet.issue||'incomplete'}
}
const stamp=ms=>ms?`${K.md(K.now(ms).date)} ${K.now(ms).time}`:'还没有成功记录'
const messages={
 login:'学校登录已失效，点此重新登录。',cancel:'已取消本次同步。',offline:'网络不可用，联网后将重试。',
 timeout:'学校响应较慢，请稍后重试。',network:'未连上教务系统，请检查网络或校园网。',
 tls:'无法验证学校的安全连接，已停止同步。',blocked:'校方登录未完成，已拦截校外跳转。可重新验证，原课表仍保留。',
 keyword:'请输入更完整的课程名称或编号，将结果限定在 120 条以内。',
 parts:'学校尚未提供这门课的成绩明细。',mismatch:'成绩记录发生变化，请刷新成绩列表后再查看。',
 course:'课表格式有变化，未覆盖原有课程。',weeks:'未能确认全部周次，保留原课表。',
 calendar:'尚未确认这个学期的开学日期。',term:'没能识别当前学期。',short:'校方返回的课程明显减少，暂停覆盖。',changed:'没有匹配到原来的课程，请确认当前登录的账号。',
 'keep-changes':'调停课页暂未读全，保留上次核实的课表。','local-conflict':'校方变动和本地调整重叠，请先核对调停课记录。',
 incomplete:'调停课记录不完整，已保留上次结果。',storage:'本地空间不足，无法保存。',
 source:'调课来源和课表不一致，请在学校页面核对。',ambiguous:'同名课程无法唯一对应，请在学校页面核对。',
 'different-term':'调停课学期不匹配，已保留上次结果。',full:'本机学期已达上限，请先备份并移除一个旧学期。',
 unknown:'未能识别本次返回的内容，原课表仍可使用。'
}
const hint=code=>messages[code]||messages.unknown
function post(cmd,job=current,extra={}){
 if(!job)return
 const raw=JSON.stringify({cmd,ticket:job.ticket,phase:job.phase,interactive:!!job.interactive,page:job.pages?.length||0,week:job.week||0,part:job.part||0,...(job.phase==='list'?{keyword:job.keyword}:job.phase==='comparison'?{choices:job.choices}:{}),seen:job.seen||0,confirmEmpty:!!job.confirmEmpty,...extra})
 if(window.GuankeDevice?.sync)window.GuankeDevice.sync(raw)
 else window.webkit.messageHandlers.sync.postMessage(raw)
}
function brief(){
 if(current?.study)return '正在查询'+GKStudyUI.title(current.phase)
 if(current)return current.waiting?'等待学校登录':current.phase==='changes'?'正在核对调停课':'正在同步课表'
 const c=db.campus
 if(c?.error==='login')return '登录已失效 · 重新登录'
 if(c?.error==='offline'||c?.error==='network'||!online)return demo?'连接未成功 · 查看原因':'连接未成功 · 已保留课表'
 if(c?.error&&c.error!=='cancel')return '同步未完成 · 查看原因'
 if(!active())return '点按同步课表和调停课'
 const e=entry(t.id)
 if(!e)return '查看同步学期'
 if(e.issue)return '课表已更新 · 调停课待核对'
 if(e.courseAt)return '已同步 '+stamp(e.courseAt)+(e.changes?.length?' · '+e.changes.length+' 条变动':'')
 return '查看同步状态'
}
function status(){
 if(!available||demo&&(current||!db.campus?.error))return ''
 const cls=current?'working':db.campus?.error||entry(t.id)?.issue?'partial':!active()?'off':''
 return btn('syncPanel',`<i></i><span>${E(brief())}</span>`+I('chevron-right',15),'syncMini '+cls)
}
function welcome(){
 const c=db.campus||{}
 const label=current?brief():c.error==='login'?'重新登录教务':c.error&&c.error!=='cancel'?'重试同步':'登录教务并同步'
 return `<div class="firstSync"><img width="38" height="38" src="icon-192.png" alt=""><span><b>莞课</b><small>同步课程与调停课</small></span>${btn(current?'syncPanel':'syncNow',E(label),'primary')}</div>`
}
function weekChanges(){
 if(demo||!available)return ''
 const e=entry(t.id),a=e?.changes?.filter(v=>[v.from,v.to].some(x=>x?.date&&K.week(t,x.date)===w&&(view==='week'||K.day(x.date)===d)))||[]
 if(!a.length)return ''
 const move=a[0]
 const text=move.kind+' · '+move.name+(a.length>1?' 等 '+a.length+' 次变动':'')
 return btn('changes',I('calendar-clock',17)+`<span>${E(text)}</span>`+I('chevron-right',16),'weekChanges','查看本周学校调停课')
}
function jump(index){
 const c=entry(t.id)?.changes?.[index],dest=c?.to||c?.from
 if(!dest?.date||!K.validDate(dest.date))return
 const nw=K.week(t,dest.date)
 if(nw<1||nw>t.count)return
 w=nw;d=K.day(dest.date);tab='table';focusMode=false;view='day'
 close();render(true)
}

function preview(){
 const e=entry(t.id)
 if(!e?.changes?.length)return ''
 const when=p=>p?(p.date?K.md(p.date)+' 周'+DAYS[K.day(p.date)-1]:p.week?'第 '+p.week+' 周':'')+(p.first?' · '+fmtParts(p):'')+(p.room?' · '+p.room:''):''
 return section('学校调停课')+`<div class="linkedChanges">${e.changes.map((v,i)=>`<article><span class="pill">${E(v.kind)}</span><div><strong>${E(v.name)}</strong>${v.from?`<small>${v.to?'原定 ':'已停 '}${E(when(v.from))}</small>`:''}${v.to?`<small>${v.from?'改至 ':'补课 '}${E(when(v.to))}${v.to.teacher?' · '+E(v.to.teacher):''}</small>`:''}</div>${v.to?.date||v.from?.date?btn('syncJump:'+i,I('chevron-right',20),'icon',v.to?'查看调整后当天':'查看停课当天'):''}</article>`).join('')}</div>`
}
function panel(){
 const c=db.campus||{},e=entry(t.id)||c.sheets?.[c.lastCode]
 const names=Object.keys(c.sheets||{}).filter(k=>e&&c.sheets[k]?.id===e.id)
 show('教务同步',`<div class="syncPanel"><h3>${E(brief())}</h3><p class="muted">东莞理工学院 · ${E(names[0]||'学校统一身份认证')}</p>`+
 (e?`<div class="syncTimes"><span>学期课表</span><b>${E(stamp(e.courseAt))}</b><span>调停课查询</span><b>${E(stamp(e.changesAt))}</b></div>`:'')+
 (!current&&c.error&&c.error!=='cancel'&&c.error!=='blocked'?`<p class="note warn">${E(hint(c.error))}</p>`:'')+
 (e?.issue?`<p class="note warn">已保存学校课表。调停课页还没有核实，近期变动请看校方原页。</p>`:'')+
 `<p class="muted">账号和验证码只在学校网页输入。仅在你点同步时读取课表与调停课。日常打开只读本机记录。有效的校方会话可复用，断网时仍可查看旧课表。</p>`+
 (current?btn('syncStop','取消本次同步','secondary block'):btn('syncNow',active()&&c.error!=='login'?'立即同步':'登录教务并同步','primary block'))+
 `<div class="group top">${row('changes','calendar-clock','调停课记录','学校变动和本地调整',2)}${row('syncOfficial','graduation-cap','打开校方调停课查询','以学校最新发布为准',1)}</div>`+
 (active()&&!current?btn('syncOff','断开教务同步','text block top'):'')+`</div>`,'syncPanel')
}
function redraw(){
 if(modal==='syncPanel')panel()
 else if(!modal&&(window.GKNative||tab!=='school')&&!document.activeElement?.matches('input,textarea,select'))render()
}
function oldSheet(source){
 const code=GKSchool.parseTerm(source.term),sheet=db.campus?.sheets?.[code]
 const match=db.terms.find(a=>a.id===sheet?.id)
 if(match)return match
 const choices=db.terms.filter(a=>a.start===K.TERMS[code]&&a.title===K.termTitle(code))
 return choices.length===1?choices[0]:null
}
// A teaching calendar is already being read at the student's request. Keep
// only confirmed date pairs belonging to the open, synchronized term.
function applyCalendar(page){
 if(demo||broken||!active()||!t?.courses?.some(c=>c.school))return
 const code=Object.keys(db.campus.sheets||{}).find(k=>db.campus.sheets[k]?.id===t.id)
 if(!code)return
 const moves=GKSchool.calendarDays(t,code,page)
 if(!moves||JSON.stringify(moves)===JSON.stringify(t.makeups||[]))return
 if(t.makeups?.some(v=>v.calendar)&&page.rows.length<t.count-1)return
 if(modify(a=>{if(moves.length)a.makeups=moves;else delete a.makeups})){
  window.GKNative?.schedule()
  toast('已更新本学期补课安排')
 }
}
function end(job){
 if(current!==job)return false
 clearTimeout(job.timer);clearTimeout(job.watch);current=null
 post('finish',job)
 return true
}
function error(job,code){
 if(current!==job)return
 if(job.study){
  if(job.part){if(end(job))GKStudyUI.partFailed(hint(code));return}
  if(end(job))GKStudyUI.failed(job.phase,code==='invalid'||code==='incomplete'?'本次结果不完整，请刷新或核对学校原页。':hint(code),code)
  return
 }
 if(job.input&&job.phase==='changes'&&code!=='cancel'&&!job.committing)return commit(job,code)
 if(!end(job))return
 if(!broken&&code!=='storage')update(s=>{s.campus={...s.campus,error:code}})
 redraw()
 if(code==='login'){window.GKStudyUI?.forget()}
 if(job.interactive||code==='login')toast(hint(code))
}
function commit(job,reason=''){
 if(current!==job)return
 if(modal&&modal!=='syncPanel'){
  clearTimeout(job.watch);clearTimeout(job.timer)
  if(!job.detached){post('finish',job);job.detached=true}
  job.timer=setTimeout(()=>commit(job,reason),550);return
 }
 job.committing=true
 try{
  const old=oldSheet(job.source),code=job.input.code
  const previous=db.campus?.sheets?.[code]
  if(old?.id!==job.previousId)return error(job,'changed')
  const result=GKSchool.merge(job.input,old,reason?null:job.pages,previous?.changes)
  if(!old&&db.terms.length>=16)return error(job,'full')
  const saved=Date.now(),id=result.term.id
  const shouldSwitch=demo||old?.id===t.id||job.interactive||!old&&t.id===db.campus?.sheets?.[db.campus?.lastCode]?.id
  const same=id===t.id,stayTab=tab,stayView=view
  const changed=previous&&JSON.stringify(result.history)!==JSON.stringify(previous.changes)
  const ok=update(s=>{
   if(old)s.terms[s.terms.findIndex(a=>a.id===id)]=result.term
   else s.terms.push(result.term)
   if(shouldSwitch)s.current=id
   const c=s.campus||{}
   const sheets={...(c.sheets||{})}
   sheets[code]={id,courseAt:saved,changesAt:result.issue?(previous?.changesAt||0):saved,changes:result.history,issue:result.issue}
   s.campus={active:true,lastCode:code,sheets,error:reason==='login'?'login':''}
  })
  if(!ok)return error(job,'storage')
  end(job)
  if(modal==='syncPanel')close()
  if(same){t=result.term;items=K.slots(t)}
  else if(shouldSwitch){selectData();focusMode=startFull()}
  if(job.interactive)window.GKCalendar?.refresh(result.term)
  if(job.interactive&&shouldSwitch&&!same){tab='table';render(true)}
  else{tab=stayTab;view=stayView;render()}
  if(job.interactive||changed||result.issue&&!previous?.issue)toast(result.issue?'已保存课表，调停课待核对':changed?'校方调停课有更新':result.history.length?'课表已同步，核对了 '+result.history.length+' 条变动':'课表和调停课已同步')
 }catch(e){error(job,reason==='login'?'login':e.code||'unknown')}
}
function pulse(job,delay=650){
 if(job!==current||job.committing||job.detached)return
 clearTimeout(job.timer);clearTimeout(job.watch)
 if(paused||document.hidden)return
 const timeout=job.waiting?600000:job.phase==='course'?65000:45000
 if(Date.now()-job.since>timeout)return error(job,job.waiting?'login':'timeout')
 job.timer=setTimeout(()=>{
  if(job!==current||document.hidden||paused)return
  job.watch=setTimeout(()=>{if(current===job)pulse(job,0)},5000)
  post('poll',job)
 },delay)
}
function report(ticket,reply){
 const job=current
 if(!job||job.ticket!==ticket||job.detached||job.committing)return
 if(typeof reply==='string')try{reply=JSON.parse(reply)}catch(_){reply={type:'invalid'}}
 if(reply?.phase&&reply.phase!==job.phase)return
 clearTimeout(job.watch)
 const type=reply?.type
 // Never follow a rejected destination. After a school login, a cancelled
 // provisional page may race the normal HTTPS landing page. Re-open the
 // fixed student home once, using the school's own existing session only.
 if(type==='emptyHome'){
  if(job.recovered||job.seen||job.pages?.length)return error(job,'network')
  job.recovered=true;job.since=Date.now();job.authSince=0
  post('recover');return pulse(job,750)
 }
 if(type==='blocked'&&!job.recovered&&job.phase!=='changes'){
  job.recovered=true;job.since=Date.now();job.authSince=0
  post('recover');return pulse(job,700)
 }
 if(['cancel','blocked','network','tls','mismatch','parts','keyword'].includes(type))return error(job,type)
 if(type==='login'){
  // A valid school SSO session may bounce through the login origin briefly.
  // Give its normal redirect time to finish without reading the login form.
  if(!job.authSince)job.authSince=Date.now()
  const age=Date.now()-job.authSince
  // A very short visit to the SSO origin is normal on a warm session.
  // Wait for the school to redirect. Never autofill, submit or inspect the login UI.
  if(!job.interactive||job.phase!=='course'&&!job.study){
   if(age<6500)return pulse(job,750)
   return error(job,'login')
  }
  if(!job.waiting&&age<1250)return pulse(job,450)
  if(!job.waiting){job.waiting=true;job.since=Date.now();post('reveal');GKStudyUI.forget(!!job.part);if(!job.study)redraw()}
  return pulse(job,1000)
 }
 if(['course','portal','trusted','study'].includes(type))job.authSince=0
 if(job.waiting&&['course','portal','trusted','study'].includes(type)){
  job.waiting=false;job.since=Date.now();post('hide');if(!job.study)redraw()
 }
 if(job.study){
  if(type==='gradeParts'){
   if(!job.part||job.phase!=='grade'||!GKStudy.partsValid(reply.data))return error(job,'incomplete')
   end(job);GKStudyUI.partLoaded(reply.data);return
  }
  if(type==='invalid'||type==='incomplete')return error(job,type)
  if(type==='study'){
   const data=reply.data
   if(job.phase==='comparison'&&(data?.step!==job.choices.length||JSON.stringify(data.choices)!==JSON.stringify(job.choices)))return error(job,'incomplete')
   if(job.phase==='conclusion'&&(data?.group!==(job.week||1)||job.pages.length&&(data.verdict!==job.pages[0].verdict||data.degree!==job.pages[0].degree)))return error(job,'incomplete')
   if(!data||!Array.isArray(data.rows)||job.pages.length>=50||typeof data.more!=='boolean'||
      !data.term||job.pages.length&&(data.term!==job.pages[0].term||data.total!==job.pages[0].total)||
      !data.rows.length&&(!data.empty||data.more||job.seen))return error(job,'incomplete')
   const hash=JSON.stringify(data.rows)
   if(job.keys.has(hash)||hash.length>450000)return error(job,'incomplete')
   job.keys.add(hash);job.pages.push(data);job.seen+=data.rows.length
   if(job.seen>1100||data.more&&job.seen>=data.total)return error(job,'incomplete')
   if(!data.more){
    if(job.part)return error(job,'mismatch')
    if(data.total!=null&&data.total!==job.seen)return error(job,'incomplete')
    const snapshot={...job.pages[0],rows:job.pages.flatMap(s=>s.rows),more:false,at:Date.now()}
    if(!GKStudy.valid(job.phase,snapshot))return error(job,'incomplete')
    end(job)
    if(job.phase==='cal')applyCalendar(snapshot)
    GKStudyUI.loaded(job.phase,snapshot)
    return
   }
   if(!job.part)GKStudyUI.progress(job.seen,data.total,job.pages[0])
   job.since=Date.now()
  }
  const elapsed=Date.now()-job.since
  // Poll rendered state, never repeat the form query. Slow down on a busy site.
  const interval=job.phase==='grade'?(elapsed<3800?165:elapsed<9500?310:640):340
  return pulse(job,job.waiting?900:type==='trusted'?65:interval)
 }
 if(type==='portal'&&job.phase==='course'){
  if(job.nav++>=2)return error(job,'course')
  post('course');return pulse(job,1200)
 }
 if(type==='course'&&job.phase==='course'){
  try{
   const old=oldSheet(reply.source)
   job.input=GKSchool.readTerm(reply.source,old?.start);job.source=reply.source;job.previousId=old?.id
  }catch(e){return error(job,e.code||'course')}
  job.phase='changes';job.since=Date.now();job.authSince=0
  job.confirmEmpty=!!db.campus?.sheets?.[job.input.code]?.changes?.length
  post('home');redraw();return pulse(job,550)
 }
 if(type==='changes'&&job.phase==='changes'){
  if(!Array.isArray(reply.data?.rows)||job.pages.length>=25)return error(job,'incomplete')
  const hash=JSON.stringify(reply.data.rows)
  if(job.keys.has(hash))return error(job,'incomplete')
  job.keys.add(hash);job.pages.push(reply.data);job.seen+=reply.data.rows.length
  if(job.seen>500)return error(job,'incomplete')
  if(reply.data.more===false)return commit(job)
  job.since=Date.now()
 }
 if(type==='incomplete'||type==='invalid')return error(job,'incomplete')
 pulse(job)
}
function queryStudy(kind,week=0,part=0,keyword='',choices=[]){
 if(!available||!GKStudy.kinds.includes(kind))return false
 if(kind==='comparison'&&!GKStudy.validChoices(choices))return false
 if(kind==='conclusion'&&(!Number.isInteger(week)||week<0||week>4))return false
 if(current){
  if(!current.study&&current.interactive)return false
  end(current)
 }
 const job=current={ticket:uid(),study:true,phase:kind,week,part,keyword,choices:kind==='comparison'?[...choices]:[],interactive:true,pages:[],seen:0,keys:new Set(),since:Date.now()}
 try{post('start');pulse(job,110)}catch(_){error(job,'network')}
 return true
}
function cancelStudy(){if(current?.study)end(current)}
// A timetable read can only originate in the explicit sync control.
function begin(){
 if(!available||broken||current)return
 close()
 const job=current={ticket:uid(),phase:'course',interactive:true,pages:[],seen:0,keys:new Set(),since:Date.now(),nav:0}
 redraw()
 try{post('start');pulse(job,350)}catch(_){error(job,'network')}
}
function handle(k){
 if(!available)return false
 if(/^syncJump:\d+$/.test(k)){jump(+k.split(':')[1]);return true}
 switch(k){
  case 'syncPanel':panel();break
  case 'syncNow':current?panel():begin();break
  case 'syncStop':if(current)error(current,'cancel');close();redraw();break
  case 'syncOfficial':if(current)error(current,'cancel');close();live('reschedule');break
  case 'syncOff':show('断开教务同步',`<p>将清除莞课里的学校登录会话，已有课表和日程会保留在本机。</p>${btn('syncDisconnect','断开并退出学校登录','primary block')}${btn('close','取消','text block top')}`);break
  case 'syncDisconnect':
   window.GKStudyUI?.forget()
   if(current)error(current,'cancel')
   if(update(s=>{s.campus={...s.campus,active:false,error:''}})){
    post('logout',{ticket:uid(),phase:'course'})
    finish('已关闭同步，课表保留在本机')
   }
   break
  default:return false
 }
 return true
}
function init(){
 if(!available)return
 window.gkSyncReport=report
 window.gkSyncPause=()=>{paused=true;if(current&&!current.detached){clearTimeout(current.watch);clearTimeout(current.timer)}}
 window.gkSyncResume=()=>{
  paused=false
  if(current){current.since=Date.now();pulse(current,230);return}
 }
 document.addEventListener('visibilitychange',()=>document.hidden?window.gkSyncPause():window.gkSyncResume())
 window.addEventListener('offline',()=>{online=false;if(current)error(current,'offline');else redraw()})
 window.addEventListener('online',()=>{online=true;redraw()})
 window.gkSyncResume()
}
return {available,init,handle,queryStudy,cancelStudy,status,welcome,preview,weekChanges,brief,entry,active,isBusy:()=>!!current}
})()
