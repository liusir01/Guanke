'use strict'
// Android names refer to local vector resources. Apple renders SF Symbols with
// its own controls, using a supported fallback on earlier system versions.
window.GKSymbols=(()=>{
 const icons={
  noticeList:'bell bell',noticeSource:'external-link safari',noticeRetry:'refresh-cw arrow.clockwise',noticeRefresh:'refresh-cw arrow.clockwise',noticeFilter:'list list.bullet',noticeRead:'notebook-text doc.text',
  remind:'bell bell',alerts:'bell bell',calendarInfo:'calendar-days calendar',calendarYear:'calendar-range calendar',semester:'calendar-days calendar.badge.clock',calendarUpdate:'refresh-cw arrow.clockwise',
  'remind:settings':'settings-2 gearshape','remind:exact':'alarm-clock alarm','remind:preview':'bell bell.badge','grid:open':'palette paintpalette',
  grid:'settings-2 slider.horizontal.3',weeks:'calendar-days calendar',week:'calendar-check calendar.badge.checkmark',today:'calendar-clock calendar.badge.clock',
  tableMenu:'layout-grid ellipsis',view:'columns-3 calendar',day:'list list.bullet',overview:'panel-top-close rectangle.compress.vertical',
  focus:'goal scope',slot:'calendar-search calendar',filter:'list-filter line.3.horizontal.decrease.circle',size:'rows-3 textformat.size',
  add:'circle-plus plus.circle',newCourse:'book-open book',newEvent:'calendar-plus calendar.badge.plus',addExam:'pencil-line pencil.and.list.clipboard',
  myEvents:'list-todo checklist',find:'search magnifyingglass',changes:'shuffle arrow.left.arrow.right',change:'calendar-clock calendar.badge.clock',
  bells:'clock clock',free:'coffee cup.and.saucer',summaryPanel:'chart-column chart.bar.fill',overlaps:'split rectangle.split.2x1',
  terms:'calendar-range calendar',newTerm:'calendar-plus calendar.badge.plus',editTerm:'square-pen pencil',use:'circle-check checkmark.circle',
  notes:'notebook-text note.text',rule:'book-text text.book.closed',detail:'book-open book',edit:'square-pen pencil',editEvent:'pencil pencil',
  skip:'calendar-x-2 calendar.badge.minus',undo:'undo-2 arrow.uturn.backward',toggleWeek:'calendar-check calendar',
  preset:'list-checks checklist',color:'palette paintpalette',days:'calendar-days calendar',launch:'panels-top-left rectangle.on.rectangle',
  remove:'trash-2 trash',delTerm:'calendar-x-2 trash',delCourse:'trash-2 trash',delEvent:'calendar-minus-2 trash',
  cancelDelete:'x xmark',pinWidget:'plus plus.circle',shareImage:'share-2 square.and.arrow.up',dataTools:'folder-open folder',
  'schoolGroup:classes':'calendar-days calendar','schoolGroup:enrollment':'clipboard-list list.clipboard',
  'schoolGroup:graduation':'graduation-cap graduationcap','schoolGroup:campus':'university building.columns',
  close:'x xmark',pick:'folder-open folder',import:'file-up square.and.arrow.down',export:'calendar-clock calendar.badge.plus',
  backup:'file-down externaldrive',paste:'clipboard-list doc.on.clipboard',copy:'copy doc.on.doc',widget:'layout-grid square.grid.2x2',
  freeDay:'calendar-days calendar',freeSlot:'clock clock',freeMove:'calendar-days calendar',freeOpen:'list list.bullet',freeRoom:'school building.2',freeEvent:'calendar-plus calendar.badge.plus',
  weekImage:'share-2 photo',saveImage:'download square.and.arrow.down',theme:'sun-medium circle.lefthalf.filled',settings:'settings gearshape',
  about:'info info.circle',aboutHelp:'book-open questionmark.circle',aboutCredits:'file-text doc.text',license:'shield-check checkmark.shield',nativeSubmit:'check checkmark',nativeExpand:'info info.circle',
  centerAccount:'user-round person.crop.circle',centerEdit:'pencil pencil',centerPolicy:'shield doc.text',
  centerPrivacy:'shield-check checkmark.shield',centerReauth:'refresh-cw arrow.clockwise',
  centerSwitch:'shuffle arrow.triangle.2.circlepath',centerClearQueries:'rotate-ccw arrow.counterclockwise',centerRemove:'trash-2 trash',centerRemoveConfirm:'trash-2 trash',
  semesterReport:'chart-no-axes-column chart.bar.xaxis',shareSemester:'share-2 square.and.arrow.up',aboutLog:'notebook-text clock.arrow.circlepath',
  'academic:plans':'goal target','academic:analysis':'chart-column chart.bar',
  'academic:forecast':'calculator function','academic:history':'chart-column chart.bar.xaxis',
  'academic:review':'graduation-cap graduationcap','academic:risk':'clipboard-list list.clipboard',
  'academic:assessment':'library books.vertical','academic:notices':'bell bell',
  'academic:office':'university building.columns','academic:remind':'calendar-plus calendar.badge.plus',
  'academic:bulletin':'notebook-text doc.text',refreshWidget:'refresh-cw arrow.clockwise',
  aboutSite:'external-link safari',aboutGitHub:'book-open chevron.left.forwardslash.chevron.right',
  aboutGitee:'cloud-download arrow.down.circle',aboutFeedback:'messages-square bubble.left.and.bubble.right',
  version:'cloud-download arrow.down.circle',versionHash:'shield-check checkmark.shield',versionCheck:'refresh-cw arrow.clockwise',versionDownload:'download arrow.down.circle',versionAuto:'cog gearshape',versions:'list list.bullet',
  syncMain:'refresh-cw arrow.triangle.2.circlepath',syncNow:'refresh-cw arrow.triangle.2.circlepath',syncPanel:'clock-3 clock.arrow.circlepath',
  syncJump:'calendar-check calendar',syncTimes:'clock clock',syncStop:'x xmark.circle',syncOfficial:'school safari',
  syncSame:'check checkmark.circle',syncOther:'folder-sync folder.badge.plus',
  syncOff:'lock-keyhole lock',syncDisconnect:'lock-keyhole rectangle.portrait.and.arrow.right',
  service:'school building.columns',live:'university safari',official:'external-link safari',campusLinks:'university building.columns',dismissWelcome:'x xmark',
  allServices:'search magnifyingglass',groupServices:'layout-grid square.grid.2x2',agendaMore:'list list.bullet',eventPage:'list list.bullet',
  studyLookup:'search magnifyingglass',studyMore:'list list.bullet',studyCancel:'x xmark.circle',studyClear:'rotate-ccw trash',
  studyRefresh:'refresh-cw arrow.clockwise',studySource:'external-link safari',studyReset:'check-check checkmark.circle',
  parts:'chart-column chart.bar',partsBack:'chevron-left chevron.left',partRefresh:'refresh-cw arrow.clockwise',
  syllabus:'book-open-check book.pages',outline:'library books.vertical',outlineSchool:'university building.columns',
  outlineCourse:'book-open book',outlinePick:'file-text doc.text',outlineFile:'file-text doc.text',outlinePage:'external-link safari',outlineMore:'list list.bullet',
  outlineBack:'chevron-left chevron.left',outlineAll:'library-big books.vertical',outlineResults:'search magnifyingglass',
  grade:'chart-column chart.bar.fill',exam:'alarm-clock alarm',attendance:'calendar-check checkmark.circle',
  completion:'chart-pie chart.pie.fill',classroom:'school building.2',cal:'calendar-days calendar',plan:'book-open-check book.closed',
  record:'contact person.text.rectangle',verify:'clipboard-check checkmark.rectangle',
  status:'refresh-cw arrow.triangle.2.circlepath',comparison:'columns-3 rectangle.split.3x1',
  graduation:'clipboard-check checkmark.seal',conclusion:'award rosette',progress:'graduation-cap graduationcap',
  comparePick:'university building.columns',compareEdit:'list-filter slider.horizontal.3',
  'studyStatus:all':'list-filter line.3.horizontal.decrease.circle','studyStatus:done':'circle-check checkmark.circle',
  'studyStatus:active':'clock clock','studyStatus:remaining':'hourglass hourglass',
  'compareEdit:0':'university building.columns','compareEdit:1':'calendar-days calendar','compareEdit:2':'graduation-cap graduationcap',
  'graduateGroup:1':'check-check checkmark.circle','graduateGroup:2':'clock clock.badge.exclamationmark',
  'graduateGroup:3':'book-open books.vertical','graduateGroup:4':'list list.bullet',
  result:'clipboard-check checkmark.rectangle',inclass:'clipboard-pen-line pencil.and.list.clipboard',level:'medal medal',
  teach:'presentation rectangle.on.rectangle',list:'calendar-search magnifyingglass',
  'theme:light':'sun sun.max','theme:dark':'moon moon','theme:auto':'monitor circle.lefthalf.filled',
  'filter:plans':'calendar-plus calendar.badge.plus','filter:exams':'award doc.text','filter:tasks':'notebook-text notebook','filter:courses':'book-open book',
  agendaPast:'clock clock.arrow.circlepath',
  'view:day':'list list.bullet','view:week':'calendar-days calendar',
  field:'pencil pencil',search:'search magnifyingglass',select:'list-filter line.3.horizontal.decrease.circle',checkbox:'square-check-big checkmark.square',
  date:'calendar-days calendar',time:'clock clock',number:'calculator number',reset:'rotate-ccw arrow.counterclockwise',
  gradeAnalysis:'chart-column chart.bar.fill',gradePick:'list-filter line.3.horizontal.decrease.circle',analysisGroup:'chart-column chart.bar.fill',
  gradeGraph:'chart-column chart.bar',gradeCalc:'calculator function',gradeTools:'settings-2 slider.horizontal.3'
 }
 const lookup=[
  [/^已修|已获学分|已达标/,'circle-check checkmark.circle'],[/正修|在修|修读中/,'clock clock'],[/未修|还需|未达标|未获学分/,'hourglass hourglass'],
  [/培养方案|课程体系|院系|学院|院校/,'university building.columns'],[/专业|年级|毕业|学历|学位|学籍/,'graduation-cap graduationcap'],
  [/班级|成员/,'users-round person.2'],[/学制|学年/,'calendar-range calendar'],[/要求|目标|达成/,'goal scope'],
  [/学期|日期|开始日|教学周|星期|上课周次/,'calendar-days calendar'],[/排序|名次/,'rows-3 arrow.up.arrow.down'],[/属性|性质|类型|分类/,'shapes square.grid.2x2'],
  [/学分|成绩|分数|绩点/,'chart-column chart.bar'],[/教室|地点|校区/,'map-pin mappin.and.ellipse'],[/授课|教师|老师/,'user-round person'],
  [/课程|课名/,'book-open book'],[/备注|笔记/,'notebook-text note.text'],[/节次|时间|开始|结束/,'clock clock'],
  [/刷新|重试|同步/,'refresh-cw arrow.clockwise'],[/更多|全部|展开/,'list list.bullet'],[/添加|新建/,'plus plus'],
  [/退出|清除|删除/,'x trash'],[/成绩|考试/,'clipboard-check doc.text'],[/登录/,'lock-keyhole lock.open'],
  [/源|官网|学校|查看/,'external-link safari'],[/分享/,'share-2 square.and.arrow.up'],[/复制/,'copy doc.on.doc'],
  [/课程表|课表/,'calendar-days calendar'],[/调停|调课/,'shuffle arrow.left.arrow.right'],[/颜色/,'palette paintpalette'],
  [/搜索|查找/,'search magnifyingglass'],[/提醒/,'bell bell'],[/完成|确认|保存|使用/,'check checkmark']
 ]
 const serviceSymbols={home:'house',profile:'person.crop.circle',password:'lock',docs:'folder',enroll:'book',schedule:'calendar',reschedule:'arrow.left.arrow.right',
  status:'person.text.rectangle',eval:'text.bubble',survey:'bubble.left.and.bubble.right',project:'briefcase',members:'person.2',contract:'doc.text',graduation:'graduationcap',progress:'graduationcap',repeat:'arrow.counterclockwise'}
 const groupIcons=['contact person.text.rectangle','book-open book','award rosette','clipboard-check checkmark.rectangle','graduation-cap graduationcap','messages-square bubble.left.and.bubble.right','briefcase-business briefcase','library books.vertical']
 function decorate(r,parent){
  if(!r||typeof r!=='object')return
  const key=String(r.action||''),[a,b]=key.split(':')
  if((!r.glyph||!r.symbol)&&(key||r.input||['field','facts','stats','meter'].includes(parent)||['part','metric','figure','stats','heading','loading','warning','note'].includes(r.type))){
   let pair=icons[key]||icons[a==='academic'?a+':'+b:a==='study'?b:a]
   if(r.type==='field'&&r.input==='number'&&r.decimal)pair=r.name==='target'?'goal target':'calculator function'
   if(r.type==='field'&&r.name==='lead')pair='alarm-clock alarm'
   if(r.type==='field'&&r.name==='mode')pair=icons.select
   if(r.type==='note')pair='info info.circle'
   if(r.type==='warning')pair='badge-info exclamationmark.triangle.fill'
   if(r.type==='figure')pair='chart-column chart.bar'
   if(r.type==='part')pair='chart-pie chart.pie'
   if(r.type==='metric')pair='book-open book'
   if(a==='nativeExpand')pair=r.type==='inline'?'info info.circle':'book-open book'
   if(a==='close'&&r.title==='完成')pair='check checkmark'
   if(a==='remove')pair=window.GKIcons['trash-2']?'trash-2 trash':'calendar-x-2 trash'
   if(a==='service'||a==='live'){
    const service=GKServices.find(x=>x[0]===b)
    if(service)pair=icons[b]||service[4]+' '+(serviceSymbols[b]||'doc.text')
   }
   if(a==='groupServices'){
    const groups=[...new Set(GKServices.map(x=>x[1]))]
    pair=groupIcons[groups.indexOf(GKServices[Number(b)]?.[1])]||pair
   }
   if(a==='official'&&window.GKLinks?.[b])pair=GKLinks[b][2]+' safari'
   if(!pair&&r.input==='search')pair=icons.search
   if(!pair)pair=lookup.find(([rule])=>rule.test(r.title||''))?.[1]
   if(!pair&&parent==='field')pair=r.on?'circle-check checkmark.circle':'list list.bullet'
   const fallback={facts:'file-text doc.text',stats:'chart-column chart.bar',meter:'book-open book'}
   const [glyph,symbol]=(pair||icons[r.input]||fallback[parent]||(r.type==='heading'?'bookmark bookmark':'grid-2x2 square.grid.2x2')).split(' ')
   r.glyph=window.GKIcons[glyph]?glyph:'grid-2x2';r.symbol=symbol
  }
  for(const c of r.choices||[])decorate(c,r.type)
 }
 function screen(model){
  decorate(model)
  for(const list of [model.rows,model.modal?.rows])for(const r of list||[])decorate(r)
  for(const b of model.week?.boards||[]){
   // At the first or last teaching week one adjacent page is intentionally absent.
   if(!b)continue
   for(const row of b.events||[])decorate(row)
   for(const row of b.courses||[])decorate(row)
  }
  return model
 }
 return {screen}
})()

// Numeric colors mirror the existing percentage chart, not an official pass
// decision. Never infer a grade band from credits, weights or component scores.
window.GKStatus=(()=>{
 // Course states and marks are separate. An earned-credit label is not a score,
 // and a missing status must never count as a course not taken.
 function enrollment(raw){
  const v=String(raw||'').normalize('NFKC').replace(/[\s\uE000-\uF8FF]/g,'')
  if(/未通过|未及格|不及格|不合格|未合格|未达标|未获得学分|未获学分|不通过|修读失败/.test(v))return 4
  if(/^(?:尚未修读|未修读?|未选修|待修读?|未开始|未修满|未完成|还需)(?:$|[（(])/.test(v))return 2
  if(/^(?:正在修读|正修读?|修读中|在修读?|在读|修习中|进行中)(?:$|[（(])/.test(v))return 0
  if(/^(?:已修读?|已修满|已修完|修读完成|已完成|已获(?:得)?学分|已达标|达标|已通过|通过|合格|免修|及格)(?:$|[（(])/.test(v))return 1
  return 7
 }
 function status(raw){
  const v=String(raw||'').trim()
  if(!v)return -1
  if(/修读|^(?:已修|在修|正修|待修|已获学分|未获学分)$/.test(v)){
   const state=enrollment(v)
   if(state!==7)return state
  }
  if(/冲突|重叠|缺考|旷考|旷课|缺勤|旷到|违纪|作弊|不及格|未及格|不合格|未合格|未出勤|未签到|未通过|不通过|未达标|不达标/.test(v))return 4
  if(/停课|已停|取消上课|早退|迟到|补考|重修|未完成|还需|未修/.test(v))return 2
  if(/补课|增课|加课|请假|公假|事假|病假/.test(v))return 3
  if(/缓考|待公布|未公布|未录入|未出分|待核|待定|未登|未评价|已结束|待确认|^--?$/.test(v))return 7
  if(/已调课|调课|调整|改至|调动|今天|明天|天后|安排中/.test(v))return 0
  if(/出勤|正常|已签到|全勤|到课|已修满|已达标|已完成|^达标$|^及格$|合格|通过|免修|考试中/.test(v))return 1
  return -1
 }
 function grade(raw,flag=''){
  const value=String(raw??'').normalize('NFKC').trim()
  const override=status(flag)
  if(override>=0)return override
  if(!value)return 7
  if(/^\d{1,3}(?:\.\d+)?$/.test(value)){
   const score=Number(value)
   return score>100?-1:score>=90?1:score>=80?0:score>=70?3:score>=60?2:4
  }
  if(/^(优|优秀)$/.test(value))return 1
  if(/^(良|良好)$/.test(value))return 0
  if(/^(中|中等)$/.test(value))return 3
  if(/^(及格|及)$/.test(value))return 2
  return status(value)
 }
 return {status,grade,enrollment}
})()
