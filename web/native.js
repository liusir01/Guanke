'use strict'
// Native view models. Android Views and SwiftUI own layout, gestures and
// accessibility. This private JS environment is only a local rules engine.
// School web content cannot call this channel.
;(function(){
 const android=window.GuankeDevice?.layout,apple=window.webkit?.messageHandlers?.layout
 if(!android&&!apple)return
 const plain=v=>String(v??'').replace(/\s+/g,' ').trim()
 const txt=e=>plain(e?.textContent)
 const clean=e=>Array.from(e?.childNodes||[]).filter(c=>c.nodeType===3).map(txt).filter(Boolean).join(' ')
 const fields=[]
 let nextFrame=false,toastText='',historyTab='',maxAgenda=36
 // Keep one visible query only. Repeated observer callbacks must not rebuild a native list.
 let lastQueryLayout=''
 const welcomeKey='guanke-login-welcome-v1'
 let welcomeOpen
 function firstVisit(){
  if(!demo)return false
  if(welcomeOpen===undefined){
   welcomeOpen=true
   try{welcomeOpen=localStorage.getItem(welcomeKey)!=='1'}catch(_){}
  }
  return welcomeOpen
 }
 function rememberWelcome(){
  try{localStorage.setItem(welcomeKey,'1')}catch(_){}
 }
 window.addEventListener('gkTimetableReady',()=>{welcomeOpen=false;rememberWelcome()})
 let eventKey='',eventPage=0
 const eventSize=80
 let calendarYear=0,calendarHalf=0
 let previousPanel='',serial=0,direction=0,gridSection='main',gridFrom='',utilityFromMenu=false
 const block=(type,title='',sub='',action='',value='',tone=0)=>({type,title,sub,action,value,tone})
 const item=(title,sub,code,value='',tone=0)=>({...block('item',title,sub,code,value,tone),signal:GKStatus.status(value)})
 const heading=title=>block('heading',title)
 const info=(title,sub='')=>block('note',title,sub)
 const button=(title,action)=>block('primary',title,'',action)
 const options=items=>({type:'strip',choices:items.map(([title,action,on=false,tone=0])=>({title,action,on,tone}))})
 const tiles=(items,small=false)=>({type:small?'tools':'tiles',choices:items.map(([title,action,sub,tone])=>({title,action,sub,tone}))})
 const editLink=x=>!demo&&x.event&&x.id?{editAction:'editEvent:'+x.id}:{}
 const arrangementIcons={
  '课程':['book-open','book'],'考试':['clipboard-check','checkmark.rectangle'],'作业':['notebook-text','note.text'],
  '活动':['calendar-plus','calendar.badge.plus'],'其他':['shapes','square.grid.2x2']
 }
 function field(node){
  const id=fields.push(node)-1
  const label=clean(node.closest('label'))||node.getAttribute('aria-label')||node.placeholder||''
  const input=node.tagName==='SELECT'?'select':node.getAttribute('type')||node.type||'text'
  const out={type:'field',id,title:label,input,sub:node.placeholder||'',value:node.value,on:!!node.checked,limit:node.maxLength>0?node.maxLength:6000}
  const pair=node.closest('[data-pair]')?.dataset.pair
  if(pair)out.pair=pair
  if(node.name&&node.form)out.name=node.name
  if(input==='date'){out.min=node.min;out.max=node.max}
  if(input==='number'&&(node.step==='any'||Number(node.step)>0&&Number(node.step)<1||node.inputMode==='decimal'))out.decimal=true
  if(input==='select')out.choices=Array.from(node.options,o=>{
   const choice={title:o.textContent,value:o.value,on:o.selected}
   if(node.name==='kind'&&arrangementIcons[o.value])[choice.glyph,choice.symbol]=arrangementIcons[o.value]
   return choice
  })
  if(node.form?.id==='centerForm'&&input==='select')GKCenters.avatarField(out)
  return out
 }
 function component(node){
  const title=txt(node.querySelector('.studyTop b')),value=txt(node.querySelector('.studyTop strong'))
  const sub=txt(node.querySelector('.studyTop small'))
  return {...block('part',title,sub,'',value),signal:GKStatus.status(value),progress:node.dataset.fraction===''?-1:Number(node.dataset.fraction)/100}
 }
 function control(node){
  const act=node.dataset.a||(node.type==='submit'?'nativeSubmit':'')
  const b=node.querySelector('.grow b,b'),small=node.querySelector('.grow small,small')
  const title=txt(b)||txt(node)||node.getAttribute('aria-label')||'选择'
  const tone=Number((node.className+' '+(node.querySelector('[class*=" c"]')?.className||'')).match(/\bc(\d+)\b/)?.[1]||0)
  const cls=node.classList
  // A menu row opens a confirmation. Only the confirmation is an action button.
  const destructive=cls.contains('danger')||cls.contains('red')||/^(delCourse|delTerm|delEvent|remove|syncOff|syncDisconnect|skip)(?:$|:)/.test(act)
  if(destructive&&!cls.contains('line'))return block('danger',title,'',act)
  if(cls.contains('primary')||node.type==='submit')return button(title,act)
  const sub=txt(small)||Array.from(node.querySelectorAll('span')).filter(k=>!k.children.length).map(txt).filter(q=>q&&q!==title).join(' · ')
  const result=item(title,sub,act,txt(node.querySelector('.end b')),tone)
  if(destructive)return {...result,destructive:true,signal:4}
  if(act.startsWith('undo:')){
   result.value=sub.includes('已停课')?'停课':'调课';result.signal=GKStatus.status(result.value)
  }
  return result
 }
 const courseIcons={
  0:['clock','clock'],1:['circle-check','checkmark.circle'],2:['hourglass','hourglass'],
  4:['badge-info','exclamationmark.circle'],7:['book-open','book']
 }
 function creditCard(node,out){
  const id='module-'+node.dataset.moduleId
  const summary=node.querySelector('summary')||node,cap=summary.querySelector('.studyTop')
  const progress=summary.querySelector('progress'),state=txt(cap.querySelector('.tag'))
  const expandable=node.tagName==='DETAILS'
  const action=expandable?'nativeExpand:'+(fields.push(node)-1):''
  const title=txt(cap.querySelector('b')),sub=txt(cap.querySelector('small'))
  const choices=Array.from(summary.querySelectorAll('.creditFacts > span'),el=>{
   const signal=Number(el.dataset.signal),[glyph,symbol]=courseIcons[signal]
   return {title:txt(el.querySelector('small')),value:txt(el.querySelector('b')),signal,glyph,symbol}
  })
  const signal=GKStatus.enrollment(state)
  out.push({...block('meter',title,sub,action,state),credit:true,rowKey:id,glyph:'book-open-check',symbol:'book.closed',
   need:node.dataset.need||'',got:node.dataset.got||'',taking:node.dataset.taking||'',left:node.dataset.left||'',count:node.dataset.count||'',
   choices,signal,open:!!node.open,progress:progress?progress.value/progress.max:-1})
  if(!node.open)return
  for(const line of node.querySelectorAll('.moduleLine')){
   const value=txt(line.querySelector('.tag')),status=GKStatus.enrollment(value)
   const [glyph,symbol]=courseIcons[status]
   out.push({...block('metric',txt(line.querySelector('b')),txt(line.querySelector('small')),'',value),glyph,symbol,
    signal:status,course:true,rowKey:id+'-course-'+line.dataset.courseId})
  }
 }
 // Local forms share their validation and field names with the import/export
 // logic. Only typed control values and plain text cross to native code.
 function describe(node,out){
  if(!node||node.hidden||node.classList?.contains('sheethead'))return
  if(node.nodeType===3){if(txt(node))out.push(info(txt(node)));return}
  if(node.nodeType!==1)return
  const c=node.classList,name=node.tagName
  if(['SVG','svg','STYLE','SCRIPT','BR','IMG','I','HR'].includes(name))return
  if(node.matches('input[type=hidden],input[type=file]'))return
  if(node.matches('input,textarea,select')){out.push(field(node));return}
  if(node.matches('label')&&node.querySelector('input,textarea,select')){
   for(const ctl of node.querySelectorAll('input,textarea,select'))describe(ctl,out)
   return
  }
  if(c.contains('details')&&node.previousElementSibling?.hasAttribute('data-course-key'))return
  if(c.contains('conflictSlot')){
   const q=items.find(x=>'detail:'+x.key===node.dataset.a)
   if(!q)return
   const style=gridValue(),tone=GKGrid.tone(style,q.color)
   const meta=txt(node.querySelector('.slotContent small'))
   out.push({...block('conflictSlot',q.name,[q.begin+' – '+q.end,meta].filter(Boolean).join(' · '),'detail:'+q.key,'',tone),
    begin:q.begin,end:q.end,meta,style:style.palette==='custom'?{palette:'custom',colors:style.colors}:{}})
   return
  }
  if(node.hasAttribute('data-course-rule')){
   const rule=t.courses.find(x=>String(x.id)===node.dataset.courseRule)
   if(rule){
    const style=gridValue(),tone=GKGrid.tone(style,rule.color)
    const slot=K.times(rule)
    out.push({...block('classHero',slot.begin+' – '+slot.end,nameOf(rule.day)+' · '+weekText(rule.weeks),'','课程',tone),
     period:fmtParts(rule),place:rule.room||'地点待定',style:detailColors(style)})
    if(rule.teacher)out.push({type:'facts',choices:[{title:'任课教师',value:rule.teacher}]})
    return
   }
  }
  if(node.hasAttribute('data-course-key')){
   const course=items.find(x=>x.key===node.dataset.courseKey)
   if(course){
    const tag=course.conflict?'时间冲突':course.extra?'学校补课':course.change?'已调课':course.kind||'课程'
    const place=course.room||'地点待定'
    const dayCaption=pretty(course.date)+' · 第 '+course.week+' 周'
    const style=gridValue(),tone=GKGrid.tone(style,course.color)
    out.push({...block('classHero',course.begin+' – '+course.end,dayCaption,'',tag,tone),place,signal:GKStatus.status(tag),
     style:detailColors(style),
     ...editLink(course),period:course.event?'':fmtParts(course)})
    const facts=[]
    if(!course.event){
     facts.push(['任课教师',course.teacher||'暂未提供'],['上课周次',weekText(course.weeks).replace(/周([单双])$/,' 周 · $1周')])
     if(K.shifted(course)&&course.first<=4&&course.last>=3)facts.push(['作息时间','松山湖 7 号楼错峰'])
    }
    if(course.makeupFrom)facts.push(['调整前的上课日期',pretty(course.makeupFrom)])
    if(course.school)facts.push(['课程来源',course.extra?'学校补课':'教务系统'])
    if(course.note)facts.push(['我的备注',course.note])
    if(facts.length)out.push({type:'facts',choices:facts.map(([title,value])=>({title,value}))})
    if(!course.event&&window.GKOutline){
     const hint=GKOutline.hint(course,t)
     out.push({...block('outlineLink','教学大纲',hint,'syllabus:'+course.key,'',1)})
    }
    return
   }
  }
  if(c.contains('details')&&node.children.length%2===0&&node.children.length){
   const pairs=[]
   for(let i=0;i<node.children.length;i+=2)pairs.push({title:txt(node.children[i]),value:txt(node.children[i+1])})
   out.push({type:'facts',choices:pairs});return
  }
  if(c.contains('creditBox')){creditCard(node,out);return}
  if(c.contains('actionGrid')){
   const choices=Array.from(node.querySelectorAll('button'),b=>[txt(b),b.dataset.a,'',Number(b.dataset.tone)])
   out.push({...tiles(choices),rowKey:node.dataset.grid})
   return
  }
  if(c.contains('teachingWeek')){
   const link=node.querySelector('[data-a^="studyWeek:"]')
   const sub=[txt(node.querySelector('small')),txt(node.querySelector('p'))].filter(Boolean).join('\n')
   out.push({...item(txt(node.querySelector('b')),sub,link?.dataset.a||'',txt(link)),glyph:'calendar-days',symbol:'calendar'})
   return
  }
  if(c.contains('analysisMeta')){
   out.push({...info(Array.from(node.children,txt).join('　')),rowKey:'analysis-meta'})
   return
  }
  if(c.contains('studyStats')||c.contains('tally')){
   const overview=!!node.closest('.progressOverview')
   const choices=Array.from(node.children,x=>{
    const title=txt(x.querySelector('small')),value=txt(x.querySelector('b,strong'))
    return overview?{title,value,signal:({'已修':1,'正修读':0,'修读中':0,'未修':2,'未修满的体系':2})[title]??7}:{title,value}
   })
   if(c.contains('analysisSummary'))out.push({type:'stats',rowKey:'analysis-summary',emphasis:true,choices})
   else out.push(overview?{type:'stats',rowKey:'credit-overview',choices}:{type:'stats',choices})
   return
  }
  if(c.contains('weekHistogram')){
   const days=Array.from(node.children,x=>({name:txt(x.querySelector('b')),count:Number(txt(x.querySelector('small')))||0}))
   const max=Math.max(1,...days.map(x=>x.count))
   out.push({type:'figure',title:'每天的上课节数',sub:'第 '+w+' 周',choices:days.map(({name,count},i)=>({
    title:'周'+name,value:count+' 节',progress:count/max,tone:i>=5?3:0
   }))})
   return
  }
  if(c.contains('btns')&&node.children.length===2&&[...node.children].every(x=>x.tagName==='BUTTON')){
   out.push({type:'actions',choices:[...node.children].map(control)});return
  }
  if(c.contains('studyGraph')){
   const figure=node.dataset.graph.startsWith('academic-')?window.GKAcademics.figure(node.dataset.graph):GKStudyUI.figures(node.dataset.graph)
   if(figure)out.push(figure)
   return
  }
  if(c.contains('studyFilter')){
   const choices=Array.from(node.querySelectorAll('select[data-study]'),menu=>{
    const value=field(menu),meta=menu.dataset
    return {...value,key:meta.study,caption:meta.caption,glyph:meta.glyph,symbol:meta.symbol,
     display:txt(menu.closest('.studyChoice')?.querySelector('b')),applied:menu.value!==''}
   })
   if(choices.length)out.push({type:'filters',queryTools:true,rowKey:'filters-'+choices[0].key,choices})
   return
  }
  if(c.contains('catalogueFind')){
   const input={...field(node.querySelector('#catalogueTerm')),catalogue:true,rowKey:'catalogue-find'}
   if(node.querySelector('[data-a="studyLookup"]'))Object.assign(input,{action:'studyLookup',actionLabel:'查询'})
   out.push(input);return
  }
  if(c.contains('academicChoices')){
   const choices=Array.from(node.querySelectorAll('button'),control)
   for(const c of choices){
    if(node.classList.contains('compact')){c.glyph='calendar-days';c.symbol='calendar'}
    else if(node.dataset.step==='2'){c.glyph='graduation-cap';c.symbol='graduationcap'}
   }
   if(choices.length)out.push({type:c.contains('compact')?'tools':'commands',choices})
   return
  }
  if(c.contains('linkedChanges')){
   for(const row of node.querySelectorAll('article')){
    const tag=txt(row.querySelector('.pill')),action=row.querySelector('[data-a]')?.dataset.a||''
    out.push(item(txt(row.querySelector('strong')),Array.from(row.querySelectorAll('small'),txt).join('\n'),action,tag,Math.max(0,GKStatus.status(tag))))
   }
   return
  }
  if(node.id==='studyResults'&&node.dataset.gradePending==='1'){
   // The sheet's first measure already contains three two-column rows.
   // Do not include placeholders in the school data, filters or totals.
   const cards=node.querySelectorAll('.gradeRow')
   for(const card of cards)describe(card,out)
   for(let i=cards.length;i<6;i++)out.push({type:'grade',placeholder:true})
   return
  }
  if(c.contains('gradeRow')){
   const ctl=node.querySelector('[data-include]'),main=node.querySelector('[data-a^="parts:"]')
   const b=block('grade',txt(node.querySelector('b')),txt(node.querySelector('small')),main?.dataset.a||'',txt(node.querySelector('strong')))
   Object.assign(b,{credit:node.dataset.credit||'',point:node.dataset.point||'',attribute:node.dataset.attr||'',term:node.dataset.term||'',termHint:node.dataset.termHint||'',tone:0,signal:GKStatus.grade(b.value,node.dataset.flag),flag:node.dataset.flag||''})
   Object.assign(b,{gradeKind:node.dataset.gradeKind||'other',courseAttribute:node.dataset.courseAttr||'',category:node.dataset.category||'',creditPoint:node.dataset.creditPoint||''})
   if(!main)b.preview=true
   else if(ctl){b.id=fields.push(ctl)-1;b.on=ctl.checked;b.selectable=true}
   out.push(b);return
  }
  if(c.contains('component')){out.push(component(node));return}
  if(c.contains('studyTop')){
   const result=block('metric',txt(node.querySelector('b')),txt(node.querySelector('small')),'',txt(node.querySelector('strong,.tag')))
   const score=node.querySelector('[data-grade-flag]')
   if(score?.dataset.attr){result.gradeKind=score.dataset.gradeKind||'other';result.attribute=score.dataset.attr}
   result.signal=score?GKStatus.grade(result.value,score.dataset.gradeFlag):GKStatus.status(result.value)
   out.push(result);return
  }
  if(node.matches('progress')){out.push({type:'meter',progress:node.value/node.max});return}
  if(node.matches('.segment,.gridWeeks,#weekPicks,.palette,.presets')&&node.querySelector('[data-a]')){
   const chips=Array.from(node.querySelectorAll('[data-a]')).map(b=>{
    const code=b.dataset.a
    const label=code.startsWith('color:')?'●':clean(b)||txt(b)||b.getAttribute('aria-label')||code.split(':')[1]
    const on=b.getAttribute('aria-pressed')==='true'||b.matches('.on,.chosen,.selected,.pick')||code.startsWith('color:')&&+code.split(':')[1]===chosenColor
    const choice={title:label,action:code,on,tone:code.startsWith('color:')?+code.split(':')[1]:0}
    if(code.startsWith('studyStatus:'))choice.signal=({'已修':1,'修读中':0,'未修':2})[label]??7
    return choice
   })
   if(c.contains('progressFilter'))out.push({type:'strip',rowKey:'credit-filter',choices:chips})
   else out.push({type:node.matches('.segment')?'strip':'picks',choices:chips})
   return
  }
  if(name==='BUTTON'){if(node.dataset.a!=='close'||!c.contains('icon'))out.push(control(node));return}
  if(c.contains('studyLoading')||node.getAttribute('role')==='status'){out.push(block('loading',txt(node)));return}
  if(node.matches('.note.warn,.error,.warn')){if(txt(node))out.push(block('warning',txt(node)));return}
  if(node.matches('.studyBar,.studyTitle,.compactInfo,.studyBadges')){
   const titles=[...node.children].filter(el=>el.tagName!=='BUTTON').map(txt).filter(Boolean)
   const buttons=[...node.querySelectorAll('button')].filter(b=>b.dataset.a!=='partsBack'||!SHEET.querySelector('.studyBar'))
   if(buttons.length>1)out.push({type:'strip',choices:buttons.map(control)})
   else if(buttons.length===1){
    const b=buttons[0]
    out.push(block('inline',titles.join(' · '),'',b.dataset.a,txt(b)))
   }
   else if(titles.length)out.push(info(titles.join('   ')))
   return
  }
  if(node.dataset.copyIcon){
   out.push({...info(txt(node.querySelector('h3')),txt(node.querySelector('p'))),glyph:node.dataset.copyIcon,symbol:node.dataset.copySymbol})
   return
  }
  if(c.contains('changeList')){
   out.push({...info('本版更新',Array.from(node.children,p=>'• '+txt(p)).join('\n')),glyph:'notebook-text',symbol:'list.bullet.rectangle'})
   return
  }
  if(name==='DETAILS'){
   const summary=node.querySelector('summary')
   const id=fields.push(node)-1,cap=summary?.querySelector('.studyTop')
   const caption=[txt(cap?.querySelector('small')),txt(cap?.querySelector('.tag'))].filter(Boolean).join(' · ')
   out.push({...block(c.contains('studyExplain')?'inline':'item',txt(cap?.querySelector('b'))||txt(summary),caption,'nativeExpand:'+id,node.open?'收起':'展开'),open:node.open})
   if(c.contains('changeNotes'))Object.assign(out[out.length-1],{glyph:'notebook-text',symbol:'clock.arrow.circlepath'})
   if(c.contains('analysisFold')){
    const key=node.dataset.analysis
    const [glyph,symbol]=({terms:['calendar-range','calendar'],categories:['shapes','square.grid.2x2'],
     points:['chart-column','chart.bar'],rules:['calculator','function'],entries:['list-checks','checklist']})[key]
    Object.assign(out[out.length-1],{rowKey:'analysis-'+key,glyph,symbol})
   }
   if(node.dataset.fold){
    const r=out[out.length-1]
    r.glyph=node.dataset.fold==='weeks'?'calendar-days':'settings-2'
    r.symbol=node.dataset.fold==='weeks'?'calendar':'slider.horizontal.3'
   }
   const progress=summary?.querySelector('progress')
   const signal=GKStatus.status(txt(cap?.querySelector('.tag')))
   if(signal>=0)out[out.length-1].signal=signal
   if(progress)out.push({type:'meter',progress:progress.value/progress.max,tone:progress.value>=progress.max?1:0})
   if(node.open)for(const n of node.children)if(n!==summary)describe(n,out)
   return
  }
  if(node.matches('h1,h2,h3,h4,legend,label')){if(txt(node))out.push(heading(txt(node)));return}
  if(name==='CANVAS')return
  if(node.matches('.detail .kv,.detailRow,.infoLine')){out.push(info([...node.children].map(txt).join('    ')));return}
  if(node.matches('p,pre,small,.hint,.hintText,dt,dd')&&!node.querySelector('button,input,textarea,select')){
   const title=(name==='PRE'||node.style.whiteSpace==='pre-wrap')?node.textContent:txt(node)
   if(title)out.push(info(title));return
  }
  if(node.id!=='studyResults'&&!node.querySelector('button,input,select,textarea,form,details,canvas,progress,.studyTop,.studyLoading,h2,h3,.component,.details,.note.warn,.studyStats')&&node.tagName!=='SECTION'){
   const value=node.style.whiteSpace==='pre-wrap'?node.textContent:node.children.length>1?
     Array.from(node.children).map(txt).filter(Boolean).join('   '):txt(node)
   if(value)out.push(info(value));return
  }
  for(const child of node.childNodes)describe(child,out)
 }
 function weekPicker(){
  const current=actual(),weeks=range(1,t.count)
  const counts=weeks.map(()=>({count:0,events:0,load:Array(7).fill(0)}))
  for(const x of items)if(counts[x.week-1]){
   const a=counts[x.week-1];a[x.event?'events':'count']++
   if(!x.event)a.load[x.day-1]+=x.last-x.first+1
  }
  return {
   type:'weekPicker',title:demo?'示例学期':t.title,sub:t.count+' 个教学周',current:current>=1&&current<=t.count?current:0,
   choices:weeks.map(i=>{
    const {count,events}=counts[i-1]
    const title='第 '+i+' 周',sub=md(dateOf(t,i,1))+' – '+md(dateOf(t,i,7))
    const value=count?count+' 次课':events?events+' 项日程':'无课'
    return {title,sub,number:i,value,count,events,load:counts[i-1].load,on:w===i,today:i===current,action:'week:'+i}
   })
  }
 }
 // Give small cells intentional line breaks. Keep the original text for VoiceOver and full details.
 function courseLines(name,limit){
  if(!/^[\u3400-\u9fff]+$/.test(name)||name.length<=limit)return name
  const parts=[]
  while(name.length>limit){
   const n=Math.ceil(name.length/Math.ceil(name.length/limit))
   let end=n
   if(name.length<=limit*2){
    const word=name.match(/(心理学|计算机|社会学|经济学|传播学|概论|原理|创作|基础|实践|设计|实验|写作|实训|英语|制作|方法|技术|理论|研究)$/)?.[1]
    if(word&&name.length-word.length<=limit&&name.length>word.length+1)end=name.length-word.length
   }
   parts.push(name.slice(0,end))
   name=name.slice(end)
  }
  return parts.concat(name).join('\n')
 }
 function calendarRows(){
  const book=GKCalendar,p=book.semester(calendarYear,calendarHalf)
  if(!p)return [info('暂无该学期校历','可从校园网站查看学校最新通知。')]
  const years=book.yearsIn(p)
  const dateRange=(a,b)=>a.slice(0,4)+'/'+md(a)+' – '+(a.slice(0,4)===b.slice(0,4)?'':b.slice(0,4)+'/')+md(b)
  const start=dateOf(t,w,1),caption=start>=p.start&&start<=p.end?book.academic(start):''
  const rows=[
   options(book.schoolYears.map(n=>[n+'–'+(n+1)+' 学年','calendarYear:'+n,n===p.year])),
   options([['秋季学期','semester:0',p.half===0],['春季学期','semester:1',p.half===1]]),
   heading(caption||'学期安排'),
   {type:'facts',choices:[
    {title:'教学时间',value:dateRange(p.start,p.end)},
    ...(p.games?[{title:'校运会',value:dateRange(...p.games)}]:[]),
    {title:'复习考试',value:'第 19、20 周'},
    {title:p.half?'暑假':'寒假',value:dateRange(p.vacation,p.until)}
   ]}
  ]
  const makeupDays=(t.makeups||[]).filter(x=>x.to>=p.start&&x.to<=p.until)
  if(makeupDays.length)rows.push(heading('补课安排'),{type:'facts',choices:makeupDays.map(m=>({
   title:md(m.to)+' 周'+DAYS[day(m.to)-1],value:'补 '+md(m.from)+' 周'+DAYS[day(m.from)-1]+' 的课'
  }))})
  const groups=book.holidaysIn(p)
  if(groups.length)rows.push(heading('放假与调休'),{type:'facts',choices:groups.map(r=>({
   title:r.name+(r.isOffDay?'':' · 班'),value:md(r.date)+(r.date===r.end?'':' – '+md(r.end))+(r.isOffDay?' 放假':' 上班')
  }))})
  rows.push(block('inline',[...new Set(years.map(book.summary))].join(' · '),'','calendarUpdate','更新节假日'),
   item('学校校历','东莞理工学院 · '+p.year+'–'+(p.year+1)+' 学年','official:'+(p.year===2025?'calendarPrevious':'calendar'),'到官网查看',1),
   info('日期说明','节假日来自国务院办公厅通知，由 holiday-cn 整理。灰色为放假，「班」为调休上班，课程以学校教务安排为准。'))
  return rows
 }
 function reminderRows(){
  const p=GKPlanner,s=p.state
  const rows=[{type:'styleSwitch',title:'上课提醒',on:s.enabled,action:'remind:enabled:'+(s.enabled?0:1),glyph:'bell',symbol:'bell'}]
  rows.push(heading('上课前'))
  rows.push(options(p.allowed.map((v,i)=>[v?'提前 '+v+' 分':'上课时','remind:lead:'+v,s.lead===v,i%4])))
  rows.push({type:'styleSwitch',title:'考试提醒',on:s.examEnabled,action:'remind:examEnabled:'+(s.examEnabled?0:1),glyph:'graduation-cap',symbol:'graduationcap'})
  if(s.examEnabled)rows.push(options(p.examTimes.map((v,i)=>[v===1440?'提前一天':v===120?'提前 2 小时':v===60?'提前 1 小时':v?'提前 '+v+' 分':'开考时','remind:examLead:'+v,s.examLead===v,i%4])))
  else if(!s.examChosen&&!s.pending&&s.permission==='unknown')rows.push(info('首次添加考试时询问通知权限','考试默认提前 30 分钟提醒。'))
  if(s.pending)rows.push(info('正在等待系统授权'))
  const denied=s.permission==='denied'
  if(!s.pending&&s.error&&!denied)rows.push(info(s.error))
  if(!s.pending&&p.active()&&s.permission==='granted'){
   if(s.count>0){
    const n=K.now(s.next)
    rows.push(info('下次提醒 · '+md(n.date,true)+' '+n.time,'已安排 '+s.count+' 条通知。'))
   }else rows.push(info(demo?'示例课表不发通知':'当前没有待提醒的安排','同步课表或添加考试后自动安排。'))
   rows.push(block('inline','本机通知','','remind:preview','发送测试'))
   if(p.android&&!s.precise)rows.push(block('inline','系统可能推迟提醒','','remind:exact','允许准时提醒'))
  }
  if(!s.pending&&(p.active()||s.error||denied))rows.push(block('inline',denied?'通知权限未开启':'系统通知权限','','remind:settings','打开设置'))
  rows.push(info('提醒随本学期课表更新',p.android?'停课自动取消，补课按新时间提醒。':'优先提醒考试，每次最多安排 60 条。'))
  return rows
 }
 let freeDay=0,freeStart=0,freeWeek=0
 const previewCache=new WeakMap()
 function imagePreview(canvas){
  if(!canvas?.width||!canvas.height)return null
  if(previewCache.has(canvas))return previewCache.get(canvas)
  // Reuse the original for a 1:1 preview. A failed WebKit blit/encode should
  // only discard that attempt, never the full-size canvas used for sharing.
  let scale=Math.min(1,1050/canvas.width,2250/canvas.height)
  for(let i=0;i<3;i++,scale*=.72){
   const preview=scale===1?canvas:document.createElement('canvas')
   try{
    if(preview!==canvas){
     preview.width=Math.round(canvas.width*scale);preview.height=Math.round(canvas.height*scale)
     const ctx=preview.getContext('2d',{willReadFrequently:true})
     if(!ctx)continue
     ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
     ctx.drawImage(canvas,0,0,preview.width,preview.height)
    }
    const png=preview.toDataURL('image/png').split(',')[1]
    if(png&&png.length<=810000){
     const row={type:'weekPreview',title:canvas.dataset.semester==='1'?'匿名学期报告预览':'第 '+w+' 周课表预览',png,width:preview.width,height:preview.height}
     previewCache.set(canvas,row)
     return row
    }
   }catch(_){}finally{if(preview!==canvas)preview.width=preview.height=0}
  }
  return null
 }
 function freeData(){
  const list=items.filter(x=>x.week===freeWeek)
  const days=range(1,7).map(i=>{
   const date=dateOf(t,freeWeek,i),rows=list.filter(x=>x.day===i)
   const cells=TIMES.map(([a,b],j)=>!rows.some(x=>x.event?x.begin<b&&x.end>a:x.first<=j+1&&x.last>=j+1))
   const count=cells.filter(Boolean).length,today=date===now().date
   const slots=[]
   for(let a=1;a<=11;a++){
    if(!cells[a-1])continue
    let last=a
    while(last<11&&cells[last]&&last!==4&&last!==8&&!rows.some(x=>x.event&&x.begin<TIMES[last][0]&&x.end>TIMES[last-1][1]))last++
    slots.push({title:'第 '+a+(last===a?'':'–'+last)+' 节',sub:TIMES[a-1][0]+'–'+TIMES[last-1][1],
     first:a,last,on:a===freeStart,action:'freeSlot:'+a,tone:1})
    a=last
   }
   return {title:nameOf(i),sub:md(date),date,on:freeDay===i,today,count,cells,slots,action:'freeDay:'+i}
  })
  const chosen=days[freeDay-1]||days[0],ranges=chosen.slots
  const target=ranges.find(x=>x.first===freeStart)||ranges[0]
  const {slots:unused,...selected}=chosen
  if(target)target.on=true
  const chart={type:'freeChart',title:'第 '+freeWeek+' 周',sub:md(days[0].date)+' – '+md(days[6].date),
    prev:freeWeek>1?'freeMove:-1':'',next:freeWeek<t.count?'freeMove:1':'',
    choices:days.map(({slots,...day})=>day)}
  const actions=[['看当天','freeOpen','',0]]
  if(target)actions.push(['找教室','freeRoom','',1],['加安排','freeEvent','',3])
  else actions.push(['加安排','freeEvent','',3])
  return {selected,target,rows:[chart,heading(chosen.title+' · '+(chosen.count?chosen.count+' 节空闲':'暂无空闲节次')),
   ...(ranges.length?[{type:'freeRanges',choices:ranges}]:[]),tiles(actions,true)]}
 }
 function freeAction(key,idx){
  if(modal!=='freeTime')return
  if(key==='freeDay'&&+idx>=1&&+idx<=7){freeDay=+idx;freeStart=0;return}
  if(key==='freeMove'&&['-1','1'].includes(idx)){freeWeek=Math.min(t.count,Math.max(1,freeWeek+Number(idx)));freeStart=0;return}
  const {selected:day,target}=freeData()
  if(key==='freeSlot'){freeStart=Number(idx);return}
  if(key==='freeRoom'&&target){
   GKStudyUI.open('classroom',freeWeek,{day:freeDay,first:target.first,last:target.last,start:t.start})
  }else if(key==='freeOpen'){
   close();w=freeWeek;d=freeDay;tab='table';view='day';render(true)
  }else if(key==='freeEvent'){
   eventForm('','活动',{date:day.date,first:target?.first,last:target?.last,begin:target?TIMES[target.first-1][0]:'09:00',end:target?TIMES[target.last-1][1]:'10:00'})
  }
 }
 // Global preferences use the same commands from both native entry points.
 function generalRows(){
  const group=key=>generalChoices[key].map(([v,title,glyph,symbol])=>({
   title,glyph,symbol,action:key+':'+v,on:prefValue(key)===v
  }))
  const strip=key=>({type:'strip',rowKey:'prefs-'+key,choices:group(key)})
  const menu=(title,key,glyph,symbol)=>{
   const choices=group(key)
   return {title,glyph,symbol,choices,value:choices.find(r=>r.on).title}
  }
  const toggle=(title,key,glyph,symbol,positive,negative)=>{
   const on=prefValue(key)===positive
   return {type:'styleSwitch',rowKey:'prefs-'+key,title,glyph,symbol,on,action:key+':'+(on?negative:positive)}
  }
  return [
   heading('外观与动效'),strip('theme'),
   toggle('减少动效','motion','activity','waveform.path','reduce','system'),
   heading('启动与首页'),strip('startAt'),
   toggle('显示首页通知','bulletin','bell','bell','show','hide'),
   heading('课表'),
   {...block('inline','课程时间','上课与下课时间','bells','查看'),rowKey:'prefs-time'},
   {type:'filters',rowKey:'prefs-table',choices:[
    menu('每周显示','days','calendar-days','calendar'),
    menu('进入课表时','launch','panels-top-left','rectangle.on.rectangle')
   ]}
  ]
 }
 function detailColors(style){
  return {palette:style.palette,depth:style.depth,...(style.palette==='custom'?{colors:style.colors}:{})}
 }
 function gridValue(){
  const style=GKGrid.normalize(db.grid)
  if(db.size==='small'&&db.grid?.stretch===undefined)style.stretch=-1
  return style
 }
 // An uncommitted wallpaper is a local view preference. The picture itself
 // never crosses the native bridge, including in backups and share images.
 const gridTitles=Object.freeze({main:'课表样式',layout:'课表排版',text:'显示内容',paint:'课程配色',wall:'课表壁纸'})
 let paperDraft=null,paperError=0,paperSaving=false,paperApplied=false
 function openGrid(section,applied=false){
  paperApplied=applied
  gridSection=section
  paperError=0;paperDraft=section==='wall'?gridValue():null
  show(gridTitles[section],'',paperDraft?'gridPaper':'gridStyle')
 }
 function saveGrid(next){
  if(!next)return false
  if(!update(s=>{
   s.grid=next
   s.size=next.stretch===-1?'small':'default'
  }))return false
  render()
  return true
 }
 function applyPaper(){
  const {wall,veil,fill}=paperDraft
  const oldGrid=db.grid,oldSize=db.size
  if(!saveGrid({...gridValue(),wall,veil,fill})){paperError++;return}
  if(typeof iosSavePending==='undefined'||!iosSavePending||iosSavePending.revision!==db.revision){
   openGrid('main',true)
   return
  }
  // WKWebView can run without writable localStorage. Keep the editor open
  // and the old file intact until the exact revision is acknowledged.
  paperSaving=true
  iosSavePending.settlePaper=ok=>{
   paperSaving=false
   if(ok)openGrid('main',true)
   else{
    if(oldGrid===undefined)delete db.grid
    else db.grid=oldGrid
    db.size=oldSize
    paperError++
    render()
    toast('壁纸没有保存，请检查可用空间后重试。')
   }
   schedule()
  }
 }
 function paperWeek(style){
  // A single real, adjusted week. No event notes, links or adjacent weeks.
  const b=weekModel(w,d,style,true)
  function previewCard({title,sub,place,day,first,last,after,tone,past,live,teacher,time,begin,end,count,event,hasEvent,kind,flag,balanced,signal,minute,shifted}){
   return {title,sub,place,day,first,last,after,minute,shifted,tone:GKGrid.tone(style,tone),past,live,teacher:style.teacher===2?'':teacher,
    time,begin,end,count,event,hasEvent,kind,flag,balanced,signal}
  }
  const current=b&&{week:b.week,day:b.day,title:b.title,sub:b.sub,month:b.month,cols:b.cols,
   days:b.days.map(({title,date,badge,today,off,work,campus})=>({title,date,badge,today,off,work,campus})),
   minuteBands:b.minuteBands,courses:b.courses.map(previewCard),gaps:b.gaps.map(previewCard)}
  return {boards:[null,current,null],times:TIMES,style,short:style.stretch===-1,daily:false,term:t.title}
 }
 function gridTitle(x,style){return style.name===1?x.name:compactName(x)}
 function gridRoom(x,style){
  if(style.location===1)return x.room||''
  const short=timetableRoom(x.room)
  if(style.location!==2)return short
  // Keep meaningful names such as 体育馆 intact when there is no room code.
  return short.match(/(?:^|[-－\s]|(?:^|\d)[A-Za-z])([0-9]{3,4}[a-zA-Z]?)$/)?.[1]||short
 }
 function gridPreview(style){
  const examples=[],seen=new Set(),stamp=now()
  // Prefer the visible week's own adjusted rooms and start/end times.
  // Never serialize a full timetable into a settings sheet.
  for(const currentOnly of [true,false]){
   for(const x of items){
    if(x.event||currentOnly&&x.week!==w||seen.has(x.id))continue
    seen.add(x.id)
    examples.push({title:gridTitle(x,style),sub:gridRoom(x,style),place:x.room,teacher:x.teacher||'',
     time:x.begin+' – '+x.end,tone:x.color,first:x.first,last:x.last,
     past:x.date<stamp.date||x.date===stamp.date&&x.end<=stamp.time})
    if(examples.length===4)return examples
   }
  }
  return examples
 }
 // Android system back can call gkBack directly. Compare the displayed pages
 // so hardware back, toolbar buttons and inline cancel all take the same path.
 const parents=new Map([
  ['noticeArticle','noticeList'],['deleteConfirm','arrangement'],['versionDigest','version'],
  ['centerRemove','centerPrivacy'],['centerSwitch','centerAccount'],['centerReauth','centerAccount'],
  ['reminders','tableMenu'],['holidays','tableMenu'],['freeTime','tableMenu']
 ])
 function returningToParent(title,stage){
  const [from,heading,step]=previousPanel.split('|')
  if(from==='gridPaper')return modal==='gridStyle'
  if(from==='gridStyle')return modal===gridFrom||modal==='gridStyle'&&title===gridTitles.main
  if(from==='outline'){
   const levels=['courses','results','project','file','schools']
   return modal==='itemDetail'||modal==='outline'&&levels.indexOf(stage)<levels.indexOf(step)
  }
  if(from==='study'&&modal==='study'){
   return ['成绩明细','成绩分析'].includes(heading)&&title==='课程成绩'||
    step.startsWith('plan')&&stage.startsWith('plan')&&Number(stage.slice(4))<Number(step.slice(4))
  }
  return parents.get(from)===modal||from.startsWith('academic')&&modal==='academicPlans'
 }
 function panel(){
  if(modal!=='gridPaper')paperDraft=null
  if(!modal||SHADE.hidden){previousPanel='';return null}
  const nodes=[]
  const title=txt(SHEET.querySelector('#subject'))
  if(modal==='about'){
   nodes.push({type:'aboutBrand',title:'i莞大',sub:'非官方个人课表与教务助手',value:GKUpdate.version})
   for(const [rowKey,head,entries] of aboutGroups){
    nodes.push(heading(head),{type:'commands',rowKey,choices:entries.map(([name,glyph,label,tone])=>({...item(label,'',name,'',tone),glyph}))})
   }
  }else if(modal==='semesterReport'){
   nodes.push({...field($('#reportTerm')),rowKey:'report-select'},...GKCenters.reportRows())
  }else if(modal==='schoolGroup'&&Object.prototype.hasOwnProperty.call(schoolGroups,groupKey)){
   for(const [group,entries] of schoolGroups[groupKey][1]){
    nodes.push(heading(group),{type:'commands',choices:entries.map(([title,action],i)=>item(title,'',action,'',[0,3,1,2][i%4]))})
   }
  }else if(modal==='noticeList'||modal==='noticeArticle'){
   const page=GKNotices.view(),a=page.article
   if(a){
    nodes.push({...info(a.title,(a.source==='学校'?'东莞理工学院':'教务部')+' · '+a.date),glyph:'bell',symbol:'bell'})
    nodes.push({type:'actions',choices:[item('返回列表','','noticeList'),button(a.indirect?'学校公告栏':'查看官网','noticeSource')]})
    if(a.loading)nodes.push(block('loading','读取公告…'))
    else if(a.indirect)nodes.push(info('这条通知由学校在微信发布','在学校公告栏中选择同名通知，即可查看全文。'))
    else if(a.lines.length)nodes.push({...info('正文摘录',a.lines.join('\n\n')),glyph:'notebook-text',symbol:'doc.text'})
    else nodes.push(block('inline','正文或附件请查看官网','','noticeRetry','重试'))
   }else{
    nodes.push(options(['全部','教务','学校'].map(s=>[s,'noticeFilter:'+s,s===page.filter])))
    nodes.push(page.loading?block('loading',page.status):block('inline',page.status,'','noticeRefresh','刷新'))
    for(const [i,n] of page.items.entries()){
     nodes.push({...item(n.title,n.source+' · '+n.date,'noticeRead:'+page.revision+':'+i,'',n.source==='学校'?1:0),glyph:n.source==='学校'?'landmark':'graduation-cap',symbol:n.source==='学校'?'building.columns':'graduationcap'})
    }
    if(!page.loading&&!page.items.length)nodes.push(info('暂无可显示的通知','联网后可再试一次。'))
   }
  }else if(modal==='version'){
   const v=GKUpdate.view()
   const badge=v.ready?v.size:!v.trouble&&!v.task&&v.title==='已是最新版'?'✓':''
   nodes.push({...block('metric',v.title,'当前版本 '+v.version,'',badge),signal:v.trouble?2:v.ready?0:badge?1:7})
   if(v.task)nodes.push(block('loading',v.task==='check'?'核对版本信息…':'正在下载并校验…'))
   else{
    if(v.changes.length)nodes.push({...info(v.noteTitle,v.changes.map(s=>'• '+s).join('\n')),glyph:'notebook-text',symbol:'list.bullet.rectangle'})
    if(v.detail)nodes.push(block(v.trouble?'warning':'note',v.detail))
    if(v.ready)nodes.push({type:'actions',choices:[item('稍后','','close'),button(v.download,'versionDownload')]})
    nodes.push(block('inline',v.stamp||'检查新版本','','versionCheck',v.check))
    if(v.ready)nodes.push({...block('inline','安装包校验','','versionHash','查看 SHA-256'),glyph:'shield-check',symbol:'checkmark.shield'})
   }
  }else if(modal==='dataTools'){
   const choices=Array.from(SHEET.querySelectorAll('[data-a]')).filter(n=>['pick','paste','backup','export'].includes(n.dataset.a)).map(control)
   nodes.push({type:'commands',choices},info(txt(SHEET.querySelector('.hint'))))
  }else if(modal==='freeTime')nodes.push(...freeData().rows)
  else if(modal==='weekImage'){
   const canvas=$('#weekPrint'),image=imagePreview(canvas),report=canvas?.dataset.semester==='1'
   if(image)nodes.push(image,tiles([['分享图片','shareImage','',0],android?['保存图片','saveImage','',3]:['关闭','close','',3]],true),info('点图片可放大',report?'报告不包含个人资料、课程名称和上课地点。':'已隐藏教师姓名和个人备注。'))
   else nodes.push(info('未能生成预览','请关闭预览后重试。如果仍无法生成，请重新启动i莞大。'))
  }
  else if(modal==='holidays')nodes.push(...calendarRows())
  else if(modal==='reminders')nodes.push(...reminderRows())
  else if(modal==='outline'){
   nodes.push(...GKOutline.rows(field($('#outlineQuery'))))
  }else if(modal==='gridStyle'){
   const style=gridValue()
   nodes.push(...GKGrid.rows(style,gridSection!=='main',gridSection,gridPreview(style)))
  }else if(modal==='gridPaper'&&paperDraft){
   const rows=GKGrid.rows(paperDraft,true,'wall',[])
   rows[0].week=paperWeek(paperDraft)
   nodes.push(...rows)
  }else if(modal==='globalSettings'){
   nodes.push(...generalRows())
  }else if(modal==='campusLinks'){
   for(const [name,keys] of GKCampusGroups)nodes.push(heading(name),tiles(keys.map(k=>[GKLinks[k][0],'official:'+k,'',GKLinks[k][3]]),true))
  }else if(modal==='unscheduled'){
   if(t.notes.length){
    for(const note of t.notes)nodes.push({...info(note),glyph:'book-open',symbol:'book'})
    nodes.push({...button('添加课程','newCourse'),glyph:'calendar-plus',symbol:'calendar.badge.plus'})
   }else nodes.push({...info('暂时没有记录','教务课表中的课程备注会出现在这里。'),glyph:'notebook-text',symbol:'note.text'})
  }else if(modal==='tableMenu'){
   nodes.push(tiles([['添加安排','add','',0],['查空闲','free','',5],['调停课','changes','',2],['分享课表','weekImage','',3]],true))
   nodes.push(block('inline','课表样式','','grid:open',GKGrid.active(GKGrid.normalize(db.grid))?.[1]||'自定义'))
  }else if(title==='选择教学周'&&SHEET.querySelector('.gridWeeks')){
   nodes.push(weekPicker())
  }else for(const child of SHEET.children)describe(child,nodes)
  // Preserve the meaning of each action when the host displays a pair.
  // The destructive operation always retains its own label and symbol.
  for(let i=0;i<nodes.length-1;i++){
   const a=nodes[i],b=nodes[i+1]
   if(!a.action||!b.action)continue
   if((a.action==='nativeSubmit'&&b.type==='danger')||
      (a.action==='cancelDelete'&&b.action.startsWith('remove:'))||
      (a.action==='close'&&b.action==='syncDisconnect')||
      (a.action==='centerPrivacy'&&b.action==='centerRemoveConfirm')||
      (a.type==='primary'&&b.type==='item'&&/^(copy:|close$)/.test(b.action))){
    if(a.action==='centerPrivacy'){a.glyph='x';a.symbol='xmark'}
    nodes.splice(i,2,{type:'actions',choices:[a,b]})
   }
  }
  if(nodes[0]?.type==='classHero'){
   const choices=nodes.filter(n=>n.type==='item'&&/^(change|rule|edit|editEvent|export):/.test(n.action))
   if(choices.length){
    for(const row of choices){
     nodes.splice(nodes.indexOf(row),1)
     row.title=({change:'单次调整',rule:'上课日期',edit:'编辑排课',editEvent:'编辑日程',export:'加入日历'})[row.action.split(':')[0]]
    }
    const danger=nodes.findIndex(n=>n.type==='danger')
    nodes.splice(danger<0?nodes.length:danger,0,{type:'tools',choices})
   }
  }
  if(modal==='nativeServices'){
   const services=nodes.filter(r=>r.action&&r.type==='item')
   if(services.length){
    for(const r of services)nodes.splice(nodes.indexOf(r),1)
    nodes.push({type:'commands',choices:services})
   }
  }
  // Put the small summary before its filters. The figure follows the
  // actionable cards so a long plan never pushes the first expansion away.
  const overview=nodes.findIndex(r=>r.rowKey==='credit-overview')
  if(overview>=0){
   const search=nodes.findIndex(r=>r.type==='field'&&r.input==='search')
   if(search>=0&&search<overview)nodes.splice(search,0,nodes.splice(overview,1)[0])
  }
  if(modal==='study'){
   // Independent counters avoid changing identities below an expanded group.
   // Keys contain no labels, course names or student data.
   const counts=new Map()
   for(const row of nodes){
    if(row.rowKey)continue
    const role=row.type+(row.action?'-'+row.action.split(':')[0]:'')
    const n=counts.get(role)||0
    row.rowKey=role+'-'+n
    counts.set(role,n+1)
   }
  }
  const grades=nodes.filter(r=>r.type==='grade')
  if(grades.length){
   const summary=nodes.find(r=>r.type==='stats')
   if(summary){
    const figure=nodes.find(r=>r.type==='figure')
    summary.emphasis=true
    summary.choices.forEach(c=>{if(c.title==='计入绩点的学分')c.title='计入学分'})
    nodes.splice(nodes.indexOf(summary),1)
    const pos=nodes.findIndex(r=>r.type==='strip'||r.type==='filters'||r.type==='field')
    nodes.splice(pos<0?0:pos,0,summary)
    if(figure){
     nodes.splice(nodes.indexOf(figure),1)
     nodes.push(figure)
    }
   }
  }
  const stage=modal==='outline'?GKOutline.stage():modal==='study'?GKStudyUI.academicStage():null
  const key=modal+'|'+title+(stage===null?'':'|'+stage)
  // Keep direction stable for the lifetime of this key, including async refreshes.
  if(previousPanel!==key){
   const popped=window.GKPanelTrail?.direction()
   direction=!previousPanel?0:popped||returningToParent(title,stage)?-1:1
   serial++
   previousPanel=key
  }
  const visit=modal==='itemDetail'?{occurrence:SHEET.querySelector('[data-course-key]')?.dataset.courseKey}:{}
  return {key:key+'|'+serial,direction,title,rows:nodes,...visit,...(modal==='gridPaper'?{paperError,paperSaving}:modal==='gridStyle'&&paperApplied?{paperApplied:true}:{}),query:modal==='study',form:!!SHEET.querySelector('form'),back:!!window.GKPanelTrail?.has()||modal==='noticeArticle'||['成绩明细','成绩分析'].includes(title)||modal==='study'&&GKStudyUI.canCompareBack()||utilityFromMenu&&['reminders','holidays','freeTime'].includes(modal)||modal==='gridPaper'||modal==='gridStyle'&&(gridSection!=='main'||!!gridFrom)||modal==='outline'&&GKOutline.canBack()}
 }
 function schedule(){
  if(nextFrame)return
  nextFrame=true
  queueMicrotask(publish)
 }
 function toast(s){toastText=GKCenters.limitText(s,250);schedule()}
 function start(){
  new MutationObserver(schedule).observe(SHEET,{childList:true,subtree:true,characterData:true})
  new MutationObserver(schedule).observe(SHADE,{attributes:true,attributeFilter:['hidden']})
  schedule()
 }

 function timetableRoom(room){
  // The day inspector and screen reader keep the full venue. In narrow
  // columns give precedence to the room number over a verbose campus name.
  const address=String(room||'').trim()
  const withoutCampus=address.replace(/[（(]\s*(?:松山湖|莞城)(?:校区)?\s*[)）]$/,'').trim()
  const short=shortRoom(withoutCampus||address).trim()
  const label=short.replace(/^(?:东莞理工学院\s*)?(?:松山湖|莞城)(?:校区)?[\s·，,：:—-]*/,'')||short
  return label.replace(/^(\d+[A-Za-z])[-－](\d+)$/,'$1$2')
 }
 function weekModel(n,dd,style,preview=false){
  if(n<1||n>t.count)return null
  const a=items.filter(x=>x.week===n),stamp=now()
  const load=Array(7).fill(0),added=new Set()
  for(const x of a)if(!x.event){
   load[x.day-1]+=x.last-x.first+1
   if(x.extra)added.add(x.day)
  }
  const cols=weekColumns(n,dd,a,stamp.date,preview?'week':view)
  const b=range(1,cols).map(i=>{
   const date=dateOf(t,n,i)
   const calendar=GKCalendar.lookup(date)
   const projection=t.makeups?.find(v=>v.to===date)
   const caption=added.has(i)?(projection?'补 '+md(projection.from)+' 的课':'有补课安排'):calendar.off?calendar.holiday+'放假':calendar.work?calendar.holiday+'调休上班':calendar.campus
   const badge=added.has(i)?'补':calendar.off?'休':calendar.work?'班':calendar.campus==='校运会'?'运':calendar.campus?'假':''
   return {...calendar,caption,badge,title:'周'+DAYS[i-1],date:String(+date.slice(-2)),today:date===stamp.date,selected:view==='day'&&i===dd,action:'day:'+i}
  })
  const events=[],focused=n===w&&dd===d
  const layout=GKGrid.placements(a,TIMES)
  function card(group){
   const {main:x,begin,end,first,last,after,count,hasEvent}=group
   const name=GKGrid.slotTitle(group,q=>gridTitle(q,style))
   const shifted=!x.event&&K.shifted(x)&&first<=4&&last>=3
   const flag=GKGrid.slotFlag(group)||(shifted?'错峰':'')
   const action=(count>1?'overlaps:':'detail:')+x.key
   return {title:name,minute:group.minute,shifted,balanced:[2,3,4,5].map(n=>courseLines(name,n)),
    sub:gridRoom(x,style),place:x.room||'地点待定',teacher:x.teacher||'',day:x.day,first,last,after,
    tone:x.color,flag,signal:GKStatus.status(flag),count,event:!!x.event,kind:group.event?.kind||'',hasEvent,
    time:begin+' – '+end,begin,end,live:x.date===stamp.date&&begin<=stamp.time&&stamp.time<end,
    past:x.date<stamp.date||x.date===stamp.date&&end<=stamp.time,action}
  }
  const courses=layout.cells.map(card),gaps=layout.gaps.map(card),minuteBands=layout.minuteBands
  if(preview){
   const from=dateOf(t,n,1),to=dateOf(t,n,7)
   return {week:n,day:dd,title:'第 '+n+' 周',sub:md(from)+' – '+md(to),month:+from.slice(5,7)+'月',days:b,cols,courses,gaps,minuteBands}
  }
  // All timetable surfaces link to the same conflict picker. The event
  // editor, reminders and exports still use the original occurrences.
  const visible=[...layout.cells,...layout.gaps].filter(g=>g.day===dd).sort((x,y)=>x.begin.localeCompare(y.begin))
  if(focused&&view==='day')for(const {main:x,count} of visible){
   events.push({...(count>1?{}:editLink(x)),...item(x.name,x.begin+' – '+x.end+(x.room?'   '+shortRoom(x.room):''),
    (count>1?'overlaps:':'detail:')+x.key,count>1?count+' 项冲突':x.extra?'补课':x.change?'调课':x.kind||'',x.color)})
  }
  const changes=GKLink.entry(t.id)?.changes?.filter(v=>[v.from,v.to].some(p=>p?.date&&week(t,p.date)===n&&(view==='week'||day(p.date)===dd)))||[]
  const todayRows=view==='week'?visible:[]
  const timeline=todayRows.slice(0,eventSize).map(({main:x,count})=>({
   ...item(x.name,x.begin+' – '+x.end,(count>1?'overlaps:':'detail:')+x.key,count>1?count+' 项冲突':x.extra?'补课':x.change?'调课':x.kind||'',x.color),
   ...(count>1?{}:editLink(x)),place:shortRoom(x.room),teacher:x.teacher||'',live:x.date===stamp.date&&x.begin<=stamp.time&&stamp.time<x.end
  }))
  if(todayRows.length>eventSize)timeline.push(item('查看全天 '+todayRows.length+' 项','打开日课表分页查看','day:'+dd))
  const dayStamp=pretty(dateOf(t,n,dd))+(b[dd-1]?.caption?' · '+b[dd-1].caption:'')
  const available=range(1,11).filter(j=>!a.some(x=>x.day===dd&&(x.event?x.begin<TIMES[j-1][1]&&x.end>TIMES[j-1][0]:j>=x.first&&j<=x.last)))
  const from=dateOf(t,n,1),to=dateOf(t,n,7)
  return {week:n,day:dd,active:dateOf(t,n,dd)===stamp.date,title:'第 '+n+' 周',sub:md(from)+' – '+md(to),month:+from.slice(5,7)+'月',days:b,cols,courses,gaps,minuteBands,events,timeline,dayStamp,available,load,
   signal:GKStatus.status(changes[0]?.kind),change:changes.length?(changes[0].kind+' · '+changes[0].name+(changes.length>1?' 等 '+changes.length+' 条':'')):'',
   action:'slot:'+n+':'+dd,count:a.filter(x=>!x.event).length}
 }
 function scheduleHome(out){
  const style=gridValue()
  const adjacent=step=>{
   const idx=(w-1)*7+d-1+step
   return view==='week'?weekModel(w+step,d,style):weekModel(Math.floor(idx/7)+1,idx%7+1,style)
  }
  const current=weekModel(w,d,style)
  const boards=[adjacent(-1),current,adjacent(1)]
  const status=GKLink.isBusy()?'同步中…':demo?'登录教务并同步':'同步'
  out.title=current.title;out.sub=current.sub;out.action='weeks'
  for(const board of boards)if(board){
   for(const list of [board.courses,board.gaps])for(const c of list)c.tone=GKGrid.tone(style,c.tone)
  }
  out.week={boards,count:t.count,style,times:TIMES,short:style.stretch===-1,daily:view==='day',overview:overviewOpen,
   canToday:actual()>=1&&actual()<=t.count&&(w!==actual()||view==='day'&&d!==day(today())),
   busy:GKLink.isBusy(),demo,welcome:firstVisit()&&!GKLink.isBusy()&&!db.campus?.error,status,stamp:GKLink.brief(),term:t.title,problem:!!(db.campus?.error&&!['cancel','blocked'].includes(db.campus.error)||GKLink.entry(t.id)?.issue)}
  if(overviewOpen){
   const next=tableFocus(now())
   out.week.next=next?item(next.name,pretty(next.date)+'  '+next.begin+' – '+next.end+'  '+shortRoom(next.room),next.tableAction,next.gridCount>1?next.gridCount+' 项冲突':''):info('本学期没有后续安排')
  }
  if(view==='day'&&current.days[d-1]?.caption)out.rows.push(info(current.days[d-1].caption,'以教务安排为准'))
  const id=[t.id,view,w,d].join('/')
  if(eventKey!==id){eventKey=id;eventPage=0}
  const count=current.events.length,pages=Math.max(1,Math.ceil(count/eventSize))
  eventPage=Math.max(0,Math.min(pages-1,eventPage))
  const start=eventPage*eventSize
  // Avoid serializing the same rows twice. Long days stay navigable even
  // when a large set of make-up lessons was moved onto a single date.
  if(pages>1){
   const parts=[]
   if(eventPage>0)parts.push(['前一页','eventPage:'+(eventPage-1)])
   if(eventPage+1<pages)parts.push(['后一页','eventPage:'+(eventPage+1)])
   out.rows.push(heading('第 '+(start+1)+'–'+Math.min(start+eventSize,count)+' 项 · 共 '+count+' 项'),options(parts))
  }
  out.rows.push(...current.events.slice(start,start+eventSize))
  current.events=[]
  if(view==='day'&&!count)out.rows.push(info('这一天没有安排','可以添加自习、作业或考试。'))
  if(!demo&&t.notes.length)out.rows.push(item('无课表课程','','notes',t.notes.length+' 条'))
 }
 function agenda(out,study){
  const stamp=now()
  out.home=dashboardData(stamp,study)
  const kind=agendaSections.find(([k])=>k===agendaFilter)?.[1]||'安排'
  out.title='首页';out.sub=out.home.dateLabel
  out.action=agendaFilter==='exams'?'addExam':'add'
  out.actionLabel='添加'+kind
  out.filter=agendaFilter
  if(!homeExpanded)return
  const slice=agendaItems(stamp)
  out.rows.push(options(agendaSections.map(([key,name])=>[name,'filter:'+key,agendaFilter===key])))
  if(slice.canSwitch)out.rows.push(block('inline',slice.history?'已结束的'+kind:'接下来的'+kind,'','agendaPast',slice.history?'看接下来':'已结束 '+slice.past+' 项'))
  else if(slice.history&&slice.rows.length)out.rows.push(heading('已结束的'+kind))
  let last=''
  for(const x of slice.rows.slice(0,maxAgenda)){
   if(x.date!==last){out.rows.push(heading((x.date===stamp.date?'今天   ':'')+pretty(x.date)+'   ·   第 '+x.week+' 周'));last=x.date}
   const status=x.conflict?'冲突':x.extra?'补课':x.change?'调课':x.kind||fmtParts(x)
   out.rows.push({...item(x.name,x.begin+' – '+x.end+'    '+shortRoom(x.room),'detail:'+x.key,status,x.color),
    type:'agendaSlot',begin:x.begin,end:x.end,place:shortRoom(x.room),date:x.date,...editLink(x),
    live:x.date===stamp.date&&x.begin<=stamp.time&&stamp.time<x.end})
  }
  if(!slice.rows.length)out.rows.push(info('还没有'+kind,agendaFilter==='exams'?'可查询教务考试安排，或点「添加考试」记录。':'点「添加'+kind+'」记录新的安排。'))
  if(slice.rows.length>maxAgenda)out.rows.push(item('查看更多'+kind,'','agendaMore'))
 }
 const schoolGroups=GKCenters.schoolGroups
 let groupKey=''
 function center(out,study){
  const {rows,...header}=tab==='me'?GKCenters.profile():GKCenters.school(study)
  Object.assign(out,header)
  out.rows.push(...rows)
 }
 let sessionCounter=0,previousItems,previousStudy,previousActive,previousAttach
 function publish(){
  nextFrame=false
  if(!window.gkReady)return
  try{
   if(historyTab!==tab){maxAgenda=36;historyTab=tab}
   window.GKUpdate?.idle?.()
   GKLink.warmHome?.()
   fields.length=0
   const dark=document.documentElement.classList.contains('dark')
   const study=GKStudyUI.homeSnapshot(),active=GKLink.active()
   // A school sign-in can invalidate a nickname even before any grades are read.
   const attach=GKLink.canAttach()
   if(items!==previousItems||study!==previousStudy||active!==previousActive||attach!==previousAttach){
    previousItems=items;previousStudy=study;previousActive=active;previousAttach=attach;sessionCounter++
   }
   const out={version:3,session:sessionCounter,tab,dark,theme:db.theme||'auto',reduceMotion:db.motion==='reduce',rows:[],modal:panel(),toast:toastText}
   toastText=''
   if(broken)out.rows.push(block('warning',msg))
   ;({table:scheduleHome,agenda,school:center,me:center})[tab](out,study)
   GKPlanner.reconcile(items,demo,broken)
   const raw=JSON.stringify(GKSymbols.screen(out))
   if(raw.length>1700000)throw Error('length')
   if(out.modal?.query&&!out.toast&&raw.length<=196608){
    if(lastQueryLayout===raw)return
    lastQueryLayout=raw
   }else lastQueryLayout=''
   if(android)window.GuankeDevice.layout(raw)
   else apple.postMessage(raw)
   if(out.week?.welcome&&!out.modal&&!out.fault){
    try{if(localStorage.getItem(welcomeKey)!=='1')rememberWelcome()}catch(_){}
   }
  }catch(e){
   lastQueryLayout=''
   const raw=JSON.stringify({version:3,tab:'me',title:'i莞大',sub:'恢复本机界面',rows:[info('此页暂时无法显示，请返回课表或重试。'),{...button('返回课表','tab:table'),glyph:'calendar-days',symbol:'calendar'}],fault:true})
   if(android)window.GuankeDevice.layout(raw);else apple.postMessage(raw)
  }
 }
 function serviceSheetNative(group){
  show(group||'全部服务','<input type="search" id="allNativeServices" maxlength="64" placeholder="搜索教务功能"><div id="matchingServices"></div>','nativeServices')
  function refill(value){
   $('#matchingServices').innerHTML=GKCenters.serviceResults(plain(value),group)||'<p>没有对应的教务功能</p>'
  }
  $('#allNativeServices').oninput=e=>refill(e.target.value);refill('')
 }
 function dispatch(event){
  if(paperSaving)return schedule()
  lastQueryLayout=''
  const [cmd,code,value]=typeof event==='string'?JSON.parse(event):event
  if(cmd==='restore'&&modal&&SHEET.querySelector('[data-a="pick"]')){
   try{
    if(typeof value!=='string'||value.length>4*Math.ceil(backupLimit/3))throw Error()
    const binary=atob(value)
    if(!binary.length||binary.length>backupLimit)throw Error()
    const a=new Uint8Array(binary.length)
    for(let i=0;i<a.length;i++)a[i]=binary.charCodeAt(i)
    const json=/^\s*\{/.test(new TextDecoder('utf-8').decode(a.subarray(0,160)))
    chosenFile(new File([a],json?'backup.json':'table.xlsx'))
   }catch(_){toast('无法读取文件。'+importLimits+'。')}
   return
  }
  if(cmd==='field'){
   const n=fields[Number(code)]
   if(!n||!SHEET.contains(n)||!n.matches('input,textarea,select')||n.type==='hidden')return
   if(n.type==='checkbox')n.checked=value===true||value==='1'
   else n.value=GKCenters.limitText(value,n.maxLength>0?n.maxLength:1000000)
   n.dispatchEvent(new Event('input',{bubbles:true}))
   if(n.matches('select,input[type=checkbox],input[type=date],input[type=time]')){
    n.dispatchEvent(new Event('change',{bubbles:true}));schedule()
   }
   return
  }
  if(cmd==='back'||cmd==='do'&&code==='nativeBack'){window.gkBack();schedule();return}
  if(cmd!=='do'||typeof code!=='string'||code.length>300)return
  const [key,idx,dd,arg]=code.split(':')
  if(key==='dismissWelcome'){welcomeOpen=false;rememberWelcome()
  }else if(key==='free'){
   utilityFromMenu=modal==='tableMenu';freeDay=d;freeWeek=w;freeStart=0
   show('查空闲','','freeTime')
  }else if(/^free(Day|Move|Slot|Open|Room|Event)$/.test(key))freeAction(key,idx)
  else if(key==='alerts'){
   utilityFromMenu=modal==='tableMenu'
   GKPlanner.readPermission()
   show('课程与考试提醒','','reminders')
  }else if(key==='remind'&&modal==='reminders'){GKPlanner.control(idx,dd)
  }else if(key==='calendarInfo'){
   utilityFromMenu=modal==='tableMenu'
   const book=GKCalendar
   const focus=book.schoolPeriod(dateOf(t,w,d))||book.schoolPeriod(today())||book.semester(book.schoolYears[book.schoolYears.length-1],0)
   calendarYear=focus.year;calendarHalf=focus.half
   show('校历与节假日','','holidays')
  }else if(key==='calendarYear'&&modal==='holidays'&&GKCalendar.schoolYears.includes(+idx)){calendarYear=+idx
  }else if(key==='semester'&&modal==='holidays'&&['0','1'].includes(idx)){calendarHalf=+idx
  }else if(key==='calendarUpdate'&&modal==='holidays'){
   const book=GKCalendar
   for(const y of book.yearsIn(book.semester(calendarYear,calendarHalf)))book.update(y)
  }else if(key==='grid'){
   if(idx==='open'){
    gridFrom=['globalSettings','tableMenu'].includes(modal)?modal:''
    openGrid('main')
   }else if(idx==='section'&&modal==='gridStyle'&&Object.prototype.hasOwnProperty.call(gridTitles,dd)){
    openGrid(dd)
   }else if(modal==='gridPaper'&&paperDraft){
    if(idx==='paperCancel')openGrid('main')
    else if(idx==='paperApply')applyPaper()
    else if(['wall','veil','fill'].includes(idx)){
     const next=GKGrid.change(paperDraft,idx,dd)
     if(next)paperDraft=next
    }
   }else if(modal==='gridStyle'&&!['wall','veil','fill'].includes(idx)){
    if(idx==='expand')openGrid(gridSection==='main'?'layout':'main')
    else saveGrid(GKGrid.change(gridValue(),idx,dd,arg))
   }
  }else if(key==='sideDay'&&tab==='table'&&!modal){
   if(+idx>=1&&+idx<=7){d=+idx;render()}
  }else if(key==='week'&&tab!=='table'&&SHEET.querySelector('.gridWeeks')){
   close();go('table');view='week';moveWeek(+idx)
  }else if(key==='nativeSubmit'){
   const form=SHEET.querySelector('form')
   if(!form)return
   if(!form.checkValidity()){toast('请填写所有必填项，并检查日期和时间。');return}
   form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))
  }else if(key==='nativeExpand'){
   const el=fields[+idx]
   if(el?.tagName==='DETAILS'&&SHEET.contains(el))el.open=!el.open
  }else if(key==='tableMenu'){
   show('课表选项','','tableMenu')
  }else if(key==='schoolGroup'&&Object.prototype.hasOwnProperty.call(schoolGroups,idx)){
   groupKey=idx;show(schoolGroups[idx][0],'','schoolGroup')
  }else if(key==='dataTools')GKCenters.action('dataTools')
  else if(key==='groupServices')serviceSheetNative(GKServices[+idx]?.[1])
  else if(key==='allServices')serviceSheetNative('')
  else if(key==='slot'&&!modal&&tab==='table'){
   if(+idx>=1&&+idx<=t.count&&+dd>=1&&+dd<=7){w=+idx;d=+dd;render()}
  }else if(key==='eventPage'&&!modal&&tab==='table'&&Number.isInteger(+idx)){
   if(Math.abs(+idx-eventPage)===1)eventPage=+idx
  }else if(key==='agendaMore')maxAgenda+=40
  else if(key==='syncMain'){
   if(demo){welcomeOpen=false;rememberWelcome()}
   GKLink.handle(GKLink.isBusy()?'syncPanel':'syncNow')
  }
  else if(key==='tab'){maxAgenda=36;go(idx)}
  else{
   if(window.GKOutline?.action(code))return schedule()
   if(key==='filter'||key==='agendaPast')maxAgenda=36
   action(code)
  }
  schedule()
 }
 window.gkNativeEvent=dispatch
 function gridBack(){
  if(paperSaving)return
  if(modal==='gridPaper'||gridSection!=='main')openGrid('main')
  else if(gridFrom==='tableMenu')dispatch(['do','tableMenu',''])
  else if(gridFrom==='globalSettings')settings()
  else close()
 }
 window.GKNative={schedule,toast,start,gridBack,canShowUpdate:()=>!modal&&!broken&&!paperSaving&&!document.hidden&&!GKLink.isBusy()&&!GKLink.isPaused?.(),tableBack:()=>utilityFromMenu?dispatch(['do','tableMenu','']):close()}
})()
