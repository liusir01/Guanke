'use strict'
// Both views use display models. No school credentials, user IDs or URLs are
// passed to controls. Build lazily after the application has selected a term.
window.GKCenters=(()=>{
 const item=(title,action,sub='',tone=0,value='')=>({type:'item',title,action,sub,tone,value})
 const groupOf=(type,rowKey,title,choices)=>({type,rowKey,title,choices:choices.map(args=>item(...args))})
 const fmt=(n,d=2)=>Number.isFinite(n)?String(Number(n.toFixed(d))):'—'
 const profiles=state=>Array.isArray(state.centerProfiles)?state.centerProfiles:[]
 const fields=[['name','姓名或昵称',20],['college','学院',36],['major','专业',36],['year','年级',12],['group','班级',32]]
 const badges=[
  ['莞课','user-round','person.crop.circle'],['晴空','sun','sun.max.fill'],['星光','star','star.fill'],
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
 function account(){
  const state=GKLink.accountState(),user=saved(state)
  const school=state.linked?GKStudyUI.schoolSummary():null
  const icon=index(user.icon,badges),tone=index(user.tone,colors)
  const [,glyph,symbol]=badges[icon]
  const parts=fields.slice(1).map(([key])=>user[key]||school?.[key]).filter(Boolean)
  const guest=demo
  const action=guest?GKLink.available?'syncNow':'import':'centerAccount'
  const sub=guest?(GKLink.available?'同步课表与调停课':'导入个人课表'):[...new Set(parts)].join(' · ')||'东莞理工学院'
  return {...item(guest?'欢迎使用莞课':user.name||'莞课',action,sub,tone,guest?(GKLink.available?'登录教务':'导入课表'):'管理账号'),
   rowKey:'profile-account',guest,status:state.status,stamp:state.stamp,editAction:guest||state.editable?'centerEdit':'',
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
   ['教务同步','syncPanel',GKLink.brief(),0],['桌面小组件','widget','',1],['通知设置','alerts','',2],['校园网站','campusLinks','',3]
  ]:[['导入课表','import'],['课程清单','find','',1],['调停课','changes','',2],['校园网站','campusLinks','',3]]
  rows.push(groupOf('tools','profile-tools','常用',tools))
  if(r)rows.push({...item('学期报告','semesterReport','课次分布、空闲时段与学期对比',3),rowKey:'profile-report'})
  rows.push(groupOf('commands','profile-settings','偏好与数据',[
   ['全局设置','settings',window.GKNative?'外观、启动页面与课表样式':'外观、启动页面与课表显示',3],['课程时间','bells','上课与下课时间',0],
   ['备份恢复','dataTools','导出或导入课表',1],['导出日历','export','课程与日程',5],
   ['隐私安全','centerPrivacy','个人资料与查询记录',2],['本地数据管理','centerData','学期、课程与调停课',0]
  ]),groupOf('commands','profile-links','更多',[
   ...(GKUpdate.available||window.GKNative?[['检查更新','version',GKUpdate.summary(),0]]:[]),['版本记录','aboutLog','',3],['反馈问题','aboutFeedback','',2],
   ['GitHub','aboutGitHub','',5],['莞课官网','aboutSite','',1],['隐私政策','centerPolicy','',3],['关于莞课','about','版本 '+GKUpdate.version,0]
  ]),{type:'note',rowKey:'profile-brand',title:'莞课 · 让每一周都有安排'})
  return {title:'个人中心',sub:'',action:'',actionLabel:'',rows}
 }
 function accountPanel(){
  const a=account(),state=GKLink.accountState()
  const steps=[]
  if(a.editAction)steps.push(row('centerEdit','pencil','编辑本机资料','头像、姓名与学籍信息',3))
  if(GKLink.available){
   if(!state.linked)steps.push(row('syncNow','calendar-check','登录教务并同步',GKLink.brief()))
   steps.push(row('study:record','contact','查看学籍卡片','仅查询学校可显示的资料',1),
    row('service:profile','user-round','学校个人信息','在教务系统中查看或修改',5))
   if(GKLink.active())steps.push(row('centerReauth','refresh-cw','重新认证','重新打开学校登录页'))
   steps.push(row('centerSwitch','shuffle','切换账号','另存新账号的课表',2),
    row('syncOff','lock-keyhole','退出教务账号','退出学校登录，保留本机课表',4,'','danger'))
  }
  show('教务账号','<h3>'+E(a.title)+'</h3><p class="muted">'+E([a.sub,a.status,a.stamp].filter(Boolean).join(' · '))+'</p>'+
   (steps.length?group(steps.join('')):'')+'<p class="hint">连接状态来自本机同步记录。学校登录是否有效，以学校页面为准。</p>','centerAccount')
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
  show('隐私安全',group((!demo?row('centerAccount','user-round','教务账号',GKLink.accountState().status):'')+
   row('centerPolicy','shield','隐私政策','账号、课表与查询数据',3)+row('centerClearQueries','rotate-ccw','清除查询记录','清除本次成绩、考试与学籍查询，不移除日程',2)+
   row('centerRemove','trash-2','删除本机个人资料','移除所有学期手动填写的资料及自定义头像',4,'','danger'))+
   '<p class="hint">学号不收集、不显示。分享课表或备份前请检查课程、地点和备注。</p>','centerPrivacy')
 }
 function policy(){
  show('隐私政策',section('学校登录')+'<p class="muted">账号、密码和验证码由学校登录页处理。莞课不会读取登录表单或学号。退出教务账号会清理本机学校登录状态。</p>'+
   section('本机资料')+'<p class="muted">只有主动保存的头像和自填资料会留在本机。学籍卡片、成绩与考试查询暂存在当前会话，可随时清除。切换账号或退出时会移除自填个人资料，保留本机课表与已保存的日程。</p>'+
   section('备份与分享')+'<p class="muted">课表备份、日历和图片为明文文件。课表备份包含课程、日程与备注，不含个人中心资料。请自行选择接收方并核对分享内容。</p>'+
   (window.GKNative?section('课表壁纸')+'<p class="muted">壁纸只保存在这台设备。分享课表、备份和小组件都不会带上照片。可在「课表样式 → 壁纸」中移除。</p>':'')+
   section('联网功能')+'<p class="muted">教务查询、公告和更新会访问相应的学校或发布服务。外部页面遵循对应网站的隐私政策。</p>'+row('centerPrivacy','shield-check','管理本机隐私'),'centerPolicy')
 }
 function localData(){
  show('本地数据管理','<p class="hint">本机共有 '+db.terms.length+' 个个人学期。移除课表前请先备份。</p>'+
   group(row('terms','calendar-range','管理学期','切换、编辑或移除本机课表')+row('import','file-spreadsheet','导入课表','文件、备份或文字',1)+
   (!demo?row('find','search','课程与日程','',3)+row('notes','notebook-text','无课表课程','',5)+row('changes','rotate-ccw','调停课记录','',2)+
   row('weekImage','share-2','分享本周课表','第 '+w+' 周',0):'')),'centerData')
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
  const schoolGroups={
  classes:['课表工具',[
   ['我的课表',[['课程清单','find'],['本周概览','summaryPanel'],['作息时间','bells'],['教学日历','study:cal']]],
   ['课表管理',[['调停课','changes'],['查空闲','free'],['学期管理','terms'],['记考试','addExam']]],
   ['教学安排',[['课表列表','study:list'],['授课安排','study:teach'],['随堂考试','study:inclass'],['教学计划','study:plan']]]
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
  campus:['更多服务',[
   ['学生服务',[['教务系统','service:home'],['个人信息','service:profile'],['修改密码','service:password'],['文档管理','service:docs']]],
   ['教学评价',[['学生评教','service:eval'],['过程评价','service:evalNow'],['满意度调查','service:survey']]],
   ['创新创业',[['项目管理','service:project'],['成员变更','service:members'],['项目变更','service:update'],['提交合同','service:contract']]]
  ]]
 }

 const aliases={
  grade:'GPA 绩点 均分 总评 分项 学分绩点 成绩分析 挂科 分数',level:'四六级 英语四级 英语六级 CET4 CET6 计算机等级 普通话',
  exam:'考场 座位 考试时间 期末考',inclass:'随堂考 测验',attendance:'点名 签到 旷课 缺勤 迟到 请假',
  classroom:'空教室 找教室 自习室 自习',cal:'校历 周次 开学 放假 假期',completion:'学分 学业进度 剩余学分 毕业要求',
  comparison:'培养方案 对比 学业差距',plan:'培养计划',schedule:'同步 个人课表',reschedule:'调课 停课 补课',
  record:'学籍卡 学院 班级 年级',profile:'资料 姓名 联系方式',password:'改密',enroll:'抢课 选修 报名',
  eval:'评教 教评 教师评价',evalNow:'过程评教',delay:'延期考试',repeat:'补考 重读',docs:'文件',home:'教务系统 官网'
 }
 function matchesService(service,query){
  const text=(service.slice(1,4).join(' ')+(aliases[service[0]]||'')).normalize('NFKC').toLowerCase().replace(/\s/g,'')
  return query.normalize('NFKC').toLowerCase().trim().split(/\s+/).every(q=>text.includes(q))
 }
 function localSearch(query){
  if(!query.trim())return ''
  const options=[
   ['outline','教学大纲','课程大纲 考核方式 课程要求'],
   ['academic:plans','学业规划','学业管理'],
   ['academic:analysis','成绩分析','平均学分绩点 加权均分 GPA'],
   ['academic:forecast','绩点试算','目标绩点 GPA试算 预测 模拟'],
   ['academic:history','学期趋势','历年成绩 绩点变化'],
   ['academic:review','毕业预检','毕业学分 学分差距'],
   ['academic:risk','补考与重修','未通过 挂科 不及格 缓考'],
   ['academic:assessment','课程考核','考核方式 分项成绩'],
   ['academic:notices','教务公告','教务通知'],
   ['academic:remind','时间提醒','日历提醒'],
   ['free','查空闲','空闲节次 没课'],
   ...(!demo?[['semesterReport','学期报告','课时统计 热力图 学期总结']]:[])
  ]
  const rows=options.filter(o=>matchesService(o,query)).map(([action,title])=>item(title,action,'应用内查看'))
  return GKSymbols.screen({rows}).rows.map(link).join('')
 }
 function school(){
  const context=GKStudyUI.academicContext()
  const stamp=now()
  const model=GKAcademics.build({...context,stamp,items:demo?[]:items,demo:demo||broken})
  const when=context.updatedAt&&now(context.updatedAt)
  const credit=model.earned==null&&model.required==null?'—':[fmt(model.earned),fmt(model.required)].join(' / ')
  const rows=[{type:'stats',rowKey:'school-overview',title:'学业概览',
   sub:(model.partial?'已修仅计已知通过成绩':when?'已修按通过成绩统计':'查询成绩和学业进度后显示')+(when?' · '+md(when.date)+' '+when.time:''),progress:model.ratio??-1,
   choices:[
    {title:'平均学分绩点',value:fmt(model.gpa,3),action:'academic:analysis',glyph:'chart-column',symbol:'chart.bar'},
    {title:'加权均分',value:fmt(model.weighted),action:'academic:analysis',glyph:'calculator',symbol:'function'},
    {title:'学分进度',value:credit,action:'study:completion',glyph:'goal',symbol:'target'}
   ]},
   {...item('学业规划','academic:plans','学业趋势、课程试算与提醒',3),rowKey:'school-plans'},
   {type:'commands',rowKey:'school-tasks',title:'近期事项',sub:model.items.length?'':'暂无可显示的近期事项',choices:model.items.map(x=>({type:'item',...x}))},
   groupOf('tiles','school-major','学业管理',[
    ['课程成绩','study:grade','成绩与绩点分析',3],['等级考试','study:level','考试成绩与等级',2],
    ['教学大纲','outline','按课程与班级查找',1],['学业进度','study:completion','已修与未修学分',0]]),
   groupOf('tools','school-common','常用查询',[
    ['找教室','study:classroom','',5],['考试安排','study:exam','',2],['我的考勤','study:attendance','',1],
    ['校历与假期',window.GKNative?'calendarInfo':'study:cal','',3]]),
   groupOf('tools','school-business','教务办理',Object.entries(schoolGroups).map(([key,[name]],i)=>[name,'schoolGroup:'+key,'',i]))]
  return {title:'教务',sub:'东莞理工学院',action:'allServices',actionLabel:'搜索',rows}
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
   case 'centerData':localData();break
   case 'centerClearQueries':
    GKLink.skipHome();GKStudyUI.forget();finish('本次查询记录已清除');break
   case 'centerRemove':
    show('删除本机个人资料','<p>会删除所有学期的手动资料和头像。课表、日程与学校记录会保留。</p>'+
     btn('centerRemoveConfirm','确认删除','primary danger block top')+btn('centerPrivacy','取消','text block'),'centerRemove');break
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
   case 'allServices':document.getElementById('serviceSearch')?.focus();break
   case 'dataTools':show('备份与恢复',group(row('backup','file-down','备份学期','保存到文件',1)+row('import','file-up','恢复课表','从备份或表格导入',5))+
    '<p class="hint">备份含课表、日程和备注，请妥善保管。</p>','dataTools');break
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
  const accountRow=avatar+btn(a.action,'<span class="grow"><b>'+E(a.title)+'</b><small>'+E(a.sub)+'</small></span><span class="profileLink">'+E(a.value)+I('chevron-right',14)+'</span>','profileAccount')
  const semesterRow=btn(s.action,I('calendar-days',19)+'<span class="grow"><b>'+E(s.title)+'</b><small>'+E(s.sub)+'</small></span>'+E(s.value)+I('chevron-down',15),'profileTerm')
  const stats=pick('stats'),report=pick('report')
  const reportCard=stats?btn(s.reportAction,progress(s)+totals(stats),'semesterStats','查看学期报告，'+s.week+'，'+s.remaining):''
  return title(model.title,'')+'<div class="centerPage"><div class="box centerIdentity"><div class="row">'+accountRow+'</div>'+
   '<div class="centerStatus">'+I('shield-check',16)+E([a.status,a.stamp].filter(Boolean).join(' · '))+'</div></div>'+
   '<div class="box profileCard">'+semesterRow+reportCard+'</div><div class="centerQuick">'+quick(pick('tools'))+
   (report?group(link(report)):'')+'</div><div class="columns">'+['settings','links'].map(key=>{
    const g=pick(key)
    return '<section>'+section(g.title)+links(g)+'</section>'
   }).join('')+'</div><p class="hint central">'+E(pick('brand').title)+'</p></div>'
 }
 function overviewHTML(model){
  const [stats,plans,tasks]=model.rows
  const summary=stats.choices.map(c=>btn(c.action,'<strong>'+E(c.value)+'</strong><small>'+E(c.title)+'</small>','academicStat')).join('')
  return '<div class="box academicCard"><div class="spread"><b>'+E(stats.title)+'</b><small>'+E(stats.sub)+'</small></div>'+
   '<div class="academicStats">'+summary+'</div>'+(stats.progress<0?'':'<progress aria-label="已修学分进度" max="1" value="'+stats.progress+'"></progress>')+
   link(plans)+'</div>'+section(tasks.title)+(tasks.choices.length?links(tasks):'<div class="box emptyTasks">'+I('calendar-check',18)+E(tasks.sub)+'</div>')
 }
 function refreshSchool(){
  const target=document.getElementById('academicOverview')
  if(target)target.innerHTML=overviewHTML(GKSymbols.screen(school()))
 }
 function schoolPage(){
  const model=GKSymbols.screen(school())
  return title(model.title,model.sub)+searchBox('serviceSearch','搜索成绩、空教室、评教等')+
   '<div id="serviceList"></div><div id="studyHome" class="centerPage">'+
   '<div id="academicOverview">'+overviewHTML(model)+'</div><div class="schoolTools">'+model.rows.slice(3).map(g=>
    section(g.title)+(g.type==='tiles'?divCards(g.choices.map(x=>[x.action,x.glyph,x.title,x.sub,x.tone])):quick(g))).join('')+
   (GKLink.available?group(row('syncPanel','folder-sync','教务同步',GKLink.brief(),0)):'')+'</div></div>'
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
 return {action,submit,profile,school,profilePage,schoolPage,schoolGroups,refreshSchool,refreshOutline,matchesService,localSearch,avatarField,limitText,
  openReport,reportRows,dismiss}
})()
