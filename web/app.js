'use strict'
const $=s=>document.querySelector(s)
let focusMode=false, overviewOpen=false, lastPreview, lastTheme, lastTab
const nativeSchool=!!(window.GuankeDevice?.school||window.webkit?.messageHandlers?.school)
if(!nativeSchool&&/^https?:$/.test(location.protocol)){
 const manifest=document.createElement('link')
 manifest.rel='manifest';manifest.href='app.webmanifest';document.head.append(manifest)
}
const DB='guanke-local-1',MAIN=$('#main'),SHEET=$('#sheet'),SHADE=$('#shade'),TABS=$('#tabs')
const {DAYS,TIMES,range,uid,week,now,dateOf,day,md,plus,shortRoom,termTitle,weekText,parseWeeks,mins}=K
const I=(name,size=21)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85">${name==='house'?'<path d="M3 10 12 3 21 10V20H15V14H9V20H3Z"/>':GKIcons[name]||GKIcons['book-open']}</svg>`
const E=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const clone=x=>JSON.parse(JSON.stringify(x))
const compactName=c=>c.short||c.name
const nameOf=d=>'周'+DAYS[d-1]
const pretty=d=>md(d,true)+' '+nameOf(day(d))
const section=(head,action='')=>`<div class="spread section"><h2>${E(head)}</h2>${action}</div>`
const btn=(act,html,style='text',label='',other='')=>`<button type="button" class="${style}" data-a="${E(act)}" ${label?`aria-label="${E(label)}"`:''} ${other}>${html}</button>`
const ib=(act,icon,label,style='')=>btn(act,I(icon,22),'icon '+style,label)
const badge=(icon,c=0)=>`<span class="badge c${c}">${I(icon)}</span>`
const row=(act,icon,head,sub='',c=0,meta='',style='')=>btn(act,`<span class="iconBg c${c}">${I(icon,20)}</span><span class="grow"><b>${E(head)}</b>${sub?`<small>${E(sub)}</small>`:''}</span><span class="end small">${meta||I('chevron-right',17)}</span>`,'line '+style)
const group=x=>`<div class="group">${x}</div>`
const tile=(a,ic,s,c)=>btn(a,badge(ic,c)+E(s),'')
const actionGrid=(key,choices)=>'<div class="actionGrid" data-grid="'+key+'">'+choices.map(([act,ic,name,tone])=>
 btn(act,badge(ic,tone)+'<b>'+E(name)+'</b>','actionTile','',`data-tone="${tone}"`)).join('')+'</div>'
const empty=(ic,head,sub,action='')=>`<div class="empty">${I(ic,32)}<h3>${E(head)}</h3><small>${E(sub)}</small>${action}</div>`
const segmented=(a,options,chosen,style='')=>`<div class="segment ${style}">${options.map(([v,l])=>btn(a+':'+v,l,chosen==v?'on':'','',`aria-pressed="${chosen==v}"`)).join('')}</div>`
const opt=(v,s,cur)=>`<option value="${E(v)}" ${v==cur?'selected':''}>${E(s)}</option>`
const txt=(id,s,val='',ph='',max=100,req='')=>`<label>${s}<input name="${id}" type="text" maxlength="${max}" placeholder="${E(ph)}" value="${E(val)}" ${req}></label>`
const noteField=v=>`<label>备注<textarea name="note" rows="2" maxlength="1500" placeholder="教室变动、作业要求…">${E(v)}</textarea></label>`
const form=(id,content,submit='保存')=>`<form id="${id}" autocomplete="off">${content}<p class="error" role="alert"></p><button class="primary block" type="submit">${E(submit)}</button></form>`
const until=(n)=>n<=0?'正在进行':n<60?`${n} 分钟后`:`${Math.floor(n/60)} 小时${n%60?' '+n%60+' 分':''}后`
const fmtParts=x=>'第 '+x.first+(x.first===x.last?'':'–'+x.last)+' 节'
const label=x=>x.begin+'–'+x.end
const bright=matchMedia('(prefers-color-scheme: dark)')
const storageDefault=()=>({terms:[],current:'',view:'week',days:'auto',size:'default',theme:'auto',alarm:15})
// The native mirror may be newer than localStorage (for example after a
// quota failure). Compare to the actual local copy read by this tab.
let localSnapshot
let db=storageDefault(),msg='',noticeTimer,t,items,w,d,tab='agenda',demo=false,view,returnEl,modal='',pending=null,selectedWeeks,chosenColor,agendaFilter='courses',broken=false
try{
 const copies=[]
 let readable=false,invalid=false
 const inspectCopy=raw=>{
  if(!raw)return
  try{
   const candidate=JSON.parse(raw)
   if(!candidate||!Array.isArray(candidate.terms)||candidate.terms.length>16)throw Error('storage')
   candidate.terms=candidate.terms.map(K.cleanTerm)
   copies.push(candidate)
  }catch(_){invalid=true}
 }
 try{localSnapshot=localStorage.getItem(DB);inspectCopy(localSnapshot);readable=true}catch(_){}
 try{if(window.GuankeDevice?.loadCached){inspectCopy(window.GuankeDevice.loadCached());readable=true}}catch(_){}
 if(window.webkit?.messageHandlers?.cache){inspectCopy(window.gkBootSnapshot);delete window.gkBootSnapshot;readable=true}
 if(!readable||!copies.length&&invalid)throw Error('storage')
 const data=copies.sort((a,b)=>(Number(b.revision)||0)-(Number(a.revision)||0))[0]
 if(data){
  if(!Array.isArray(data.terms)||data.terms.length>16)throw Error('bad')
  db={...db,...data,terms:data.terms.map(K.cleanTerm)}
 }
}catch(_){broken=true;msg='本机存储不可用或数据异常，请先导出并检查浏览器存储。'}
// A successful localStorage write still uses the original string-only mirror.
// Track only the newest fallback. Each write is a complete snapshot.
let iosSavePending=null
function clearIOSSave(){
 const request=iosSavePending
 if(!request)return
 iosSavePending=null
 clearTimeout(request.timer)
 request.wait?.disconnect()
 request.note?.remove()
 if(modal==='iosSaveWarning')close()
}
function warnIOSSave(request,timeout){
 if(request!==iosSavePending)return
 if(request.settlePaper){
  clearIOSSave()
  request.settlePaper(false)
  return
 }
 const title=timeout?'未能确认保存结果':'本次改动未保存'
 const advice='请先备份课表，暂时不要重启i莞大。重启后可能恢复为改动前的数据。请检查设备剩余空间，再重新保存。课表备份不含个人资料和设置。'
 if(modal&&modal!=='iosSaveWarning'){
  // Keep the draft, ongoing login and confirmation controls intact. A custom
  // native panel may skip this note, so also show the warning on dismissal.
  if(!request.note){
   request.note=document.createElement('p')
   request.note.className='note warn'
   SHEET.querySelector('.sheethead')?.after(request.note)
   request.wait=new MutationObserver(()=>{
    if(!modal)warnIOSSave(request,request.timeout)
   })
   request.wait.observe(SHADE,{attributes:true,attributeFilter:['hidden']})
  }
  request.timeout=timeout
  request.note.textContent=title+'。'+advice
  window.GKNative?.schedule()
  return
 }
 request.wait?.disconnect()
 request.wait=null
 request.note=null
 show(title,'<p class="note warn">'+advice+'</p>'+
  (db.terms.length?btn('backup','备份课表','primary block'):'')+btn('close','知道了','text block'),'iosSaveWarning')
}
window.gkCacheResult=(revision,ok)=>{
 const request=iosSavePending
 if(!request||revision!==request.revision||typeof ok!=='boolean')return
 clearTimeout(request.timer)
 if(ok){
  clearIOSSave()
  request.settlePaper?.(true)
 }else queueMicrotask(()=>warnIOSSave(request,false))
}
function save(){
 // A fallback write owns the photograph until the native cache confirms it.
 if(iosSavePending?.settlePaper)return false
 if(broken){toast('无法写入，请先检查本机存储。');return false}
 // Never replace newer edits or a deletion in another open tab with this
 // tab's entire old database, even if this edit only changes a preference.
 try{
  const current=localStorage.getItem(DB)
  if(current!==(localSnapshot??null)){
   fail('其他页面已更改课表，本次未保存。请先记下当前输入，再刷新页面。')
   return false
  }
 }catch(_){/* Native storage may still be available. */}
 db.revision=(Number(db.revision)||0)+1
 const raw=JSON.stringify(db)
 let saved=false
 try{localStorage.setItem(DB,raw);localSnapshot=raw;saved=true}catch(_){}
 clearIOSSave()
 try{
  if(window.GuankeDevice?.cache)saved=window.GuankeDevice.cache(raw)||saved
  else if(window.webkit?.messageHandlers?.cache){
   const cache=window.webkit.messageHandlers.cache
   if(saved)cache.postMessage(raw)
   else{
    const request=iosSavePending={revision:db.revision}
    request.timer=setTimeout(()=>warnIOSSave(request,true),8000)
    cache.postMessage({raw,revision:request.revision})
    saved=true
   }
  }
 }catch(_){if(iosSavePending)window.gkCacheResult(iosSavePending.revision,false)}
 if(!saved)toast('本机空间不足，改动未能保存。请先导出备份。')
 return saved
}
function update(f){
 const old=clone(db)
 try{f(db);if(!save()){db=old;return false}return true}
 catch(e){db=old;fail(e.message);return false}
}
function modify(f){
 if(demo){toast('编辑前请先登录教务或新建课表。');return false}
 const draft=clone(t)
 try{
  f(draft)
  const next=K.cleanTerm(draft)
  if(!update(s=>{
   const i=s.terms.findIndex(a=>a.id===next.id)
   if(i===-1){if(s.terms.length>=16)throw Error('最多保留 16 个学期。');s.terms.push(next)}else s.terms[i]=next
   s.current=next.id
  }))return false
  t=next;items=K.slots(t);return true
 }catch(e){fail(e.message);return false}
}
function example(){
 const a=K.blank()
 const samples=[
 ['媒介研究',1,1,2,'6B-203',0],['数字影像',1,5,8,'实验室',1],['新闻写作',2,3,4,'6D-406',2],
 ['形体训练',2,7,8,'体育馆',5],['纪录片创作',3,1,4,'7A-302',3],['文学赏析',3,9,10,'6A-105',7],
 ['传播心理学',4,3,4,'6B-308',1],['声音设计',4,5,6,'录音棚',4],['大学英语',5,1,2,'6C-201',2],['短片策划',5,5,8,'6B-405',0]
 ]
 a.title='课表示例'
 if(week(a)<1||week(a)>a.count){a.start=K.plus(K.monday(now().date),-21);a.count=18}
 a.courses=samples.map(([name,day,first,last,room,color])=>({name,day,first,last,room,color,teacher:'',note:'',id:uid(),weeks:range(1,a.count),bell:'auto'}))
 return a
}
function selectData(){
 GKLink.onTermSelection()
 agendaPast=false;homeExpanded=false
 t=db.terms.find(a=>a.id===db.current)||db.terms[0]
 demo=!t
 if(demo)t=example()
 view=db.view==='day'?'day':'week'
 items=K.slots(t)
 w=Math.max(1,Math.min(t.count,week(t)));d=day(now().date)
}
let nativeNight
window.gkSystemNight=value=>{
 if(typeof value!=='boolean')return
 nativeNight=value
 if(db.theme==='auto'){paint();window.GKNative?.schedule()}
}
function paint(){
 const dark=db.theme==='dark'||db.theme==='auto'&&(nativeNight??bright.matches)
 document.documentElement.classList.toggle('dark',dark)
 document.documentElement.classList.toggle('reduceMotion',db.motion==='reduce')
 if(lastTheme===dark)return
 lastTheme=dark
 window.GuankeDevice?.theme?.(dark)
 $('meta[name="theme-color"]').content=dark?'#101827':'#f4f7fc'
}
if(bright.addEventListener)bright.addEventListener('change',()=>{paint();window.GKNative?.schedule()})
function toast(s){window.GKNative?.toast(s);clearTimeout(noticeTimer);$('#toast').textContent=s;noticeTimer=setTimeout(()=>$('#toast').textContent='',3300)}
function fail(s){if($('#sheet .error'))$('#sheet .error').textContent=s;else toast(s)}
function releaseWeekCanvas(){
 if(modal!=='weekImage')return
 const canvas=SHEET.querySelector('#weekPrint')
 if(canvas)canvas.width=canvas.height=0
}
// A short, in-memory trail for sheets. Retain search controls as live nodes so
// filters and disclosure state survive a drill-down. Never save an editor,
// login form, query results or a canvas. A term/account boundary ends the trail.
const panelParents=new Set([
 'about','aboutCredits','noticeList','centerPrivacy','centerAccount','dataTools','tableMenu',
 'freeTime','schoolGroup','nativeServices','itemDetail','overlapList','courseDates','unscheduled',
 '我的学期','课程与日程','导入课表','调停课记录','syncPanel','version','semesterReport',
 'academicPlans','academicRisk','academicReview','academicForecast','academicHistory',
 'academicAssessment','academicRemind','academicNotices','globalSettings'
])
const panelTrail=[]
let returningPanel=false
function clearPanelTrail(){
 if(panelTrail.some(p=>p.key==='study'))window.GKStudyUI?.dismiss()
 panelTrail.length=0;returningPanel=false
}
function recordPanel(next){
 if(!modal||SHADE.hidden||next==='syncIdentity'||next==='iosSaveWarning'){
  clearPanelTrail();return
 }
 if(next===modal||next==='deleteConfirm'||['gridStyle','gridPaper'].includes(next))return
 const last=panelTrail[panelTrail.length-1]
 if(last&&(last.tab!==tab||last.term!==t?.id)){clearPanelTrail();return}
 // A date in the same course opens a new occurrence, even when the previous
 // panel had the same title. Only explicit parent links unwind in place.
 if(last?.key===next&&modal!=='courseDates'&&modal!=='itemDetail'){
  panelTrail.pop();returningPanel=true;return
 }
 // The timetable editor and the catalogue own their own sub-navigation.
 if(['gridStyle','gridPaper'].includes(modal))return
 const fromStudy=modal==='study'&&['arrangement','itemDetail','academicReview','academicForecast','academicHistory'].includes(next)
 if(!fromStudy&&!panelParents.has(modal)&&!modal.startsWith('当天安排 · '))return
 if(panelTrail.length>=10){
  if(panelTrail.shift().key==='study')window.GKStudyUI?.dismiss()
 }
 const useModel=fromStudy||modal==='semesterReport'||modal.startsWith('academic')||modal.startsWith('center')||modal==='syncPanel'
 panelTrail.push({key:modal,tab,term:t?.id,scroll:SHEET.scrollTop,
  report:modal==='semesterReport'?$('#reportTerm')?.value:null,
  nodes:useModel?null:[...SHEET.childNodes]})
 returningPanel=false
}
function previousSheet(){
 if(!panelTrail.length||modal==='deleteConfirm')return false
 const parent=panelTrail.pop()
 if(parent.tab!==tab||parent.term!==t?.id){clearPanelTrail();close();return true}
 const height=!window.GKNative&&SHEET.animate?SHEET.offsetHeight:0
 releaseWeekCanvas()
 if(modal==='study')window.GKStudyUI?.dismiss()
 if(modal==='semesterReport'||modal==='centerEdit')GKCenters.dismiss()
 pending=null;deleteDraft=null;modal=parent.key;returningPanel=true
 if(parent.key==='semesterReport')GKCenters.openReport(parent.report)
 else if(parent.key==='study'){
  if(!GKStudyUI.resumeSheet()){close();return true}
 }else if(parent.key.startsWith('academic')){
  const op=parent.key.slice(8).toLowerCase()
  GKAcademics.action('academic:'+op)
 }else if(parent.key.startsWith('center'))GKCenters.action(parent.key)
 else if(parent.key==='syncPanel')GKLink.handle('syncPanel')
 else SHEET.replaceChildren(...parent.nodes)
 SHEET.scrollTop=parent.scroll;SHEET.focus({preventScroll:true})
 if(!window.GKNative&&SHEET.animate){returningPanel=false;moveSheet(-1,height)}
 window.GKNative?.schedule()
 return true
}
window.GKPanelTrail={
 has:()=>panelTrail.length>0,
 from:key=>panelTrail[panelTrail.length-1]?.key===key,
 reset:clearPanelTrail,
 direction:()=>{const b=returningPanel;returningPanel=false;return b}
}
let deleteDraft=null,sheetTravel=null,sheetExit=null,sheetSpring=null,gradeListTop=0
const pageTravel=[]
const sheetMotion=()=>!window.GKNative&&!!SHEET.animate&&!document.documentElement.classList.contains('reduceMotion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches
// Dragging the non-interactive part of the header follows the same route as
// Escape. Body scroll, toolbar buttons and unsaved forms own their gestures.
if(!window.GKNative){
 let drag=null
 SHEET.addEventListener('pointerdown',e=>{
  const head=e.target.closest('.sheethead')
  if(!head||!e.isPrimary||e.button!==0||e.target.closest('button')||SHEET.querySelector('form'))return
  sheetSpring?.cancel()
  head.setPointerCapture(e.pointerId)
  drag={head,id:e.pointerId,x:e.clientX,y:e.clientY,delta:0}
 })
 SHEET.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||!drag.head.isConnected)return
  const dy=e.clientY-drag.y
  drag.delta=dy>Math.abs(e.clientX-drag.x)*1.5?dy:0
  if(sheetMotion())SHEET.style.translate='0 '+Math.min(42,drag.delta*.45)+'px'
 })
 function release(e){
  if(!drag||drag.id!==e.pointerId)return
  const current=drag,offset=SHEET.style.translate
  drag=null;SHEET.style.translate=''
  if(current.head.isConnected&&e.type==='pointerup'&&current.delta>=74)window.gkBack()
  if(offset&&sheetMotion())sheetSpring=SHEET.animate([{translate:offset},{translate:'0 0'}],
   {duration:185,easing:'cubic-bezier(.22,.74,.25,1)'})
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])SHEET.addEventListener(name,release)
}
function sheetDistance(){
 // Include the space under a compact, vertically centred tablet sheet.
 return Math.max(SHEET.offsetHeight,Math.ceil(SHADE.getBoundingClientRect().bottom-SHEET.getBoundingClientRect().top))+1
}
function moveSheet(direction,height=0){
 sheetSpring?.cancel()
 sheetTravel?.cancel()
 for(const motion of pageTravel.splice(0))motion.cancel()
 if(!sheetMotion())return
 const timing={duration:direction<0?210:240,easing:'cubic-bezier(.22,.74,.25,1)'}
 if(!direction){
  sheetTravel=SHEET.animate([{transform:'translateY('+sheetDistance()+'px)'},{transform:'translateY(0px)'}],
   {duration:310,easing:timing.easing})
  return
 }
 // Keep the glass in place. Only move the visible contents and follow the
 // new intrinsic height, releasing it immediately after the transition.
 const next=SHEET.offsetHeight,top=SHEET.scrollTop
 if(height&&height!==next)sheetTravel=SHEET.animate([{height:height+'px'},{height:next+'px'}],timing)
 for(const el of SHEET.children){
  if(el.offsetTop>top+next)break
  if(el.offsetTop+el.offsetHeight<top||!el.offsetHeight)continue
  const offset=el.classList.contains('sheethead')?0:direction*20
  pageTravel.push(el.animate([{opacity:.62,translate:offset+'px 0'},{opacity:1,translate:'0 0'}],timing))
 }
}
function retireSheet(){
 sheetSpring?.cancel()
 sheetTravel?.cancel()
 for(const motion of pageTravel.splice(0))motion.cancel()
 if(!sheetMotion()){SHEET.replaceChildren();return}
 // Synchronously end the modal and release focus. The outgoing visual is
 // inert and can be interrupted by another open in the same event loop.
 SHADE.inert=true;SHADE.classList.add('retiring')
 sheetTravel=SHEET.animate([{transform:'translateY(0)'},{transform:'translateY('+sheetDistance()+'px)'}],
  {duration:235,easing:'cubic-bezier(.4,0,.8,.5)',fill:'forwards'})
 sheetExit=SHADE.animate([{opacity:1},{opacity:1,offset:.72},{opacity:0}],{duration:235})
 sheetExit.onfinish=e=>{
  if(!SHADE.hidden||sheetExit!==e.target)return
  SHADE.classList.remove('retiring');SHEET.replaceChildren();sheetTravel.cancel();sheetExit=null
 }
}
SHEET.addEventListener?.('scroll',()=>SHEET.classList.toggle('hasScrolled',SHEET.scrollTop>1),{passive:true})
function show(title,content,kind=''){
 const opening=SHADE.hidden,from=modal,heading=SHEET.querySelector('#subject')?.textContent
 const height=!window.GKNative&&!opening?SHEET.offsetHeight:0
 sheetSpring?.cancel()
 SHEET.style.translate=''
 const gradeChild=from==='study'&&kind==='study'&&['成绩分析','成绩明细'].includes(title)
 const gradeBack=from==='study'&&kind==='study'&&title==='课程成绩'&&['成绩分析','成绩明细'].includes(heading)
 if(gradeChild&&heading==='课程成绩')gradeListTop=SHEET.scrollTop
 if(sheetExit){sheetExit.cancel();sheetExit=null;sheetTravel?.cancel();SHADE.classList.remove('retiring')}
 SHADE.inert=false
 recordPanel(kind||title)
 if((modal==='semesterReport'||modal==='centerEdit')&&kind!==modal)GKCenters.dismiss()
 if(kind!=='deleteConfirm')deleteDraft=null
 releaseWeekCanvas()
 if(modal==='syncIdentity'&&kind!==modal)GKLink.cancelIdentity()
 if(SHADE.hidden)returnEl=document.activeElement
 modal=kind||title
 SHEET.innerHTML=`<div class="sheethead"><h2 id="subject">${E(title)}</h2>${panelTrail.length?ib('close','chevron-left','返回'):ib('close','x','关闭')}</div>`+content
 window.GKGlass?.showSheet(true);SHADE.hidden=false;$('#shell').inert=true;document.body.style.overflow='hidden'
 SHEET.classList.toggle('hasScrolled',!!(gradeBack&&gradeListTop>1))
 SHEET.scrollTop=gradeBack?gradeListTop:0;SHEET.focus({preventScroll:true})
 if(!window.GKNative){
  if(opening)moveSheet(0)
  else if(from!==modal||from==='study'&&heading!==title)moveSheet(returningPanel||gradeBack?-1:1,height)
  returningPanel=false
 }
}
function close(){
 if(SHADE.hidden)return
 if(modal==='semesterReport'||modal==='centerEdit')GKCenters.dismiss()
 if(modal==='deleteConfirm'&&deleteDraft){
  const draft=deleteDraft
  deleteDraft=null;modal='arrangement'
  SHEET.replaceChildren(...draft.nodes);SHEET.scrollTop=draft.scroll
  SHEET.focus({preventScroll:true});moveSheet(-1);return
 }
 clearPanelTrail();releaseWeekCanvas()
 if(modal==='syncIdentity')GKLink.cancelIdentity()
 if(modal==='study')window.GKStudyUI?.dismiss()
 window.GKGlass?.showSheet(false);SHADE.hidden=true;$('#shell').inert=false;document.body.style.overflow='';modal='';pending=null;gradeListTop=0
 retireSheet()
 if(returnEl?.isConnected)returnEl.focus({preventScroll:true})
}
function finish(s,top=false){close();render(top);if(s)toast(s)}
function startFull(){overviewOpen=!demo&&db.launch==='expanded';return !demo&&!window.GKNative&&db.launch==='full'}
function go(a){tab=a;overviewOpen=false;focusMode=a==='table'&&startFull();close();render(true)}
function moveWeek(x){if(x<1||x>t.count)return;w=x;close();render()}
// Both transports accept up to 1 MiB of UTF-8 JSON. Keep normal schedules
// byte-for-byte identical. For larger schedules K.slots supplies date order.
let limitedWidgetMinute=null
function widgetPayload(list,stamp){
 const limit=850*1024
 const rows=list.map(x=>[x.date,x.begin,x.end,compactName(x),shortRoom(x.room),DAYS[x.day-1]])
 const all=JSON.stringify(rows)
 if(all.length*3<limit)return {text:all}
 const encoder=new TextEncoder()
 if(encoder.encode(all).length<limit)return {text:all}
 const selected=[],past=[]
 let budget=limit-2 // opening bracket plus room to stay strictly below the cap
 function keep(i){
  const text=JSON.stringify(rows[i])
  const cost=encoder.encode(text).length+1 // comma or closing bracket
  if(cost>budget)return false
  selected[i]=text
  budget-=cost
  return true
 }
 for(let i=0;i<list.length;i++){
  const x=list[i]
  if(x.date<stamp.date||x.date===stamp.date&&x.end<=stamp.time)past.push(i)
  else if(!keep(i))break
 }
 // Past appointments can be interleaved with longer ongoing events today.
 for(let i=past.length-1;i>=0;i--)if(!keep(past[i]))break
 return {text:'['+selected.filter(Boolean).join(',')+']',limited:true}
}
function publishWidget(force=false){
 const appleWidget=window.webkit?.messageHandlers?.widget
 if(!items||!(window.GuankeDevice?.preview||appleWidget)||force&&appleWidget)return false
 const minute=Math.floor(Date.now()/60000)
 if(!force&&items===lastPreview&&(limitedWidgetMinute===null||limitedWidgetMinute===minute))return true
 try{
  // Android distinguishes a failed read from the empty guest preview.
  if(broken&&!appleWidget){
   if(force||window.gkPreview!==null)window.GuankeDevice.preview(null)
   window.gkPreview=null
   return false
  }
  const {text:compact,limited}=demo||broken?{text:''}:widgetPayload(items,now())
  if(force||compact!==window.gkPreview){
   if(appleWidget)appleWidget.postMessage(compact)
   else if(window.GuankeDevice.preview(compact)===false)return false
   window.gkPreview=compact
  }
  lastPreview=items
  limitedWidgetMinute=limited?minute:null
  return true
 }catch(_){return false}
}
if(window.GuankeDevice?.preview&&!window.webkit?.messageHandlers?.widget)window.gkRefreshWidget=()=>publishWidget(true)
function render(top=false){
 MAIN.classList.toggle("focusMode",focusMode&&tab==="table")
 MAIN.classList.toggle("tableScreen",tab==="table")
 publishWidget()
 paint()
 if(window.GKNative){GKNative.schedule();return}
 if(!TABS.childElementCount)TABS.innerHTML='<div class="brand"><img width="42" height="42" src="icon-192.png" alt="">i莞大</div>'+[['agenda','house','首页'],['table','calendar-days','课表'],['school','graduation-cap','教务'],['me','user-round','我的']].map(([id,ic,n])=>btn('tab:'+id,I(ic,23)+`<span>${n}</span>`,'','',id===tab?'aria-current="page"':'')).join('')
 const arrived=lastTab!==tab
 if(arrived){
  for(const n of TABS.querySelectorAll('button[data-a]')){
   if(n.dataset.a==='tab:'+tab)n.setAttribute('aria-current','page')
   else n.removeAttribute('aria-current')
  }
  lastTab=tab
 }
 MAIN.innerHTML=(broken?`<div class="note warn">${E(msg)}</div>`:'')+({table:tablePage,agenda:agendaPage,school:schoolPage,me:mePage}[tab])()
 if(tab==='agenda'&&arrived)MAIN.querySelector('.homeBoard')?.classList.add('arriving')
 window.GKGlass?.paint(tab,!!modal,document.documentElement.classList.contains('dark'))
 if(top&&window.scrollY)window.scrollTo({top:0,behavior:'instant'})
}
const title=(name,sub,tools='')=>`<header class="pagehead"><div class="grow"><h1>${E(name)}</h1>${sub?`<small>${E(sub)}</small>`:''}</div><div class="actions">${tools}</div></header>`
const actual=()=>week(t)
const today=()=>now().date
const byWeek=()=>items.filter(o=>o.week===w)
function timetableGroup(x){
 const layout=GKGrid.placements(items.filter(a=>a.date===x.date),TIMES)
 return [...layout.cells,...layout.gaps].find(g=>g.items.includes(x))
}
function tableFocus(n){
 const x=items.find(x=>x.date>n.date||x.date===n.date&&x.end>n.time)
 if(!x)return null
 const g=x.conflict&&timetableGroup(x)
 return g?.count>1?{...g.main,gridCount:g.count,tableAction:'overlaps:'+g.main.key}:{...x,tableAction:'detail:'+x.key}
}
function hero(){
 if(demo&&GKLink.available)return GKLink.welcome()
 if(demo)return `<div class="hero welcome"><div class="copy"><div class="eyebrow">${I('school',16)} 东莞理工学院</div><h2>把课表装进口袋</h2><p>导入教务系统的 Excel 课表</p>${btn('import',I('file-spreadsheet',18)+'导入课表','primary')}</div></div>`
 if(w!==actual()||view==='day'&&d!==day(today())){
   const shown=byWeek().filter(o=>view==='week'||o.day===d)
   const sum=shown.filter(o=>!o.event).reduce((a,x)=>a+x.last-x.first+1,0)
   return `<div class="hero"><div class="copy"><div class="eyebrow">${I('calendar-days',17)} ${view==='week'?'第 '+w+' 周':pretty(dateOf(t,w,d))}</div><h2>${shown.length?shown.length+' 项安排':'没有安排'}</h2><p>${sum?'共 '+sum+' 节课':'暂无排课'}${shown.some(o=>o.conflict)?' · 存在冲突':''}</p></div></div>`
  }
 const n=now(),x=tableFocus(n)
 if(x){
  let same=x.date===n.date,tom=x.date===plus(n.date,1),live=same&&x.begin<=n.time
  const state=x.gridCount>1?x.gridCount+' 项冲突':live?'正在进行':same?'下一项 · '+until(mins(x.begin)-n.mins):tom?'明天 · '+x.begin:'下一项 · '+pretty(x.date)
  return btn(x.tableAction,`<div class="copy"><div class="eyebrow">${I(live?'clock':'clock-3',16)} ${state}</div><h2>${E(x.name)}</h2><p>${label(x)}　${E(shortRoom(x.room))}</p></div>`,'hero')
 }
 const finalLesson=[...items].reverse().find(x=>!x.event)
 const recent=finalLesson?.week!==w?finalLesson:null
 const isBreak=actual()>t.count
 return `<div class="hero"><div class="copy"><div class="eyebrow">${I('coffee',17)} ${isBreak?'学期已结束':'课表与日程'}</div><h2>${isBreak?'回顾这个学期':items.length?(w===actual()&&finalLesson?.week===w?'本周课程已结束':'暂时没有新安排'):'还没有课程'}</h2>${recent?btn('week:'+recent.week,`看最近有课的第 ${recent.week} 周`):items.length?btn('find','查看本学期课程'):GKLink.available?btn('syncNow','同步学校课表'):btn('import','导入个人课表')}</div></div>`
}
function weekColumns(n,selectedDay,records,date,mode=view){
 if(db.days==='all'||mode==='day'||selectedDay>=6||records.some(o=>o.day>=6))return 7
 return [6,7].some(i=>{
  const dayDate=dateOf(t,n,i),label=GKCalendar.lookup(dayDate)
  return dayDate===date||label.off||label.work||!!label.campus
 })?7:5
}
function tablePage(){
 const list=byWeek(),normals=list.filter(x=>!x.event)
 const isHere=w===actual(),cols=weekColumns(w,d,list,today())
 const header=`<header class="pagehead"><div class="grow">${btn('terms','我的课表'+I('chevron-down',17),'title','我的课表，选择学期')}<span class="subhead">${demo?'i莞大 · 个人教务助手':E(t.title)+' · '+md(dateOf(t,w,1))+' – '+md(dateOf(t,w,7))}</span></div></header>`
 const expanded=overviewOpen&&!focusMode
 const changesBar=GKLink.weekChanges()
 const startDate=dateOf(t,w,1),endDate=dateOf(t,w,7)
 const dateLabel=md(startDate)+' – '+md(endDate)
 const picker=btn('weeks','<b>'+I('calendar-days',15)+' 第 '+w+' 周</b><small>'+dateLabel+'</small>','weekPick','选择教学周，当前第 '+w+' 周')
 const syncFlag=GKLink.isBusy()?'syncing':db.campus?.error||GKLink.entry(t.id)?.issue?'problem':GKLink.active()?'ready':''
 const opener=btn('overview',I(expanded?'chevron-up':'chevron-down',18)+'<i class="'+syncFlag+'"></i>','overview',expanded?'收起课表概览':'展开课表概览与同步状态','aria-expanded="'+expanded+'"')
 const ctrls='<div class="weekHead">'+
   '<div class="weekSteps">'+btn('week:'+(w-1),I('chevron-left',18),'prevWeek','上一周',w===1?'disabled':'')+picker+btn('week:'+(w+1),I('chevron-right',18),'nextWeek','下一周',w===t.count?'disabled':'')+'</div>'+
   '<div class="weekTools">'+'<div class="segment">'+['week','day'].map(v=>btn('view:'+v,I(v==='week'?'columns-3':'list',18),view===v?'on':'',v==='week'?'周课表':'日课表','aria-pressed="'+(view===v)+'"')).join('')+'</div>'+ib('add','plus','添加课程或日程','quickAdd')+opener+'</div></div>'
 const overview=expanded?'<div class="weekOverview">'+header+(demo?'':hero())+GKLink.status()+'<div class="weekLinks">'+btn('find',I('search',16)+'查课')+btn('free',I('calendar-search',16)+'空闲')+(changesBar?'':btn('changes',I('calendar-clock',16)+'调停课'))+btn('summaryPanel',I('chart-column',16)+'统计')+'</div></div>':''
 const note=demo?`<div class="compactInfo"><span class="pill">示例课表</span>${btn('newCourse','手动添加课程')}</div>`:''
 const summary=demo?'':`<div class="compactInfo"><span class="small">${isHere?'本周 · ':''}${normals.length} 次课 · ${normals.reduce((a,x)=>a+x.last-x.first+1,0)} 节${list.some(x=>x.conflict)?' · 有冲突':''}</span><div class="weekActions">${btn('weekImage','分享课表')}${expanded?'':btn('free','查空闲')}</div></div>`
 const month=Number(dateOf(t,w,1).slice(5,7))
 const days=`<div class="days">${btn('bells',`<b>${month}月</b><small>节次</small>`,'month','查看作息时间')}${range(1,cols).map(i=>{
   const date=dateOf(t,w,i),cls=(view==='day'?i===d?'pick':'':date===today()?'today':'')||(i>=6?'offday':'')
   const makeup=normals.some(x=>x.day===i&&x.extra)
   return btn('day:'+i,`<b>${nameOf(i)}${makeup?' · 补':''}</b><span>${+date.slice(5,7)!==month?md(date):+date.slice(-2)}</span>`,cls,pretty(date)+(makeup?' 补课':'')+' 日课表')
 }).join('')}</div>`
 let body=''
 if(view==='day'){
  const layout=GKGrid.placements(list.filter(o=>o.day===d),TIMES)
  const a=[...layout.cells,...layout.gaps].sort((a,b)=>a.begin.localeCompare(b.begin))
   .map(({main,count})=>({...main,gridCount:count}))
  body=`<div style="padding:0 13px">${a.length?a.map(agendaItem).join(''):empty('coffee',pretty(dateOf(t,w,d))+' 没有安排',demo?'此处为示例。':'可以记下自习或考试时间。',btn('add','添加安排'))}</div>`
 }else if(!list.length){
  const target=items.find(x=>x.week>w&&!x.event)||[...items].reverse().find(x=>x.week<w&&!x.event)
  body=empty('calendar-check','第 '+w+' 周没有排课','可查看其他周或添加日程。',target?btn('week:'+target.week,'查看第 '+target.week+' 周','secondary'):btn('newCourse','添加课程','secondary'))
 }else body=matrix(list,cols)
 const first=demo?hero()+(db.campus?.error&&!expanded?GKLink.status():'')+note:''
 const status=!demo&&!expanded&&GKLink.available&&(db.campus?.error||GKLink.entry(t.id)?.issue)?GKLink.status():''
 return ctrls+overview+first+status+changesBar+`<section id="board" class="${changesBar||status?'hasAlert':''} ${changesBar&&status?'hasBoth':''} ${cols===7?'all':''} ${db.size==='small'?'short':''}" style="--cols:${cols}" aria-label="第 ${w} 周课表">${days}${body}</section>`+summary+(!demo&&t.notes.length?group(row('notes','notebook-text','无课表课程',t.notes.length+' 条',3)):'')+(!demo&&!expanded?btn('find',I('list',18)+'课程与日程','secondary top'):'')
}
function matrix(list,cols){
 const n=now(),layout=GKGrid.placements(list,TIMES)
 const breaks=new Set(layout.breaks),tracks=[],rowIndex=[],gapIndex=[]
 const minuteBands=new Map((layout.minuteBands||[]).map(b=>[b.after,b]))
 let out=''
 for(let i=0;i<=TIMES.length;i++){
  if(i){
   rowIndex[i]=tracks.push('var(--tick)')
   out+='<div class="tick" style="grid-area:'+rowIndex[i]+'/1"><b>'+i+'</b><span>'+TIMES[i-1][0]+'</span><span>'+TIMES[i-1][1]+'</span></div>'
   const crossing=new Set(layout.cells.filter(g=>g.minute?g.minute.from<2*i&&g.minute.to>2*i:g.first<=i&&g.last>i).map(g=>g.day))
   let start=1
   for(let col=1;col<=cols+1;col++)if(col>cols||crossing.has(col)){
    if(start<col)out+='<div class="band '+([4,8].includes(i)?'split':'')+'" style="grid-row:'+rowIndex[i]+';grid-column:'+(start+1)+'/'+(col+1)+'"></div>'
    start=col+1
   }
  }
  if(breaks.has(i)){
   const band=minuteBands.get(i),size=band&&'calc(var(--tick) * '+band.scale+')'
   gapIndex[i]=tracks.push(!band?'var(--plan-height)':band.occupied?'max(var(--plan-height), '+size+')':size)
   const caption=({0:'课前',4:'午间',8:'傍晚',11:'课后'})[i]||'课间'
   if(!band||band.occupied||band.scale>=.34)out+='<div class="tick planTick" style="grid-area:'+gapIndex[i]+'/1">'+caption+'</div>'
  }
 }
 if(actual()===w&&day(today())<=cols)out+='<div class="ribbon" style="grid-column:'+(day(today())+1)+'"></div>'
 const holes=new Set(layout.gaps.filter(g=>!g.minute).map(g=>g.day+'/'+g.after))
 const summaries=[]
 function timedTile(g){
  const {main:x,begin,end,minute:{from,to,duration,summary}}=g
  const row=i=>i%2?rowIndex[(i+1)/2]:gapIndex[i/2]
  const a=row(Math.floor(from)),b=row(Math.ceil(to)-1)
  const name=compactName(x),clock=begin+'–'+end
  const label=[nameOf(x.day),clock,name,x.room,GKGrid.slotFlag(g)].filter(Boolean).join(' ')
  // Absolutely positioned grid items need both column edges. An automatic
  // end would resolve against the far side of the entire week.
  const style='grid-column:'+(x.day+1)+'/'+(x.day+2)+';grid-row:'+a+'/'+(b+1)+
   ';top:calc('+tracks[a-1]+' * '+(from-Math.floor(from))+');bottom:calc('+tracks[b-1]+' * '+(Math.ceil(to)-to)+')'+
   ';left:0;width:100%'
  const live=x.date===n.date&&begin<=n.time&&n.time<end
  const classes='course planTile minuteTile c'+x.color+(live?' live':'')+(g.clash?' simultaneous':'')+(duration<45?' brief':'')
  const time='<span class="planTime">'+begin+'<br>'+end+'</span>'
  const conflict=g.clash&&duration>=14?'<strong class="clashCount">'+g.count+'项冲突</strong>':''
  const body=(duration>=(g.clash?40:27)?time:'')+conflict+
   (duration>=(g.clash?27:13)?'<b>'+E(name)+'</b>':'')+
   (duration>=72?'<span>'+E(shortRoom(x.room))+'</span>':'')+
   (!g.clash&&duration>=95?'<em class="flag">'+E(GKGrid.slotFlag(g))+'</em>':'')
  const action=(g.clash?'overlaps:':'detail:')+x.key
  out+=btn(action,body,classes,label,'style="'+style+'"')
  if(summary)summaries.push({x,action,flag:g.clash?GKGrid.slotFlag(g):''})
 }
 function tile(group,start,end,continuation=false){
  const {main:x,day:col,count,hasEvent,begin,end:finish}=group
  const flag=GKGrid.slotFlag(group)
  const name=GKGrid.slotTitle(group,compactName)
  const live=x.date===n.date&&begin<=n.time&&n.time<finish
  const loc=shortRoom(x.room),compact=/^[0-9]{1,2}[A-Za-z]-?\d{3}$/.test(loc)
  const room=compact?loc.replace(/-/g,''):loc
  const single=start===end
  const label=nameOf(col)+' '+begin+'–'+finish+' '+name+' '+room+' '+flag
  const detail=hasEvent?'<span class="planTime">'+begin+(single?'':' – '+finish)+'</span>':''
  const text=(continuation?'续 · ':'')+E(name)
  const body=detail+(group.clash?'<strong class="clashCount">'+count+'项冲突</strong>':'')+'<b>'+text+'</b>'+(!single||!hasEvent?'<span class="'+(compact?'code':'')+'">'+E(room)+'</span>':'')+
   (x.teacher&&end-start>=2&&!flag?'<span class="teacher">'+E(x.teacher)+'</span>':'')+
   (flag&&!single&&!group.clash?'<em class="flag">'+E(flag)+'</em>':'')
  out+=btn((count>1?'overlaps:':'detail:')+x.key,body,'course c'+x.color+(live?' live':'')+(single?' single':'')+(hasEvent?' planTile':''),label,
   'style="grid-column:'+(col+1)+';grid-row:'+start+'/'+(end+1)+';--lines:'+Math.max(1,(end-start+1)*2-1)+'"'+(continuation?' tabindex="-1" aria-hidden="true"':''))
 }
 for(const g of layout.cells){
  if(g.minute){timedTile(g);continue}
  let segment=g.first
  for(let i=g.first;i<g.last;i++)if(holes.has(g.day+'/'+i)){
   tile(g,rowIndex[segment],rowIndex[i],segment!==g.first)
   segment=i+1
  }
  tile(g,rowIndex[segment],rowIndex[g.last],segment!==g.first)
 }
 for(const g of layout.gaps)if(g.minute)timedTile(g);else tile(g,gapIndex[g.after],gapIndex[g.after])
 if(w===actual()&&day(n.date)<=cols){
  const j=TIMES.findIndex(r=>r[0]<=n.time&&r[1]>n.time)
  if(j>=0){
   const ratio=(n.mins-mins(TIMES[j][0]))/(mins(TIMES[j][1])-mins(TIMES[j][0]))
   out+='<div class="nowMark" style="grid-row:'+rowIndex[j+1]+';top:'+(ratio*100)+'%"></div>'
  }
 }
 const extra=summaries.sort((a,b)=>a.x.day-b.x.day||a.x.begin.localeCompare(b.x.begin)).map(({x,action,flag})=>
  btn(action,'<span>'+nameOf(x.day)+' '+x.begin+'–'+x.end+'</span><b>'+E(compactName(x))+'</b>'+(flag?'<strong>'+E(flag)+'</strong>':''),'minuteDetail c'+x.color)).join('')
 return '<div class="matrix" style="grid-template-rows:'+tracks.join(' ')+'">'+out+'</div>'+extra
}
function agendaItem(x){
 const flag=x.gridCount>1?x.gridCount+' 项冲突':x.conflict?'冲突':''
 return btn((x.gridCount>1?'overlaps:':'detail:')+x.key,`<span class="time">${x.begin}<small>${x.end}</small></span><span class="stripe"></span><span class="grow"><b>${E(x.name)}</b><small>${E(shortRoom(x.room))}${x.event?' · '+x.kind:' · '+fmtParts(x)}${x.change?' · 已调课':''}</small></span>${flag?'<span class="tiny warn">'+flag+'</span>':''}`,'agendaItem c'+x.color)
}

function weeksSheet(){
 show('选择教学周',`<div class="spread"><p class="muted">${E(t.title)} · ${t.count} 周</p>${actual()>0&&actual()<=t.count?btn('today',view==='day'?'回到今天':'回到本周'):''}</div><div class="gridWeeks">${range(1,t.count).map(i=>btn('week:'+i,`${i}<small>${md(dateOf(t,i,1))}</small>`,(i===w?'chosen ':'')+(i===actual()?'actual':''),'第 '+i+' 周，'+md(dateOf(t,i,1),true)+'起')).join('')}</div><p class="hint">日期为每周一。${demo?'当前为示例课表。':'左右滑动课表可切换周次。'}</p>`+btn('terms',I('calendar-range')+'切换学期','secondary block'))
}
// Keep each entry in one section. Future events come first, with past
// entries one tap away and recent dates nearest the top.
const agendaSections=[['courses','课程'],['exams','考试'],['tasks','作业'],['plans','活动']]
const agendaSection=x=>!x.event?'courses':x.kind==='考试'?'exams':x.kind==='作业'?'tasks':'plans'
let agendaPast=false,homeExpanded=false
function agendaItems(stamp=now()){
 if(demo||broken)return {history:false,canSwitch:false,past:0,future:0,rows:[]}
 const upcoming=[],past=[]
 for(const x of items){
  if(agendaSection(x)!==agendaFilter)continue
  ;(x.date<stamp.date||x.date===stamp.date&&x.end<=stamp.time?past:upcoming).push(x)
 }
 const history=past.length>0&&(agendaPast||!upcoming.length)
 return {history,canSwitch:!!(past.length&&upcoming.length),past:past.length,future:upcoming.length,
  rows:history?past.reverse():upcoming}
}
function presentNotices(title,kind){
 // Native sheets consume the same model, without constructing a hidden article.
 if(window.GKNative)return show(title,'',kind)
 let body=''
 if(kind==='noticeArticle'){
  const a=GKNotices.current()
  if(!a)return
  body='<h3>'+E(a.title)+'</h3><p class="muted">'+E(a.source+' · '+a.date)+'</p>'+
   '<div class="btns">'+btn('noticeList',I('list',16)+'返回列表','secondary')+btn('noticeSource',I('external-link',16)+(a.indirect?'学校公告栏':'查看官网'),'primary')+'</div>'+
   (a.loading?'<p>读取公告…</p>':a.indirect?'<p>这条通知由学校在微信发布，可在学校公告栏中选择同名通知。</p>':
    a.lines.length?'<h3>正文摘录</h3>'+a.lines.map(s=>'<p class="bulletinText">'+E(s)+'</p>').join(''):btn('noticeRetry','重试','secondary'))
 }else{
  const v=GKNotices.view(true)
  body=segmented('noticeFilter',['全部','教务','学校'].map(s=>[s,s]),v.filter,'full')+
    '<div class="spread top"><small>'+E(v.status)+'</small>'+(v.loading?'':btn('noticeRefresh',I('refresh-cw',16)+'刷新'))+'</div>'+
    '<div class="group">'+v.items.map((n,i)=>row('noticeRead:'+v.revision+':'+i,'bell',n.title,n.source+' · '+n.date)).join('')+'</div>'
 }
 show(title,body,kind)
}
function dashboardData(stamp=now(),study=GKStudyUI.homeSnapshot()){
 const busy=GKLink.isBusy(),connected=GKLink.available
 const last=connected?GKLink.brief().split(' · ')[0]:''
 let sync=demo?'未登录':'本机课表'
 if(connected){
  if(busy||db.campus?.error&&db.campus.error!=='cancel'||last==='连接未成功'||last==='登录已失效')sync=last
  else if(GKLink.active()){
   const sheet=GKLink.entry(t.id)
   if(sheet?.issue)sync='调停课待核对'
   else if(sheet?.courseAt&&Number.isFinite(+sheet.courseAt)&&sheet.courseAt>0&&sheet.courseAt<4102444800000){
    sync=''
   }
  }
 }else if(demo)sync='导入课表'
 const model=GKDashboard.build({term:t,items,study,stamp,calendar:GKCalendar,demo:demo||broken,
  expanded:homeExpanded,sync,busy,reading:GKLink.homeReading?.(),syncAction:connected?'syncPanel':demo?'import':'terms',
  loginAction:connected?'syncNow':'import'})
 if(demo&&!busy&&(!db.campus?.error||db.campus.error==='cancel'))model.syncAction=''
 const headline=db.bulletin==='hide'?null:window.GKNotices?.headline()
 if(headline)model.notice=headline
 return model
}
function agendaBody(){
 const {rows,history,canSwitch,past}=agendaItems()
 const filters=segmented('filter',agendaSections,agendaFilter,'full')
 const list=new Map()
 for(const x of rows){if(!list.has(x.date))list.set(x.date,[]);list.get(x.date).push(x)}
 const sub=canSwitch?'<div class="compactInfo top">'+btn('agendaPast',history?'查看接下来的安排':'已结束 · '+past+' 项')+'</div>':''
 let groups=[...list.entries()].map(([date,rows])=>section((date===today()?'今天 · ':'')+pretty(date),'<small>第 '+week(t,date)+' 周</small>')+group(rows.map(agendaItem).join(''))).join('')
 if(!groups)groups='<div class="box top">'+empty('calendar-clock','暂无安排','点「添加」记录新的安排。','')+'</div>'
 return filters+sub+groups
}
function agendaPage(){
 const h=dashboardData(),x=h.hero
 const info=(icon,text)=>text?'<span>'+I(icon,16)+E(text)+'</span>':''
 const head='<header class="homeHead"><div><h1>'+E(h.greeting)+'</h1><div>'+E(h.dateLabel)+'</div></div>'+
  (h.syncAction&&h.syncAction!==x.action?btn(h.syncAction,I('refresh-cw',16)+E(h.sync),'homeSync',h.sync||'同步课表和调停课'):'')+ib('settings','settings','设置')+
  '<small>'+E([h.term,h.weekLabel].filter(Boolean).join(' · '))+'</small></header>'
 const news=h.notice?btn(h.notice.action,I('bell',16)+'<b>'+E(h.notice.source)+'</b><span>'+E(h.notice.title)+'</span><small>'+E(h.notice.date)+'</small>'+I('chevron-right',14),'homeNotice'):''
 const focus=btn(x.action,'<span class="homeStatus">'+E(x.label)+(x.countdown?'<b>'+E(x.countdown)+'</b>':'')+'</span>'+
  '<strong>'+E(x.name)+'</strong><span class="homeInfo">'+info('calendar-days',x.kind)+info('user-round',x.teacher)+info('clock',x.time)+info('map-pin',[x.campus,x.room].filter(Boolean).join(' · '))+
  '</span><span class="homeMore'+(x.hint?'':' arrowOnly')+'">'+E(x.hint)+I('chevron-right',17)+'</span>','homeFocus '+x.state)
 const metrics='<div class="homeMetrics">'+h.metrics.map(m=>btn(m.action,'<span>'+I(m.glyph,18)+E(m.title)+'</span>'+
  '<b>'+E(m.value)+'</b><small>'+E(m.detail)+'</small>'+(m.progress>=0?'<progress value="'+m.progress+'" max="1" aria-label="学分进度"></progress>':''),'homeMetric c'+m.tone)).join('')+'</div>'
 const steps=h.timeline.map(z=>btn(z.action,'<span class="homeTimes">'+E(z.begin)+'<small>'+E(z.end)+'</small></span>'+
  '<span class="homeLesson"><b>'+E(z.name)+'</b><small>'+E([z.kind,z.campus,z.room].filter(Boolean).join(' · '))+'</small></span><span class="homeBadge">'+E(z.label)+'</span>','homeRow '+z.state)).join('')
 const empty=steps?'':'<span><b>'+E(h.emptyTitle)+'</b><small>'+E(h.emptySub)+'</small></span>'
 const today='<section class="homeDay">'+section(h.hasEvents?'今日时间轴':'课程时间轴',h.demo||x.action==='homeTable'?'':btn('homeTable','完整课表'+I('chevron-right',16)))+
  (steps?'<div class="homeSteps">'+steps+'</div>':'<div class="homeEmpty">'+I('coffee',28)+empty+'</div>')
 const actions=btn('homePlans',I('list-checks',18)+(h.expanded?'收起安排':'全部安排'),'homeAll','','aria-expanded="'+h.expanded+'"')+
  btn(h.expanded?'add':'homeAdd',I('plus',17)+'添加'+(h.expanded?agendaSections.find(([k])=>k===agendaFilter)[1]:'安排'),'homeNew')
 return '<div class="homeBoard"><section>'+head+news+focus+metrics+'</section>'+today+'<div class="homeActions">'+actions+'</div>'+
  (h.expanded?agendaBody():'')+'</section></div>'
}
function freeSheet(){
 const list=byWeek()
 show('第 '+w+' 周的空闲节次',`<p class="muted">按本周课表和日程计算，含周末。</p><div class="free">${range(1,7).map(i=>{
  const a=list.filter(x=>x.day===i)
  let free=range(1,11).filter(j=>!a.some(x=>x.event?x.begin<TIMES[j-1][1]&&x.end>TIMES[j-1][0]:j>=x.first&&j<=x.last))
  const chunks=[]
  for(let z=0;z<free.length;z++){const n=free[z];while(z<free.length-1&&free[z+1]===free[z]+1&&![4,8].includes(free[z]))z++;chunks.push(n===free[z]?n:n+'–'+free[z])}
  return `<div><b>${nameOf(i)}</b><span>${free.length===11?'全天空闲':free.length?'第 '+chunks.join('、')+' 节':'各节均有安排'}</span></div>`
 }).join('')}</div><div class="btns">${btn('study:classroom','查教室','secondary')}${btn('add','添加安排','primary')}</div>`)
}
function bells(){
 const groupTimes=(title,first,last,bell='normal')=>section(title)+'<div class="box details">'+
  range(first,last).map(n=>{
   const {begin,end}=K.times({first:n,last:n,bell})
   return '<span>第 '+n+' 节</span><span>'+begin+' – '+end+'</span>'
  }).join('')+'</div>'
 show('课程时间',groupTimes('上午',1,4)+groupTimes('下午',5,8)+groupTimes('晚上',9,TIMES.length)+
  groupTimes('松山湖 7 号楼 · 错峰',3,4,'late')+
  '<p class="hint">第 3、4 节比常规时间晚 5 分钟。教室未定时可在课程详情中调整作息。</p>'+
  row('official:calendar','calendar-days','学校校历与作息'))
}
function rules(query=''){
 const q=query.trim().toLowerCase()
 const res=t.courses.filter(x=>[x.name,x.short,x.room,x.teacher,x.note,nameOf(x.day)].join(' ').toLowerCase().includes(q))
 const moved=q?items.filter(x=>!x.event&&x.change&&[x.room,x.teacher,nameOf(x.day)].some(v=>v?.toLowerCase().includes(q))):[]
 const ev=t.events.filter(x=>[x.name,x.room,x.kind,x.note].join(' ').toLowerCase().includes(q))
 const matches=moved.length?section('调课与补课日期')+moved.map(x=>row('detail:'+x.key,'calendar-clock',x.name,
  [pretty(x.date),fmtParts(x),shortRoom(x.room),x.teacher].filter(Boolean).join(' · '),x.color)).join(''):''
 return matches+(res.length||ev.length?`<p class="hint">${res.length} 条排课 · ${ev.length} 项日程</p>`+res.map(x=>row('rule:'+x.id,'book-open',x.name,`${nameOf(x.day)} ${fmtParts(x)} · ${shortRoom(x.room)}\n${weekText(x.weeks)}`,x.color)).join('')+ev.map(x=>row('detail:'+x.id,'calendar-clock',x.name,pretty(x.date)+' · '+x.begin,x.color)).join(''):matches?'':empty('search','没找到相关课程','换个课名、教室或教师姓名试试。'))+(t.notes.some(n=>n.toLowerCase().includes(q))?row('notes','notebook-text','无课表课程',t.notes.length+' 条记录',6):'')
}
const searchBox=(id,ph)=>`<div class="searchBox">${I('search',19)}<input id="${id}" type="search" aria-label="${E(ph)}" placeholder="${E(ph)}" autocomplete="off"></div>`
function searchSheet(){
 show('课程与日程',searchBox('find','课程、老师、教室')+`<div id="results">${rules()}</div>`)
}
function periodLocation(course){
 const period=course.event?'':'<span>'+fmtParts(course)+'</span>'
 return '<div class="periodLocation">'+period+'<strong>'+I('map-pin',18)+E(course.room||'地点待定')+'</strong></div>'
}
function courseSurface(course){
 const style=GKGrid.normalize(db.grid),tone=GKGrid.tone(style,course.color)
 // Custom colours are validated as RRGGBB by GKGrid.normalize.
 const custom=style.palette==='custom'?' style="--class-ink:#'+style.colors[tone]+'"':''
 return 'class="courseHero c'+tone+' depth'+style.depth+(custom?' custom':'')+'"'+custom
}
function courseRule(id){
 const c=t.courses.find(x=>x.id===id)
 if(!c)return close()
 let rows=items.filter(x=>x.id===id)
 show(c.name,`<section ${courseSurface(c)} data-course-rule="${E(c.id)}"><span>${nameOf(c.day)} · ${weekText(c.weeks)}</span><b>${label(K.times(c))}</b>${periodLocation(c)}${c.teacher?'<span>'+E(c.teacher)+'</span>':''}</section>${c.note?`<p class="note">${E(c.note)}</p>`:''}${demo?'':`<div class="btns">${btn('edit:'+id,'编辑课程','secondary')}${btn('export:'+id,'导出到日历','primary')}</div>`}${section('上课日期',`<small>${rows.length} 次</small>`)}${rows.map(o=>row('detail:'+o.key,'calendar',pretty(o.date)+' · 第 '+o.week+' 周',label(o)+' · '+shortRoom(o.room)+(o.change?' · 已调课':''),c.color)).join('')}${t.overrides.some(a=>a.id===id)?row('changes','rotate-ccw','查看调停课记录'):''}`,'courseDates')
}
function detail(key){
 const o=items.find(x=>x.key===key)
 if(!o)return close()
 const details=[['日期',pretty(o.date)+' · 第 '+o.week+' 周'],['时间',label(o)+(o.event?'':'　'+fmtParts(o))],['地点',o.room||'地点待定']]
 if(!o.event){details.push(['任课教师',o.teacher||'未填写'],['上课周次',weekText(o.weeks)]);if(K.shifted(o)&&o.first<=4&&o.last>=3)details.push(['作息','松山湖 7 号楼错峰时间'])}
 if(o.makeupFrom)details.push(['调课前日期',pretty(o.makeupFrom)])
 if(o.school)details.push(['来源',o.extra?'学校补课':'教务系统'])
 if(o.note)details.push(['备注',o.note])
 const conflict=items.filter(x=>x!==o&&x.date===o.date&&x.begin<o.end&&x.end>o.begin)
 const tips=conflict.length?`<div class="note warn">与 ${conflict.map(x=>E(x.name)).join('、')} 时间冲突</div>`:''
 const links=demo?`<p class="hint">示例课程</p>`+(GKLink.available?btn('syncNow','登录教务并同步','primary block'):btn('import','导入我的课表','primary block')):o.event?row('editEvent:'+o.id,'pencil','编辑日程')+row('export:'+o.key,'bell','导出到日历'):row('change:'+key,'calendar-clock','只调整这一次','调时间、地点或停课',2)+row('rule:'+o.id,'list','本学期上课日期','可为这门课设置日历提醒',3)+row('edit:'+o.id,'pencil','修改整条排课','',1)
 const more=details.slice(3)
 const hero=`<section ${courseSurface(o)} data-course-key="${E(o.key)}"><div><span>${E(details[0][1])}</span><span>${E(o.extra?'学校补课':o.change?'已调课':o.kind||'课程')}</span></div><b>${E(label(o))}</b>${periodLocation(o)}</section>`
 show(o.name,hero+(more.length?`<div class="details">${more.map(([a,b])=>`<span>${a}</span><span>${E(b)}</span>`).join('')}</div>`:'')+tips+links,'itemDetail')
}
function overlaps(key,page=0){
 const x=items.find(a=>a.key===key)
 if(!x)return close()
 const g=timetableGroup(x)
 if(!g||g.count<=1)return detail(key)
 const style=GKGrid.normalize(db.grid)
 const limit=80,pages=Math.ceil(g.count/limit)
 const cursor=Number.isSafeInteger(page)?Math.max(0,Math.min(page,pages-1)):0
 const start=cursor*limit
 const entries=g.items.slice(start,start+limit).map(q=>{
  const tone=GKGrid.tone(style,q.color)
  const meta=[q.room,q.kind||fmtParts(q)].filter(Boolean).join(' · ')
  const custom=style.palette==='custom'?' style="--solid:'+E(style.colors[tone])+'"':''
  const body=`<span class="slotTime"><b>${E(q.begin)}</b><span hidden> – </span><small>${E(q.end)}</small></span>`+
   `<span class="slotInk" aria-hidden="true"${custom}></span><span class="slotContent"><b>${E(q.name)}</b>${meta?'<small>'+E(meta)+'</small>':''}</span>`
  return btn('detail:'+q.key,body,'conflictSlot c'+tone,[q.begin+' 到 '+q.end,q.name,meta,'查看详情'].filter(Boolean).join('，'))
 }).join('')
 const nav=pages===1?'':actionGrid('conflict-pages',[
  ...(cursor>0?[['clashPage:'+(cursor-1)+':'+key,'chevron-left','上一页',0]]:[]),
  ...(cursor+1<pages?[['clashPage:'+(cursor+1)+':'+key,'chevron-right','下一页',0]]:[])
 ])
 show(g.count+' 项冲突 · '+pretty(x.date),nav+'<div class="conflictList">'+entries+'</div>','overlapList')
}
const periodFields=(x)=>`<div class="fieldrow" data-pair="period">${['first','last'].map((k,i)=>`<label>${i?'结束节次':'开始节次'}<select name="${k}">${range(1,11).map(v=>opt(v,`第 ${v} 节`,x[k])).join('')}</select></label>`).join('')}</div>`
const bellField=x=>`<label>上课作息<select name="bell">${[['auto','按教室自动识别'],['normal','常规作息'],['late','松山湖 7 号楼错峰']].map(([v,k])=>opt(v,k,x.bell)).join('')}</select></label>`
const dateInput=(v,t)=>`<label>日期<input type="date" name="date" required min="${t.start}" max="${dateOf(t,t.count,7)}" value="${v}"></label>`
const palette=()=>range(0,7).map(i=>btn('color:'+i,`<span class="dot ${chosenColor===i?'on':''}">${chosenColor===i?I('check',18):''}</span>`,'c'+i,['蓝色','绿色','橙色','紫色','粉色','天蓝','金色','草绿'][i],`aria-pressed="${chosenColor===i}"`)).join('')
const weekButtons=()=>range(1,t.count).map(i=>btn('toggleWeek:'+i,i,selectedWeeks.has(i)?'chosen':'','第 '+i+' 周',`aria-pressed="${selectedWeeks.has(i)}"`)).join('')
const agendaKinds=['活动','考试','作业','其他']
 const weekCaption=()=>{
 const ns=[...selectedWeeks].sort((a,b)=>a-b),text=ns.length?weekText(ns):'未选择'
 return '上课周次 · '+(text.length>20?'已选 '+ns.length+' 周':text)
}
function refreshWeeks(){
 $('#weekPicks').innerHTML=weekButtons()
 $('#weekSummary').textContent=weekCaption()
}
function editCourse(id){arrangement(id,'课程')}
function eventForm(id,kind='考试',initial={}){arrangement(id,kind,initial)}
function arrangement(id,kind,initial={}){
 const course=kind==='课程'
 if(demo)return editTerm('new',course?'newCourse':kind==='考试'?'addExam':kind==='作业'?'newTask':'newEvent')
 const saved=id?(course?t.courses:t.events).find(x=>x.id===id):null
 if(id&&!saved)return toast('这条安排已不存在。')
 const base=dateOf(t,w,d)
 const e={date:base,begin:'09:00',end:'11:00',kind:'活动',...initial,...(course?{}:saved||{kind})}
 const c={day:day(e.date),first:initial.first||1,last:initial.last||2,color:t.courses.length%8,bell:'auto',...(course&&saved)}
 const common={name:'',room:'',note:'',...(saved||initial)}
 let anchor=week(t,e.date),dateChosen=!!initial.date,hasCourse=course,hasEvent=!course
 let moreOpen=!!common.note,weeksOpen=false
 chosenColor=c.color
 selectedWeeks=new Set(c.weeks||(dateChosen?[anchor]:range(1,Math.min(t.count,16))))
 // Drafts live only as long as this sheet. Switching type must not commit either draft.
 function draw(isCourse){
  const kindField=id&&isCourse?'':`<label>类型<select name="kind">${(id?agendaKinds:[...agendaKinds,'课程']).map(v=>opt(v,v,isCourse?'课程':e.kind)).join('')}</select></label>`
  const dayField=`<label>星期<select name="day">${range(1,7).map(i=>opt(i,nameOf(i),c.day)).join('')}</select></label>`
  const when=isCourse?periodFields(c):`<div class="fieldrow" data-pair="time"><label>开始<input type="time" name="begin" value="${E(e.begin)}" required></label><label>结束<input type="time" name="end" value="${E(e.end)}" required></label></div>`
  const repeat=isCourse?`<details class="studyExplain" data-fold="weeks" ${weeksOpen?'open':''}><summary id="weekSummary">${weekCaption()}</summary>
  <div class="presets">${[['current','第 '+anchor+' 周'],['all','全选'],['odd','单周'],['even','双周'],['none','清空']].map(([v,n])=>btn('preset:'+v,n)).join('')}</div>
  <div class="gridWeeks" id="weekPicks" data-anchor="${anchor}">${weekButtons()}</div></details>
  <span class="label">课程颜色</span><div class="palette">${palette()}</div>`:''
  const more=`<details class="studyExplain" data-fold="more" ${moreOpen?'open':''}><summary>${isCourse?'简称、教师与更多选项':'备注'}</summary>
  ${isCourse?`<div class="fieldrow" data-pair="extra">${txt('short','课表简称',c.short,'可选',20)}${txt('teacher','任课教师',c.teacher,'可选')}</div>${bellField(c)}`:''}${noteField(common.note)}</details>`
  const content=`<input type="hidden" name="id" value="${E(id)}"><div class="${kindField?'fieldrow':''}" data-pair="${kindField?'type':''}">${kindField}${isCourse?dayField:dateInput(e.date,t)}</div>
  ${txt('name',isCourse?'课程名称':'名称',common.name,isCourse?'例如，新闻采访':'考试、作业或活动名称',120,'required')}
  ${when}${txt('room',isCourse?'上课地点':'地点',common.room,isCourse?'楼号和教室':'教室或考场')}${repeat}${more}
  ${id&&isCourse&&t.overrides.some(a=>a.id===id)?'<div class="note warn">取消某周勾选也会移除该周的调停课记录。</div>':''}`
  show(id?(isCourse?'编辑排课':'编辑日程'):'添加安排',
   (c.school&&GKLink.active()?'<p class="note">课名、时间和教室随学校更新。自定义简称、颜色和备注会尽量保留。</p>':'')+
   form(isCourse?'courseForm':'eventForm',content)+(id?btn((isCourse?'delCourse:':'delEvent:')+id,isCourse?'删除排课':'删除日程','text danger'):''),'arrangement')
  if(id)return
  const f=SHEET.querySelector('form'),controls=f.elements
  if(controls.date)controls.date.onchange=()=>{dateChosen=true}
  controls.kind.onchange=()=>{
   const next=controls.kind.value
   if(!isCourse&&next!=='课程')return
   for(const key of ['name','room','note'])common[key]=controls[key].value
   moreOpen=f.querySelector('[data-fold=more]').open
   if(isCourse){
    weeksOpen=f.querySelector('[data-fold=weeks]').open
    const first=+controls.first.value,last=+controls.last.value
    const resetTime=!hasEvent||first!==c.first||last!==c.last||controls.bell.value!==c.bell
    Object.assign(c,{day:+controls.day.value,first,last,bell:controls.bell.value,short:controls.short.value,teacher:controls.teacher.value})
    const selected=selectedWeeks.has(anchor)||!selectedWeeks.size?anchor:Math.min(...selectedWeeks)
    e.date=dateOf(t,selected,c.day)
    if(resetTime&&first<=last)Object.assign(e,K.times({...c,room:common.room}))
    e.kind=next;hasEvent=true
   }else{
    const date=K.validDate(controls.date.value)&&controls.date.validity.valid?controls.date.value:e.date
    const begin=controls.begin.value,end=controls.end.value
    const resetTime=!hasCourse||begin!==e.begin||end!==e.end
    if(date!==e.date||!hasCourse){
     c.day=day(date)
     if(dateChosen||date!==base||date!==e.date){anchor=week(t,date);selectedWeeks=new Set([anchor])}
    }
    if(resetTime){
     const bells=range(1,TIMES.length).map(n=>K.times({first:n,last:n,room:common.room}))
     const first=bells.findIndex(x=>x.begin===begin)+1,last=bells.findIndex(x=>x.end===end)+1
     if(first&&last>=first)Object.assign(c,{first,last})
    }
    Object.assign(e,{date,begin,end});hasCourse=true
   }
   draw(!isCourse)
  }
 }
 draw(course)
}
function addSlot(wk,weekday,period){
 if(modal||tab!=='table'||![wk,weekday,period].every(Number.isInteger)||wk<1||wk>t.count||weekday<1||weekday>7||period<1||period>TIMES.length)return
 const date=dateOf(t,wk,weekday)
 if(items.some(x=>!x.event&&x.date===date&&x.first<=period&&period<=x.last))return
 arrangement('','课程',{date,first:period,last:period})
}
function saveCourse(f){
 delete f.kind
 let weeks=[...selectedWeeks].sort((a,b)=>a-b)
 if(!weeks.length)return fail('请至少选择一个上课周。')
 if(+f.first>+f.last)return fail('结束节次不能早于开始节次。')
 const c={...f,day:+f.day,id:f.id||uid(),first:+f.first,last:+f.last,color:chosenColor,weeks}
 if(!modify(a=>{
  const i=a.courses.findIndex(x=>x.id===c.id)
  if(i<0)a.courses.push(c);else a.courses[i]={...a.courses[i],...c}
  a.overrides=a.overrides.filter(o=>o.id!==c.id||weeks.includes(o.w))
 }))return
 w=weeks.includes(w)?w:weeks[0];d=c.day;if(tab==='agenda'){homeExpanded=true;agendaFilter='courses';agendaPast=false}else tab='table'
 finish(items.some(x=>x.id===c.id&&x.conflict)?'已保存，有时间冲突，请核对。':'课程已保存')
}
function changeCourse(key){
 const o=items.find(x=>x.key===key)
 show('只调整这一次',`<p><b>${E(o.name)}</b></p><p class="muted">${pretty(o.date)} · ${label(o)}</p>`+form('changeForm',`<input type="hidden" name="key" value="${o.key}">${dateInput(o.date,t)}${periodFields(o)}${txt('room','上课地点',o.room)}${bellField(o)}<p class="hint">只改本机课表，其他周不变。</p>`,'保存调课')+btn('skip:'+key,'本次停课','text block danger top')+(t.overrides.some(r=>!r.school&&r.id===o.id&&r.w===o.origin)?btn('undo:'+o.id+':'+o.origin,'撤销本次调整','text block'):''))
}
function patchCourse(key,f){
 const x=items.find(o=>o.key===key)
 if(!x||x.event)return fail('这节课的安排已变化，请重新打开课程。')
 if(f&&+f.first>+f.last)return fail('结束节次不能早于开始节次。')
 const delta={id:x.id,w:x.origin,skip:!f}
 if(f)Object.assign(delta,{date:f.date,first:+f.first,last:+f.last,room:f.room,bell:f.bell})
 if(!modify(a=>{
  K.editOccurrence(a,x.id,x.origin,delta)
 }))return
 if(f){w=week(t,f.date);d=day(f.date)}
 finish(!f?'本次已停课，可在「调停课记录」中撤销。':items.find(o=>o.key===key)?.conflict?'已调课，有时间冲突。':'已更新这一次课')
}
function changes(){
 show('调停课记录',GKLink.preview()+section('本地调整')+(t.overrides.filter(o=>!o.school).length?'<p class="muted">点记录可撤销调整。</p>':'')+(t.overrides.filter(o=>!o.school).map(o=>{
  const c=t.courses.find(v=>v.id===o.id),base=dateOf(t,o.w,c.day)
  const previous=o.schoolBase?.date||(c.school&&!c.extra&&t.makeups?.find(m=>m.from===base)?.to)||base
  return row('undo:'+o.id+':'+o.w,'rotate-ccw',c.name,'调整前 '+pretty(previous)+' · '+(o.skip?'已停课':'改为 '+pretty(o.date)+' '+fmtParts(o)),c.color)
 }).join('')||empty('calendar-check','没有本地调整','点开一节课，选择「只调整这一次」。')))
}
function saveEvent(f){
 if(f.begin>=f.end)return fail('请输入晚于开始时间的结束时间。')
 const e={...f,id:f.id||uid(),color:({'考试':4,'作业':2,'活动':1,'其他':5})[f.kind]}
 const prev=t.events.find(x=>x.id===e.id)
 const changed=e.kind==='考试'&&(prev?.kind!=='考试'||prev.date!==e.date||prev.begin!==e.begin)
 if(e.kind==='考试')e.addedAt=changed?Date.now():prev?.addedAt
 if(!modify(a=>{a.events=a.events.filter(v=>v.id!==e.id);a.events.push(e)}))return
 if(changed)window.GKPlanner?.examAdded(e)
 w=week(t,e.date);d=day(e.date)
 if(tab==='agenda'){
  homeExpanded=true;agendaFilter=agendaSection({...e,event:true})
  const stamp=now()
  agendaPast=e.date<stamp.date||e.date===stamp.date&&e.end<=stamp.time
 }else{tab='table';view='day'}
 finish(items.find(x=>x.id===e.id)?.conflict?'已记录，有时间冲突，请核对。':'日程已保存',true)
}

function termsSheet(){
 const entries=db.terms.map(a=>row('use:'+a.id,'calendar-range',a.title,`${GKLink.archived(a.id)?'本机保留 · ':''}${a.start} 起 · ${a.count} 周 · ${a.courses.length} 条排课`,0,a.id===t.id?I('check'):'' )).join('')
 show('我的学期',entries||`<p class="muted">还没有个人课表。</p>`+`<div class="top"></div>`)
 SHEET.insertAdjacentHTML('beforeend',`<div class="btns">${btn('newTerm','新建学期','secondary')}${GKLink.available?btn('syncNow','同步学校课表','primary'):btn('import','导入课表','primary')}</div>`+(!demo?row('editTerm','pencil','修改当前学期','调整第一周和总周数')+row('delTerm','x','移除当前学期','只移除本机的这份数据',4,'','danger'):''))
}
const termFields=a=>`${txt('title','学期名称',a.title,'例如，2027 年春季',45,'required')}
 <div class="fieldrow" data-pair="semester"><label>第一周的周一<input type="date" name="start" value="${a.start}" required min="2000-01-03" max="2099-01-01"></label>
 <label>学期总周数<select name="count">${range(1,30).map(n=>opt(n,n+' 周',a.count)).join('')}</select></label></div>`
function editTerm(mode,next=''){
 const a=mode==='new'?K.blank():t
 show(mode==='new'?'新建个人课表':'修改学期',`<p class="muted">选好第一周的周一，其余周次自动推算。</p><label>套用已知校历<select id="termPreset"><option value="">选择学期</option>${Object.keys(K.TERMS).map(k=>opt(k,termTitle(k),'')).join('')}</select></label>`+form('termForm',`<input type="hidden" name="mode" value="${mode}"><input type="hidden" name="next" value="${next}">${termFields(a)}`+(mode!=='new'?'<p class="hint">更改开学日期会移动每周排课，手动日程和调课日期不变。</p>':''),next?'继续':'保存学期'))
}
function readTerm(f,a){
 if(!f.title.trim())throw Error('请填写学期名称。')
 if(!K.validDate(f.start)||day(f.start)!==1)throw Error('第一周必须从周一开始。')
 const next={...a,title:f.title.trim(),start:f.start,count:+f.count}
 if(a.courses.some(x=>x.weeks.some(w=>w>next.count))||[...a.events,...a.overrides.filter(o=>!o.skip)].some(x=>week(next,x.date)<1||week(next,x.date)>next.count))throw Error('学期范围没有覆盖已有课程或日程，请调整日期或周数。')
 return K.cleanTerm(next)
}
function saveTerm(f){
 const t1=readTerm(f,f.mode==='new'?K.blank():t)
 if(!update(s=>{
  if(f.mode==='new'){
   if(s.terms.length>=16)throw Error('最多保留 16 个学期。')
   s.terms.push(t1)
  }else s.terms=s.terms.map(a=>a.id===t1.id?t1:a)
  s.current=t1.id
 }))return
 selectData();finish('已保存学期')
 if(f.next)action(f.next)
}
window.gkImportFromSchool=raw=>{try{const data=fromSchool(typeof raw==='string'?JSON.parse(raw):raw);preview([data.term],data.warnings)}catch(e){show('未能读取',`<p class="note warn">${E(e.message)}</p>${btn('import','选择其它导入方式','secondary block top')}`)}}
document.addEventListener('paste',e=>{
 if(e.target.name!=='text'||e.target.form?.id!=='pasteForm')return
 const html=e.clipboardData?.getData('text/html')
 if(!html||!html.includes('星期一'))return
 try{const data=readClipboardTable(html);if(data){e.preventDefault();preview([data.term],data.warnings)}}catch(err){fail(err.message)}
})
// 5 million UTF-16 code units in the native cache can occupy up to
// 15 million UTF-8 bytes. Keep the spreadsheet parser's smaller limit.
const backupLimit=16*1024*1024,excelLimit=4*1024*1024
const importLimits='JSON 备份最大 16 MB，XLS、XLSX 最大 4 MB'
function importSheet(){
 if(GKLink.available)return GKCenters.action('dataTools')
 show('导入课表',`<p class="muted">选择教务系统导出的《学生个人课表》或 i莞大 JSON 备份（兼容原莞课）。</p><div class="box">${nativeSchool?row('live:schedule','school','从学校读取准确节次','登录后选择全部周次，再点「读取课表」',0):''}${row('pick','file-spreadsheet','从文件导入',importLimits,1)}${row('paste','clipboard-list','粘贴教务课表文字','学期理论课表表格或个人中心文字',3)}</div>${section('从学校下载课表')}<p>登录后打开「培养服务 → 我的课表 → 学期理论课表」，选择学期并导出 Excel。</p><p class="hint">选课有变动时，请重新导出再导入。</p>${btn('official:timetable',I('external-link',18)+'打开学期理论课表','secondary block')}${btn('newCourse','手动添加课程','text block top')}`)
}
function preview(ts,warnings=[],backup=false){
 const a=ts[0]
 if(!ts.length||ts.length>16)throw Error('请选择有效的i莞大备份。')
 const dup=!demo&&t.start===a.start?t:db.terms.find(v=>v.start===a.start)
 if(db.terms.length+ts.length>16&&!(ts.length===1&&dup))throw Error('本机会超过 16 个学期，请先整理已有数据。')
 pending={ts,warnings,backup}
 const details=ts.map(v=>`<div class="box"><h3>${E(v.title)}</h3><div class="tally">${[[new Set(v.courses.map(c=>c.name)).size,'门课程'],[v.courses.length,'条排课'],[K.slots(v).filter(x=>!x.event).length,'次上课'],[v.events.length,'项日程']].map(([n,l])=>`<span><strong>${n}</strong><small>${l}</small></span>`).join('')}</div>${v.notes.length?`<small>课表备注 ${v.notes.length} 条</small>`:''}<details><summary class="text">查看课程明细</summary>${v.courses.map(c=>`<p class="small">${E(c.name)} · ${nameOf(c.day)} ${fmtParts(c)} · ${E(weekText(c.weeks))} · ${E(shortRoom(c.room))}</p>`).join('')}</details></div>`).join('')
 const tips=warnings.length?`<div class="note warn">${warnings.map(E).join('<br>')}</div>`:''
 pending.replaceId=ts.length===1?dup?.id:null
 const review=warnings.some(s=>s.includes('合并格'))&&ts.length===1?`<details class="top"><summary class="accent">逐门核对起止节次</summary>${a.courses.map((c,i)=>`<div class="box"><b>${nameOf(c.day)} · ${E(c.name)}</b>${periodFields(c).replaceAll('name="first"','name="first'+i+'"').replaceAll('name="last"','name="last'+i+'"')}</div>`).join('')}</details>`:''
 const mode=dup&&ts.length===1?`<label>已有同期开学的课表<select name="how"><option value="keep">另存一份，保留现有课表</option><option value="replace">替换「${E(dup.title)}」及其日程</option></select></label>`:''
 show('确认导入',details+tips+form('previewForm',review+(ts.length===1?termFields(a):'')+mode+(dup?'<p class="hint">另存一份可在「我的学期」里随时切回。</p>':''),`确认导入${ts.length>1?' '+ts.length+' 个学期':''}`),'preview')
}
// A restored backup can carry the same term id. Drop the local login link
// and profile before accepting it, just as when removing the term directly.
function removeLocalTerm(state,id){
 state.terms=state.terms.filter(a=>a.id!==id)
 if(Array.isArray(state.centerProfiles))state.centerProfiles=state.centerProfiles.filter(p=>p?.id!==id)
 const campus=state.campus
 if(Array.isArray(campus?.retained))campus.retained=campus.retained.filter(e=>e?.id!==id)
 for(const [code,e] of Object.entries(campus?.sheets||{}))if(e?.id===id){
  delete campus.sheets[code]
  if(campus.lastCode===code){
   delete campus.lastCode
   campus.active=false
   campus.error=''
  }
 }
}
function savePreview(f){
 const a=pending.ts.map((x,i)=>pending.ts.length===1?readTerm(f,x):clone(x))
 a[0].courses.forEach((c,i)=>{if(f['first'+i]){c.first=+f['first'+i];c.last=+f['last'+i];if(c.last<c.first)throw Error('请检查「'+c.name+'」的起止节次。')}})
 const prior=db.terms.find(x=>x.id===pending.replaceId)
 if(f.how==='replace'&&(!prior||prior.start!==a[0].start))throw Error('开学日期已变化，请另存一份或重新选择课表。')
 if(f.how==='replace'&&prior&&!$('#confirmReplace')){
  SHEET.querySelector('.error').innerHTML=`<label><input id="confirmReplace" type="checkbox" style="display:inline;width:20px"> 确认移除「${E(prior.title)}」中的课程、调课、日程与本机个人资料</label>`
  return
 }
 if(f.how==='replace'&&prior&&!$('#confirmReplace').checked)return toast('请先确认是否替换已有的课表和日程。')
 if(!update(s=>{
  if(f.how==='replace'&&prior)removeLocalTerm(s,prior.id)
  if(s.terms.length+a.length>16)throw Error('最多保留 16 个学期，无法另存。可取消导入或确认替换同期开学的课表。')
  for(let x of a){
   if(s.terms.some(v=>v.id===x.id))x.id=uid()
   if(s.terms.some(v=>v.title===x.title)){let name=x.title.slice(0,34),n=2;while(s.terms.some(v=>v.title===name+' ('+n+')'))n++;x.title=name+' ('+n+')'}
   s.terms.push(x)
  }
  s.current=a[0].id
 }))return
 if(f.how==='replace'&&prior)window.GKStudyUI?.forget()
 selectData();tab='table';view='week';focusMode=false;finish('已导入 '+a[0].courses.length+' 条排课'+(a.length>1?'，共 '+a.length+' 个学期':''),true)
}
function readOnDevice(bytes){
 return new Promise((resolve,reject)=>{
  function work(){
   try{resolve(KImport.workbook(bytes,window.XLSX))}catch(err){reject(err)}
  }
  if(window.XLSX)return work()
  const el=document.createElement('script')
  el.src="sheet.js";el.onload=work;el.onerror=()=>reject(Error('请重新打开应用后导入课表。'));document.head.append(el)
 })
}
function readExcel(bytes){
 if(location.protocol==='file:'||window.GuankeDevice||!window.Worker)return readOnDevice(bytes)
 return new Promise((resolve,reject)=>{
  const worker=new Worker('read.worker.js')
  const timer=setTimeout(()=>{worker.terminate();reject(Error('读取超时，请使用从教务系统下载的课表文件。'))},20000)
  worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();if(data.error)reject(Error(data.error));else resolve(data)}
  worker.onerror=()=>{clearTimeout(timer);worker.terminate();reject(Error('表格组件没有载入，请刷新页面或改用粘贴课表。'))}
  worker.postMessage(bytes,[bytes])
 })
}
async function chosenFile(file){
 if(!file)return
 show('读取课表','<p class="muted">正在读取文件…</p>','reading')
 try{
  const json=/\.json$/i.test(file.name)
  if(file.size>(json?backupLimit:excelLimit))throw Error(importLimits+'。')
  if(json){
   let obj
   try{obj=JSON.parse((await file.text()).replace(/^\ufeff/,''))}catch{throw Error('无法识别这个 JSON 文件。')}
   if(obj?.format!=='guanke-1'||!Array.isArray(obj.terms)||!obj.terms.length||obj.terms.length>16)throw Error('只支持i莞大导出的课表备份。')
   if(modal==='reading')preview(obj.terms.map(K.cleanTerm),[],true)
  }else{
   const result=await readExcel(await file.arrayBuffer())
   if(modal==='reading')preview([K.cleanTerm(result.term)],result.warnings)
  }
 }catch(e){if(modal==='reading')show('未能导入',`<p class="note warn">${E(e.message)}</p>${btn('import','重新选择','secondary block top')}`)}
}
function pasteSheet(){
 show('粘贴课表',form('pasteForm',`<p class="muted">复制完整的「学期理论课表」，或在个人中心选择「全部」周次再复制。只需课名、教师、节次、周次、星期和地点。</p><label>课表文字<textarea name="text" required rows="9" maxlength="90000" placeholder="示例&#10;摄影基础&#10;教师：任课老师&#10;03~04节&#10;[1-16周] 星期三&#10;6号楼D座6D-206"></textarea></label>`,'预览识别结果'))
}
function exportSheet(key){
 if(demo)return importSheet()
 let a=key?items.filter(o=>o.id===key||o.key===key):items
 if(!a.length)return toast('暂无可以导出的日程。')
 show('导出日历',form('icsForm',`<p class="muted">把 ICS 文件导入手机日历接收提醒。按北京时间导出，含调课，跳过停课。</p><input type="hidden" name="key" value="${E(key)}">
 <label>导出范围<select name="range">${key?`<option value="all">${E(a[0].name)} · ${a.length} 项</option>`:`<option value="all">全学期 · ${a.length} 项</option><option value="future">今天及以后</option><option value="week">当前查看的第 ${w} 周</option><option value="course">仅课程</option><option value="exam">仅考试</option>`}</select></label>
 <label>提前提醒<select name="alarm">${[0,5,10,15,20,30,45,60].map(v=>opt(v,v?v+' 分钟':'不提醒',db.alarm)).join('')}</select></label><p class="hint">请开启日历提醒。后续调课不会自动同步，建议单独建一个日历，方便替换。</p>`,'导出到日历'))
}
function makeWeekImage(){
 const selected=byWeek().map(x=>({...x,title:compactName(x)}))
 if(!selected.length)return toast('这一周没有课程或日程。')
 const days=db.days==='all'||selected.some(x=>x.day>=6)?7:5
 show('分享课表 · 第 '+w+' 周',`<p class="hint">包含课程、日程与地点，省略教师和个人备注。长课名可能缩略，分享前请核对。</p><canvas id="weekPrint" aria-label="本周课程与日程" style="display:block;width:100%;height:auto;border-radius:16px"></canvas><div class="pictureSave">${btn('saveImage',I('file-down',19)+'分享课表','primary block')}</div>`,'weekImage')
 try{
  window.drawWeek($('#weekPrint'),{days,week:w,frame:GKGrid.normalize(db.grid).frame,dates:range(1,7).map(i=>dateOf(t,w,i)),courses:selected.filter(x=>!x.event),events:selected.filter(x=>x.event),demo,theme:document.documentElement.classList.contains('dark')?'dark':'light'})
 }catch(e){close();toast(e.message||'无法生成课表图片。')}
}
function saveImage(share=false){
 try{
  const data=$('#weekPrint').toDataURL('image/png').split(',')[1]
  if(!data||data.length>5600000)throw Error()
  if(share&&window.GuankeDevice?.shareWeek)return window.GuankeDevice.shareWeek(data)
  output($('#weekPrint').dataset.semester==='1'?'i莞大-学期报告.png':'i莞大-'+dateOf(t,w,1)+'-第'+w+'周.png','image/png',data)
 }catch(e){toast('图片过大或设备内存不足，请重试。')}
}
async function output(name,mime,data){
 try{
  if(window.GuankeDevice?.save){window.GuankeDevice.save(name,data);return}
  if(window.webkit?.messageHandlers?.save){window.webkit.messageHandlers.save.postMessage({name,data});return}
  const bytes=mime==='image/png'?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data
  const file=new File([bytes],name,{type:mime})
  if(navigator.share&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file);a.download=name;a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch(e){toast('当前环境无法保存，请在系统浏览器中打开。')}
}
function saveCalendar(f){
 let a=items.filter(o=>!f.key||o.id===f.key||o.key===f.key)
 if(f.range==='future')a=a.filter(o=>o.date>=today())
 if(f.range==='week')a=a.filter(o=>o.week===w)
 if(f.range==='course')a=a.filter(o=>!o.event)
 if(f.range==='exam')a=a.filter(o=>o.kind==='考试')
 if(!a.length)return fail('此范围没有安排，换一个范围试试。')
 update(s=>s.alarm=+f.alarm)
 output('i莞大-'+today()+'.ics','text/calendar',K.toICS(a,+f.alarm))
}
function backup(){
 if(!db.terms.length)return toast('没有可导出的个人课表。')
 const ordered=[t,...db.terms.filter(a=>a.id!==t.id)]
 const data=JSON.stringify({format:'guanke-1',terms:ordered})
 if(data.length>6000000||new TextEncoder().encode(data).length>backupLimit)
  return toast('课表超过单份备份容量，未导出。请保留本机数据。')
 output('i莞大备份-'+today()+'.json','application/json',data)
}

function summaryPanel(){
 const a=byWeek().filter(x=>!x.event),map=new Map(),clash=byWeek().filter(x=>x.conflict)
 for(const x of a)map.set(x.name,(map.get(x.name)||0)+x.last-x.first+1)
 const hours=[...map.values()].reduce((a,b)=>a+b,0)
 const perDay=range(1,7).map(i=>a.filter(x=>x.day===i).reduce((v,x)=>v+x.last-x.first+1,0))
 const height=Math.max(1,...perDay)
 const bar=perDay.map((n,i)=>'<div><small>'+n+'</small><i style="height:'+Math.round(n/height*72)+'px"></i><b>'+DAYS[i]+'</b></div>').join('')
 const byCourse=[...map.entries()].sort((a,b)=>b[1]-a[1]).map(([name,n])=>{
  const next=a.find(x=>x.name===name)
  return row('detail:'+next.key,'book-open',name,pretty(next.date)+' · '+next.begin,next.color,n+' 节')
 }).join('')
 const conflicts=clash.length?section('需要处理的冲突')+group(clash.map(agendaItem).join('')):''
 show('第 '+w+' 周概览','<div class="studyStats"><div><b>'+map.size+'</b><small>课程数</small></div><div><b>'+hours+'</b><small>上课节数</small></div><div><b>'+perDay.filter(n=>!n).length+'</b><small>无课天数</small></div></div><div class="weekHistogram">'+bar+'</div>'+
  (demo?'<p class="hint">示例课表</p>':'')+conflicts+section('各门课的课时')+(byCourse?group(byCourse):empty('coffee','这周没有课','可以安排一些自己的计划。')))
}
function schoolPage(){return GKCenters.schoolPage()}
function divCards(cards){
 return '<div class="studyGrid">'+cards.map(([a,icon,name,sub,c])=>btn(a,badge(icon,c)+'<span><b>'+E(name)+'</b><small>'+E(sub)+'</small></span>','studyTile')).join('')+'</div>'
}
function serviceSheet(id){
 if(GKStudy.kinds.includes(id))return GKStudyUI.open(id)
 if(id==='schedule')return demo&&GKLink.available?GKLink.handle('syncNow'):go('table')
 if(id==='reschedule')return changes()
 const item=GKServices.find(x=>x[0]===id)
 if(!item)return
 const [,heading,sub,name,icon,c]=item
 show(name,`<div class="row">${badge(icon,c)}<div class="grow"><b>在学校学生端办理</b><small style="display:block">jwx.dgut.edu.cn</small></div></div><div class="box"><p>${[heading,sub,name].filter(Boolean).map(E).join('　›　')}</p></div>
 <p class="muted">在教务系统按上方路径查找，或搜索「${E(name)}」。提交前请核对账号和学期。</p>
 ${btn('live:'+id,I('external-link',17)+(nativeSchool?'在教务系统中定位':id==='schedule'?'打开学期理论课表':'进入教务系统'),'primary block top')}${btn('copy:'+id,'复制菜单名称','text block')}`+
 (id==='exam'||id==='inclass'?row('addExam','calendar-plus','记入我的考试日程','手动录入已确认的时间和地点'):id==='schedule'?(GKLink.available?row('syncNow','calendar-check','同步到我的课表','手动同步课程和调停课'):row('import','file-spreadsheet','导入到我的课表')):id==='enroll'?row('free','search','查看本周空闲节次'):''))
}
function live(id){
 if(modal==='study')close()
 if(GKLink.isBusy())GKLink.handle('syncStop')
 const service=GKServices.find(s=>s[0]===id)
 if(window.GuankeDevice?.school)window.GuankeDevice.school(service?.[0]||'home')
 else if(window.webkit?.messageHandlers?.school)window.webkit.messageHandlers.school.postMessage({id:service?.[0]||'home',title:service?.[3]||'',section:service?.[1]||'',sub:service?.[2]||''})
 else official(id==='schedule'?'timetable':'portal')
}
function campusLinks(){
 const list=GKCampusGroups.map(([name,keys])=>section(name)+group(keys.map(k=>{
  const [label,url,icon,tone]=GKLinks[k]
  return row('official:'+k,icon,label,new URL(url).hostname,tone,I('external-link',15))
 }).join(''))).join('')
 show('校园网站',list,'campusLinks')
}
function official(key){
 if(!Object.prototype.hasOwnProperty.call(GKLinks,key))return
 const link=GKLinks[key],url=new URL(link[1])
 if(url.protocol!=='https:'||!url.hostname.endsWith('.dgut.edu.cn')||url.port||url.username||url.password)return
 if(GKLink.isBusy())GKLink.handle('syncStop')
 if(window.GuankeDevice?.campusPage)return window.GuankeDevice.campusPage(url.href)
 if(window.webkit?.messageHandlers?.school)return window.webkit.messageHandlers.school.postMessage({id:'home',page:url.href})
 const a=document.createElement('a')
 a.href=link[1];a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove()
}
function mePage(){return GKCenters.profilePage()}
// The same preferences panel opens from the home gear and Personal Center.
// Keep launch and motion choices out of term backups and school requests.
const generalChoices={
 theme:[['auto','跟随系统','monitor','circle.lefthalf.filled'],['light','浅色','sun','sun.max'],['dark','深色','moon','moon']],
 startAt:[['agenda','首页','panels-top-left','house'],['table','课表','calendar-days','calendar']],
 days:[['auto','自动','calendar-check','calendar.badge.checkmark'],['all','七天','calendar-days','calendar']],
 launch:[['full','收起概览','panel-top-close','rectangle.compress.vertical'],['expanded','显示下一项','calendar-clock','calendar.badge.clock']],
 size:[['default','标准'],['small','紧凑']],
 motion:[['system','跟随系统'],['reduce','减少动效']],
 bulletin:[['show','显示'],['hide','隐藏']]
}
function prefValue(key){
 const options=generalChoices[key]
 return options.some(([value])=>db[key]===value)?db[key]:options[0][0]
}
function settings(){
 if(window.GKNative)return show('全局设置','','globalSettings')
 const strip=(label,k)=>'<label>'+label+'</label>'+segmented(k,generalChoices[k],prefValue(k),'full')
 show('全局设置',strip('外观','theme')+strip('启动页面','startAt')+strip('界面动效','motion')+strip('首页校园通知','bulletin')+
  section('课表')+row('bells','clock','课程时间','上课与下课时间')+strip('进入课表时','launch')+strip('每周显示','days')+strip('课表行高','size')+
  '<p class="hint">自动模式会在周末有安排、假期或当天是周末时显示七天。</p>','globalSettings')
}
function savePreference(key,value){
 if(!Object.prototype.hasOwnProperty.call(generalChoices,key)||!generalChoices[key].some(([v])=>v===value))return
 if(update(s=>{
  s[key]=value
  if(key==='size')s.grid={...s.grid,stretch:value==='small'?-1:0}
 })){
  if(key==='launch'&&tab==='table')focusMode=startFull()
  render()
  if(modal==='globalSettings'&&!window.GKNative)settings()
 }
}
const aboutGroups=[
 ['about-services','使用与支持',[
  ['aboutLog','notebook-text','更新日志',0],['aboutHelp','book-open','使用帮助',1],
  ['aboutFeedback','messages-square','意见反馈',2],['centerPolicy','shield','隐私政策',3]]],
 ['about-project','开源项目',[
  ['aboutSite','external-link','i莞大官网',0],['aboutGitHub','book-open','GitHub 源码',3],
  ['aboutGitee','cloud-download','Gitee 下载',1],['aboutCredits','file-text','开源许可',5]]]
]
const localChanges=Object.freeze([[GKUpdate.version,["教务新增绩点趋势和常用服务直达入口，补全学分进度。", "二级面板从底部滑入，关闭时向下收起。", "课程详情恢复同色信息块，切周时工具栏保持固定。", "修正跨课间考试的格线与午休留白。", "重排学业进度和课程明细，精简无课表课程提示。"]],
 ["3.2.8",["首页聚合当天课程、日程和近期考试，学分与绩点集中到教务。", "考试按实际时间排布，冲突时只显示一项，点开查看全部。", "改进学业对比的院系联动、报表加载和明细识别。", "个人中心显示本人学号，优化学期信息和同步提示。", "成绩默认双列，课程详情保留色块，优化玻璃控件和转场。"]],
 ["3.2.7",["首页与教务优先显示本机数据，登录后自动刷新学业概览和个人资料。","课表同屏显示课程和日程，修复切周及长表单编辑问题。","合并重复入口，统一成绩、学分和绩点的排版。","改进学业对比的院系、年级与专业联动。","安卓界面迁移至 Mochi Compose，优化玻璃控件、平板和大字号布局。","改进小米桌面组件添加与刷新，忙碌时延后更新提示。"]]])
function about(){
 const header='<div class="brandHead"><img alt="" width="54" height="54" src="icon-192.png"><div><h2>i莞大 '+E(GKUpdate.version)+'</h2><small>非官方个人课表与教务助手</small></div></div>'
 show('关于i莞大',header+aboutGroups.map(([key,title,items])=>section(title)+actionGrid(key,items)).join(''),'about')
}
function readingCard(title,body,glyph='info',symbol='info.circle'){
 return '<div class="box readCard" data-copy-icon="'+E(glyph)+'" data-copy-symbol="'+E(symbol)+'"><h3>'+I(glyph,19)+E(title)+'</h3><p>'+E(body)+'</p></div>'
}
function changelog(){
 show('更新日志',localChanges.map(([version,items],i)=>
  '<details class="changeNotes"'+(i?'':' open')+'><summary>i莞大 '+E(version)+'</summary><div class="box changeList">'+
  items.map(t=>'<p>'+E(t)+'</p>').join('')+'</div></details>').join(''),'aboutLog')
}
function guide(){
 show('使用帮助',
  readingCard('同步课表','在「我的」点「教务同步」，通过学校统一认证后手动同步。临时调课可在课程详情里单独修改。','calendar-check','calendar.badge.checkmark')+
  readingCard('切周与外观','轻点周次选周，左右滑动翻周。打开「课表选项 → 课表样式」调整间距、文字、配色和整屏壁纸。','palette','paintpalette')+
  readingCard('成绩与学分','从「教务」进入「课程成绩」。点课程看分项得分，点「成绩分析」查绩点。已修学分采用已出分且通过的课程。','graduation-cap','graduationcap')+
  readingCard('更换设备','在「我的 → 数据与备份」导出课表。新设备可从同一入口恢复课表和日程。','file-down','square.and.arrow.down'),'aboutHelp')
}
function credits(){
 show('开源许可',readingCard('i莞大','原创代码采用 Apache License 2.0。完整许可证和第三方声明见源码仓库。','file-text','doc.text')+
  (window.GuankeDevice?readingCard('Mochi Compose','安卓界面采用 Jetpack Compose 与 Mochi Compose，按 Apache License 2.0 授权。','layers','square.stack.3d.up')+readingCard('Kyant Backdrop','安卓玻璃效果使用 Mochi Compose 引入的 Kyant Backdrop、Capsule 与 Shapes，采用 Apache License 2.0。','palette','paintpalette'):'')+
  group(row('license:SheetJS','file-text','SheetJS CE','表格解析 · Apache 2.0')+row('license:Lucide','shield-check','Lucide','界面图标 · ISC 与 MIT',1)),'aboutCredits')
}
function deletion(kind,id){
 const name=kind==='delTerm'?t.title:kind==='delCourse'?t.courses.find(v=>v.id===id)?.name:t.events.find(v=>v.id===id)?.name
 if(!name||demo)return
 deleteDraft=modal==='arrangement'?{nodes:[...SHEET.childNodes],scroll:SHEET.scrollTop}:null
 show('确认删除',`<p>要从本机移除「${E(name)}」吗？</p><p class="note warn">${kind==='delTerm'?'该学期的课程、日程和调停课记录都会被移除。建议先导出备份。':kind==='delCourse'?(GKLink.active()&&t.courses.find(c=>c.id===id)?.school?'这条校方排课会从本机移除。下次同步时，学校仍然安排的课会再次出现。':'这条排课的全部周次和对应调课记录都会移除。'):'删除后需要重新添加。'}不会改动学校系统里的记录。</p><div class="btns">${btn('cancelDelete','取消','secondary')}${btn('remove:'+kind+':'+id,'删除','danger')}</div>`,'deleteConfirm')
}
function remove(kind,id){
 deleteDraft=null
 if(kind==='delTerm'){
  if(update(s=>{
   removeLocalTerm(s,t.id)
   s.current=s.terms[0]?.id||''
  })){window.GKStudyUI?.forget();selectData();finish('已从本机移除',true)}
 }else if(modify(a=>{
  if(kind==='delCourse'){a.courses=a.courses.filter(o=>o.id!==id);a.overrides=a.overrides.filter(o=>o.id!==id)}
  if(kind==='delEvent')a.events=a.events.filter(o=>o.id!==id)
 }))finish('已从本机移除')
}

function action(code){
 if(code==='aboutLog')return changelog()
 if(window.GKNotices?.action(code)||GKUpdate.action(code)||window.GKAcademics?.action(code)||GKCenters.action(code)||GKStudyUI.action(code)||GKLink.handle(code))return
 const [k,v='',j='']=code.split(':')
 switch(k){
 case 'tab':if(!modal&&tab===v){window.scrollTo({top:0,behavior:'instant'});return}return go(v)
 case 'close':return panelTrail.length||modal==='study'&&GKStudyUI.canCompareBack()?window.gkBack():close()
 case 'homePlans':homeExpanded=!homeExpanded;return render()
 case 'homeAdd':return eventForm('','活动',actual()>=1&&actual()<=t.count?{date:today()}:{})
 case 'homeToday':case 'homeTable':
  if(k==='homeToday'&&demo)return go('table')
  if(k==='homeToday'&&(actual()<1||actual()>t.count))return termsSheet()
  w=Math.max(1,Math.min(t.count,actual()));d=day(today());view=k==='homeToday'?'day':'week'
  return go('table')
 case 'overview':overviewOpen=focusMode||!overviewOpen;focusMode=false;return render(true)
 case 'focus':focusMode=true;overviewOpen=false;return render(true)
 case 'week':return moveWeek(+v)
 case 'weeks':return weeksSheet()
 case 'today':w=Math.min(t.count,Math.max(1,actual()));d=day(today());return finish('')
 case 'view':case 'day':
  view=k==='day'?'day':v
  if(k==='day')d=+v
  if(k==='view')update(s=>s.view=view)
  return render()
 case 'filter':
  if(!agendaSections.some(([key])=>key===v))return
  homeExpanded=true;agendaFilter=v;agendaPast=false;return render()
 case 'agendaPast':agendaPast=!agendaPast;return render()
 case 'add':
  if(tab==='agenda'&&homeExpanded&&!modal){
   if(agendaFilter==='courses')return editCourse('')
   if(agendaFilter==='tasks')return eventForm('','作业')
   if(agendaFilter==='exams')return eventForm('','考试')
  }
  return eventForm('','活动')
 case 'newTask':return eventForm('','作业')
 case 'newEvent':case 'addEvent':return eventForm('','活动')
 case 'addSlot':return addSlot(+v,+j,+code.split(':')[3])
 case 'terms':return termsSheet()
 case 'newTerm':return editTerm('new')
 case 'editTerm':return editTerm('edit')
 case 'use':focusMode=false;if(update(s=>s.current=v)){selectData();go('table')}break
 case 'import':return importSheet()
 case 'pick':$('#file').value='';return $('#file').click()
 case 'paste':return pasteSheet()
 case 'find':return searchSheet()
 case 'notes':return show('无课表课程',t.notes.length?t.notes.map(n=>`<div class="box">${I('book-open',18)} ${E(n)}</div>`).join('')+btn('newCourse','添加课程','secondary block'):empty('notebook-text','暂时没有记录','教务课表中的课程备注会出现在这里。'),'unscheduled')
 case 'bells':return bells()
 case 'summaryPanel':return summaryPanel()
 case 'free':return freeSheet()
 case 'detail':return detail(v)
 case 'clashPage':return overlaps(j,+v)
 case 'overlaps':return overlaps(v)
 case 'rule':return courseRule(v)
 case 'newCourse':case 'addCourse':return editCourse('')
 case 'edit':return editCourse(v)
 case 'addExam':return eventForm('','考试')
 case 'editEvent':return eventForm(v)
 case 'toggleWeek':
  if(!$('#weekPicks')||!Number.isInteger(+v)||+v<1||+v>t.count)return
  if(selectedWeeks.has(+v))selectedWeeks.delete(+v);else selectedWeeks.add(+v)
  refreshWeeks();break
 case 'preset':{
  const picks=$('#weekPicks')
  if(!picks)return
  selectedWeeks=new Set(range(1,t.count).filter(n=>v==='all'||v==='current'&&n===+picks.dataset.anchor||v==='odd'&&n%2||v==='even'&&n%2===0))
  refreshWeeks();break
 }
 case 'color':if($('.palette')&&Number.isInteger(+v)&&+v>=0&&+v<8){chosenColor=+v;$('.palette').innerHTML=palette()}break
 case 'change':return changeCourse(v)
 case 'skip':return patchCourse(v,null)
 case 'changes':return changes()
 case 'undo':if(modify(a=>K.editOccurrence(a,v,+j)))finish('已撤销本次调整');break
 case 'cancelDelete':return close()
 case 'delCourse':case 'delEvent':case 'delTerm':return deletion(k,v)
 case 'remove':return remove(v,j)
 case 'export':return exportSheet(v)
 case 'backup':return backup()
 case 'weekImage':return makeWeekImage()
 case 'saveImage':return saveImage()
 case 'shareImage':return saveImage(true)
 case 'service':return serviceSheet(v)
 case 'live':return live(v)
 case 'campusLinks':return campusLinks()
 case 'official':return official(v)
 case 'copy':{
  const s=GKServices.find(x=>x[0]===v)?.[3]
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(s).then(()=>toast('已复制「'+s+'」')).catch(()=>toast('可长按标题复制菜单名'))
  else toast('可长按标题复制菜单名')
  break}
 case 'widget':return show('桌面小组件',window.GuankeDevice?.preview?
  '<p>在桌面查看下一项的时间和地点，轻点查看详情。</p>'+
  btn('pinWidget','添加到桌面','primary')+btn('refreshWidget',I('refresh-cw',17)+'刷新组件','text')+
  '<p>长按桌面空白处，点「小组件」或「窗口小工具」，找到「i莞大 · 下一项」。请预留 4×2 空位，检查桌面布局是否锁定。</p>'+
  group(row('widgetHome','layout-grid','回桌面手动添加')+
        row('widgetLauncher','settings-2','默认桌面','第三方桌面不支持时，可切回系统桌面再试。')+
        row('widgetApp','settings-2','应用信息','检查权限和后台耗电限制。'))+
  '<p class="note">组件右上角可按本机课表刷新。学校调课后，请先同步教务。省电模式下自动刷新可能延迟。</p>':
  '<p>长按桌面空白处，点「小组件」或「窗口小工具」，找到「i莞大 · 下一项」并拖到桌面。</p><p class="note">组件会在桌面显示时间、课程或日程名称与地点，点开可查看详情。</p>'+
  (window.GKNative?btn('pinWidget','添加到桌面','primary'):''),'widgetHelp')
 case 'alerts':return show('通知设置','<p>课程与考试提醒可在安装版i莞大设置。你也可以导出课表到系统日历。</p>'+row('export','calendar-clock','导出日历'))
 case 'settings':return settings()
 case 'theme':case 'size':case 'days':case 'launch':case 'motion':case 'startAt':case 'bulletin':
  return savePreference(k,v)
 case 'about':return about()
 case 'aboutHelp':return guide()
 case 'aboutCredits':return credits()
 case 'license':{
  if(!['Lucide','SheetJS'].includes(v))return
  if(window.webkit?.messageHandlers?.license)return window.webkit.messageHandlers.license.postMessage(v)
  const source=SHEET.firstElementChild
  fetch(v+'-LICENSE.txt').then(r=>{if(!r.ok)throw Error();return r.text()}).then(s=>{if(source===SHEET.firstElementChild)window.gkLicense(v,s)}).catch(()=>{if(source===SHEET.firstElementChild)toast('许可文件暂时无法打开')})
  break
 }
 }
}
document.addEventListener('click',e=>{
 if(e.target===SHADE){if(!SHEET.querySelector('form'))window.gkBack();return}
 const a=e.target.closest('[data-a]')
 if(a&&!a.disabled)action(a.dataset.a)
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=Object.fromEntries(new FormData(e.target))
 try{
  if(window.GKAcademics?.submit?.(e.target.id,f)||GKCenters.submit(e.target.id,f))return
  switch(e.target.getAttribute('id')){
   case 'termForm':return saveTerm(f)
   case 'courseForm':return saveCourse(f)
   case 'eventForm':return saveEvent(f)
   case 'changeForm':return patchCourse(f.key,f)
   case 'previewForm':return savePreview(f)
   case 'pasteForm':{const result=readText(f.text);return preview([result.term],result.warnings)}
   case 'icsForm':return saveCalendar(f)
  }
 }catch(e){fail(e.message)}
})
document.addEventListener('change',e=>{
 let v=e.target.value
 if(e.target.id==='reportTerm'&&modal==='semesterReport')return GKCenters.openReport(v)
 if(e.target.id==='termPreset'&&K.TERMS[v]){let f=$('#termForm');f.elements.title.value=termTitle(v);f.elements.start.value=K.TERMS[v];f.elements.count.value='20'}
 if(e.target.name==='first'&&e.target.form?.elements.last&&+v>+e.target.form.elements.last.value)e.target.form.elements.last.value=v
 if(e.target.id==='file')chosenFile(e.target.files?.[0])
 if($('#confirmReplace')&&e.target.id!=='confirmReplace')$('#confirmReplace').checked=false
})
document.addEventListener('input',e=>{
 if(e.target.id==='find')$('#results').innerHTML=rules(e.target.value)
})
window.gkBack=()=>{
 if(modal==='noticeArticle'&&!GKPanelTrail.from('academicNotices'))return GKNotices.action('noticeList')
 if(modal==='outline'&&window.GKOutline?.back()){GKCenters.refreshOutline();return true}
 if(modal==='gridStyle'||modal==='gridPaper'){if(window.GKNative?.gridBack)GKNative.gridBack();else settings();return true}
 if(modal==='study'&&GKStudyUI.partBack())return true
 if(previousSheet())return true
 if(['reminders','holidays','freeTime'].includes(modal)&&window.GKNative?.tableBack){GKNative.tableBack();return true}
 if(!SHADE.hidden){close();return true}
 if(tab==='agenda'){
  if(!homeExpanded)return false
  homeExpanded=false;render();return true
 }
 if(tab!=='table'){go('agenda');return true}
 if(overviewOpen||focusMode){overviewOpen=false;focusMode=false;render(true);return true}
 if(view==='day'){view='week';render();return true}
 go('agenda');return true
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')return window.gkBack()
 if(e.key==='Enter'&&e.target.id==='outlineQuery'&&!e.isComposing&&!window.GKNative)return action('outlineResults')
 if(e.key==='Tab'&&!SHADE.hidden){
  const el=[...SHEET.querySelectorAll('button:not([disabled]),input:not([type=hidden]),select,textarea,summary')],last=el[el.length-1]
  if(e.shiftKey&&(document.activeElement===el[0]||document.activeElement===SHEET)){e.preventDefault();last?.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();el[0]?.focus()}
 }
 if(!modal&&tab==='table'&&['ArrowLeft','ArrowRight'].includes(e.key))moveWeek(w+(e.key==='ArrowLeft'?-1:1))
})
let start=null
document.addEventListener('touchstart',e=>{start=e.touches.length===1&&e.target.closest('#board')?e.touches[0]:null},{passive:true})
document.addEventListener('touchend',e=>{
 if(!start||modal)return
 const q=e.changedTouches[0],dx=q.clientX-start.clientX,dy=q.clientY-start.clientY
 start=null
 if(Math.abs(dx)<55||Math.abs(dy)>Math.abs(dx)*.52)return
 const delta=dx<0?1:-1
 if(view==='week')return moveWeek(w+delta)
 const nx=(w-1)*7+d-1+delta
 if(nx<0||nx>=t.count*7)return
 d=nx%7+1;w=1+Math.floor(nx/7);render()
},{passive:true})
let renderedOn=today()
let lastMinute=''
function tick(){
 const currentTime=now()
 const next=currentTime.date
 const minute=next+currentTime.time
 if(minute===lastMinute)return
 lastMinute=minute
 if(renderedOn!==next){
  if(w===week(t,renderedOn)&&(view==='week'||d===day(renderedOn))){d=day(next);w=Math.max(1,Math.min(t.count,week(t,next)))}
  renderedOn=next
 }
 if(!modal&&!document.hidden&&(tab==='table'||tab==='agenda')&&!start&&!document.activeElement?.closest?.('#board'))render()
}
window.gkLicense=(name,text)=>{
 if(modal!=='aboutCredits')return
 if(['Lucide','SheetJS'].includes(name)&&text)show(name,`<div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px">${E(text)}</div>`)
 else toast('许可文件暂时无法打开')
}
window.gkOpenNext=()=>{
 if(modal&&SHEET.querySelector('form'))return toast('请先保存或关闭当前表单。')
 const n=now(),next=demo?null:items.find(x=>x.date>n.date||x.date===n.date&&x.end>n.time)
 w=next?.week||Math.min(t.count,Math.max(1,actual()))
 d=next?.day||day(n.date)
 go('table')
 if(next)detail(next.key)
 else if(demo)GKLink.available?GKLink.handle('syncPanel'):importSheet()
}
window.GKNotices?.init({now,md,modal:()=>modal,present:presentNotices,error:toast,
 visible:()=>db.bulletin!=='hide'&&(tab==='agenda'||tab==='school')&&!document.hidden&&!broken&&!GKLink.isBusy(),repaint:()=>render(),
 prefetch:()=>db.bulletin!=='hide'&&!document.hidden&&!broken&&!GKLink.isBusy()&&!GKLink.isPaused?.()})
selectData()
// A guest must still see the welcome page even after deleting the last term.
if(!demo&&!broken&&db.startAt==='table')tab='table'
focusMode=tab==='table'&&startFull();render();GKLink.init();window.gkReady=true;GKUpdate.init();window.GKNative?.start();window.GKNotices?.warm?.()
window.gkPlannerWake=()=>{
 lastMinute='';tick();window.GKPlanner?.refresh()
}
window.gkNativeTab=id=>{if(!modal&&['table','agenda','school','me'].includes(id))go(id)}
// Align to the next Shanghai minute. Stop the timer while the app is hidden.
let minuteTimer
function scheduleTick(){
 clearTimeout(minuteTimer)
 if(!document.hidden)minuteTimer=setTimeout(()=>{tick();scheduleTick()},60030-Date.now()%60000)
}
scheduleTick()
document.addEventListener('visibilitychange',()=>{if(!document.hidden){lastMinute='';tick()}scheduleTick()})
window.gkMessage=s=>toast(s)
if(location.protocol==='https:'&&!window.GuankeDevice&&!window.webkit?.messageHandlers?.save||location.hostname==='127.0.0.1'||location.hostname==='localhost'){
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
