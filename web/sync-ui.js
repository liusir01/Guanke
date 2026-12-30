'use strict'
const GKLink=(()=>{
const available=!!(window.GuankeDevice?.sync||window.webkit?.messageHandlers?.sync)
let current=null,online=true,paused=false
const active=()=>db.campus?.active===true&&!detached()
// Authentication belongs to the school. Only a one-bit interaction event
// crosses the bridge, never the account, credentials or web storage.
let sessionWarning=''
// A failed silent read is not a failed timetable save. Keep its authentication
// status in memory, bound to the exact linked sheet and its sync generation.
let expiredSheet=null
const loginExpired=()=>db.campus?.error==='login'||!!(expiredSheet&&active()&&!needsIdentity()&&
 expiredSheet.id===t.id&&Object.values(db.campus.sheets||{}).includes(expiredSheet))
const detached=()=>sessionWarning==='cleared'||db.campus?.detached===true
const needsIdentity=()=>!detached()&&(sessionWarning==='interactive'||db.campus?.identityPending===true)
const retained=()=>Array.isArray(db.campus?.retained)?db.campus.retained:[]
const archived=id=>retained().some(row=>row?.id===id)
function clearProfiles(s){delete s.centerProfiles;delete s.centerAvatar}
function markSession(state){
 if(!['interactive','cleared'].includes(state))return
 if(state==='interactive'&&(detached()||needsIdentity()||!Object.values(db.campus?.sheets||{}).some(s=>s?.courseAt)))return
 // Never expose a panel from the previous authentication context on Back.
 window.GKPanelTrail?.reset()
 // Keep an in-memory guard even when a storage write fails.
 sessionWarning=state
 expiredSheet=null
 if(update(s=>{
  if(state==='cleared')clearProfiles(s)
  if(state==='cleared')s.campus={...s.campus,active:false,detached:true,identityPending:false,error:''}
  else s.campus={...s.campus,identityPending:true}
 }))sessionWarning=''
}
function externalSession(state){
 if(!['interactive','cleared'].includes(state))return
 if(current)end(current)
 window.GKStudyUI?.forget()
 if(/^(study$|syncPanel$|center|semesterReport$|academic)/.test(modal))close()
 markSession(state)
 redraw()
}
function canAttach(){
 return !needsIdentity()&&!archived(t.id)&&!(detached()&&t.courses.some(c=>c.school))
}
function askIdentity(job,source,term){
 clearTimeout(job.watch);clearTimeout(job.timer)
 job.identity={source,id:term.id,revision:db.revision,current:db.current}
 show('确认本次登录','<p>本机已有这个学期的课表。要继续使用已保存的设置、日程和调课记录吗？</p>'+
  row('syncSame:'+job.ticket,'check','还是同一个账号','保留已有的日程和个人设置',1)+
  row('syncOther:'+job.ticket,'folder-sync','这是另一个账号','另存新课表，之前的课表可在「我的学期」查看',0)+
  btn('close','取消本次同步','text block top'),'syncIdentity')
}
function cancelIdentity(){
 if(!current?.identity)return
 delete current.identity
 end(current)
 redraw()
}
function chooseIdentity(job,same){
 const choice=job?.identity
 if(!choice||modal!=='syncIdentity'||document.hidden||paused)return
 if(db.current!==choice.current||db.revision!==choice.revision||!needsIdentity()||
    oldSheet(choice.source)?.id!==choice.id)return error(job,'cancel')
 delete job.identity
 close()
 try{presentTimetable(job,choice.source,same)}
 catch(e){error(job,e.code||'course')}
}
// An old or interrupted change-history write must not take down a valid timetable.
// Sanitize only the read view; leave the original backup and authoritative term alone.
function entry(id){
 const sheet=[...Object.values(db.campus?.sheets||{}),...retained()].find(x=>x&&x.id===id)
 if(!sheet||sheet.changes==null)return sheet
 const place=p=>p==null||typeof p==='object'&&(!p.date||typeof p.date==='string'&&K.validDate(p.date))
 const safe=x=>x&&typeof x.name==='string'&&typeof x.kind==='string'&&(x.from||x.to)&&place(x.from)&&place(x.to)
 if(Array.isArray(sheet.changes)&&sheet.changes.every(safe))return sheet
 return {...sheet,changes:Array.isArray(sheet.changes)?sheet.changes.filter(safe):[],issue:sheet.issue||'incomplete'}
}
const messages={
 login:'学校登录已失效，点此重新登录。',cancel:'已取消本次同步。',offline:'网络不可用，请联网后重试。',
 timeout:'学校响应较慢，请稍后重试。',network:'未连上教务系统，请检查网络或校园网。',
 tls:'无法验证学校的安全连接，已停止同步。',blocked:'学校登录页跳转到了校外网站。请重新登录，已保存的课表不受影响。',
 denied:'学校提示当前账号没有学业对比查询权限，请联系学院教务老师。',
 keyword:'请输入更完整的课程名称或编号，将结果限定在 120 条以内。',
 parts:'学校尚未提供这门课的成绩明细。',mismatch:'成绩记录发生变化，请刷新成绩列表后再查看。',
 course:'学校的课表格式有变化，本机课程未改动。',weeks:'有些课程的周次不明确，已保留本机课表。',
 calendar:'尚未确认这个学期的开学日期。',term:'没能识别当前学期。',short:'校方返回的课程明显减少，暂停覆盖。',changed:'查到的课程和本机课表不同，请核对登录账号。',
 'keep-changes':'调停课信息不完整，已保留上次的课表。','local-conflict':'校方变动和本地调整重叠，请先核对调停课记录。',
 incomplete:'调停课记录不完整，已保留上次结果。',storage:'本地空间不足，无法保存。',
 source:'调课来源和课表不一致，请在教务系统核对。',ambiguous:'同名课程无法唯一对应，请在教务系统核对。',
 'different-term':'调停课学期不匹配，已保留上次结果。',full:'本机学期已达上限，请先备份并移除一个旧学期。',
 unknown:'这次同步没有完成，仍可查看已保存的课表。'
}
const hint=code=>messages[code]||messages.unknown
const comparisonErrors={
 menu:'未能打开学业对比菜单，请刷新或进入教务系统查看。',
 form:'学校的学业对比页面未加载完成，请刷新重试。',
 yx:'上课院系列表未加载完成，请刷新重试。',
 nj:'年级列表未加载完成，请刷新或改选院系。',
 zy:'专业列表未加载完成，请刷新或改选年级。',
 query:'未找到可用的学业对比查询按钮，请刷新或打开教务系统。',
 frame:'培养方案页面未加载完成，请刷新重试。',
 identity:'学校返回的培养方案与所选专业不符，请改选专业。',
 report:'培养方案的学分或课程明细不完整，请刷新或打开教务系统核对。'
}
// Bind a record request to the selected, non-archived sheet. Keep the
// binding local and pass just one permission bit to the read-only bridge.
function recordOwner(){
 if(!active()||demo||broken||db.current!==t.id||!accountState().editable)return ''
 const at=entry(t.id)?.courseAt
 return Number.isSafeInteger(at)&&at>0&&at<=Date.now()?JSON.stringify([t.id,t.start,at]):''
}
function post(cmd,job=current,extra={}){
 if(!job)return
 if(job.phase==='record'&&cmd==='poll'&&job.owner&&!job.waiting&&job.owner===recordOwner())extra={...extra,includeStudentNumber:true}
 const raw=JSON.stringify({cmd,ticket:job.ticket,phase:job.phase,interactive:!!job.interactive,page:job.pages?.length||0,week:job.week||0,part:job.part||0,...(job.phase==='list'?{keyword:job.keyword}:job.phase==='comparison'?{choices:job.choices}:{}),seen:job.seen||0,confirmEmpty:!!job.confirmEmpty,bound:!!job.bound,...extra})
 if(window.GuankeDevice?.sync)window.GuankeDevice.sync(raw)
 else window.webkit.messageHandlers.sync.postMessage(raw)
}
function brief(){
 if(current?.identity)return '等待确认本次登录'
 if(current?.study&&!current.homeSheet)return '正在查询'+GKStudyUI.title(current.phase)
 if(current&&!current.homeSheet)return current.waiting?'等待学校登录':current.phase==='changes'?(current.held?'正在核对调停课':'课表已同步 · 正在核对调停课'):'正在同步课表'
 const c=db.campus
 if(loginExpired())return '登录已失效 · 重新登录'
 if(c?.error==='offline'||c?.error==='network'||!online)return demo?'连接未成功 · 查看原因':'连接未成功 · 已保留课表'
 if(c?.error&&!['cancel','keep-changes'].includes(c.error))return '同步未完成 · 查看原因'
 if(!active())return '同步课表和调停课'
 const e=entry(t.id)
 if(!e)return '查看同步学期'
 if(e.issue)return '课表已保存 · 调停课待核对'
 if(e.courseAt)return e.changes?.length?e.changes.length+' 条变动':''
 return '查看同步状态'
}
// Timetable sync survives restarts. It is not evidence of a live school session.
function profileStatus(){
 if(!available)return '网页版 · 仅本机课表'
 if(current?.waiting)return '等待学校登录'
 if(needsIdentity())return '本次登录待确认'
 if(detached())return '已断开教务同步'
 if(loginExpired())return '登录已失效'
 const at=active()&&!archived(t.id)&&entry(t.id)?.courseAt
 if(Number.isFinite(at)&&at>0&&at<=Date.now())return '已同步'
 return '登录状态未知'
}
 function accountState(){
  const sheet=!demo&&!archived(t.id)&&entry(t.id)
  const linked=!!(available&&active()&&sheet?.courseAt&&canAttach())
  const status=needsIdentity()||detached()||current?.waiting||loginExpired()||!available?profileStatus():
   current&&!current.study?'同步中':linked?'已同步':archived(t.id)?'本机保留':demo?'未连接教务':'本机课表'
  return {linked,status,stamp:'',editable:!demo&&!broken&&canAttach()&&!detached()&&!needsIdentity()&&
   (linked||!t.courses.some(c=>c.school))&&!loginExpired()}
 }
function status(){
 if(!available||demo&&(current||!db.campus?.error))return ''
 if(!brief())return ''
 const cls=current?'working':db.campus?.error||entry(t.id)?.issue?'partial':!active()?'off':''
 return btn('syncPanel',`<i></i><span>${E(brief())}</span>`+I('chevron-right',15),'syncMini '+cls)
}
function welcome(){
 const c=db.campus||{}
 const label=current?brief():c.error==='login'?'重新登录教务':c.error&&c.error!=='cancel'?'重试同步':'登录教务并同步'
 return `<div class="firstSync"><img width="38" height="38" src="icon-192.png" alt=""><span><b>i莞大</b><small>同步课程与调停课</small></span>${btn(current?'syncPanel':'syncNow',E(label),'primary')}</div>`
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
 return section('学校调停课')+`<div class="linkedChanges">${e.changes.map((v,i)=>`<article><span class="pill">${E(v.kind)}</span><div><strong>${E(v.name)}</strong>${v.from?`<small>${v.to?'调整前 ':'已停课 '}${E(when(v.from))}</small>`:''}${v.to?`<small>${v.from?'改至 ':'补课 '}${E(when(v.to))}${v.to.teacher?' · '+E(v.to.teacher):''}</small>`:''}</div>${v.to?.date||v.from?.date?btn('syncJump:'+i,I('chevron-right',20),'icon',v.to?'查看调整后当天':'查看停课当天'):''}</article>`).join('')}</div>`
}
function panel(){
 const c=db.campus||{},e=entry(t.id)||c.sheets?.[c.lastCode]
 const names=Object.keys(c.sheets||{}).filter(k=>e&&c.sheets[k]?.id===e.id)
 const hintLine=brief()
 show('教务同步',`<div class="syncPanel">${hintLine?'<h3>'+E(hintLine)+'</h3>':''}<p class="muted">东莞理工学院 · ${E(names[0]||'学校统一身份认证')}</p>`+
 (!current&&c.error&&c.error!=='cancel'&&c.error!=='blocked'?`<p class="note warn">${E(hint(c.error))}</p>`:'')+
 (e?.issue&&current?.phase!=='changes'?`<p class="note warn">调停课未更新，请到教务系统核对。</p>`:'')+
 `<p class="muted">账号和验证码只在学校登录页输入。同步后可离线查看课表。</p>`+
 actionGrid('sync-actions',[
  current?['syncStop','x',current.phase==='changes'?'停止核对':'取消同步',2]:['syncNow','refresh-cw',active()&&!loginExpired()?'立即同步':'登录并同步',0],
  ['syncOfficial','school','校方调停课',1]
 ])+'</div>','syncPanel')
}
function redraw(){
 if(modal==='syncPanel')panel()
 else if(!modal&&(window.GKNative||tab!=='school')&&!document.activeElement?.matches('input,textarea,select'))render()
}
function oldSheet(source){
 if(detached())return null
 const code=GKSchool.parseTerm(source.term),sheet=db.campus?.sheets?.[code]
 const match=db.terms.find(a=>a.id===sheet?.id)
 if(match)return match
 // Only a never-linked local import can be adopted by title. A timetable
 // retained after disconnect must remain a separate local copy.
 const choices=db.terms.filter(a=>a.start===K.TERMS[code]&&a.title===K.termTitle(code)&&!archived(a.id)&&!a.courses.some(c=>c.school))
 return choices.length===1?choices[0]:null
}
// A teaching calendar is already being read at the student's request. Keep
// only confirmed date pairs belonging to the open, synchronized term.
function applyCalendar(page){
 if(demo||broken||!active()||needsIdentity()||!t?.courses?.some(c=>c.school))return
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
 clearTimeout(job.timer);clearTimeout(job.watch);job.observer?.disconnect();current=null
 if(!job.detached)post('finish',job)
 if(job.identity&&modal==='syncIdentity')close()
 window.GKUpdate?.idle?.()
 return true
}
function onTermSelection(){
 // Switching away then back to the same id must still invalidate old replies.
 if(current&&!current.installing)end(current)
 if(modal==='study')close()
 // A query can finish under a new login while the previous term is still
 // selected. Clear its rows before that term can be reopened from the archive.
 if(t&&t.id!==db.current){
  window.GKStudyUI?.forget()
  // Forgetting these results also invalidates the completed pass. An
  // explicit clear or expired login must still suppress it on returning.
  if(!overviewBlocked)resetOverview(null)
 }
}
function ownsSheet(job){
 const sheet=db.campus?.sheets?.[job.code]
 return current===job&&active()&&!broken&&!demo&&db.current===job.termId&&t.id===job.termId&&
  db.campus.lastCode===job.code&&sheet===job.sheet&&sheet.id===job.termId&&
  sheet.courseAt===job.courseAt&&sheet.changesAt===job.changesAt&&GKSchool.schoolVersion(t)===job.version
}
function error(job,code){
 if(current!==job)return
 if(job.study){
  if(job.homeSheet){
   end(job)
   if(job.phase==='record'&&['network','offline','timeout','invalid','incomplete'].includes(code))failedRecord=job.homeSheet
   if(code==='offline'||code==='network'||code==='timeout')retryOnConnection=job.phase
   else if(!['invalid','incomplete'].includes(code))skipHome()
   if(code==='login')expiredSheet=job.homeSheet
   if(code==='login'||code==='mismatch'||code==='authInteraction')GKStudyUI.forget()
   window.GKNative?.schedule()
   return
  }
  if(job.part){if(end(job))GKStudyUI.partFailed(hint(code));return}
  const explanation=job.phase==='comparison'&&['invalid','incomplete','timeout'].includes(code)&&comparisonErrors[job.stage]
  if(end(job))GKStudyUI.failed(job.phase,explanation||(code==='invalid'||code==='incomplete'?'查询结果不完整，请刷新或打开教务系统查看。':hint(code)),code)
  return
 }
 if(job.phase==='changes'){
  const own=ownsSheet(job)
  end(job)
  if(code==='login')window.GKStudyUI?.forget()
  if(!own)return
  // The saved timetable and the last verified adjustments are never replaced
  // by an error, a partial page, or an unanswered login challenge.
  if(code!=='storage'&&code!=='cancel')update(s=>{
   const sheet=s.campus.sheets[job.code]
   sheet.issue=code
   s.campus.error=code==='login'?'login':sheet.changes?.length?'keep-changes':''
  })
  redraw()
  return
 }
 if(!end(job))return
 if(!broken&&code!=='storage')update(s=>{s.campus={...s.campus,error:code}})
 redraw()
 if(code==='login')window.GKStudyUI?.forget()
 if(job.interactive||code==='login')toast(hint(code))
}
function presentTimetable(job,source,reuse){
 const matched=oldSheet(source)
 if(needsIdentity()&&matched&&reuse===undefined){
  GKSchool.readTerm(source,matched.start) // Only prompt on a complete, recognizable capture.
  return askIdentity(job,source,matched)
 }
 const separate=detached()||needsIdentity()&&reuse!==true
 const old=separate?null:matched
 const input=GKSchool.readTerm(source,old?.start)
 const code=input.code,previous=separate?null:db.campus?.sheets?.[code]
 if(!old&&db.terms.length>=16)return error(job,'full')
 const first=!Object.values(db.campus?.sheets||{}).some(s=>s?.courseAt)
 let result
 try{result=GKSchool.stage(input,old,previous?.changes)}
 catch(e){
  // A changed base that cannot safely replay old overrides stays untouched
  // until we have a complete replacement, even on a successful course read.
  if(e.code!=='keep-changes'||!old||old.id!==t.id||previous?.id!==old.id||!active())throw e
  job.held=input
 }
 if(result){
  const id=result.term.id,same=!demo&&id===t.id
  const courseAt=Math.max(Date.now(),(Number(previous?.courseAt)||0)+1)
  if(!update(s=>{
   if(old)s.terms[s.terms.findIndex(a=>a.id===id)]=result.term
   else s.terms.push(result.term)
   s.current=id
   const sheets=separate?{}:{...s.campus?.sheets}
   // Keep the unlinked snapshots with the old local terms, never as
   // candidates for this login's course or adjustment merge.
   const saved=retained().slice()
   if(separate)for(const row of Object.values(s.campus?.sheets||{})){
    if(row?.id&&s.terms.some(x=>x.id===row.id)&&!saved.some(x=>x?.id===row.id))saved.push(row)
   }
   sheets[code]={id,courseAt,changesAt:previous?.changesAt||0,changes:result.history,issue:'pending'}
   if(separate)clearProfiles(s)
   else if(!previous&&Array.isArray(s.centerProfiles))s.centerProfiles=s.centerProfiles.filter(p=>p.id!==id)
   s.campus={active:true,lastCode:code,sheets,error:''}
   if(saved.length)s.campus.retained=saved
  }))return error(job,'storage')
  sessionWarning='';expiredSheet=null
  window.GKStudyUI?.forget()
  if(same){t=result.term;items=K.slots(t)}
  else{
   job.installing=true
   try{
    selectData()
    if(tab!=='agenda'){focusMode=startFull();tab='table'}
   }finally{job.installing=false}
  }
 }
 const sheet=db.campus.sheets[code]
 Object.assign(job,{phase:'changes',code,termId:t.id,version:GKSchool.schoolVersion(t),sheet,
  courseAt:sheet.courseAt,changesAt:sheet.changesAt,interactive:false,since:Date.now(),
  confirmEmpty:!!(sheet.changes?.length||t.courses.some(c=>c.extra)||t.overrides.some(o=>o.school)),
  bound:source.bound===true,authSince:0})
 if(modal==='syncPanel')close()
 render()
 // Hand the user a fully stored and selectable timetable before starting the
 // read-only second phase. The event contains no course or identity data.
 if(result){
  toast('课表已同步，正在核对调停课')
  window.dispatchEvent(new CustomEvent('gkTimetableReady',{detail:{first,code,termId:t.id}}))
  window.GKCalendar?.refresh(result.term)
 }
 if(current!==job)return
 post('home',job)
 pulse(job,55)
}
function commitChanges(job){
 if(!ownsSheet(job)){end(job);return}
 // An open form may still reference a lesson which is about to move or be
 // cancelled. Release the WebView immediately, then rebase once on close.
 if(modal&&modal!=='syncPanel'&&SHEET.querySelector('form')){
  clearTimeout(job.timer);clearTimeout(job.watch)
  if(!job.detached){post('finish',job);job.detached=true}
  job.observer?.disconnect()
  job.observer=new MutationObserver(()=>{
   job.observer.disconnect()
   if(current===job)commitChanges(job)
  })
  job.observer.observe(SHADE,{attributes:true,attributeFilter:['hidden']})
  return
 }
 try{
  const result=job.held?GKSchool.merge(job.held,t,job.pages,job.sheet.changes):GKSchool.reconcile(t,job.code,job.pages)
  if(result.issue)return error(job,result.issue)
  const changed=JSON.stringify(result.history)!==JSON.stringify(job.sheet.changes)
  const i=db.terms.findIndex(term=>term.id===job.termId)
  if(i<0||db.terms[i]!==t)return end(job)
  if(!update(s=>{
   s.terms[i]=result.term
   const sheet=s.campus.sheets[job.code]
   sheet.changes=result.history;sheet.changesAt=Date.now();sheet.issue=''
   if(job.held){sheet.courseAt=sheet.changesAt;delete s.campus.identityPending}
   s.campus.error=''
  }))return error(job,'storage')
  end(job)
  t=result.term;items=K.slots(t)
  if(job.held){sessionWarning='';expiredSheet=null;window.GKStudyUI?.forget();window.GKCalendar?.refresh(t)}
  render()
  if(modal==='syncPanel')panel()
  if(changed&&!modal)toast('校方调停课有更新')
 }catch(e){error(job,e.code||'incomplete')}
}
function retryDelay(reply,fallback){
 const delay=reply?.after
 return Number.isFinite(delay)?Math.max(55,Math.min(750,delay)):fallback
}
function pulse(job,delay=650){
 if(job!==current||job.committing||job.detached||job.identity)return
 if(job.homeSheet&&Date.now()-job.started>18000)return error(job,'timeout')
 clearTimeout(job.timer);clearTimeout(job.watch)
 if(paused||document.hidden)return
 const timeout=job.waiting?600000:job.phase==='course'?65000:45000
 if(Date.now()-job.since>timeout)return error(job,job.waiting?'login':'timeout')
 job.timer=setTimeout(()=>{
  if(job!==current||document.hidden||paused)return
  job.watch=setTimeout(()=>{if(current===job)pulse(job,0)},5000)
  job.inFlight=true
  post('poll',job)
 },delay)
}
function report(ticket,reply){
 const job=current
 if(!job||job.ticket!==ticket||job.detached||job.committing)return
 if(job.homeSheet&&job.homeSheet!==linkedHome())return stopHome(true)
 if(typeof reply==='string')try{reply=JSON.parse(reply)}catch(_){reply={type:'invalid'}}
 if(reply?.phase&&reply.phase!==job.phase)return
 const type=reply?.type
 if(job.phase==='comparison'&&typeof reply?.stage==='string'&&Object.prototype.hasOwnProperty.call(comparisonErrors,reply.stage))job.stage=reply.stage
 if(job.adopted&&['login','session'].includes(type)){
  // Native interactivity is fixed at start. A manual tap may authorize a
  // fresh login, but must never join pages from two authentication sessions.
  end(job);GKStudyUI.forget(true);queryStudy(job.phase);return
 }
 // A brief SSO redirect before the first row can settle without interaction.
 // Never carry an already-read page across a login or identity mismatch.
 if(job.homeSheet&&(type==='mismatch'||type==='authInteraction'||type==='login'&&job.pages.length))
  return error(job,type)
 if(job.homeSheet&&['blocked','denied'].includes(type))
  return error(job,'blocked')
 if(job.identity){
  if(['login','session','network','tls','blocked','cancel'].includes(type))error(job,'cancel')
  return
 }
 if(job.study&&type==='session')return error(job,'login')
 if(type==='authInteraction'){
  if(job.interactive&&job.waiting)markSession('interactive')
  return
 }
 if(type==='pageReady'){
  if(!job.inFlight)pulse(job,20)
  return
 }
 clearTimeout(job.watch);job.inFlight=false
 if(job.phase==='changes'){
  if(!ownsSheet(job)){end(job);return}
  if(type==='login'||type==='session'||type==='emptyHome')return error(job,type==='emptyHome'?'network':'login')
 }
 // Never follow a rejected destination. After a school login, a cancelled
 // provisional page may race the normal HTTPS landing page. Re-open the
 // fixed student home once, using the school's own existing session only.
 if(type==='emptyHome'||type==='emptyComparison'&&job.phase==='comparison'){
  if(job.recovered||job.seen||job.pages?.length)return error(job,type==='emptyComparison'?'incomplete':'network')
  job.recovered=true;job.since=Date.now();job.authSince=0
  post('recover');return pulse(job,750)
 }
 if(type==='denied'&&job.phase==='comparison')return error(job,'denied')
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
  if(!job.waiting){
   job.waiting=true;job.since=Date.now()
   // Never append a newly authenticated page to the old session's prefix.
   if(job.study&&(job.part||job.pages.length)){
    job.restartStudy=true;job.pages=[];job.seen=0;job.keys.clear()
   }
   post('reveal');GKStudyUI.forget(!!job.study);if(!job.study)redraw()
  }
  return pulse(job,1000)
 }
 if(['course','portal','trusted','study'].includes(type))job.authSince=0
 if(job.waiting&&['course','portal','trusted','study'].includes(type)){
  job.waiting=false;job.since=Date.now();post('hide');if(!job.study)redraw()
  if(job.restartStudy){
   if(job.part)return error(job,'mismatch')
   end(job);queryStudy(job.phase,job.week,0,job.keyword,job.choices)
   return
  }
 }
 if(job.study){
  if(type==='gradeParts'){
   if(!job.part||job.phase!=='grade'||!GKStudy.partsValid(reply.data))return error(job,'incomplete')
   end(job);GKStudyUI.partLoaded(reply.data);return
  }
  if(type==='invalid'&&job.phase==='comparison'&&Number.isInteger(reply.reselect)&&
     reply.reselect>=0&&reply.reselect<job.choices.length){
   // Only go back to a shorter path. A stale department/year/program
   // must not pin Refresh to the same request forever.
   if(end(job))GKStudyUI.reselectComparison(reply.reselect,job.stage)
   return
  }
  if(type==='invalid'||type==='incomplete')return error(job,type)
  if(type==='study'){
   const data=reply.data
   if(job.phase==='record'){
    // A student card has one page. Never accumulate ID-bearing pages or
    // attach a reply to a different term, session or sync generation.
    if(!Array.isArray(data?.rows)||data.more||job.owner!==recordOwner())return error(job,'incomplete')
    if(!job.owner&&data.rows.some(r=>r?.name==='教务账号'&&!/^•••• [0-9]{4}$/.test(r.value)))return error(job,'incomplete')
   }
   if(job.phase==='comparison'&&(data?.more||data?.step!==job.choices.length||JSON.stringify(data.choices)!==JSON.stringify(job.choices)))return error(job,'incomplete')
   if(job.phase==='conclusion'&&(data?.group!==(job.week||1)||job.pages.length&&(data.verdict!==job.pages[0].verdict||data.degree!==job.pages[0].degree)))return error(job,'incomplete')
   if(!data||!Array.isArray(data.rows)||job.pages.length>=50||typeof data.more!=='boolean'||
      !data.term||job.pages.length&&(data.term!==job.pages[0].term||data.total!==job.pages[0].total)||
      !data.rows.length&&(!data.empty||data.more||job.seen))return error(job,'incomplete')
   if(job.homeSheet&&data.more&&(!Number.isInteger(data.total)||data.total>1100||!GKStudy.valid(job.phase,data)))return error(job,'incomplete')
   const hash=job.phase==='record'?'record':JSON.stringify(data.rows)
   if(job.keys.has(hash)||hash.length>450000)return error(job,'incomplete')
   job.keys.add(hash);job.pages.push(data);job.seen+=data.rows.length
   if(job.seen>1100||data.more&&job.seen>=data.total)return error(job,'incomplete')
   if(!data.more){
    if(job.part)return error(job,'mismatch')
    if(data.total!=null&&data.total!==job.seen)return error(job,'incomplete')
    const snapshot={...job.pages[0],rows:job.pages.flatMap(s=>s.rows),more:false,at:Date.now()}
    if(job.phase==='record')job.pages=[]
    if(!GKStudy.valid(job.phase,snapshot))return error(job,'incomplete')
    end(job)
    if(job.phase==='record')failedRecord=null
    if(!job.homeSheet&&loginExpired())expiredSheet=null
    if(job.homeSheet)GKStudyUI.acceptHome(job.phase,snapshot)
    else{
     if(job.phase==='cal')applyCalendar(snapshot)
     GKStudyUI.loaded(job.phase,snapshot)
    }
    if(overviewSheet&&!overviewBlocked&&overviewKinds.includes(job.phase)&&!GKStudyUI.homeNeeds(job.phase)){
     overviewReady.add(job.phase)
     overviewTried.add(job.phase)
     if(retryOnConnection===job.phase)retryOnConnection=''
    }
    return
   }
   if(!job.part&&!job.homeSheet)GKStudyUI.progress(job.seen,data.total,job.pages[0])
   job.since=Date.now()
  }
  const elapsed=Date.now()-job.since
  // Poll rendered state, never repeat the form query. Slow down on a busy site.
  const interval=retryDelay(reply,job.phase==='grade'?(elapsed<3800?165:elapsed<9500?310:640):elapsed<2600?215:420)
  return pulse(job,job.waiting?900:type==='trusted'?60:type==='study'?retryDelay(reply,60):interval)
 }
 if(type==='portal'&&job.phase==='course'){
  if(job.nav++>=2)return error(job,'course')
  post('course');return pulse(job,1200)
 }
 if(type==='course'&&job.phase==='course'){
  try{return presentTimetable(job,reply.source)}
  catch(e){return error(job,e.code||'course')}
 }
 if(type==='changes'&&job.phase==='changes'){
  const data=reply.data
  if(!Array.isArray(data?.rows)||job.pages.length>=25||typeof data.more!=='boolean'||
     data.page!=null&&data.page!==job.pages.length||job.pages.length&&
     (data.total!==job.pages[0].total||data.term!==job.pages[0].term)||
     data.total!=null&&(!Number.isSafeInteger(data.total)||data.total<0||data.total>500))return error(job,'incomplete')
  const hash=JSON.stringify(data.rows)
  if(job.keys.has(hash))return error(job,'incomplete')
  job.keys.add(hash);job.pages.push(data);job.seen+=data.rows.length
  if(job.seen>500||data.total!=null&&(data.more?job.seen>=data.total:job.seen!==data.total))return error(job,'incomplete')
  if(!data.more)return commitChanges(job)
  job.since=Date.now()
  return pulse(job,80)
 }
 if(type==='incomplete'||type==='invalid')return error(job,'incomplete')
 const elapsed=Date.now()-job.since
 pulse(job,type==='trusted'?60:retryDelay(reply,elapsed<3300?190:elapsed<9000?360:650))
}
// One foreground pass per linked sheet. All main tabs share the same ticket.
// Grades alone supply both GPA and earned credits, so read them first.
const overviewKinds=['grade','completion','exam','record']
let idleTimer=0,overviewSheet=null,overviewTab='',overviewBlocked=false,retryOnConnection='',failedRecord=null
function canRetryRecord(){
 return !!failedRecord&&failedRecord===entry(t.id)&&tab==='me'&&!document.hidden&&!paused&&
  !current&&!!recordOwner()&&GKStudyUI.homeNeeds('record')
}
const overviewTried=new Set(),overviewReady=new Set(),interrupted=new Set()
function resetOverview(sheet){
 clearTimeout(idleTimer);idleTimer=0
 overviewSheet=sheet;overviewBlocked=false;retryOnConnection='';failedRecord=null
 overviewTried.clear();overviewReady.clear();interrupted.clear()
}
function nextOverview(){
 if(overviewBlocked)return
 const needed=k=>!overviewTried.has(k)&&GKStudyUI.homeNeeds(k)
 // A stalled grade/plan read must not lock out the account page. Retain
 // the original retry for that module and never retry the same failed job.
 if(tab==='me'&&retryOnConnection!=='record'&&needed('record'))return 'record'
 if(retryOnConnection||!termOverview(overviewSheet))return
 return overviewKinds.find(needed)
}
function termOverview(sheet){
 if(!sheet||sheet!==db.campus.sheets?.[db.campus.lastCode]||db.campus.error||sheet.issue)return false
 const currentWeek=week(t)
 return currentWeek>=1&&currentWeek<=t.count
}
function linkedHome(takingOver=false){
 if(!available||!window.GKNative||!online||globalThis.navigator?.onLine===false||paused||document.hidden||(modal&&!takingOver)||
   demo||broken||!active()||!canAttach()||loginExpired()||db.current!==t.id)return null
 const {lastCode,sheets}=db.campus
 // Earlier terms in the same account can read the student card on demand.
 // Never search retained terms, match a title, or borrow another sheet.
 let code=lastCode,sheet=sheets?.[code]
 if(tab==='me'&&sheet?.id!==t.id){
  const matches=Object.entries(sheets||{}).filter(([,row])=>row?.id===t.id)
  if(matches.length!==1)return null
  ;[code,sheet]=matches[0]
 }
 if(!sheet||sheet.id!==t.id||GKSchool.parseTerm(code)!==code||
    !Number.isSafeInteger(sheet.courseAt)||sheet.courseAt<=0||sheet.courseAt>Date.now())return null
 if(termOverview(sheet))return sheet
 // A verified enrolment remains valid between teaching weeks and when
 // timetable adjustments alone were incomplete. Only read the card, on
 // an explicit profile visit. Never bypass a login or identity failure.
 if(tab!=='me'||db.campus.error&&db.campus.error!=='keep-changes')return null
 return !sheet.issue||['pending','incomplete','network','offline','timeout','cancel','local-conflict'].includes(sheet.issue)?sheet:null
}
function stopHome(resume=false){
 clearTimeout(idleTimer);idleTimer=0
 if(!current?.homeSheet)return
 const k=current.phase
 if(resume&&current.homeSheet===overviewSheet&&!interrupted.has(k)){
  interrupted.add(k)
  overviewTried.delete(k)
 }
 end(current)
}
function warmHome(){
 const sheet=linkedHome()
 if(!sheet||sheet!==overviewSheet)stopHome(!!modal||document.hidden||paused)
 if(!sheet)return
 // Clearing queries applies across term switches until a new sync.
 if(overviewBlocked&&overviewSheet===db.campus.sheets?.[db.campus.lastCode])return
 if(overviewSheet!==sheet)resetOverview(sheet)
 if(overviewBlocked)return
 // A tab visit may renew expired, previously verified data. Rendering
 // the same screen or expiring a cache entry never starts a periodic read.
 if(overviewTab!==tab){
  overviewTab=tab
  if(tab==='me'&&!current&&retryOnConnection!=='record'&&GKStudyUI.homeNeeds('record')){
   overviewTried.delete('record');interrupted.delete('record')
  }
  for(const k of overviewReady){
   const visible=k==='record'?tab==='me':tab==='agenda'||tab==='school'
   if(visible&&GKStudyUI.homeNeeds(k)){
    overviewReady.delete(k);overviewTried.delete(k);interrupted.delete(k)
   }
  }
 }
 if(current||idleTimer||!nextOverview())return
 idleTimer=setTimeout(()=>{
  idleTimer=0
  if(linkedHome()!==sheet||current)return
  const kind=nextOverview()
  if(!kind)return
  queryStudy(kind,0,0,'',[],sheet)
  window.GKNative?.schedule()
 },overviewTried.size?200:550)
}
function skipHome(){
 stopHome()
 resetOverview(db.campus?.sheets?.[db.campus.lastCode]||null)
 overviewBlocked=true
}
function queryStudy(kind,week=0,part=0,keyword='',choices=[],homeSheet=null){
 if(!available||!GKStudy.kinds.includes(kind))return false
 if(kind==='comparison'&&!GKStudy.validChoices(choices))return false
 if(kind==='conclusion'&&(!Number.isInteger(week)||week<0||week>4))return false
 if(current){
  if(!homeSheet&&!part&&current.phase===kind&&current.homeSheet&&
    current.homeSheet===linkedHome(true)&&!current.authSince){
   const job=current
   job.homeSheet=null;job.adopted=true;job.since=Date.now()
   if(job.pages.length)GKStudyUI.progress(job.seen,job.pages[0].total,job.pages[0])
   return true
  }
  if(!current.study&&current.interactive)return false
  if(current.homeSheet)stopHome(true)
  else end(current)
 }
 const job=current={ticket:uid(),study:true,phase:kind,week,part,keyword,choices:kind==='comparison'?[...choices]:[],homeSheet,started:Date.now(),interactive:!homeSheet,pages:[],seen:0,keys:new Set(),since:Date.now()}
 if(kind==='record')job.owner=recordOwner()
 if(homeSheet||!part&&overviewKinds.includes(kind)&&overviewSheet&&overviewSheet===linkedHome(true))overviewTried.add(kind)
 try{post('start');pulse(job,110)}catch(_){error(job,'network')}
 return true
}
function cancelStudy(){if(current?.study)end(current)}
// Both native transports finish clearing the old cookies before navigating
// a following start. Never reuse schedule notes on an explicit account switch.
function restartLogin(switching){
 stopHome()
 if(!available||broken||current)return toast('请先结束正在进行的学校查询或同步。')
 const reset=switching||detached()||!active()
 window.GKStudyUI?.forget()
 if(!update(s=>{
  if(reset)clearProfiles(s)
  s.campus={...s.campus,active:!reset,detached:reset,identityPending:!reset,error:''}
 }))return
 sessionWarning='';expiredSheet=null
 post('logout',{ticket:uid(),phase:'course'})
 begin()
}
// A timetable read can only originate in the explicit sync control.
function begin(){
 if(!available||broken||current)return
 close()
 const job=current={ticket:uid(),phase:'course',interactive:true,pages:[],seen:0,keys:new Set(),since:Date.now(),nav:0}
 redraw()
 try{post('start');pulse(job,120)}catch(_){error(job,'network')}
}
function handle(k){
 if(!available)return false
 if(k.startsWith('sync'))stopHome(k==='syncPanel')
 if(k.startsWith('syncSame:')||k.startsWith('syncOther:')){
  if(current&&k.split(':')[1]===current.ticket)chooseIdentity(current,k.startsWith('syncSame:'))
  return true
 }
 if(/^syncJump:\d+$/.test(k)){jump(+k.split(':')[1]);return true}
 switch(k){
  case 'syncPanel':panel();break
  case 'syncNow':if(current?.phase==='changes')end(current);current?panel():begin();break
  case 'syncStop':if(current)error(current,'cancel');close();redraw();break
  case 'syncOfficial':if(current)error(current,'cancel');close();live('reschedule');break
  case 'syncOff':show('退出教务账号',`<p>退出后清除学校登录状态、查询记录与本机自填资料，保留课表和日程。</p><div class="btns">${btn('close','取消','secondary')}${btn('syncDisconnect','确认退出','danger')}</div>`);break
  case 'syncDisconnect':
   window.GKStudyUI?.forget()
   if(current)error(current,'cancel')
   if(update(s=>{clearProfiles(s);s.campus={...s.campus,active:false,detached:true,identityPending:false,error:''}})){
     sessionWarning='';expiredSheet=null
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
 window.GKStudyUI?.prunePreview?.()
 window.gkSyncReport=report
 window.gkSchoolSession=externalSession
 window.gkSyncPause=()=>{paused=true;stopHome(true);if(current&&!current.detached){clearTimeout(current.watch);clearTimeout(current.timer)}}
 window.gkSyncResume=()=>{
  // The activity can resume before the embedded page becomes visible.
  // Keep the pending redraw until the first visible frame, even mid-query.
  if(document.hidden)return
  const resumed=paused
  paused=false
  if(resumed&&window.gkReady&&(tab==='school'||tab==='me'))window.GKNative?.schedule()
  if(current){current.since=Date.now();pulse(current,230);return}
  if(window.gkReady)warmHome()
  window.GKUpdate?.idle?.()
 }
 document.addEventListener('visibilitychange',()=>document.hidden?window.gkSyncPause():window.gkSyncResume())
 window.addEventListener('storage',e=>{if((current?.phase==='changes'||current?.identity)&&(e.key===null||e.key===DB))end(current)})
 window.addEventListener('offline',()=>{online=false;if(current)error(current,'offline');else redraw()})
 window.addEventListener('online',()=>{
  online=true
  if(retryOnConnection){
   overviewTried.delete(retryOnConnection);interrupted.delete(retryOnConnection)
   retryOnConnection=''
  }
  redraw()
 })
 window.gkSyncResume()
}
function homeReading(){
 return current?.homeSheet?current.phase:idleTimer&&linkedHome()?nextOverview()||'':''
}
return {available,init,handle,queryStudy,cancelStudy,onTermSelection,cancelIdentity,canAttach,archived,status,welcome,preview,weekChanges,brief,profileStatus,accountState,restartLogin,entry,active,warmHome,skipHome,homeReading,canRetryRecord,isPaused:()=>paused,isBusy:()=>!!current&&!current.homeSheet}
})()
