'use strict'
// Full query responses stay in memory. A bounded numerical dashboard
// preview is kept separately from the timetable and its exported backups.
window.GKStudyUI=(()=>{
 const titles={grade:'课程成绩',exam:'考试安排',attendance:'我的考勤',completion:'学业进度',classroom:'找教室',
  plan:'教学执行计划',result:'选课结果',teach:'授课安排',level:'等级考试成绩',inclass:'随堂考试',cal:'教学日历',list:'课程课表查询',
  record:'学籍卡片',verify:'信息核对记录',status:'学籍异动',comparison:'学业对比',graduation:'毕业信息核对',conclusion:'毕业结论',progress:'毕业情况'}
 const title=k=>titles[k]||'教务查询'
 const cache=new Map(),partCache=new Map()
 const searchText=new WeakMap()
 const matches=data=>GKStudy.search(data,query,searchText)
 // All aliases point to complete, validated snapshots. Resolve the default
 // school week only from a default reply, never from a requested week.
 const roomWeeks=new Map(),roomLife=90000
 let roomDefault=null,scope='',progressAt=null
 const fresh=(s,ms)=>!!s&&Date.now()>=s.at&&Date.now()-s.at<ms
 function remember(map,key,s,max){
  map.delete(key);map.set(key,s)
  if(map.size>max)map.delete(map.keys().next().value)
 }
 let selectedPart=null,keyword=''
 let gradePick=false,analysisOpen=false,analysisPending=false,analysisGroup='',analysisTerm='',analysisLimit=20
 let gradeIndex=null,gradeList=[],analysis=null,gradeHints=new WeakMap()
 function resetAnalysis(keepPicker=false){
  gradePick=keepPicker;analysisOpen=false;analysis=null;analysisGroup='';analysisTerm=''
  if(!gradePick&&kind==='grade'){filter='';category='';order=''}
  gradeIndex=null;gradeList=[];gradeHints=new WeakMap()
 }
 // Only index complete results. Entries are dropped at a refresh, expiry,
 // account change, dismissal or change in the manual selection.
 function gradeScope(s){
  if(!gradeIndex){
   const entries=GKStudy.gradeEntries(s.rows.filter(x=>!hidden.has(x)))
   gradeIndex=new Map(entries.map(e=>[e.row,e]))
   // Label only ambiguous titles. Build from the complete list so that
   // unchecking, filtering or paging cannot hide another attempt.
   const byName=new Map()
   for(const record of s.rows){
    const key=String(record.name||'').replace(/\s+/g,'').toLowerCase()
    if(!key)continue
    if(!byName.has(key))byName.set(key,new Map())
    const terms=byName.get(key),term=String(record.term||'').trim()
    if(!terms.has(term))terms.set(term,[])
    terms.get(term).push(record)
   }
   for(const terms of byName.values())for(const [term,records] of terms){
    if(terms.size===1&&records.length===1)continue
    const compact=term.replace(/^(\d{4})-(?:\d{2})(\d{2})-(\d)$/,'$1–$2 · 第 $3 学期')
    for(const r of records){
     const more=/补考|重修|缓考/.exec([r.flag,r.examType].join(' '))?.[0]||(records.length>1?r.code:'')
     gradeHints.set(r,[compact,more].filter(Boolean).join(' · '))
    }
   }
  }
  return gradeIndex
 }
 let kind='',query='',filter='',category='',order='',limit=30,roomDay=1,first=1,last=2,wanted=0
 let loading=false,requestError='',rows=[],hidden=new Set(),timer=0,refreshFrame=0
 const fmt=(x,dec=2)=>x==null?'—':Number(x).toFixed(dec).replace(/\.0+$/,'').replace(/(\.\d*[1-9])0+$/,'$1')
 const join=(...a)=>a.filter(x=>x!=null&&String(x).trim()).map(E).join(' · ')
 const strip=v=>String(v||'').slice(0,110)
 const num=GKStudy.num
 const choices=(items,selected,all)=> (all?opt('',all,selected):'')+items.map(x=>Array.isArray(x)?opt(x[0],x[1],selected):opt(x,x,selected)).join('')
 // Keep the actual selection untouched. Compact captions are presentation
 // only; menus and screen readers always use the school's full option text.
 const filterLabels={
  '开课学期':['学期','calendar-days','calendar'],'课程属性':['属性','shapes','square.grid.2x2'],
  '课程性质':['性质','book-open','book'],'排序':['排序','rows-3','arrow.up.arrow.down'],
  '课程类别':['类别','shapes','square.grid.2x2'],
  '考勤结果':['考勤','calendar-check','checkmark.circle'],'教学周':['周次','calendar-range','calendar'],
  '星期':['星期','calendar-days','calendar'],'开始节次':['从','clock','clock'],'结束节次':['至','clock-3','clock'],
  '校区':['校区','map-pin','mappin.and.ellipse'],'教学楼':['楼栋','school','building.2'],
  '教室类型':['类型','shapes','square.grid.2x2'],'开课院系':['院系','university','building.columns']
 }
 const brief=(key,value)=>key==='order'?({'成绩从高到低':'成绩降序','绩点从高到低':'绩点降序','学分从高到低':'学分降序'})[value]||value:
  ['roomWeek','first','last'].includes(key)?value.replace(/\s/g,''):value
 function select(key,label,list,selected,all=''){
  const [caption,glyph,symbol]=filterLabels[label]||[label,'list-filter','line.3.horizontal.decrease.circle']
  const option=list.find(o=>String(Array.isArray(o)?o[0]:o)===String(selected))
  const value=Array.isArray(option)?option[1]:option||all
  return '<label class="studyChoice'+(String(selected)!==''?' applied':'')+'"><span aria-hidden="true">'+I(glyph,14)+E(caption)+'</span>'+
   '<b aria-hidden="true">'+E(brief(key,String(value)))+'</b><select aria-label="'+E(label)+'" data-study="'+key+'" data-caption="'+E(caption)+'" data-glyph="'+glyph+'" data-symbol="'+symbol+'">'+choices(list,selected,all)+'</select></label>'
 }
 function syncFilterCaptions(){
  for(const menu of SHEET.querySelectorAll('.studyFilter select[data-study]')){
   const box=menu.closest('.studyChoice'),title=menu.selectedOptions[0]?.textContent||''
   box.classList.toggle('applied',menu.value!=='')
   box.querySelector('b').textContent=brief(menu.dataset.study,title)
  }
 }
 let locationFilters={}
 // Some query pages only return a room name. Offer facets only for explicit
 // labels or well-formed room codes, never guess a campus from a building.
 function roomLabel(r,key){
  const name=String(kind==='list'?r.room||'':r.name||'').trim()
  const area=name.match(/^[（(【\[]?([\u3400-\u9fff]{1,9}校区)[）)】\]]?/)
  if(key==='campus')return r.campus||area?.[1]||''
  if(key==='building'){
   const short=name.slice(area?.[0].length||0).replace(/^[\s·\-－]+/,'')
   return r.building||short.match(/^([\u3400-\u9fff\dA-Za-z]{1,10}(?:楼|栋))(?=[\s·\-－\dA-Za-z]|$)/)?.[1]||
    short.match(/^(\d{1,2}[A-Za-z]?|[A-Za-z]\d{0,2})[-－]\d{2,4}(?!\d)/)?.[1]||''
  }
  return r[key]||''
 }
 function locations(rows,keys){
  let buttons=''
  for(const [key,label] of keys){
   const values=[...new Set(rows.map(r=>roomLabel(r,key)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}))
   if(values.length<2||!values.includes(locationFilters[key]))delete locationFilters[key]
   if(values.length<2)continue
   const list=key==='day'?values.map(day=>[day,/^[1-7]$/.test(day)?nameOf(+day):day]):values
   buttons+=select(key,label,list,locationFilters[key]||'','全部')
  }
  return buttons
 }
 const matchesLocation=r=>Object.entries(locationFilters).every(([k,v])=>!v||roomLabel(r,k)===v)
 const stat=(v,n)=>'<div><b>'+E(v)+'</b><small>'+E(n)+'</small></div>'
 const stats=(...a)=>'<div class="studyStats">'+a.join('')+'</div>'
 const div=(cls,body)=>'<div class="'+cls+'">'+body+'</div>'
 const when=d=>md(now(d.at).date)+' '+now(d.at).time
 const head=(top,body,side='')=>'<div class="studyTop"><div><b>'+E(top)+'</b><small>'+body+'</small></div>'+side+'</div>'
 const chip=(v,cls='')=>'<span class="tag '+cls+'">'+E(v)+'</span>'
 const unique=(data,key)=>[...new Set(data.map(x=>x[key]).filter(Boolean))]
 const countLabel=(a,unit='条')=>'<div class="studyCount">'+a.length+' '+unit+'</div>'
 // School choices only live for the current query session. Going back can
 // reuse the previous school's option list, but never a different plan.
 const targets=['上课院系','年级','专业']
 const groupNames=['应修所得学分课程','应修未得学分课程','已修未在计划中课程','在计划中未修课程']
 const groupShort=['已获学分','未获学分','计划外','尚未修读']
 const past=new Map()
 let selection=[],graduateGroup=1
 let studyStatus='all'
 // Indexes refer only to the active response. Keep explicit user choices when
 // searching or appending rows, never across a refresh or a different plan.
 const expanded=new Map()
 const resetGroups=()=>{expanded.clear();studyStatus='all'}
 const academicStage=()=>kind==='comparison'?'plan'+selection.length:''
 // Keep the caller's filters in this session only. Comparison reports
 // have their own cache and must never replace a personal completion.
 let completionParent=null
 const canCompareBack=()=>kind==='comparison'&&(selection.length>0||!!completionParent)
 function dropBranch(path){
  for(const [key,s] of past)if(path.every((v,i)=>s.choices[i]===v))past.delete(key)
 }
 function choosePlan(path,back=false){
  if(kind!=='comparison'||!GKStudy.validChoices(path))return
  if(loading){
   if(!back)return
   GKLink.cancelStudy()
  }
  const key=JSON.stringify(path),previous=past.get(key)
  resetGroups();selection=path.slice();query='';limit=30;loading=false;requestError='';rows=[]
  cache.delete(kind)
  if(fresh(previous,lifetime(kind))){
   cache.set(kind,previous);armExpiry();draw()
  }else refresh()
 }
 function reselectComparison(index,stage){
  if(kind!=='comparison'||modal!=='study'||index<0||index>=selection.length)return
  dropBranch(selection.slice(0,index))
  loading=false
  choosePlan(selection.slice(0,index))
  toast(stage==='identity'?'学校返回的培养方案与所选专业不符，请重新选择专业':'学校可选项有变，请重新选择'+targets[index])
 }
 function changeGroup(n){
  if(kind!=='conclusion'||loading||!Number.isInteger(n)||n<1||n>4||graduateGroup===n)return
  graduateGroup=n;query='';limit=30;requestError='';rows=[]
  cache.delete(kind);refresh()
 }
 function academicHeader(s){
  if(kind==='comparison'){
   const step=selection.length
   const edit=['改院系','改年级','改专业']
   const picked=step?factTable(selection.map((value,i)=>[targets[i],value])):''
   const rewind=step?div('segment',selection.map((_,i)=>btn('compareEdit:'+i,edit[i],'text')).join('')):''
   const prompt=step<3?'<h3>选择'+targets[step]+' · '+(step+1)+' / 3</h3>':''
   return picked+rewind+prompt+(s?.plan?'<h3>'+E(s.plan)+'</h3>':'')
  }
  if(kind==='conclusion'){
   const summary=s?factTable([['毕业结论',s.verdict||'学校尚未公布'],['学位结论',s.degree||'学校尚未公布']]):''
   return summary+div('segment',groupShort.map((name,i)=>btn('graduateGroup:'+(i+1),name,graduateGroup===i+1?'on':'')).join(''))+
    '<h3>'+groupNames[graduateGroup-1]+'</h3>'
  }
  return ''
 }
 function academicRows(s){
  const note=s.notice?div('note warn',E(s.notice)):''
  rows=[]
  if(!s.rows.length){
   const fallback={verify:'暂无信息修改记录',status:'暂无学籍异动记录',conclusion:'本组暂无课程',progress:'暂无毕业情况记录',comparison:'暂无可选项'}
   return note||empty('calendar-check',fallback[kind]||'暂无校方记录','稍后可刷新查看。')
  }
  if(kind==='record'||kind==='graduation'){
   return note+factTable(s.rows.map(r=>[r.name,r.name==='教务账号'?'•••• '+r.value.slice(-4):r.value||'未填写']))+
    '<p class="hint">这里只显示学业信息。</p>'
  }
  if(kind==='comparison'&&s.step===3)return note+completion(s)
  rows=matches(s.rows)
  if(!rows.length)return note+noMatches()
  if(kind==='comparison'){
   const icons=['university','calendar-days','graduation-cap']
   const options=rows.slice(0,limit).map(r=>row('comparePick:'+s.rows.indexOf(r),icons[s.step],r.name,'',[0,1,3][s.step]))
   return note+'<div class="academicChoices'+(s.step===1?' compact':'')+'" data-step="'+s.step+'">'+options.join('')+'</div>'
  }
  return note+rows.slice(0,limit).map(r=>{
   let body=''
   if(kind==='verify')body=head(r.name,join(r.when),chip(r.status||'未列状态'))
   if(kind==='status')body=head(r.name,'')+factTable([['异动前',r.before],['异动后',r.after]])
   if(kind==='progress')body=head(r.name,join(r.year,r.category,r.when))
   if(kind==='conclusion'){
    const sub=join(r.term,r.credit?r.credit+' 学分':'',r.attr)
    const facts=factTable([['课程编号',r.code],['课程体系',r.group],['课程性质',r.nature],['总学时',r.hours]])
    const label=head(r.name,sub,r.score?chip(r.score):'')
    if(facts!==div('details',''))return '<details class="studyCard"><summary>'+label+'</summary>'+facts+'</details>'
    body=label
   }
   return '<article class="studyCard">'+body+'</article>'
  }).join('')
 }
 function forget(redraw=false){
  ownerNumber=null
  clearPreview()
  if(homeKinds.some(k=>cache.has(k)))invalidateHome()
  if(modal.startsWith('academic'))window.GKAcademics?.invalidate()
  if(cache.has('record')||cache.has('graduation'))refreshProfile()
  completionParent=null;past.clear();roomWeeks.clear();roomDefault=null;resetGroups()
  progressAt=null;cancelAnimationFrame(refreshFrame)
  query='';filter='';category='';order='';locationFilters={};limit=30
  if(!redraw||kind!=='list')keyword=''
  resetAnalysis();cache.clear();hidden.clear();rows=[];partCache.clear();selectedPart=null
  if(redraw&&modal==='study')draw()
  clearTimeout(timer)
 }
 function dismiss(){
  completionParent=null;analysisPending=false
  resetGroups();selectedPart=null;resetAnalysis();GKLink.cancelStudy();kind='';loading=false;requestError='';query='';rows=[];hidden.clear()
  selection=[];keyword=''
  cancelAnimationFrame(refreshFrame)
 }
 function progress(n,total,firstPage){
  if(!kind||!loading)return
  // A text mutation republishes the entire native sheet. Show the first
  // verified page immediately, then coalesce bursts without a delayed task.
  const time=Date.now()
  if(progressAt!=null&&time>=progressAt&&time-progressAt<(cache.has(kind)?1200:400))return
  const label=$('#studyLoading'),pane=$('#studyResults')
  if(!label)return
  progressAt=time
  const message='已查到 '+n+(total?' / '+total:'')+' 条…'
  label.textContent=message
  if(kind==='grade'&&pane?.dataset.gradePending==='1'&&!pane.children.length&&!cache.has('grade')&&
     firstPage?.rows?.length&&GKStudy.valid('grade',firstPage)){
   // Preview the first verified page without assigning actions, selection
   // indices or summary values until all pages have been checked.
   pane.innerHTML=div('gradeGrid',firstPage.rows.slice(0,20).map((x,i)=>gradeCard(x,i,true)).join(''))
  }
 }
 function failed(k,msg,code){
  if(k!==kind||modal!=='study')return
  analysisPending=false
  if(code==='login')forget()
  if(k==='comparison'&&code==='denied'){
   // A denied refresh must not continue showing the old plan.
   removeCached(k);past.clear();resetGroups();rows=[];selection=[];query=''
  }
  loading=false;requestError=msg;draw()
 }
 function loaded(k,s){
  if(k!==kind||modal!=='study')return
  loading=false
  hidden.clear()
  if(k==='classroom'){
   if(wanted&&s.week!==wanted)return failed(k,'没有获取到所选周次，请重试。')
   if(roomWeeks.size&&roomWeeks.values().next().value.term!==s.term){roomWeeks.clear();roomDefault=null}
   if(!wanted)roomDefault={week:s.week,at:s.at,date:today()}
   remember(roomWeeks,s.week,s,4)
   wanted=s.week
  }
  // Keep active filters visible after a refresh. controls() drops terms
  // and categories missing from the new snapshot before any totals render.
  if(k==='grade'){partCache.clear();resetAnalysis(gradePick&&s.rows.length>0)}
  if(k==='list')s.keyword=keyword
  if(k==='comparison'){
   if(s.step!==selection.length||JSON.stringify(s.choices)!==JSON.stringify(selection))return failed(k,'培养方案发生变化，请重新选择。')
   if(past.size&&past.values().next().value.term!==s.term)past.clear()
   if(s.step<3){
    // The search box disappears on a short list. A query from the old
    // response would leave the new choices filtered with no way to clear it.
    if(s.rows.length<6)query=''
    // A new parent response supersedes its old dependent choices.
    dropBranch(selection)
    if(s.rows.length)remember(past,JSON.stringify(selection),s,12)
   }
  }
  if(k==='conclusion'&&s.group!==graduateGroup)return failed(k,'学校返回了其他分组，请重新查询。')
  if(k==='completion'||k==='comparison')resetGroups()
  cache.set(k,k==='record'?privateCard(s):s);requestError=''
  if(homeKinds.includes(k)){invalidateHome();savePreview(k)}
  if(k==='record'||k==='graduation')refreshProfile()
  armExpiry()
  if(k==='grade'&&analysisPending){
   analysisPending=false
   if(s.rows.length)return showAnalysis()
  }
  draw()
 }
 const lifetime=k=>(k==='grade'?60:15)*60*1000
 // A replacement sync can preserve both the local term id and start date.
 // Invalidate the whole cached card, including name and programme, with it.
 const studyScope=()=>JSON.stringify([demo,t.id,t.start,GKLink.entry(t.id)?.courseAt])
 let profilePending=false
 function refreshProfile(){
  if(tab!=='me'||profilePending)return
  profilePending=true
  queueMicrotask(()=>{
   profilePending=false
   if(tab!=='me')return
   // The open account sheet has its own copy of the rendered name and
   // masked number. Never reopen it over an editor or an auth confirmation.
   if(modal==='centerAccount')window.GKCenters?.action('centerAccount')
   render()
  })
 }
 // The general query cache, search and details see only the masked card.
 // The number has the same lifetime as its card and is never serialized
 // into an academic preview or copied into a user-authored profile.
 let ownerNumber=null
 function privateCard(card){
  ownerNumber=null
  const account=card.rows.find(r=>r.name==='教务账号')?.value
  const rows=card.rows.map(({name,value})=>({
   name,value:name==='教务账号'?'•••• '+value.slice(-4):/\d{8,}/.test(value)?'':value
  }))
  const snapshot={term:card.term,at:card.at,more:false,rows,empty:card.empty,notice:card.notice}
  if(/^(?!1[3-9][0-9]{9}$)[0-9]{8,13}$/.test(account)){
   const state=GKLink.accountState(),courseAt=GKLink.entry(t.id)?.courseAt
   if(!demo&&!broken&&db.current===t.id&&state.linked&&state.editable&&Number.isSafeInteger(courseAt)&&courseAt>0&&courseAt<=Date.now()){
    ownerNumber={snapshot,courseAt,value:account}
   }
  }
  return snapshot
 }
 function schoolSummary(){
  if(!GKLink.available||document.hidden||GKLink.isPaused()||scope!==studyScope()||db.current!==t.id)return null
  const state=GKLink.accountState()
  if(!state.linked||!state.editable)return null
  let result=null
  for(const k of ['record','graduation']){
   const s=cache.get(k)
   if(!fresh(s,lifetime(k))){
    // A foreground layout may run before the suspended expiry timer.
    if(s&&modal==='centerAccount')removeCached(k)
    continue
   }
   if(s.more!==false)continue
   const read=labels=>{
    const values=new Set(s.rows.filter(r=>labels.includes(r.name)).map(r=>r.value.trim()))
    const [value]=values
    return values.size===1&&/^[\u3400-\u9fff（）()·、 A-Za-z0-9-]{1,36}$/.test(value)&&
     (/[\u3400-\u9fff]/.test(value)||labels[0]==='年级'&&/^20\d{2}$/.test(value))&&
     !/姓名|学号|账号|证件|身份证|电话|未填|暂无|请选择|未知|[A-Za-z0-9]{12}/.test(value)&&
     value.replace(/\D/g,'').length<8?value:''
   }
   const college=read(['学院','所属院系','所在院系','院系']),major=read(['专业','专业名称'])
   const year=read(['年级']),classLabel=read(['班级','所在班级'])
   const group=/班$|\d/.test(classLabel)?classLabel:''
   const profile={college,major,year,group}
   if(k==='record'&&!demo&&!broken&&GKLink.active()&&GKLink.entry(t.id)?.courseAt){
    const unique=label=>{
     const values=new Set(s.rows.filter(r=>r.name===label).map(r=>r.value))
     return values.size===1?[...values][0]:''
    }
    const name=unique('姓名'),account=unique('教务账号')
    if(/^[A-Za-z\u3400-\u9fff· ]{1,20}$/.test(name)&&/[A-Za-z\u3400-\u9fff]/.test(name)&&
       !/^(姓名|未知|未填|暂无|请选择)$/.test(name.trim()))profile.name=name.trim()
    if(/^•••• [0-9]{4}$/.test(account))profile.account=account
    if(ownerNumber?.snapshot===s){
     if(ownerNumber.courseAt!==GKLink.entry(t.id)?.courseAt){
      ownerNumber=null
     }else if(tab==='me'&&!modal){
      profile.studentNumber=ownerNumber.value
     }
    }
   }
   // A partial student card must not obscure an already verified programme
   // from this same session. Identity is exclusively from the student card.
   if(Object.values(profile).some(Boolean)){
    if(!result)result=profile
    else for(const key of ['college','major','year','group'])if(!result[key])result[key]=profile[key]
   }
  }
  return result
 }
 const homeKinds=['grade','completion','exam','inclass','record']
 const emptyHome=Object.freeze({gpa:null,pointCredits:null,gradeCount:0,earned:null,required:null,exams:Object.freeze([])})
 const homeGrades=new WeakMap()
 let home=null,homePending=false
 function invalidateHome(){
  home=null
  if(!window.GKNative&&tab==='school'&&!homePending){
   homePending=true
   queueMicrotask(()=>{homePending=false;if(tab==='school')window.GKCenters?.refreshSchool()})
   return
  }
  if(homePending||!window.GKNative)return
  homePending=true
  queueMicrotask(()=>{homePending=false;window.GKNative?.schedule()})
 }
 // Only complete, validated responses reach cache. Never use the paginated
 // preview, filtered grade index or a comparison against another programme.
 function homeNeeds(k){
  return homeKinds.includes(k)&&(scope!==studyScope()||!fresh(cache.get(k),lifetime(k)))
 }
 function acceptHome(k,s){
  if(!homeNeeds(k)||!GKLink.canAttach()||modal||s.more!==false)return
  const context=studyScope()
  if(scope!==context){if(scope)forget();scope=context}
  if(k==='grade'){partCache.clear();resetAnalysis()}
  cache.set(k,k==='record'?privateCard(s):s)
  if(k==='record')refreshProfile()
  armExpiry();invalidateHome();savePreview(k)
 }
 function homeSnapshot(){
  if(!scope||scope!==studyScope()||!GKLink.canAttach())return emptyHome
  const time=Date.now()
  if(home&&time>=home.from&&time<home.until)return home.value
  let from=-Infinity,until=Infinity
  const read=k=>{
   const s=cache.get(k)
   if(!s||s.more!==false||!Number.isFinite(s.at)||time<s.at||time-s.at>=lifetime(k))return null
   from=Math.max(from,s.at);until=Math.min(until,s.at+lifetime(k))
   return s.rows
  }
  const grades=read('grade'),progress=read('completion')
  // Completion, exams and the profile can arrive independently. Index a
  // complete immutable transcript only once over the lifetime of its rows.
  if(grades&&!homeGrades.has(grades))homeGrades.set(grades,{
   stats:grades.length?GKStudy.metrics(grades):null,...GKStudy.creditSummary(grades)
  })
  const {stats,earned,partial}=homeGrades.get(grades)??{earned:null,partial:false}
  const total=GKStudy.planTotal(progress)
  const exams=[],seen=new Set()
  for(const kind of ['exam','inclass']){
   for(const {when,name,room} of read(kind)||[]){
    const slot=GKStudy.examSlot(when)
    if(!slot)continue
    const key=JSON.stringify([slot.date,slot.begin,slot.end,name,room])
    if(seen.has(key))continue
    seen.add(key)
    exams.push(Object.freeze({...slot,name,room,...(kind==='inclass'?{source:kind}:{})}))
   }
  }
  if(!Number.isFinite(until)){home=null;return emptyHome}
  exams.sort((a,b)=>a.date.localeCompare(b.date)||a.begin.localeCompare(b.begin)||a.end.localeCompare(b.end))
  const value=Object.freeze({gpa:stats?.gpa??null,weighted:stats?.weighted??null,pointCredits:stats?.pointRows?stats.pointCredits:null,
   gradeCount:stats?.pointRows??0,earned,creditPartial:partial,required:num(total?.need)||null,exams:Object.freeze(exams)})
  home={from,until,value}
  return value
 }
 // The linked local term ID belongs to a single account. A new account
 // receives a separate term, and every successful sync advances courseAt.
 // No account identifier, course name, seat or profile enters this store.
 const previewKey='guanke-home-summary-1',previewLife=24*60*60*1000
 function clearPreview(){
  try{localStorage.removeItem(previewKey)}catch(_){}
 }
 function previewScope(){
  if(!window.GKNative||!GKLink.available||demo||broken||!GKLink.active()||!GKLink.canAttach()||
     db.current!==t.id||db.campus.error==='login'||K.week(t)<1||K.week(t)>t.count)return ''
  const code=db.campus.lastCode,sheet=db.campus.sheets?.[code]
  if(!sheet||sheet.id!==t.id||sheet.issue||GKSchool.parseTerm(code)!==code||
     !Number.isSafeInteger(sheet.courseAt)||sheet.courseAt<=0||sheet.courseAt>Date.now())return ''
  return JSON.stringify([code,t.id,t.start,t.count,sheet.courseAt])
 }
 function writePreview(data){
  if(!data.grade&&!data.plan&&!data.exam)return clearPreview()
  try{localStorage.setItem(previewKey,JSON.stringify(data))}catch(_){clearPreview()}
 }
 function readPreview(){
  const binding=previewScope(),clean={binding}
  let raw,saved
  try{
   raw=localStorage.getItem(previewKey)
   if(raw==null)return clean
   if(binding&&raw.length<=1024)saved=JSON.parse(raw)
  }catch(_){}
  if(!binding||saved?.binding!==binding){clearPreview();return clean}
  // Each field group expires independently. Reading the plan must never
  // extend the lifetime of an older GPA or exam.
  const verified=x=>Number.isSafeInteger(x?.at)&&x.at>=db.campus.sheets[db.campus.lastCode].courseAt&&fresh(x,previewLife)
  const valid=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max
  const {grade,plan,exam}=saved
  if(verified(grade)&&(grade.gpa===null||valid(grade.gpa,10))&&(grade.earned===null||valid(grade.earned,9999))&&
     (grade.weighted==null||valid(grade.weighted,100))&&typeof grade.partial==='boolean')
   clean.grade={at:grade.at,gpa:grade.gpa,weighted:grade.weighted??null,earned:grade.earned,partial:grade.partial}
  if(verified(plan)&&valid(plan.required,9999)&&plan.required>0)clean.plan={at:plan.at,required:plan.required}
  if(verified(exam)&&K.validDate(exam.date)&&[exam.begin,exam.end].every(x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x))&&
     exam.begin<exam.end&&upcoming(exam))clean.exam={at:exam.at,date:exam.date,begin:exam.begin,end:exam.end}
  if(JSON.stringify(clean)!==raw)writePreview(clean)
  return clean
 }
 function upcoming(x){
  const stamp=K.now(),w=K.week(t,x.date)
  return w>=1&&w<=t.count&&(x.date>stamp.date||x.date===stamp.date&&x.end>stamp.time)
 }
 function savePreview(k){
  if(!['grade','completion','exam'].includes(k))return
  const data=readPreview()
  if(!data.binding||scope!==studyScope())return
  const at=cache.get(k).at,live=homeSnapshot()
  if(k==='grade'){
   if(!cache.get(k).rows.length||live.gpa==null&&live.weighted==null&&live.earned==null)delete data.grade
   else data.grade={at,gpa:live.gpa,weighted:live.weighted,earned:live.earned,partial:live.creditPartial}
  }else if(k==='completion'){
   if(live.required==null)delete data.plan
   else data.plan={at,required:live.required}
  }else{
   const x=live.exams.find(x=>!x.source&&upcoming(x))
   if(!x)delete data.exam
   else data.exam={at,date:x.date,begin:x.begin,end:x.end}
  }
  writePreview(data)
 }
 // Keep the preview out of homeNeeds(), academicContext() and manual queries.
 // A newly verified empty response also supersedes the previous value.
 function dashboardSnapshot(live){
  const value={...live}
  // An explicitly empty transcript has zero counted credits internally.
  // Only show zero on this card if there were actual results to count.
  if(cache.get('grade')?.rows.length===0)value.earned=null
  const needGrade=homeNeeds('grade'),needPlan=homeNeeds('completion'),needExam=homeNeeds('exam')
  if(!needGrade&&!needPlan&&!needExam)return value
  const {grade,plan,exam}=readPreview()
  if(grade&&needGrade)Object.assign(value,{gpa:grade.gpa,weighted:grade.weighted,earned:grade.earned,creditPartial:grade.partial,previousGrade:true})
  if(plan&&needPlan)Object.assign(value,{required:plan.required,previousPlan:true})
  if(exam&&needExam){
   const {date,begin,end}=exam
   value.exams=[...(live.exams||[]),{date,begin,end,name:K.md(date,true)+' '+begin,previous:true}]
  }
  return value
 }
 function academicContext(){
  const empty={grades:null,progress:null,exams:null,updatedAt:null}
  if(demo||broken||!GKLink.available||!GKLink.active()||!GKLink.canAttach()||!GKLink.entry(t.id)?.courseAt||
     db.campus?.error==='login'||scope!==studyScope())return empty
  const read=k=>{
   const s=cache.get(k)
   return fresh(s,lifetime(k))&&s.more===false?s:null
  }
  const grades=read('grade'),progress=read('completion')
  const sheets=db.campus?.sheets||{}
  const known=Object.keys(sheets).filter(key=>sheets[key]?.id===t.id&&sheets[key]?.courseAt&&GKSchool.parseTerm(key)===key)
  return {term:known.length===1?known[0]:'',grades:grades?.rows??null,progress:progress?.rows??null,updatedAt:grades?.at??null,
   exams:read('exam')||read('inclass')?homeSnapshot().exams:null}
 }
 function openAnalysis(){
  open('grade')
  analysisPending=loading
  if(!loading)showAnalysis()
 }
 const academicParts=row=>academicContext().grades?.includes(row)?GKStudy.visibleParts(partCache.get(row)?.parts||[]):[]
 function removeCached(k){
  if(k==='record')ownerNumber=null
  if(!cache.delete(k))return
  if(homeKinds.includes(k)){
   invalidateHome()
   if(modal.startsWith('academic'))window.GKAcademics?.invalidate(k)
  }
  if(k==='record'||k==='graduation')refreshProfile()
 }
 function armExpiry(){
  clearTimeout(timer)
  const expire=Math.min(...Array.from(cache,([k,s])=>s.at+lifetime(k)),
   ...Array.from(past.values(),s=>s.at+lifetime('comparison')),...Array.from(roomWeeks.values(),s=>s.at+roomLife))
  if(!Number.isFinite(expire))return
  timer=setTimeout(()=>{
   for(const [key,s] of roomWeeks)if(!fresh(s,roomLife))roomWeeks.delete(key)
   for(const [key,s] of past)if(!fresh(s,lifetime('comparison')))past.delete(key)
   if(!fresh(roomDefault,roomLife))roomDefault=null
   for(const [k,s] of cache){
    if(fresh(s,lifetime(k)))continue
    removeCached(k)
    if(k==='grade'){partCache.clear();resetAnalysis()}
    if(modal==='study'&&kind===k&&(!loading||selectedPart))expired()
   }
   armExpiry()
  },Math.max(1000,expire-Date.now()+80))
 }
 function expired(){
  if(loading)GKLink.cancelStudy()
  removeCached(kind);rows=[];selectedPart=null;hidden.clear()
  if(kind==='grade'){partCache.clear();resetAnalysis()}
  failed(kind,'查询记录已过期，请刷新。')
 }
 function roomWeek(week){
  const key=week||(fresh(roomDefault,roomLife)&&roomDefault.date===today()?roomDefault.week:0)
  const s=roomWeeks.get(key)
  requestError='';wanted=week;limit=30
  if(!fresh(s,roomLife)){
   cache.delete(kind);rows=[]
   return refresh()
  }
  wanted=s.week;cache.set(kind,s);armExpiry();draw()
 }
 function open(k,week=0,period=null){
  if(!GKStudy.kinds.includes(k))return
  const context=studyScope()
  if(k==='classroom'&&period?.start&&period.start!==t.start)return
  const slot=k==='classroom'&&period?.day>=1&&period.day<=7&&period.first>=1&&period.first<=period.last&&period.last<=11
  if(modal==='study'){
   if(scope===context&&kind===k&&loading&&!selectedPart&&(k!=='classroom'||wanted===week)){
    if(slot){roomDay=period.day;first=period.first;last=period.last}
    return
   }
   dismiss()
  }
  if(scope!==context){if(scope)forget();scope=context}
  kind=k;query='';filter='';category='';order='';locationFilters={};hidden.clear();limit=30;wanted=week
  roomDay=day(today())
  first=Math.max(1,TIMES.findIndex(x=>x[1]>now().time)+1)
  last=Math.min(11,first+(first%2))
  if(slot){roomDay=period.day;first=period.first;last=period.last}
  loading=false;requestError=''
  if(k==='classroom')return roomWeek(week)
  const s=cache.get(kind)
  if(s&&!fresh(s,lifetime(kind))){removeCached(kind);if(kind==='grade'){partCache.clear();resetAnalysis()}}
  if(kind==='comparison'){
   if(!cache.has(kind))return choosePlan([])
   const plan=cache.get(kind)
   if(!plan.rows.length)return choosePlan(plan.choices)
   selection=plan.choices.slice()
  }
  if(kind==='conclusion')graduateGroup=cache.get(kind)?.group||1
  if(kind==='list'){keyword=cache.get(kind)?.keyword||'';return draw()}
  if(!cache.has(kind))return refresh()
  draw()
 }
 function refresh(){
  if(loading)return
  if(!GKLink.available){requestError='请在安装版i莞大中使用学校查询。';return draw()}
  progressAt=cache.has(kind)?Date.now():null
  loading=true;requestError='';draw()
  const group=kind==='conclusion'?graduateGroup:wanted
  if(!GKLink.queryStudy(kind,group,0,keyword,selection))failed(kind,'请先完成正在进行的教务登录，再刷新。')
 }
 function intro(s){
  if(!GKLink.available)return div('note warn',E(requestError||'请在安装版i莞大中使用学校查询。'))
  if(kind==='list'&&!loading&&!requestError&&!s)return ''
  const note=s?[s.term,s.at?when(s)+' 查询':''].filter(Boolean).join(' · ')||'教务系统':'教务系统'
  const action=loading?btn('studyCancel',I('x',16)+'取消','text'):kind==='list'?'':btn('studyRefresh',I('refresh-cw',16)+'刷新','text')
  return (s||action?div('studyBar','<small>'+E(note)+'</small>'+action):'')+
   (loading?'<div role="status" class="studyLoading"><i></i><span id="studyLoading">正在查询'+E(kind==='comparison'?(targets[selection.length]||'培养方案'):title(kind))+'…</span></div>':'')+
   (requestError?div('note warn',E(requestError)+(s?' 下方保留上次查询结果。':'')):'')
 }
 function controls(s){
  const a=s.rows
  if(GKStudy.academic.includes(kind)&&!['comparison','conclusion'].includes(kind))return ''
  if(kind==='comparison'&&s.step<3&&a.length<6)return ''
  const prompt=kind==='comparison'&&s.step<3?'搜索'+targets[s.step]:({
   classroom:'教学楼、教室名或类型',comparison:'课程体系、课程名或编号',completion:'课程体系、名称或编号',
   list:'在结果中筛选课程、教师或教室',cal:'搜索教学周或备注',level:'搜索考试名称或等级'
  })[kind]||'输入课程名或课程编号'
  const search=kind==='list'&&a.length<=6?'':'<div class="searchBox">'+I('search',18)+'<input type="search" id="studySearch" autocomplete="off" maxlength="80" placeholder="'+E(prompt)+'" value="'+E(query)+'" aria-label="'+E(prompt)+'"></div>'
  let top='',extra=''
  if(kind==='grade'){
   if(!gradePick)return gradeActions()+search
   const terms=unique(a,'term').sort().reverse()
   if(!terms.includes(filter))filter=''
   const types=[...new Set(a.map(r=>GKStudy.gradeCategory(r).title))]
   if(!types.includes(category))category=''
   top=select('filter','开课学期',terms,filter,'全部学期')+select('category','课程类别',types,category,'全部类别')+select('order','排序',[['','教务顺序'],['score','成绩从高到低'],['points','绩点从高到低'],['credit','学分从高到低']],order)
  }else if(kind==='plan'){
   top=select('filter','开课学期',unique(a,'term').sort((x,y)=>x.localeCompare(y,'zh-CN',{numeric:true})),filter,'全部学期')+select('category','课程性质',unique(a,'category'),category,'全部性质')
  }else if(kind==='attendance'){
   top=select('filter','考勤结果',unique(a,'status'),filter,'全部结果')+select('category','教学周',unique(a,'week').sort((x,y)=>x.localeCompare(y,'zh-CN',{numeric:true})),category,'全部周次')
  }else if(kind==='classroom'){
   const weeks=range(1,Math.max(20,s.week)).map(n=>[n,'第 '+n+' 周'])
   const pp=range(1,11).map(n=>[n,n+' 节'])
   top=select('roomWeek','教学周',weeks,s.week)+select('roomDay','星期',range(1,7).map(n=>[n,nameOf(n)]),roomDay)+select('first','开始节次',pp,first)+select('last','结束节次',pp,last)
   extra=locations(a,[['campus','校区'],['building','教学楼'],['roomType','教室类型']])
  }else if(kind==='list'){
   top=locations(a,[['day','星期'],['campus','校区'],['building','教学楼'],['unit','开课院系']])
  }
  return (kind==='grade'?gradeActions():'')+(top?div('studyFilter '+kind,top):'')+(extra?div('studyFilter places',extra):'')+search
 }
 function resumeSheet(){
  if(!kind||scope!==studyScope())return false
  if(!fresh(cache.get(kind),lifetime(kind)))expired()
  else if(kind==='grade'&&analysisOpen)showAnalysis(true)
  else draw()
  return true
 }
 const schoolFallback=()=>btn('studySource',I('external-link',15)+'打开教务系统','text block')
 function draw(){
  if(!kind)return
  cancelAnimationFrame(refreshFrame)
  const s=cache.get(kind)
  const fallback=!loading&&(!GKLink.available||requestError||s&&!s.rows.length)?schoolFallback():''
  const reminder=s?.rows.length&&['exam','inclass'].includes(kind)?'<p class="hint">清除查询记录不会移除已添加的考试日程。</p>':''
  const finder=kind==='list'&&GKLink.available?div('catalogueFind','<input aria-label="学校课程名称或编号" type="search" id="catalogueTerm" maxlength="48" placeholder="课程名或编号，至少 2 字" value="'+E(keyword)+'">'+
   (loading?'':btn('studyLookup',I('search',16)+'查询','primary','查询学校课程'))):''
  const tools=s&&s.rows.length?controls(s):''
  const preserve=modal==='study'&&$('#subject')?.textContent===title(kind)
  const y=preserve?SHEET.scrollTop:0
  const pending=kind==='grade'&&loading&&!s?' data-grade-pending="1"':''
  // Build the rows before show() focuses the sheet, so a complete response
  // never needs a second DOM write after focus has already triggered layout.
  const body=s?resultList(s):''
  const related=kind==='completion'&&!loading?div('studyTitle planActions',
    btn('study:comparison',I('columns-3',16)+'学业对比','text')+btn('academic:review',I('graduation-cap',16)+'毕业预检','text')):''
  show(title(kind),'<section class="study'+(kind==='grade'?' gradePage':kind==='cal'&&!window.GKNative?' calendarPage':'')+'">'+finder +intro(s)+academicHeader(s)+related+tools+'<div id="studyResults"'+pending+'>'+body+'</div>'+reminder+fallback+'</section>','study')
  if(y)SHEET.scrollTop=y
 }
 function gradeActions(){
  const showPick=gradePick?'完成筛选':'筛选试算'
  return div('studyBar gradeActions',btn('gradeAnalysis',I('chart-column',16)+'成绩分析','text')+btn('gradePick',I('list-filter',16)+showPick,'text'))
 }
 function gradeRows(s){
  const index=gradeScope(s)
  const list=matches(s.rows).filter(x=>(!filter||x.term===filter)&&(!category||(index.get(x)||GKStudy.gradeCategory(x)).title===category))
  if(order)list.sort((a,b)=>(num(b[order])??-1)-(num(a[order])??-1))
  return list
 }
 function analysisChart(key,groups){
  if(groups.length<2)return ''
  if(window.GKNative)return graph(key)
  return div('analysisChart',groups.map(g=>'<div><b>'+E(g.title)+'</b><small>'+g.pointRows+' 门 · '+fmt(g.pointCredits)+' 学分</small>'+
   (g.gpa==null?'':'<progress max="5" value="'+g.gpa+'" aria-label="'+E(g.title)+'平均学分绩点"></progress>')+
   '<strong>'+fmt(g.gpa,3)+'</strong></div>').join(''))
 }
 function showAnalysis(more=false){
  const current=cache.get('grade')
  if(loading||kind!=='grade'||!current?.rows.length||modal!=='study')return
  if(!fresh(current,lifetime('grade')))return expired()
  cancelAnimationFrame(refreshFrame)
  if(!analysisOpen){
   analysisOpen=true;analysisGroup='';analysisTerm=''
   // Respect the list's search, term, category and checkboxes. An analysis
   // filter only narrows that selection, so Back restores it unchanged.
   const index=gradeScope(current)
   const chosen=gradeRows(current).map(x=>index.get(x)).filter(Boolean)
   analysis={chosen,terms:unique(chosen.map(e=>e.row),'term').sort().reverse(),
    types:[...new Set(chosen.map(e=>e.title))]}
  }
  if(!more)analysisLimit=20
  const {chosen,terms,types}=analysis
  const filtered=!!(query.trim()||filter||category||hidden.size||analysisTerm||analysisGroup)
  const intro=count=>div('studyBar',btn('partsBack',I('chevron-left',16)+'课程成绩','text')+'<small>'+(filtered?'已选':'已查')+' '+count+' 门 · 个人试算</small>')
  let html=intro(chosen.length)
  if(!chosen.length)return show('成绩分析','<section class="study">'+html+empty('list-filter','没有选中课程','返回课程成绩，调整筛选或勾选课程。')+'</section>','study')
  const options=types.map((label,i)=>['c'+i,label])
  if(chosen.some(e=>e.family==='major')){
   if(!types.includes('专业选修')||types.some(t=>/^专业/.test(t)&&t!=='专业选修'))options.push(['1','全部专业选修'])
   if(chosen.some(e=>e.family==='required'))options.push(['2','必修与专业选修'])
  }
  const controls=(terms.length>1?select('analysisTerm','开课学期',terms,analysisTerm,'全部学期'):'')+
   (types.length>1?select('analysisGroup','课程类别',options,analysisGroup,'全部类别'):'')
  const scopeLabel=join(terms.length===1?terms[0]:'',types.length===1?types[0]:'')
  const tools=(controls?div('studyFilter grade',controls):'')+(scopeLabel?div('studyCount',scopeLabel):'')
  const subset=chosen.filter(e=>!analysisTerm||e.row.term===analysisTerm)
  const report=GKStudy.analyzeGrades(subset)
  const group=analysisGroup.startsWith('c')?types[Number(analysisGroup.slice(1))]:null
  const g=group?report.categories.find(x=>x.title===group):analysisGroup?report.groups[Number(analysisGroup)]:report.all
  if(!g?.entries.length)return show('成绩分析','<section class="study">'+intro(0)+tools+noMatches()+'</section>','study')
  const {entries,pointRows,markRows,omitted}=g
  const {earned,partial}=GKStudy.creditSummary(entries.map(e=>e.row))
  const earnedLabel=(filtered?'已选 · ':'')+(partial?'已修学分（已知）':'已修学分')+' '+fmt(earned)
  const points=entries.filter(e=>!e.reason&&e.creditPoint!=null)
  const levels=points.filter(e=>/^(?:优(?:秀)?|良(?:好)?|中(?:等)?|及格|合格|通过|不及格|不合格|未通过|[A-F][+-]?)$/.test(e.row.score?.trim())).length
  html=intro(entries.length)+div('analysisOverview',
   div('studyStats analysisSummary',stat(fmt(g.gpa,3),'平均学分绩点')+stat(fmt(g.weighted),'加权均分')+stat(fmt(g.average),'算术均分'))+
   div('analysisMeta','<span>'+earnedLabel+'</span><span>绩点 '+pointRows+' 门 · '+fmt(g.pointCredits)+' 学分</span><span>均分 '+markRows+' 门 · '+fmt(g.markCredits)+' 学分</span>'))+tools
  html+=div('studyTitle planActions',btn('academic:history',I('chart-column',16)+'学期趋势','text')+
   btn('academic:forecast',I('calculator',16)+'绩点试算','text'))
  const expanded=new Set(Array.from(SHEET.querySelectorAll('details[data-analysis][open]'),n=>n.dataset.analysis))
  const fold=(key,title,glyph,body)=>'<details class="analysisFold" data-analysis="'+key+'"'+(expanded.has(key)?' open':'')+'><summary>'+
   I(glyph,18)+'<b>'+E(title)+'</b>'+I('chevron-down',16)+'</summary>'+body+'</details>'
  const calculation=pointRows?fmt(g.total,3)+' ÷ '+fmt(g.pointCredits)+' ≈ '+fmt(g.gpa,3):'暂无可计算的绩点'
  if(!markRows)html+='<p class="hint">没有可计算均分的百分制成绩。</p>'
  const {terms:byTerm,categories:byType}=g===report.all?report:GKStudy.analyzeGrades(entries)
  analysis.plots={byTerm,byType}
  if(byTerm.length>1){
   const chart=analysisChart('byTerm',byTerm)
   html+=byTerm.length>4?fold('terms','各学期平均学分绩点','calendar-range',chart):(window.GKNative?'':'<h3>各学期平均学分绩点</h3>')+chart
  }
  if(byType.length>1)html+=fold('categories','各类别平均学分绩点','shapes',analysisChart('byType',byType))
  if(points.length){
   const values=points.map(e=>e.points)
   html+=fold('points','单科绩点 · 不按学分加权','chart-column',stats(stat(fmt(values.reduce((s,v)=>s+v,0)/values.length,3),'平均绩点'),stat(fmt(Math.max(...values),3),'最高绩点'),stat(fmt(Math.min(...values),3),'最低绩点')))
  }
  html+=fold('rules','计算说明','calculator',
   stats(stat(fmt(pointRows?g.total:null,3),'学分绩点和'),stat(fmt(g.pointCredits),'计入学分'),stat(fmt(g.markCredits),'百分制学分'))+
   '<p>已修学分只统计当前范围内已出成绩且通过的课程。同一课程编号只计一次，合格的零绩点课程也计入。首页和教务页使用全部已查成绩。'+
   (partial?'部分成绩或学分无法核实，仅汇总已知学分。':'')+'</p>'+
   '<p>'+calculation+'。'+pointRows+' 门计入绩点'+(levels?'，其中 '+levels+' 门为等级成绩':'')+'。'+(omitted?'另有 '+omitted+' 门未计入，原因见计算明细。':'')+'</p>'+
   '<p>按学校学籍管理规定第 26、27 条，平均学分绩点为各科「学分 × 绩点」之和除以计入学分。零绩点和有绩点的等级成绩均计入。均分只算百分制成绩，按学分加权或按门数平均。</p><p>试算只用已查课程，排除自学、课外学分和无效记录。同一门课有多次成绩时，在「筛选试算」中只选有效记录。正式成绩见学校成绩单。</p>')
  const list=div('studyList',entries.slice(0,analysisLimit).map(e=>{
   const detail=e.reason||(e.creditPoint==null?'缺少有效绩点':fmt(e.credit)+' 学分 × '+fmt(e.points,3)+' 绩点')
   const sub=join(e.row.term,e.title,e.row.score?'成绩 '+e.row.score:'',detail,!e.reason&&e.mark!=null&&e.creditPoint==null?'仅计均分':'')
   return head(e.row.name,sub,chip(e.reason||e.creditPoint==null?'未计入':fmt(e.creditPoint,3)))
  }).join(''))
  html+=fold('entries','计算明细 · '+entries.length+' 门','list-checks',list+
   (entries.length>analysisLimit?btn('analysisMore','再看 '+Math.min(20,entries.length-analysisLimit)+' 门','secondary block top'):''))
  const y=more?SHEET.scrollTop:0
  show('成绩分析','<section class="study analysisPage">'+html+'</section>','study')
  if(more)SHEET.scrollTop=y
 }
 function grades(s){
  rows=gradeRows(s)
  gradeList=rows.map(x=>gradeIndex.get(x)).filter(Boolean)
  const g=GKStudy.gradeSummary('',gradeList)
  const credits=GKStudy.creditSummary(gradeList.map(e=>e.row))
  let top=stats(stat(fmt(g.gpa,3),'平均学分绩点'),stat(fmt(g.weighted),'加权均分'),stat(fmt(gradeList.length?credits.earned:null),credits.partial?'已修学分（已知）':'已修学分'))
  top+=graph('grade')
  if(gradePick)top+='<details class="studyExplain"><summary>已选 '+gradeList.length+' 门 · '+g.pointRows+' 门计入绩点</summary><p>等级成绩有教务绩点时按学分计入，均分只计算百分制成绩。同一课程有多次成绩时，只勾选有效记录。</p></details>'
  if(!rows.length)return top+noMatches()
  if(gradePick)top+='<div class="studyTitle"><b>科目明细</b>'+btn('studyReset','全部计入','text')+'</div>'
  return top+div('gradeGrid',rows.slice(0,limit).map((x,i)=>gradeCard(x,i,false)).join(''))
 }
 // The badge is descriptive. Its palette does not change the school
 // categories used to group courses, award credits or compute GPA.
 function courseBadge(row,entry){
  const {title,family}=entry||GKStudy.gradeCategory(row)
  const group=title.split(' · ')[0]
  const kind=family==='conflict'?'other':family==='required'?'required'
   :/限选|限定选修/.test(group)?'limited':family==='major'?'major'
   :/(公共|公选|通识|通选)/.test(group)&&/选修|公选|通选|任选/.test(group)?'general'
   :/选修|任选/.test(group)?'elective':'other'
  const specific=family==='required'&&[row.attribute,row.category].find(x=>x&&/必修(?:课|课程)?$/.test(x)&&!/^必修(?:课|课程)?$/.test(x))
  return {label:specific||title,kind}
 }
 function gradeCard(x,i,preview){
  const entry=gradeIndex?.get(x),{label,kind}=courseBadge(x,entry)
  const value=(entry||GKStudy.gradeValues(x)).creditPoint
  const score=x.score||'待公布'
  const flag=x.flag||/补考|重修|缓考/.exec(x.examType||'')?.[0]||''
  const figures=[x.credit?x.credit+' 学分':'',x.points?'绩点 '+x.points:''].filter(Boolean)
  const hint=gradeHints.get(x)||''
  const extra=flag&&flag!==label&&flag!==score&&!hint.endsWith(flag)?flag:''
  const meta=[...figures,label,extra].filter(Boolean).join(' · ')
  const heading='<b>'+E(x.name)+'</b><span class="gradeScore"><strong data-signal="'+GKStatus.grade(score,x.flag)+'">'+E(score)+'</strong>'+
   (preview?'查询中':I('chevron-right',16))+'</span>'+
   (figures.length?'<small class="gradeValues">'+figures.map(f=>'<span>'+E(f)+'</span>').join('')+'</small>':'')+
   (label?'<span class="gradeAttribute">'+E(label)+'</span>':'')+
   (extra?'<small>'+E(extra)+'</small>':'')+(hint?'<small>'+E(hint)+'</small>':'')
  const detail=preview?div('gradeDetail',heading):btn('parts:'+i,heading,'gradeDetail',[x.name,x.term,score,meta,'查看分项'].filter(Boolean).join('，'))
  return '<article class="gradeRow" data-grade-kind="'+kind+'" data-flag="'+E(flag)+'" data-credit="'+E(x.credit||'')+'" data-point="'+E(x.points||'')+'" data-credit-point="'+(value==null?'':fmt(value,3))+'" data-attr="'+E(label)+'" data-course-attr="'+E(x.attribute||'')+'" data-category="'+E(x.category||'')+'" data-term="'+E(x.term||'')+'" data-term-hint="'+E(gradeHints.get(x)||'')+'">'+
   (!preview&&gradePick?'<label class="studyCheck"><input type="checkbox" data-include="'+i+'" aria-label="计入 '+E(x.name)+'" '+(hidden.has(x)?'':'checked')+'></label>':'')+
   detail+'</article>'
 }
 function breakdown(){
  if(!selectedPart)return
  const {row,data,error}=selectedPart
  const {label,kind}=courseBadge(row)
  const keys=[row.attribute,row.category,row.elective].map(x=>String(x??'').trim()).filter(x=>x&&!label.includes(x)&&!(x==='选修'&&/任选|限选|公选/.test(label)))
  const extra=join(...new Set([row.term,row.code,...keys,row.method,row.examType,row.flag].map(x=>String(x??'').trim())))
  const nav=btn('partsBack',I('chevron-left',16)+'全部成绩','text')
  const values=GKStudy.gradeValues(row)
  const title=head(row.name,extra,'<strong data-grade-kind="'+kind+'" data-attr="'+E(label)+'" data-grade-flag="'+E(row.flag||'')+'">'+E(row.score||'待公布')+'</strong>')+
   stats(stat(fmt(values.credit),'学分'),stat(fmt(values.points,3),'绩点'),stat(fmt(values.creditPoint,3),'学分绩点'))
  const parts=data?GKStudy.visibleParts(data.parts):[]
  const detail=parts.length?'<div class="gradeParts">'+parts.map(p=>{
   const percent=p.weight.trim().match(/^(\d+(?:\.\d+)?)\s*[%％]$/)
   const frac=percent?Math.min(100,+percent[1]):null
   const tag=p.weight?'占比 '+p.weight:'占比未公布'
   return '<section class="component" data-fraction="'+(frac==null?'':frac)+'">'+head(p.name,E(tag),'<strong>'+E(p.score||'未公布')+'</strong>')+(frac==null?'':'<progress max="100" value="'+frac+'"></progress>')+'</section>'
  }).join('')+'</div><p class="hint">分项与总评来自教务系统。</p>':
  data?'<p class="note">'+(data.parts.some(p=>num(p.score)!=null)?'暂无可显示的分项成绩。':'学校暂未公布分项得分或占比。')+'</p>':
  error?'<p class="note warn">'+E(error)+'</p>':div('studyLoading','<i></i>正在查询分项成绩…')
  const retry=data||error?btn('partRefresh','重新查询','text'):''
  const fallback=error||data&&!parts.length?schoolFallback():''
  show('成绩明细','<section class="study"><div class="studyBar">'+nav+retry+'</div><div id="studyResults">'+title+detail+'</div>'+fallback+'</section>','study')
 }
 function partFailed(message){
  if(kind!=='grade'||modal!=='study')return
  if(!selectedPart)return failed(kind,message)
  selectedPart.error=message;loading=false;breakdown()
 }
 function partLoaded(data){
  const pick=selectedPart
  if(pick&&!fresh(cache.get('grade'),lifetime('grade')))return expired()
  if(!pick||!GKStudy.matchesGrade(data,pick.row,pick.index))return partFailed('成绩记录发生变化，请刷新成绩列表后再查看。')
  pick.data=data;partCache.set(pick.row,data);loading=false;breakdown()
 }
 function pickPart(i,force=false){
  if(loading||kind!=='grade'||!rows[i])return
  if(!fresh(cache.get('grade'),lifetime('grade')))return expired()
  const row=rows[i],index=cache.get(kind).rows.indexOf(row)
  if(index<0)return
  if(force)partCache.delete(row)
  selectedPart={row,index,i,data:partCache.get(row)}
  breakdown()
  if(selectedPart.data)return
  loading=true
  if(!GKLink.queryStudy('grade',0,index+1))partFailed('请先结束正在进行的教务查询。')
 }
 function partBack(){
  if(kind==='comparison'&&selection.length){choosePlan(selection.slice(0,-1),true);return true}
  if(kind==='comparison'&&completionParent){
   const saved=completionParent
   open('completion')
   if(!loading&&cache.get(kind)===saved.source){
    query=saved.query;studyStatus=saved.status;limit=saved.limit
    for(const [k,v] of saved.groups)expanded.set(k,v)
    draw();SHEET.scrollTop=saved.top
   }
   return true
  }
  if(analysisOpen){analysisOpen=false;analysis=null;draw();return true}
  if(!selectedPart)return false
  if(loading)GKLink.cancelStudy()
  selectedPart=null;loading=false;draw();return true
 }
 function exams(s){
  const a=matches(s.rows)
  const key=r=>{const slot=GKStudy.examSlot(r.when);return slot?slot.date+slot.begin:'z'}
  a.sort((a,b)=>key(a).localeCompare(key(b)));rows=a
  if(!a.length)return noMatches()
  return countLabel(a,'场考试')+a.slice(0,limit).map((r,i)=>{
   const x=GKStudy.examInfo(r,t,demo?[]:items)
   const info=x.slot?pretty(x.slot.date)+'　'+x.slot.begin+' – '+x.slot.end:r.when||'另行通知'
   const place=join(r.campus,r.room,r.seat?'座位 '+r.seat:'')
   return '<article class="studyCard">'+head(r.name,join(r.code,r.session,r.week, r.day, r.periods),chip(x.state||'时间待核'))+
    '<p class="studyTime">'+I('clock',16)+E(info)+'</p><p class="studyTime">'+I('map-pin',16)+(place||'地点待公布')+'</p>'+
    (r.remark?'<small>'+E(r.remark)+'</small>':'')+
    (x.conflicts?.length?'<p class="warn">与「'+E(x.conflicts[0].name)+'」等 '+x.conflicts.length+' 项安排重叠</p>':'')+
    (x.duplicate?btn('detail:'+x.duplicate.key,'已加入日程 · 查看','text'):x.slot&&x.within&&!demo?btn('studyExam:'+i,I('calendar-plus',17)+'加入我的日程','secondary block top'):div('hint',!x.slot?'时间格式待核对，未自动加入日程。':demo?'先同步课表，再把考试加入日程。':'不在当前学期的日期范围内。'))+'</article>'
  }).join('')
 }
 function attendance(s){
  const a=matches(s.rows).filter(r=>(!filter||r.status===filter)&&(!category||r.week===category))
  rows=a
  if(!a.length)return noMatches()
  const groups=new Map()
  for(const r of a)groups.set(r.status,(groups.get(r.status)||0)+1)
  const counts=[...groups.entries()].map(([k,n])=>chip(k+' '+n)).join('')
  return graph('attendance')+'<div class="studyBadges">'+counts+'</div><p class="hint">共 '+a.length+' 条校方记录。未登记的课次不计作缺勤。</p>'+
   div('studyList',a.slice(0,limit).map(x=>'<article>'+head(x.name,join(x.week?/周/.test(x.week)?x.week:'第 '+x.week+' 周':'',x.day&&/^[1-7]$/.test(x.day)?nameOf(+x.day):x.day,x.periods),chip(x.status,/迟到|旷课|缺勤|早退/.test(x.status)?'bad':''))+'<small>'+join(x.time,x.units?'学时/次数 '+x.units:'')+'</small></article>').join(''))
 }
 const progressFilters=[
  ['all','全部','list-filter',-1],['done','已修','circle-check',1],
  ['active','修读中','clock',0],['remaining','未修','hourglass',2]
 ]
 function progressBar(s){
  const available=progressFilters.filter(([, , ,n])=>n<0||s.rows.some(r=>r.courses.some(c=>GKStatus.enrollment(c.status)===n)))
  if(available.length<3)return ''
  return div('segment progressFilter',available.map(([key,label,icon])=>
   btn('studyStatus:'+key,I(icon,15)+label,studyStatus===key?'on':'',label,'aria-pressed="'+(studyStatus===key)+'"')).join(''))
 }
 function rememberGroups(){
  const node=$('#studyResults')
  if(!node)return
  for(const item of node.querySelectorAll('details[data-module-id]')){
   const id=item.dataset.moduleId
   if(item.open===(item.dataset.startOpen==='1'))continue
   expanded.set(id,item.open)
  }
 }
 function completion(s){
  const selected=progressFilters.find(([key])=>key===studyStatus)[3]
  const narrowed=!!query.trim()||selected!==-1,bar=progressBar(s)
  const found=matches(s.rows),filtered=new Map()
  const a=found.filter(r=>{
   let courses=r.courses
   if(query.trim()&&!GKStudy.search([{...r,courses:[]}],query).length)courses=matches(courses)
   if(selected!==-1)courses=courses.filter(c=>GKStatus.enrollment(c.status)===selected)
   filtered.set(r,courses)
   return selected===-1||courses.length
  })
  rows=a
  if(!a.length)return div('progressOverview',stats(stat(0,'课程体系'),stat(0,'未修满的体系'),stat(0,'匹配课程')))+bar+noMatches()
  const sections=a.filter(x=>!GKStudy.isPlanTotal(x.name)&&(kind!=='comparison'||[x.got,x.need,x.taking,x.left].some(Boolean)))
  const unfinished=sections.filter(x=>num(x.left)>0)
  const total=GKStudy.planTotal(a)
  const credits=v=>String(num(v)??'')
  let statsRow
  if(total&&!narrowed){
   const need=num(total.need),got=num(total.got)
   const track=need>0&&got!=null?' style="--earned-share:'+Math.min(100,100*got/need)+'%"':''
   statsRow='<div class="studyStats creditSummary"'+track+'>'+
    '<div><small hidden>要求</small><b>'+E(credits(total.need)||'—')+'</b></div>'+
    '<div><small hidden>已修</small><span>已修 / 要求学分</span><b>'+E(credits(total.got)||'—')+'</b></div>'+
    stat(credits(total.taking)||'—',kind==='comparison'?'正修读':'修读中')+stat(credits(total.left)||'—','未修')+'</div>'
  }else statsRow=stats(stat(sections.length,'课程体系'),stat(unfinished.length,'未修满的体系'),stat(a.reduce((n,r)=>n+filtered.get(r).length,0),narrowed?'匹配课程':'课程明细'))
  // Bound automatic disclosure on broad searches. The other groups remain
  // individually accessible; do not flood the native channel with 30 plans.
  let autoRows=0
  const cards=a.slice(0,limit).map(r=>{
   if(r===total&&!narrowed&&!r.courses.length)return ''
   const index=s.rows.indexOf(r),got=num(r.got),need=num(r.need)
   const progress=need&&got!=null?'<progress aria-label="'+E(r.name)+'已修学分" value="'+Math.min(got,need)+'" max="'+need+'"></progress>':''
   const courses=filtered.get(r)
   const values=[['已修',r.got,1],['修读中',r.taking,0],['未修',r.left,2]].filter(([,v])=>num(v)!=null)
   // Keep the bridge's three independent values. The header already shows earned credits.
   const facts=values.length?div('creditFacts',values.map(([label,v,n])=>'<span data-signal="'+n+'"'+(n===1?' hidden':'')+'><small>'+label+'</small><b>'+E(credits(v))+'</b></span>').join('')):''
   const count=courses.length||''
   const info=count?count+' 门'+(narrowed?'匹配课程':'课程'):need==null&&!values.length?'学校未列出学分要求':''
   const state=r.status?chip(r.status,'enrollment e'+GKStatus.enrollment(r.status)+(r.status==='修读中'&&num(r.taking)>0?' repeated':'')):''
   const amount=got!=null&&need!=null?got+' / '+need:got!=null?'已修 '+got:need!=null?'要求 '+need:''
   const toggle=count?'<span class="creditToggle" aria-hidden="true">'+I('chevron-down',16)+'</span>':''
   const requirement=need!=null?'<span hidden>要求 '+need+' 学分'+(info?' · ':'')+'</span>':''
   const label=got!=null&&need!=null?' aria-label="已修 '+got+' 学分，要求 '+need+' 学分"':''
   const title='<div class="studyTop"><div class="creditHeading"><b>'+E(r.name)+'</b>'+
    '<span class="creditAmount"'+label+'>'+E(amount)+toggle+'</span></div>'+
    '<div class="creditMeta"><small'+(info?'':' hidden')+'>'+requirement+info+'</small>'+state+'</div></div>'+progress+facts
   const key=' data-module-id="'+index+'" data-need="'+credits(r.need)+'" data-got="'+credits(r.got)+
    '" data-taking="'+credits(r.taking)+'" data-left="'+credits(r.left)+'" data-count="'+count+'"'
   if(!courses.length)return '<article class="studyCard creditBox"'+key+'>'+title+'</article>'
   const open=expanded.get(String(index))===true||narrowed&&(autoRows===0||autoRows+courses.length<=48)
   if(open)autoRows+=courses.length
   return '<details class="studyCard creditBox"'+key+' data-start-open="'+(open?1:0)+'"'+(open?' open':'')+'><summary>'+title+'</summary>'+
    courses.map(c=>'<div class="moduleLine" data-course-id="'+r.courses.indexOf(c)+'">'+head(c.name,join(c.term,c.code,c.credit?c.credit+' 学分':'',c.attr,c.nature,c.degree==='是'?'学位课':'',c.score?'成绩 '+c.score:''),chip(c.status||'待核对','enrollment e'+GKStatus.enrollment(c.status)))+'</div>').join('')+'</details>'
  }).join('')
  return div('progressOverview',statsRow)+bar+cards+(!narrowed&&a.length<=limit?graph('credits'):'')+
   '<p class="hint">'+(kind==='completion'?'这里展示学校培养方案原值。首页和教务的已修学分按已出成绩且通过的课程统计。':'')+'不同体系的学分可能重叠。'+(narrowed?'筛选只影响明细，各体系学分不变。':'')+'毕业资格由学校审核。</p>'
 }

 // Course-level read-only modules. Settings that would submit academic
 // decisions (enrolment, confirmation, evaluation) stay outside this layer.
 const factTable=pairs=>div('details',pairs.filter(([,value])=>value!=null&&String(value).trim())
   .map(([label,value])=>'<span>'+E(label)+'</span><span>'+E(value)+'</span>').join(''))
 function moduleRows(s){
  const a=matches(s.rows).filter(r=>(!filter||r.term===filter)&&(!category||r.category===category)&&(kind!=='list'||matchesLocation(r)))
  rows=a
  if(!a.length)return noMatches()
  if(kind==='cal'){
   const same=!demo&&K.TERMS[GKSchool.parseTerm(s.term)]===t.start
   return countLabel(a,'个教学周')+a.map(r=>{
    const dates=join(r.start,r.end)
    const link=same&&+r.week<=t.count?btn('studyWeek:'+r.week,'看课表'+I('chevron-right',14),'text',r.name+'，查看这一周的课表'):''
    const line=head(r.name,dates,link)
    const info=r.remark?'<p>'+E(r.remark)+'</p>':''
    return '<article class="studyCard teachingWeek">'+line+info+'</article>'
   }).join('')
  }
  const credits=a.filter(r=>num(r.credit)!=null),hours=a.filter(r=>num(r.hours)!=null)
  const sum=(list,key)=>list.length?fmt(list.reduce((n,r)=>n+num(r[key]),0)):'—'
  let top=kind==='level'||kind==='list'?countLabel(a):stats(stat(a.length,'当前条目'),
    ...(kind==='teach'?[]:[stat(sum(credits,'credit'),'列出学分合计')]),stat(sum(hours,'hours'),'列出学时合计'))
  if(kind==='plan')top+='<p class="hint">合计含备选课程，不等于必修学分。</p>'+graph('plan')
  if(kind==='result')top+='<p class="hint">如需确认选课，请前往教务系统。</p>'
  if(kind==='list')top+='<p class="hint">查询结果不会加入个人课表。</p>'
  return top+a.slice(0,limit).map(r=>{
   let sub=join(r.term,r.code,r.category,r.attribute),right=r.credit?r.credit+' 学分':''
   let detail=[['授课教师',r.teacher],['开课单位',r.unit],['分组',r.group],['总学时',r.hours],['考核方式',r.method],['考试',r.exam]]
   if(kind==='level'){
    sub=join(r.start,r.end)
    right=r.score||r.rank||r.scale||'未公布'
    detail=[['笔试分数',r.written],['机试分数',r.computer],['总成绩',r.score],['非百分制',r.scale],['笔试等级',r.rankWritten],['机试等级',r.rankComputer],['总评等级',r.rank]]
   }else if(kind==='list'){
    sub=join(r.teacher,r.room)
    right=r.day&&/^[1-7]$/.test(r.day)?nameOf(+r.day):r.day
    detail=[['课程编号',r.code],['上课周次',r.week],['节次',r.periods],['教室',r.room],['授课教师',r.teacher],['开课院系',r.unit],['学分',r.credit],['总学时',r.hours],['属性',r.attribute],['性质',r.category]]
   }else if(kind==='teach'){
    sub=join(r.teacher,r.unit);right=r.hours?r.hours+' 学时':''
   }else if(kind==='result'){
    sub=join(r.teacher,r.attribute,r.code)
   }
   return '<details class="studyCard"'+(kind==='level'?' open':'')+'><summary>'+head(r.name,sub,right?chip(right):'')+'</summary>'+factTable(detail)+'</details>'
  }).join('')
 }
 function searchCourses(){
  if(loading)return
  const field=$('#catalogueTerm')
  const text=(field?.value||'').trim()
  if(text.length<2||text.length>48||/[<>\u0000-\u001f]/.test(text))return toast('请输入 2 至 48 个字的课程名或课程编号。')
  keyword=text;query='';filter='';category='';locationFilters={};limit=30
  // Reopening a list uses its cached rows. An explicit lookup always asks
  // the school again, retaining a fresh result only for the same keyword.
  const result=cache.get('list')
  if(result?.keyword!==text||!fresh(result,lifetime('list'))){cache.delete('list');rows=[]}
  refresh()
 }
 // The platform draws these figures with native text and vector controls.
 const graph=name=>window.GKNative?'<div class="studyGraph" data-graph="'+name+'"></div>':''
 function figures(type){
  const line=(title,value,progress,tone=0,sub='')=>({title,value,progress:Math.max(0,Math.min(1,progress)),tone,sub})
  const plot=(title,sub,choices)=>choices.length?{type:'figure',title,sub,choices}:null
  const series=(data,key)=>[...new Set(data.map(x=>x[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}))
  if(type==='byTerm'||type==='byType'){
   const groups=analysis?.plots?.[type]||[]
   if(groups.length<2)return null
   return plot((type==='byTerm'?'各学期':'各类别')+'平均学分绩点','按学分加权 · 满绩点 5',
    groups.map((g,i)=>line(g.title,fmt(g.gpa,3),g.gpa/5,i%2?3:0,g.pointRows+' 门 · '+fmt(g.pointCredits)+' 学分')))
  }
  if(type==='grade'){
   const valid=gradeList.filter(e=>!e.reason)
   const terms=GKStudy.gradeGroups(valid,e=>e.row.term||'未注明学期')
   if(terms.length>1){
    const values=terms.filter(g=>g.weighted!=null).sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true}))
    if(values.length>1)return plot('学期加权均分','按所选课程的学分加权，满分 100',values.map((g,i)=>line(g.title,fmt(g.weighted),g.weighted/100,i%2?3:0,g.markRows+' 门')))
   }
   const scores=valid.map(e=>e.mark).filter(n=>n!=null)
   if(!scores.length)return null
   const ranges=[[90,101,'90–100'],[80,90,'80–89'],[70,80,'70–79'],[60,70,'60–69'],[0,60,'低于 60']]
   return plot('成绩分布','已选的 '+scores.length+' 门百分制课程',ranges.map(([low,high,name],i)=>{
    const count=scores.filter(n=>n>=low&&n<high).length
    return line(name,count+' 门',count/scores.length,[1,0,3,2,4][i])
   }))
  }
  if(type==='plan'){
   const groups=series(rows,'term').map(term=>[term,rows.filter(r=>r.term===term)])
   const max=Math.max(1,...groups.map(([,a])=>a.length))
   return groups.length>1?plot('学期课程分布','当前计划内的课程条目',groups.slice(0,18).map(([t,a],i)=>line(t,a.length+' 门',a.length/max,i%2?5:3))):null
  }
  if(type==='attendance'){
   return plot('考勤记录','各类考勤占比',series(rows,'status').map((s,i)=>{
    const n=rows.filter(r=>r.status===s).length
    const signal=window.GKStatus?.status(s)??-1
    return line(s,n+' 次',n/Math.max(1,rows.length),signal>=0?signal:0)
   }))
  }
  if(type==='credits'){
   const a=rows.filter(r=>r.name!=='合计'&&num(r.need)>0&&num(r.got)!=null)
   return plot('学分进度','各体系学分单独统计',a.slice(0,10).map(r=>line(r.name,r.got+' / '+r.need,num(r.got)/num(r.need),num(r.got)>=num(r.need)?1:0,r.left?'未修 '+r.left+' 学分':'')))
  }
  return null
 }

 function rooms(s){
  const a=matches(GKStudy.roomSlots(s,roomDay,first,last)).filter(matchesLocation)
  rows=a
  const rangeText='第 '+s.week+' 周 · '+nameOf(roomDay)+' · '+TIMES[first-1][0]+'–'+TIMES[last-1][1]
  const sameTerm=!demo&&K.TERMS[s.term]===t.start&&s.week<=t.count
  const personal=sameTerm&&items.some(x=>x.week===s.week&&x.day===roomDay&&x.begin<TIMES[last-1][1]&&x.end>TIMES[first-1][0])
  const note=div('studyNotice','<b>'+E(rangeText)+'</b><p>有 '+a.length+' 间未标占用。节次按组查询，开放和临时借用情况请到场确认。</p>'+(personal?'<p class="warn">这段时间你已有安排。</p>':!sameTerm&&!demo?'<p class="warn">教室查询与当前课表学期不同，未核对个人日程。</p>':''))
  if(!a.length)return note+noMatches()
  return note+div('studyList',a.slice(0,limit).map((r,i)=>'<details class="roomRow"><summary>'+head(r.name,join(r.roomType,r.capacity?'座位 '+r.capacity:''),I('chevron-down',15))+'</summary><div class="periodGroups">'+s.groups.map((g,j)=>{
   const busy=r.marks[(roomDay-1)*s.groups.length+j]!=='0'
   return '<span class="'+(busy?'taken':'')+'">'+g.join('–')+' 节<small>'+(busy?'占用或锁定':'未标占用')+'</small></span>'
  }).join('')+'</div>'+(!demo&&K.TERMS[s.term]===t.start&&s.week<=t.count?btn('studySeat:'+i,'记入自习日程','text'):'')+'</details>').join(''))
 }
 const noMatches=()=>empty('search','没有符合条件的结果','换个关键词，或者调整筛选条件。')
 function results(){
  // A synchronous filter change can already include the pending search.
  cancelAnimationFrame(refreshFrame)
  const s=cache.get(kind),node=$('#studyResults')
  if(!s||!node)return
  node.innerHTML=resultList(s)
 }
 function resultList(s){
  const academic=GKStudy.academic.includes(kind)
  if(!academic&&!s.rows.length){rows=[];return empty('calendar-check','暂未查到记录',kind==='exam'?'本学期暂无已公布的考试安排。':'稍后可刷新查看。')}
  const renderRows=academic?academicRows:({grade:grades,exam:exams,inclass:exams,attendance,completion,classroom:rooms})[kind]||moduleRows
  return renderRows(s)+(rows.length>limit?btn('studyMore','再看 '+Math.min(30,rows.length-limit)+' 条','secondary block top'):'')
 }
 function addExam(i){
  if(!['exam','inclass'].includes(kind)||!rows[i]||demo)return
  if(!GKLink.canAttach())return toast('请先同步并切换到当前账号的课表，再添加考试。')
  const row=rows[i],x=GKStudy.examInfo(row,t,items)
  if(!x.slot||!x.within||x.duplicate)return toast('请核对日期，或检查日程里是否已有这场考试。')
  const record={id:uid(),addedAt:Date.now(),name:row.name,...x.slot,kind:'考试',color:4,room:strip(row.room),note:[row.campus,row.seat?'座位 '+row.seat:'',row.remark].filter(Boolean).join(' · ')}
  if(modify(a=>a.events.push(record))){
   window.GKPlanner?.examAdded(record)
   results();render();toast(x.conflicts.length?'已加入日程，请注意时间冲突。':'已加入日程，可在首页查看。')
  }
 }
 function addSeat(i){
  const s=cache.get('classroom'),r=rows[i]
  if(!s||!r||kind!=='classroom'||demo||K.TERMS[s.term]!==t.start||s.week>t.count)return
  if(!GKLink.canAttach())return toast('请先同步并切换到当前账号的课表，再添加自习。')
  const at=K.times({first,last,room:r.name})
  const date=dateOf(t,s.week,roomDay)
  eventForm('','活动',{name:'自习',date,first,last,...at,room:r.name,
   note:'记入日程不会预约教室，请到场确认是否开放。'})
 }
 function action(code){
  const [a,b]=code.split(':')
  if(a==='study'&&GKStudy.kinds.includes(b)){
   const child=b==='comparison'&&kind==='completion'&&modal==='study'
   if(child)rememberGroups()
   const saved=child?{source:cache.get(kind),query,status:studyStatus,limit,groups:new Map(expanded),top:SHEET.scrollTop}:null
   open(b)
   if(saved&&kind==='comparison'){completionParent=saved;window.GKNative?.schedule?.()}
   return true
  }
  if(!kind||modal!=='study')return false
  switch(a){
   case 'comparePick':{
    const s=cache.get('comparison'),r=s?.rows[+b]
    if(kind==='comparison'&&!loading&&s?.step===selection.length&&s.step<3&&r&&rows.includes(r)&&JSON.stringify(s.choices)===JSON.stringify(selection))choosePlan([...selection,r.name])
    break
   }
   case 'compareEdit':
    if(kind==='comparison'&&/^[012]$/.test(b)&&+b<selection.length)choosePlan(selection.slice(0,+b),true)
    break
   case 'graduateGroup':changeGroup(+b);break
   case 'gradePick':
    if(kind==='grade'&&!loading){
     gradePick=!gradePick
     if(!gradePick){hidden.clear();gradeIndex=null;filter='';category='';order='';limit=30}
     draw()
    }
    break
   case 'gradeAnalysis':showAnalysis();break
   case 'analysisGroup':if(analysisOpen&&/^[0-3]$/.test(b)){analysisGroup=b==='3'?'':b;showAnalysis()}break
   case 'analysisMore':if(analysisOpen){analysisLimit+=20;showAnalysis(true)}break
   case 'parts':pickPart(+b);break
   case 'partsBack':partBack();break
   case 'partRefresh':if(selectedPart)pickPart(selectedPart.i,true);break
   case 'studyLookup':if(kind==='list')searchCourses();break
   case 'studyWeek':if(kind==='cal'&&+b>=1&&+b<=t.count){close();go('table');view='week';moveWeek(+b)}break
   case 'studyRefresh':if(kind==='list')searchCourses();else refresh();break
   case 'studyCancel':window.gkBack();break
   case 'studyClear':GKLink.skipHome?.();forget();close();toast('本次查询数据已清除');break
   case 'studySource':{const prev=kind;close();live(prev);break}
   case 'studyStatus':
    if((kind==='completion'||kind==='comparison'&&selection.length===3)&&!loading&&b!==studyStatus&&progressFilters.some(([key])=>key===b)){
     rememberGroups();studyStatus=b;limit=30;results()
    }
    break
   case 'studyMore':rememberGroups();limit+=30;results();break
   case 'studyReset':hidden.clear();gradeIndex=null;results();break
   case 'studyExam':addExam(+b);break
   case 'studySeat':addSeat(+b);break
   case 'close':return false
   default:return false
  }
  return true
 }
 document.addEventListener('input',e=>{
  if(e.target.id!=='studySearch'||!kind)return
  rememberGroups();query=e.target.value;limit=30
  cancelAnimationFrame(refreshFrame);refreshFrame=requestAnimationFrame(results)
 })
 document.addEventListener('change',e=>{
  if(!kind||modal!=='study')return
  const el=e.target,val=el.value
  if(el.hasAttribute('data-include')){
   const r=rows[+el.dataset.include]
   if(!r)return
   if(el.checked)hidden.delete(r);else hidden.add(r)
   gradeIndex=null
   const index=+el.dataset.include
   results()
   $('#studyResults [data-include="'+index+'"]')?.focus({preventScroll:true})
   return
  }
  switch(el.dataset.study){
   case 'analysisTerm':if(analysisOpen){analysisTerm=val;showAnalysis()}return
   case 'analysisGroup':if(analysisOpen){analysisGroup=val;showAnalysis()}return
   case 'filter':filter=val;break
   case 'category':category=val;break
   case 'order':order=val;break
   case 'roomWeek':
    if(kind!=='classroom'||!Number.isInteger(+val)||+val<1||+val>30)return
    if(loading){el.value=cache.get(kind)?.week;return}
    if(+val===wanted&&fresh(cache.get(kind),roomLife)&&!requestError)return
    roomWeek(+val);return
   case 'campus':case 'building':case 'roomType':case 'day':case 'unit':
    if(kind!=='classroom'&&kind!=='list')return
    if(val)locationFilters[el.dataset.study]=val
    else delete locationFilters[el.dataset.study]
    break
   case 'roomDay':roomDay=+val;break
   case 'first':first=+val;last=Math.max(first,last);$('[data-study=last]').value=last;break
   case 'last':last=+val;first=Math.min(first,last);$('[data-study=first]').value=first;break
   default:return
  }
  syncFilterCaptions();limit=30;results()
 })
 return {resumeSheet,title,figures,homeSnapshot,dashboardSnapshot,prunePreview:()=>{readPreview()},homeNeeds,acceptHome,schoolSummary,academicContext,academicParts,openAnalysis,academicStage,canCompareBack,reselectComparison,open,loaded,failed,progress,dismiss,forget,action,partLoaded,partFailed,partBack}
})()
