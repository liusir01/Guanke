'use strict'
// Both views use display models. No school credentials or login URLs are
// passed to controls. Build lazily after the application has selected a term.
window.GKCenters=(()=>{
 const item=(title,action,sub='',tone=0,value='')=>({type:'item',title,action,sub,tone,value})
 const groupOf=(type,rowKey,title,choices)=>({type,rowKey,title,choices:choices.map(args=>item(...args))})
 const fmt=(n,d=2)=>Number.isFinite(n)?String(Number(n.toFixed(d))):'—'
 const profiles=state=>Array.isArray(state.centerProfiles)?state.centerProfiles:[]
 const fields=[['name','姓名或昵称',20],['college','学院',36],['major','专业',36],['year','年级',12],['group','班级',32]]
 const badges=[
  ['i莞大','user-round','person.crop.circle'],['晴空','sun','sun.max.fill'],['星光','star','star.fill'],
  ['书页','book-open','book.fill'],['远行','plane','airplane'],['咖啡','coffee','cup.and.saucer.fill'],
  ['学士帽','graduation-cap','graduationcap.fill'],['月亮','moon','moon.fill']
 ]
 const colors=['海蓝','松绿','琥珀','藤紫','珊瑚','湖青']
 const index=(n,list)=>Number.isInteger(+n)&&list[+n]?+n:0
 // HTML maxlength and the native fields count UTF-16 code units. In Unicode
 // mode the range matches only unpaired surrogates, including a split final emoji.
 const limitText=(value,max)=>String(value??'').slice(0,max).replace(/[\uD800-\uDFFF]/gu,'')
 const safe=(value,len)=>typeof value==='string'&&value.length<=len&&
  !/[<>@\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|学号|身份证|验证码|密码|[a-f\d]{16}/i.test(value)&&
  value.normalize('NFKC').replace(/\D/g,'').length<8?limitText(value,len).trim():''
 function saved(state){
  if(demo)return db.centerAvatar||{}
  if(!state.editable)return {}
  const entry=profiles(db).find(p=>p?.id===t.id&&p.linked===state.linked)||{}
  return {icon:entry.icon,tone:entry.tone,...Object.fromEntries(fields.map(([k,,len])=>[k,safe(entry[k],len)]))}
 }
 function linkedTerm(state){
  if(!GKLink.available||demo||state.linked||!state.editable||state.status!=='本机课表')return null
  const sheet=db.campus?.sheets?.[db.campus.lastCode]
  if(!sheet?.courseAt||!GKLink.active()||GKLink.archived(sheet.id))return null
  return db.terms.find(x=>x.id===sheet.id)
 }
 function account(){
  const state=GKLink.accountState(),user=saved(state)
  const school=state.linked&&state.editable?GKStudyUI.schoolSummary():null
  const schoolName=safe(school?.name,20)
  const tail=/^•••• [0-9]{4}$/.test(school?.account)?school.account:''
  const local=GKLink.available&&!demo&&state.editable&&!state.linked&&state.status==='本机课表'
  const status=GKLink.canRetryRecord?.()?'学籍读取失败，可重试':local?(linkedTerm(state)?'切回已同步学期查看学籍':'同步课表后显示学籍资料'):state.status==='已同步'?'':state.status
  const studentNumber=!demo&&!broken&&state.linked&&state.editable&&/^(?!1[3-9][0-9]{9}$)[0-9]{8,13}$/.test(school?.studentNumber)?school.studentNumber:''
  const icon=index(user.icon,badges),tone=index(user.tone,colors)
  const [,glyph,symbol]=badges[icon]
  // Preserve field boundaries even with missing data or a middle dot inside a name.
  const [college,major,year,classLabel]=fields.slice(1).map(([key])=>user[key]||school?.[key]||'')
  const yearLabel=/^20\d{2}$/.test(year)?year+'级':year
  const guest=demo
  const action=guest?GKLink.available?'syncNow':'import':GKLink.available?'centerAccount':''
  const sub=guest?(GKLink.available?'同步课表后显示学籍资料':'导入个人课表'):local||college||major||yearLabel||classLabel?'':'东莞理工学院'
  const fallback=state.linked&&state.editable?(GKLink.homeReading?.()==='record'?'正在读取学籍…':'我的账号'):'i莞大'
  return {...item(guest?'欢迎使用 i莞大':user.name||schoolName||fallback,action,sub,tone,guest?(GKLink.available?'登录教务':'导入课表'):GKLink.available?'管理账号':''),
   rowKey:'profile-account',guest,status,stamp:state.stamp,accountTail:tail,studentNumber,
   college,major,yearLabel,classLabel,editAction:guest||state.editable?'centerEdit':'',
   customAvatar:!!icon||!!tone,glyph,symbol}
 }
 // Profile progress and the read-only historical report share one definition
 // of scheduled vs elapsed lessons, independent of attendance.
 let report=null,editing=null
 function historyTerms(){
  return db.terms.filter(a=>!GKLink.archived(a.id))
 }
 function semester(term=t,details=false){
  if(demo||broken)return null
  return GKSemester.build({term,items:term===t?items:undefined,stamp:now(),demo,terms:details?historyTerms():[]})
 }
 function termRow(r,detail=false){
  const week=r.state==='before'?'未开学 · 共 '+r.count+' 周':r.state==='after'?'已结束 · 共 '+r.count+' 周':'第 '+r.week+' / '+r.count+' 周'
  return {...item(r.title,detail?'':'terms',r.start+' — '+r.end,0,detail?'':'切换'),
   rowKey:detail?'report-summary':'profile-term',week,progress:r.progress,
   remaining:r.state==='after'?'学期结束':'剩余 '+r.remainingDays+' 天',reportAction:detail?'':'semesterReport'}
 }
 const termStats=(r,detail=false)=>({type:'stats',rowKey:detail?'report-stats':'profile-stats',
  choices:[['课程门数',r.courses],['计划课次',r.planned],['已过去',r.past],['剩余课次',r.remaining]].map(([title,n])=>({title,value:String(n)}))})
 function profile(){
  const r=semester()
  const rows=[account(),r?termRow(r):{...item('我的学期','terms',demo?'导入或新建个人课表':'管理本机课表',0,'管理'),rowKey:'profile-term'}]
  if(r)rows.push(termStats(r))
  const tools=GKLink.available?[
   ['教务同步','syncPanel',GKLink.brief().replace(/^已同步(?: · )?/,''),0],['桌面小组件','widget','',1],['通知设置','alerts','',2],['校园网站','campusLinks','',3]
  ]:[['导入课表','import'],['课程清单','find','',1],['调停课','changes','',2],['校园网站','campusLinks','',3]]
  rows.push(groupOf('tools','profile-tools','常用',tools))
  if(r)rows.push({...item('学期报告','semesterReport','课次分布、空闲时段与学期对比',3),rowKey:'profile-report'})
  rows.push(groupOf('commands','profile-settings','偏好与数据',[
   ['全局设置','settings','外观、启动页面与课表显示',3],
   ['数据与备份','dataTools','导入课表、备份学期与导出日历',1],
   ['隐私安全','centerPrivacy','个人资料与查询记录',2]
  ]),groupOf('commands','profile-links','应用',[
   ...(GKUpdate.available||window.GKNative?[['检查更新','version',GKUpdate.summary().replace('当前版本 '+GKUpdate.version,'').replace(' · '+GKUpdate.version,''),0]]:[]),
   ['关于i莞大','about','',0,'v'+GKUpdate.version]
  ]),{type:'note',rowKey:'profile-brand',title:'i莞大 · 让每一周都有安排'})
  return {title:'个人中心',sub:'',action:'',actionLabel:'',rows}
 }
 function accountPanel(){
  const a=account(),state=GKLink.accountState()
  const steps=[]
  if(GKLink.available){
   if(state.linked&&state.editable&&GKLink.canRetryRecord?.())steps.push(row('study:record','refresh-cw','重新读取学籍','更新个人中心的资料'))
   const linked=linkedTerm(state)
   if(linked)steps.push(row('terms','calendar-range','切回已同步学期',linked.title))
   else if(!state.linked)steps.push(row('syncNow','calendar-check',state.editable?'同步课表并查看学籍':'登录教务并同步',GKLink.brief()))
   if(GKLink.active())steps.push(row('centerReauth','refresh-cw','重新认证','重新打开学校登录页'))
   steps.push(row('centerSwitch','shuffle','切换账号','另存新账号的课表',2),
    row('syncOff','lock-keyhole','退出教务账号','退出学校登录，保留本机课表',4,'','danger'))
  }
  const summary=[GKLink.canRetryRecord?.()?'':a.status,a.accountTail].filter(Boolean).join('　')
  show('教务账号','<h3>'+E(a.title)+'</h3>'+(summary?'<p class="muted">'+E(summary)+'</p>':'')+
   (steps.length?group(steps.join('')):'')+'<p class="hint">学籍资料仅在当前会话中显示。完整学号只在个人中心显示，分享截图前请遮挡。</p>','centerAccount')
 }
 function edit(){
  const state=GKLink.accountState()
  if(!demo&&!state.editable)return toast('请先同步并确认当前账号。')
  const user=saved(state)
  editing={id:t.id,guest:demo,linked:state.linked}
  const dropdown=(key,label,options,n)=>'<label>'+label+'<select name="'+key+'">'+options.map((name,i)=>opt(i,name,index(n,options))).join('')+'</select></label>'
  const controls=dropdown('icon','头像图案',badges.map(a=>a[0]),user.icon)+dropdown('tone','头像配色',colors,user.tone)
  const fill=demo?'':fields.map(([key,label,max])=>txt(key,label,user[key]||'','选填',max,'autocomplete="off"')).join('')
  show(demo?'自定义头像':'编辑本机资料','<p class="muted">'+(demo?'访客头像只保存在这台设备。':'手动填写的资料只用于当前学期的个人中心，不会修改学校记录。留空时使用本次已查询的学籍信息。请勿填写学号和联系方式。')+'</p>'+
   form('centerForm',controls+fill,'保存到本机'),'centerEdit')
 }
 function submit(id,f){
  if(id!=='centerForm'||modal!=='centerEdit')return false
  const state=GKLink.accountState()
  if(!editing||editing.id!==t.id||editing.guest!==demo||editing.linked!==state.linked||!demo&&!state.editable)throw Error('当前账号已变化，请重新进入个人中心。')
  const profile={icon:index(f.icon,badges),tone:index(f.tone,colors)}
  if(!demo)for(const [key,label,max] of fields){
   const value=limitText(f[key],max).trim()
   if(value!==safe(value,max))throw Error('请检查'+label+'，不要填写学号、联系方式或凭据。')
   if(value)profile[key]=value
  }
  if(update(s=>{
   if(demo)s.centerAvatar=profile
   else s.centerProfiles=[...profiles(s).filter(p=>p?.id!==t.id&&s.terms.some(a=>a.id===p?.id)),{id:t.id,linked:state.linked,...profile}]
  }))finish('已保存到本机')
  return true
 }
 function privacy(){
  show('隐私安全',group(
   row('centerClearQueries','rotate-ccw','清除查询记录','清除本次成绩、考试与学籍查询，不移除日程',2)+
   row('centerRemove','trash-2','删除本机个人资料','移除所有学期手动填写的资料及自定义头像',4,'','danger'))+
   '<p class="hint">完整学号只在本人登录后的个人中心显示。清除查询记录也会清除首页和教务的学业摘要。</p>','centerPrivacy')
 }
 function policy(){
  show('隐私政策',
   readingCard('学校登录','账号、密码和验证码只在学校认证页填写。退出教务账号会清除本机的学校登录状态。','lock','lock')+
   readingCard('本机资料','姓名和学号来自当前会话的学籍卡，不写入备份。头像和自填资料仅在本机保存。切换账号或退出时清除自填资料，保留课表和日程。','user-round','person.crop.circle')+
   readingCard('学业摘要','上次核验的绩点、加权均分、学分和最近考试时间在本机最多保留 24 小时，用于启动时展示。更换账号、退出登录、登录失效或切换学期时清除。','clock','clock')+
   readingCard('查询与备份','已关联的当前学期会自动读取成绩、学业进度、考试和学籍卡。可从「隐私安全」清除查询记录。课表备份不含查询结果和首页摘要。','shield-check','checkmark.shield')+
   (window.GKNative?readingCard('课表壁纸','壁纸只保存在本机，分享课表、备份和小组件均不带照片。可在「课表样式 → 壁纸」中移除。','palette','paintpalette'):'')+
   readingCard('网络访问','查询和通知访问学校网站，检查更新访问发布服务。使用外部页面时适用其隐私政策。','external-link','safari'),'centerPolicy')
 }
 function metricRows(r){
  const facts=[['计划总节数',r.lessons+' 节'],['早课次数',r.early+' 次'],['最忙的一天',r.busyDay],['常去校区',r.campus],['常去教学楼',r.building]]
  const rows=[termRow(r,true),termStats(r,true),
   {type:'note',title:'课次按课表统计，已过去指计划结束时间已过，不能代表实际出勤。'},
   {type:'facts',rowKey:'report-facts',choices:facts.filter(x=>x[1]).map(([title,value])=>({title,value}))}]
  function bars(key,title,sub,data,label){
   if(!data.length)return
   const max=Math.max(1,...data.map(x=>x.count))
   rows.push({type:'figure',rowKey:'report-'+key,title,sub,choices:data.map((x,i)=>({
    title:label(x),value:x.count+' 次',sub:x.lessons+' 节'+(key==='courses'?' · '+fmt(x.share*100,1)+'%':''),
    count:x.count,lessons:x.lessons,progress:key==='courses'?x.share:x.count/max,tone:[0,5,3,1][i%4]
   }))})
  }
  function heat(key,title,sub,data,label){
   rows.push({type:'figure',rowKey:'report-'+key,title,sub,choices:data.map((load,i)=>({
    title:label(i),load,value:load.join(' · '),progress:0
   }))})
  }
  bars('weeks','每周课次','按开课周排列',r.weeks,x=>'第 '+x.week+' 周')
  bars('days','星期分布','各星期的计划课次',r.days,x=>'周'+DAYS[x.day-1])
  heat('heat','上课热力图','周一至周日 · 各节次上课次数',r.heat,i=>'第 '+(i+1)+' 节')
  heat('free','空闲时段','周一至周日 · 整段无课的周数',[0,1,2].map(i=>r.free.map(day=>day[i])),i=>['上午','下午','晚上'][i])
  bars('courses','课程分布','各门课占计划总节数的比例',r.distribution,x=>x.name)
  if(r.history.length>1)bars('history','学期对比','各学期的计划课次',r.history.map(x=>({...x,count:x.planned})),x=>x.title)
  rows.push({type:'primary',title:'分享匿名长图',action:'shareSemester'})
  return rows
 }
 function openReport(choice=null){
  if(demo||broken)return
  const list=historyTerms()
  if(!list.some(a=>a.id===t.id))list.unshift(t)
  const position=choice==null?list.findIndex(a=>a.id===t.id):Number(choice)
  if(!Number.isInteger(position)||!list[position])return
  const r=semester(list[position],true)
  if(!r)return toast('该学期暂无可用课表。')
  report={r,rows:metricRows(r)}
  const selector='<label>查看学期<select id="reportTerm">'+list.map((a,i)=>opt(i,a.title,position)).join('')+'</select></label>'
  show('学期报告',selector+(window.GKNative?'':reportHTML(report.rows)),'semesterReport')
 }
 function reportRows(){return report?.rows||[]}
 function dismiss(){report=null;editing=null}
 const majorServices=[
  ['课程成绩','study:grade','成绩与绩点分析',3],['等级考试','study:level','考试成绩与等级',2],
  ['教学大纲','outline','按课程与班级查找',1],['学业进度','study:completion','已修与未修学分',0]]
 const schoolGroups={
  get common(){return ['常用查询',[
   ['上课与考试',[['找教室','study:classroom'],['考试安排','study:exam'],['随堂考试','study:inclass'],['我的考勤','study:attendance']]],
   ['教学日历',[...(window.GKNative?[['校历与假期','calendarInfo']]:[]),['教学周次与调课','study:cal']]]
  ]]},
  classes:['教学查询',[
   ['教务查询',[['课表列表','study:list'],['授课安排','study:teach'],['教学计划','study:plan']]]
  ]],
  enrollment:['选课与申请',[
   ['选课',[['选课结果','study:result'],['选课中心','service:enroll'],['重修报名','service:repeat'],['免听申请','service:exempt']]],
   ['考试与成绩',[['缓考申请','service:delay'],['成绩认定','service:identify']]],
   ['辅修与微专业',[['辅修报名','service:minor'],['辅修计划','service:minorPlan'],['微专业报名','service:micro'],['微专业成绩','service:microScore']]]
  ]],
  graduation:['学籍与毕业',[
   ['学籍',[['学籍卡片','study:record'],['信息核对','study:verify'],['学籍异动','study:status'],['学业对比','study:comparison']]],
   ['毕业',[['毕业情况','study:progress'],['毕业核对','study:graduation'],['毕业结论','study:conclusion']]]
  ]],
  campus:['校园与实践',[
   ['学生服务',[['教务系统','service:home'],['个人信息','service:profile'],['修改密码','service:password'],['文档管理','service:docs']]],
   ['教学评价',[['学生评教','service:eval'],['过程评价','service:evalNow'],['满意度调查','service:survey']]],
   ['创新创业',[['项目管理','service:project'],['成员变更','service:members'],['项目变更','service:update'],['提交合同','service:contract']]]
  ]]
 }

 const plans=['学业规划','academic:plans','绩点试算、学期趋势与毕业预检',3]
 const directory=[
  ['常用查询','schoolGroup:common','教室、考试、考勤与校历',0],
  plans,
  ['教学查询','schoolGroup:classes','课表列表、授课安排与教学计划',1],
  ['选课与申请','schoolGroup:enrollment','选课、缓考、辅修与微专业',3],
  ['学籍与毕业','schoolGroup:graduation','学籍卡片、学业对比与毕业审核',2],
  ['校园与实践','schoolGroup:campus','教务系统、教学评价与创新创业',5]
 ]
 const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/\s/g,'')
 function matchesService(service,query){
  const text=normalize(service.slice(1).join(' ')+(GKServiceAliases[service[0]]||''))
  return query.normalize('NFKC').toLowerCase().trim().split(/\s+/).every(q=>text.includes(q))
 }
 function serviceResults(query='',category=''){
  if(!query.trim()&&!category)return GKSymbols.screen({rows:directory.map(x=>item(...x))}).rows.map(link).join('')
  // A portal label, short title and local synonym all resolve to one route.
  // The school page remains available from the relevant query's own controls.
  const index=new Map()
  for(const [id,section,group,title,,tone] of GKServices){
   if(category&&section!==category)continue
   const action=id==='schedule'?'tab:table':id==='reschedule'?'changes':GKStudy.kinds.includes(id)?'study:'+id:'service:'+id
   index.set(action,{title,words:[id,section,group,title],tone})
  }
  function register([title,action,keywords='',tone=0]){
   if(category&&!index.has(action))return
   const entry=index.get(action)||{words:[action],tone}
   entry.words.push(title,keywords)
   entry.title=title
   index.set(action,entry)
  }
  for(const group of Object.values(schoolGroups))for(const [,rows] of group[1])rows.forEach(register)
  majorServices.forEach(register)
  directory.forEach(([title,action,,tone])=>register([title,action,'',tone]))
  register(['课程成绩','study:grade','平均学分绩点 加权平均分'])
  register(['学业进度','study:completion','已修学分 毕业要求 培养方案'])
  // Search also links to the one place that owns each local tool.
  ;[
   ['本周概览','summaryPanel','周统计'],['学期课表','tab:table','周课表 日课表'],['课程与日程','find','课程清单 查课 无课表课程'],
   ['课程时间','bells','作息时间 上课时间'],['调停课','changes','调停课记录'],
   ['查空闲','free','空闲时间'],['我的学期','terms','学期管理 切换学期'],
   ['记考试','addExam','添加考试'],['数据与备份','dataTools','导入与备份 备份学期 导出日历 本地数据管理'],
   ...(GKLink.available?[['教务同步','syncPanel','同步课表']]:[])
  ].forEach(register)
  ;[
   ['学业规划','academic:plans','学业管理'],
   ['成绩分析','academic:analysis','平均学分绩点 加权均分 GPA'],
   ['绩点试算','academic:forecast','目标绩点 GPA试算 预测 模拟'],
   ['学期趋势','academic:history','历年成绩 绩点变化 绩点趋势'],
   ['毕业预检','academic:review','毕业学分 学分差距'],
   ['补考与重修','academic:risk','未通过 挂科 不及格 缓考'],
   ['课程考核','academic:assessment','考核方式 分项成绩'],
   ['教务公告','academic:notices','教务通知'],
   ['时间提醒','academic:remind','日历提醒'],
   ...(!demo?[['学期报告','semesterReport','课时统计 热力图 学期总结']]:[])
  ].forEach(register)
  const rows=[]
  for(const [action,{title,words,tone}] of index){
   if(matchesService(words,query))rows.push(item(title,action,action.startsWith('service:')?'学校办理':'应用内查看',tone))
  }
  return GKSymbols.screen({rows}).rows.map(link).join('')
 }

 function school(live){
  const context=GKStudyUI.academicContext()
  const stamp=now()
  // The home timeline owns exams and dated local reminders. School owns academic risk.
  const model=GKAcademics.build({...context,stamp,items:[],exams:[],demo:demo||broken,notices:[]})
  const hasScores=!!context.grades?.length
  const pending=({grade:'正在查询成绩',completion:'正在查询学业进度'})[GKLink.homeReading?.()]
  // Only the overview can use the saved aggregates. Actions, risk and
  // planning continue to receive complete, verified query responses.
  const preview=GKStudyUI.dashboardSnapshot?.(live||GKStudyUI.homeSnapshot?.()||{})
  const oldGrade=context.grades==null&&preview?.previousGrade
  const oldPlan=context.progress==null&&preview?.previousPlan
  // A local-only timetable can still have an explicit, complete school
  // query in this session. Share its summary with Home, never its raw rows.
  const local=!!preview&&!demo&&!broken&&GKLink.available&&GKLink.canAttach()&&!GKLink.entry(t.id)?.courseAt&&db.campus?.error!=='login'
  const manualGrade=local&&[preview?.earned,preview?.gpa,preview?.weighted].some(Number.isFinite)
  const manualPlan=local&&Number.isFinite(preview?.required)
  const useSummary=oldGrade||manualGrade
  const {gpa,weighted}=useSummary?preview:model
  const earned=useSummary?preview.earned:hasScores?model.earned:null
  const required=oldPlan||manualPlan?preview.required:model.required
  const ratio=required>0&&earned!=null?Math.min(1,earned/required):null
  const credit=fmt(earned)
  const previous=oldGrade||oldPlan
  const hint=previous?(pending?'上次结果 · 正在刷新':'上次结果'):manualGrade||manualPlan?'本次查询':pending||(hasScores?'按通过成绩统计学分':context.grades?'暂无已发布成绩':demo?'登录教务后查看':context.progress?'查询课程成绩后显示':'查询成绩和学业进度后显示')
  const partial=useSummary?preview.creditPartial:model.partial
  // Exams and notices live on Today. Keep only actionable grade risks here.
  const tasks=[]
  for(const item of model.items){
   if(item.action!=='academic:risk')continue
   const prior=tasks.find(t=>t.action===item.action)
   if(!prior)tasks.push({...item})
   else {prior.title='补考与重修';prior.sub='查看未通过与缓考记录';prior.value='查看'}
  }
  // Only completed personal grade reads can provide term-by-term performance.
  const series=(hasScores?GKAcademics.trend(context.grades):[]).filter(x=>Number.isFinite(x.gpa)).slice(-5)
  const points=series.map(x=>({title:x.term,sub:x.term.replace(/^(\d{4})-\d{4}-(\d+)$/,'$1·$2'),value:x.gpa.toFixed(3)}))
  const services=[
   ['找教室','study:classroom','',0],['考试安排','study:exam','',2],['我的考勤','study:attendance','',1],
   ['校历与假期',window.GKNative?'calendarInfo':'study:cal','',4],['选课与申请','schoolGroup:enrollment','',3],
   ['学籍与毕业','schoolGroup:graduation','',5],['更多服务','allServices','',0]]
  const rows=[{type:'stats',rowKey:'school-overview',title:'学业概览',
   sub:partial?(previous?'上次结果 · 仅计已知通过成绩':'已修仅计已知通过成绩'):hint,progress:ratio??-1,
   choices:[
    {title:'平均学分绩点',value:Number.isFinite(gpa)?gpa.toFixed(3):'—',action:'study:grade',glyph:'chart-column',symbol:'chart.bar'},
    {title:'加权平均分',value:fmt(weighted),action:'study:grade',glyph:'calculator',symbol:'function'},
    {title:'已修学分',value:credit,required:required>0?fmt(required):'',action:'study:completion',glyph:'goal',symbol:'target'}
   ]},
   ...(points.length>=2?[{type:'figure',rowKey:'school-trend',title:'绩点趋势',action:'academic:history',choices:points}]:[]),
   groupOf('tiles','school-major','学业管理',majorServices),
   groupOf('tiles','school-services','教务服务',services),
   ...(tasks.length?[{type:'commands',rowKey:'school-tasks',title:'近期事项',choices:tasks.map(x=>({type:'item',...x}))}]:[])]
  return {title:'教务',sub:'东莞理工学院',action:'allServices',actionLabel:'搜索教务服务',rows}
 }
 function routeGroup(key){
  if(!Object.hasOwn(schoolGroups,key))return
  const [title,groups]=schoolGroups[key]
  show(title,groups.map(([name,list])=>section(name)+group(list.map(([label,act],i)=>
   row(act,'book-open',label,act.startsWith('service:')?'学校办理':'',i)).join(''))).join(''),'schoolGroup')
 }
 function action(code){
  const [k,key]=code.split(':')
  if(!window.GKNative&&(k==='syllabus'||k.startsWith('outline'))){
   if(k==='outlineBack')window.gkBack()
   else if(window.GKOutline?.action(code))refreshOutline()
   return true
  }
  switch(k){
   case 'semesterReport':openReport();break
   case 'shareSemester':if(modal==='semesterReport'&&report)void GKSemester.share(report.r);break
   case 'centerAccount':accountPanel();break
   case 'centerEdit':edit();break
   case 'centerPrivacy':privacy();break
   case 'centerPolicy':policy();break
   case 'centerClearQueries':
    GKLink.skipHome();GKStudyUI.forget();finish('本次查询记录已清除');break
   case 'centerRemove':
    show('删除本机个人资料','<p>会删除所有学期的手动资料和头像。课表、日程与学校记录会保留。</p>'+
     '<div class="btns">'+btn('centerPrivacy','取消','secondary')+btn('centerRemoveConfirm','确认删除','primary danger')+'</div>','centerRemove');break
   case 'centerRemoveConfirm':
    if(modal==='centerRemove'&&update(s=>{delete s.centerProfiles;delete s.centerAvatar}))finish('已删除本机个人资料')
    break
   case 'centerSwitch':case 'centerReauth':{
    const switching=k==='centerSwitch'
    const name=switching?'切换账号':'重新认证'
    show(name,'<p class="muted">'+(switching?'会退出当前学校登录，清除查询记录与手动资料。原课表和日程留在本机，新账号的课表将单独保存。':
     '会退出当前学校登录，清除查询记录，再次打开学校登录页。只有确认同一账号后才会沿用原课表设置。')+'</p>'+
     btn('centerContinue',name,'primary block top')+btn('centerAccount','取消','text block'),k)
    break
   }
   case 'centerContinue':if(['centerSwitch','centerReauth'].includes(modal))GKLink.restartLogin(modal==='centerSwitch');break
   case 'schoolGroup':routeGroup(key);break
   case 'allServices':{
    show('全部服务',searchBox('allNativeServices','搜索教务功能')+'<div id="matchingServices">'+group(serviceResults())+'</div>','nativeServices')
    document.getElementById('allNativeServices').oninput=e=>{
     const html=serviceResults(e.target.value)
     document.getElementById('matchingServices').innerHTML=html?group(html):'<p class="hint">没有匹配的入口</p>'
    }
    break
   }
   case 'dataTools':show('数据与备份',group(
    row('pick','file-up','从文件导入','课表文件或 i莞大备份',5)+
    row('paste','clipboard-list','粘贴课表','从文字或表格导入',3)+
    (db.terms.length?row('backup','file-down','备份学期','保存全部学期到文件',1)+
     row('export','calendar-clock','导出日历','当前学期的课程与日程',5):''))+
    '<p class="hint">'+E(importLimits)+'。备份包含课表、日程和备注。</p>','dataTools');break
   default:return false
  }
  return true
 }
 function avatarField(field){
  if(!['icon','tone'].includes(field.name))return
  field.rowKey='avatar-'+field.name
  for(const c of field.choices){
   if(field.name==='tone')c.tone=+c.value
   else [c.glyph,c.symbol]=badges[+c.value].slice(1)
  }
 }
 // The browser reuses the exact descriptors consumed by both native clients.
 const link=x=>row(x.action,x.glyph,x.title,x.sub,x.tone,x.value?E(x.value):'')
 const links=g=>group(g.choices.map(link).join(''))
 const quick=g=>'<div class="quick profileTools">'+g.choices.map(x=>tile(x.action,x.glyph,x.title,x.tone)).join('')+'</div>'
 const totals=g=>'<div class="tally">'+g.choices.map(x=>'<span><strong>'+E(x.value)+'</strong><small>'+E(x.title)+'</small></span>').join('')+'</div>'
 function refreshOutline(){
  const search=document.getElementById('outlineQuery')
  if(window.GKNative||modal!=='outline'||!search)return
  const {rows}=GKSymbols.screen({rows:GKOutline.rows({type:'field',input:'search'})})
  search.hidden=!rows.some(r=>r.type==='field')
  const back=GKOutline.canBack()?btn('outlineBack',I('chevron-left',16)+'返回','text'):''
  const content=rows.map(r=>{
   switch(r.type){
    case 'heading':return section(r.title)
    case 'note':return '<p class="hint">'+E([r.title,r.sub].filter(Boolean).join(' · '))+'</p>'
    case 'facts':return group(r.choices.map(x=>'<p class="small">'+E(x.title)+'　'+E(x.value)+'</p>').join(''))
    case 'commands':case 'tools':return links(r)
    case 'item':case 'inline':return link(r)
    default:return ''
   }
  }).join('')
  document.getElementById('webOutline')?.remove()
  search.insertAdjacentHTML('afterend','<div id="webOutline">'+back+content+'</div>')
 }
 const progress=s=>'<div class="centerProgress"><span><b>'+E(s.week)+'</b><small>'+E(s.remaining)+'</small></span><progress max="1" aria-label="学期进度" value="'+s.progress+'"></progress></div>'
 function profilePage(){
  const model=GKSymbols.screen(profile()),[a,s]=model.rows
  const pick=key=>model.rows.find(x=>x.rowKey==='profile-'+key)
  const image=a.customAvatar?'<span class="profileIcon c'+a.tone+'">'+I(a.glyph,26)+'</span>':'<img width="49" height="49" alt="" src="icon-192.png">'
  const avatar=a.editAction?btn(a.editAction,image+I('pencil',13),'avatarEdit',a.guest?'编辑头像':'编辑个人资料'):image
  const info=[['学院',a.college],['专业',a.major],['年级',a.yearLabel],['班级',a.classLabel]]
   .filter(([,v])=>v).map(([label,v])=>'<div><dt>'+label+'</dt><dd>'+E(v)+'</dd></div>').join('')
  const details=info?'<dl class="centerFacts">'+info+'</dl>':''
  const meta=[a.status,a.studentNumber?'学号 '+a.studentNumber:a.accountTail,a.stamp].filter(Boolean)
  const status=meta.length?'<span class="centerStatus">'+meta.map(v=>'<span>'+E(v)+'</span>').join('')+'</span>':''
  const accountRow=avatar+btn(a.action,'<span class="grow"><b>'+E(a.title)+'</b>'+status+
   (a.sub?'<small>'+E(a.sub)+'</small>':'')+'</span><span class="profileLink">'+E(a.value)+I('chevron-right',14)+'</span>','profileAccount')
  const semesterRow=btn(s.action,I('calendar-days',19)+'<span class="grow"><b>'+E(s.title)+'</b><small>'+E(s.sub)+'</small></span>'+E(s.value)+I('chevron-down',15),'profileTerm')
  const stats=pick('stats'),report=pick('report')
  const reportCard=stats?'<div class="semesterStats">'+progress(s)+totals(stats)+'</div>':''
  return title(model.title,'')+'<div class="centerPage"><div class="box centerIdentity"><div class="row">'+accountRow+'</div>'+
   details+'</div>'+
   '<div class="box profileCard">'+semesterRow+reportCard+'</div><div class="centerQuick">'+quick(pick('tools'))+
   (report?group(link(report)):'')+'</div><div class="columns">'+['settings','links'].map(key=>{
    const g=pick(key)
    return '<section>'+section(g.title)+links(g)+'</section>'
   }).join('')+'</div><p class="hint central">'+E(pick('brand').title)+'</p></div>'
 }
 function trendHTML(row){
  if(!row)return ''
  const series=row.choices,values=series.map(x=>Number(x.value))
  const lo=Math.min(...values),hi=Math.max(...values),span=Math.max(.5,hi-lo)
  const points=values.map((v,i)=>[(i+.5)*300/values.length,35-(v-(lo+hi)/2)*46/span])
  const plot='<svg viewBox="0 0 300 70" aria-hidden="true"><path d="M0 12H300M0 35H300M0 58H300" stroke="currentColor" opacity=".1"/>'+
   '<polyline points="'+points.map(pair=>pair.join(',')).join(' ')+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'+
   points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="currentColor"/>').join('')+'</svg>'
  return btn(row.action,'<span class="spread"><b>'+E(row.title)+'</b>'+I('chevron-right',16)+'</span>'+plot+
   '<span class="trendTerms">'+series.map(c=>'<span><b>'+E(c.value)+'</b><small>'+E(c.sub)+'</small></span>').join('')+'</span>','trendPreview')
 }
 function overviewHTML(model){
  const [stats]=model.rows,req=stats.choices[2].required
  const summary=stats.choices.map(c=>btn(c.action,'<small>'+E(c.title)+'</small><strong>'+E(c.value)+'</strong>','academicStat')).join('')
  return '<div class="academicCard"><div class="spread"><b>'+E(stats.title)+'</b><small>'+E(stats.sub)+'</small></div>'+
   '<div class="academicStats">'+summary+'</div>'+(req?'<div class="planGoal">'+(stats.progress<0?'':'<progress aria-label="已修学分进度" max="1" value="'+stats.progress+'"></progress>')+'<small>毕业要求 '+E(req)+' 学分</small></div>':'')+
   '</div>'+trendHTML(model.rows.find(x=>x.rowKey==='school-trend'))
 }
 function refreshSchool(){
  const target=document.getElementById('academicOverview')
  if(!target)return
  const values=()=>Array.from(target.querySelectorAll('.academicStat strong'))
  const previous=values().map(x=>x.textContent)
  const model=GKSymbols.screen(school()),tasks=model.rows.find(x=>x.rowKey==='school-tasks')
  target.innerHTML=overviewHTML(model)
  const box=document.getElementById('academicTasks')
  if(box)box.innerHTML=tasks?section(tasks.title)+links(tasks):''
  if(!previous.length||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return
  values().forEach((el,i)=>{
   if(previous[i]!==el.textContent)el.animate?.([{opacity:.74,transform:'translateY(2px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.22,.72,.2,1)'})
  })
 }
 function schoolPage(){
  const model=GKSymbols.screen(school())
  const grid=model.rows.filter(x=>x.type==='tiles').map(g=>section(g.title)+'<div class="officeGrid">'+g.choices.map(c=>btn(c.action,badge(c.glyph,c.tone)+'<span>'+E(c.title)+'</span>','officeItem')).join('')+'</div>').join('')
  const tasks=model.rows.find(x=>x.rowKey==='school-tasks')
  return title(model.title,model.sub,ib(model.action,'search',model.actionLabel))+'<div id="studyHome" class="centerPage">'+
   '<div id="academicOverview">'+overviewHTML(model)+'</div><div class="schoolTools">'+grid+'<div id="academicTasks">'+(tasks?section(tasks.title)+links(tasks):'')+'</div></div></div>'
 }
 function reportHTML(rows){
  const [s,stats,disclaimer,facts]=rows
  const stat=group('<div class="reportFacts">'+facts.choices.map(x=>'<span>'+E(x.title)+'</span><b>'+E(x.value)+'</b>').join('')+'</div>')
  const figures=rows.filter(x=>x.type==='figure').map(g=>{
   const head=section(g.title)+'<p class="hint">'+E(g.sub)+'</p>'
   if(g.choices[0].load){
    const max=Math.max(1,...g.choices.flatMap(x=>x.load))
    return head+'<table class="reportHeat"><thead><tr><th>时段</th>'+Array.from(DAYS,n=>'<th scope="col">周'+n+'</th>').join('')+
     '</tr></thead><tbody>'+g.choices.map(x=>'<tr><th scope="row">'+x.title+'</th>'+x.load.map(n=>'<td style="--heat:'+n/max+'">'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
   }
   return head+'<div class="analysisChart">'+g.choices.map(x=>'<div><b>'+E(x.title)+'</b><small>'+E(x.sub)+'</small><progress aria-label="'+E(x.title)+'" max="1" value="'+x.progress+'"></progress><strong>'+E(x.value)+'</strong></div>').join('')+'</div>'
  }).join('')
  return '<section class="semesterSheet"><div class="box"><h3>'+E(s.title)+'</h3><small>'+E(s.sub)+'</small>'+progress(s)+totals(stats)+'</div>'+
   '<p class="hint">'+E(disclaimer.title)+'</p>'+stat+figures+btn('shareSemester',I('share-2',17)+'分享匿名长图','primary block top')+'</section>'
 }
 return {action,submit,profile,school,profilePage,schoolPage,schoolGroups,refreshSchool,refreshOutline,serviceResults,avatarField,limitText,
  openReport,reportRows,dismiss}
})()
