'use strict'
// Only verified, complete query results and the user's own calendar are
// inputs here. Never trigger a school query, write a grade or submit a form.
;(function(root){
 const node=typeof module!=='undefined'
 const K=node?require('./core.js'):root.K
 const S=node?require('./study.js'):root.GKStudy
 const {num}=S
 const fmt=(v,n=2)=>Number.isFinite(v)?String(+v.toFixed(n)):'—'
 const norm=v=>String(v??'').normalize('NFKC').replace(/\s+/g,'').trim()
 const list=v=>Array.isArray(v)?v:[]
 const ready=v=>Array.isArray(v)&&v.length>0
 const byScreen=new WeakMap()
 function performanceOf(grades){
  if(!ready(grades))return null
  if(!byScreen.has(grades))byScreen.set(grades,{...S.gradeProfiles(grades),credits:S.creditSummary(grades)})
  return byScreen.get(grades)
 }
 function requirements(progress,grades){
  const records=list(progress)
  const row=S.planTotal(records)
  const {earned,partial}=performanceOf(grades)?.credits??S.creditSummary(grades)
  const required=num(row?.need)||null
  const gap=!partial&&required!=null&&earned!=null?Math.max(0,required-earned):null
  const ratio=required>0&&earned!=null?Math.min(1,earned/required):null
  const groups=[]
  for(const r of records){
   if(!r.name||S.isPlanTotal(r.name))continue
   const need=num(r.need),got=num(r.got),left=num(r.left),taking=num(r.taking)
   const missing=left??(need!=null&&got!=null?Math.max(0,need-got):null)
   if(missing>0)groups.push({name:r.name,missing,taking,need,got,specified:left!=null})
  }
  return {earned,required,ratio,gap,partial,groups}
 }
 function retakes(grades){
  const profile=performanceOf(grades)
  if(profile?.risks)return profile.risks
  const output={failed:[],history:[],delayed:[],unknown:[]}
  const seen=new Set()
  for(const e of profile?.all.entries||[]){
   const r=e.row,meta=norm([r.examType,r.flag].join(' ')),mark=norm(r.score)
   const state=S.gradeState(r)
   if(state==='invalid')continue
   if(/缓考/.test(meta+mark)&&state!=='passed'&&state!=='failed'){output.delayed.push(r);continue}
   if(state==='pending')continue
   // Before 2026 an otherwise passing repeat can legitimately carry zero points.
   if(state==='failed'){
    const key=JSON.stringify([r.code,r.name,r.term,mark,meta])
    if(!seen.has(key)){seen.add(key);output.failed.push(r)}
   }else if(/补考|重修|重考/.test(meta))output.history.push(r)
   else if(e.points===0&&e.mark==null&&state!=='passed')output.unknown.push(r)
  }
  if(profile)profile.risks=output
  return output
 }
 function trend(grades){
  const profile=performanceOf(grades)
  if(!profile)return []
  if(profile.trend)return profile.trend
  // Different exports of one term can use "第一学期" and "-1". Combine
  // eligible course entries, never average already rounded term GPAs.
  const labels=new Map()
  const terms=S.gradeGroups(profile.all.entries,e=>{
   const title=String(e.row.term||'').trim()
   const text=norm(title)
   if(/^(?:[-—/]*|未注明学期|全部(?:学期)?|未知|暂无)$/.test(text))return ''
   const m=text.match(/^(20\d\d)[-~至—](20\d\d)(?:学年度?)?[-_/第]?([12一二春秋])(?:季)?(?:学期)?$/)
   const key=m&&+m[1]+1===+m[2]?m[1]+'-'+m[2]+'-'+(/[1一秋]/.test(m[3])?'1':'2'):text
   if(!labels.has(key))labels.set(key,title)
   return key
  })
  profile.trend=terms.filter(x=>x.title&&(x.gpa!=null||x.weighted!=null))
   .sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true}))
   .map(x=>({term:labels.get(x.title),gpa:x.gpa,weighted:x.weighted,average:x.average,points:x.pointCredits,credits:x.markCredits}))
  return profile.trend
 }
 // DGUT undergraduate regulations, articles 26–27. For published results,
 // keep the original points, including 0. This is optional future modelling.
 function prospective(score,mode='normal'){
  if(!Number.isFinite(score)||score<0||score>100||!['normal','through25','from26'].includes(mode))return null
  if(score<60||mode==='through25')return 0
  if(mode==='from26')return 1
  return (score-50)/10
 }
 function forecast({grades,target,credits,score=null,mode='normal'}){
  const p=performanceOf(grades)?.all
  if(!p||!(p.pointCredits>0)||!Number.isFinite(p.gpa))return null
  if(!Number.isFinite(credits)||credits<=0||credits>500||!Number.isFinite(target)||target<0||target>5)return null
  const points=score==null?null:prospective(score,mode)
  if(score!=null&&points==null)return null
  const total=p.pointCredits+credits,base=p.total
  const need=(total*target-base)/credits
  const cap=prospective(100,mode)
  if(cap==null)return null
  const max=(base+credits*cap)/total
  return {gpa:p.gpa,current:p.pointCredits,goal:target,need:Math.max(0,need),possible:max+1e-10>=target,
   max,cap,future:points!=null?(base+credits*points)/total:null,points}
 }
 function build({grades,progress,exams,updatedAt,stamp=K.now(),items=[],demo=false,notices}={}){
  if(demo){grades=progress=exams=updatedAt=null;items=[]}
  const summary=performanceOf(grades)?.all
  const {earned,required,ratio,partial}=requirements(progress,grades)
  const events=[],seen=new Set()
  const add=(priority,key,title,sub,value,action,tone,glyph,symbol)=>{
   events.push({priority,key,title,sub,value,action,tone,glyph,symbol})
  }
  const when=x=>x.date+' '+x.begin
  for(const event of [...list(exams),...list(items).filter(x=>x.event&&(x.kind==='考试'||/选课|评教|补考|重修|缓考|报名|缴费|教务/.test(x.name)))]){
   if(!K.validDate(event.date)||!event.name||!event.begin||!event.end)continue
   const days=K.diff(event.date,stamp.date)
   if(days<0||days>30||(!days&&event.end<=stamp.time))continue
   const key=JSON.stringify([event.date,event.begin,event.name])
   if(seen.has(key))continue
   seen.add(key)
   const state=days===0?(event.begin<=stamp.time?'进行中':'今天'):days===1?'明天':days+' 天后'
   const destination=event.event?'detail:'+event.key:event.source==='inclass'?'study:inclass':'study:exam'
   const type=event.kind||'考试'
   add(days<3?0:days<8?2:4,when(event),event.name,
    [type,K.md(event.date)+' '+event.begin,event.room].filter(Boolean).join(' · '),state,destination,2,'calendar-clock','calendar.badge.clock')
  }
  const risks=retakes(grades)
  if(risks.failed.length)add(1,'','有未通过的成绩记录','核对补考、重修和后续成绩',risks.failed.length+' 条','academic:risk',4,'circle-alert','exclamationmark.circle')
  if(risks.delayed.length)add(2,'','缓考记录','核对时间和考试安排',risks.delayed.length+' 条','academic:risk',2,'clock','clock')
  const bulletins=notices??root.GKNotices?.office?.()??[]
  for(const n of list(bulletins)){
   if(n.source!=='教务'||!K.validDate(n.date))continue
   const days=K.diff(stamp.date,n.date)
   if(days<0||days>21||!/选课|评教|重修|补考|缓考|考试安排|报名|毕业审核|专业分流|转专业|重考|考务|教学评价|成绩复核|学籍/.test(n.title))continue
   add(days<=3?3:6,String(99999999-Number(n.date.replaceAll('-',''))),n.title,'教务部公告 · '+K.md(n.date),'查看','academic:notices',1,'bell','bell')
   break
  }
  if(ready(grades)&&Number.isFinite(updatedAt)&&updatedAt>0){
   const at=K.now(updatedAt)
   if(at.date===stamp.date&&at.time<=stamp.time)
    add(5,'','课程成绩已查询',at.time+' 读取 · '+grades.length+' 条记录','分析','academic:analysis',3,'chart-column','chart.bar')
  }
  events.sort((a,b)=>a.priority-b.priority||a.key.localeCompare(b.key))
  return {gpa:summary?.gpa??null,weighted:summary?.weighted??null,earned,required,ratio,partial,
   items:events.slice(0,3).map(({key,priority,...entry})=>entry)}
 }
 function figure(key){
  if(!['academic-gpa','academic-average'].includes(key))return null
  const grades=GKStudyUI.academicContext().grades
  const gpa=key==='academic-gpa',limit=gpa?5:100
  const choices=trend(grades).map(x=>{
   const n=gpa?x.gpa:x.weighted
   return {title:x.term,value:fmt(n,gpa?3:2),progress:n==null?0:Math.min(1,n/limit),tone:gpa?0:1}
  })
  if(!choices.length)return null
  return {type:'figure',rowKey:key,title:gpa?'平均学分绩点':'加权均分',sub:gpa?'按有效学分加权':'仅含百分制成绩',choices}
 }
 function timeline(key){
  const f=figure(key)
  if(!f)return ''
  if(root.GKNative)return '<div class="studyGraph" data-graph="'+key+'"></div>'
  return section(f.title)+f.choices.map(x=>'<div class="box"><div class="spread"><b>'+E(x.title)+'</b><strong>'+E(x.value)+'</strong></div><progress max="1" value="'+x.progress+'"></progress></div>').join('')
 }
 const hint=s=>'<p class="hint">'+E(s)+'</p>'
 const metric=pairs=>'<div class="studyStats">'+pairs.map(([k,v])=>'<div><b>'+E(v)+'</b><small>'+E(k)+'</small></div>').join('')+'</div>'
 const link=(id,icon,title,sub,tone=0)=>group(row(id,icon,title,sub,tone))
 const titleMap={plans:'学业规划',risk:'需关注的成绩',review:'毕业预检',history:'学期趋势',forecast:'绩点试算',assessment:'课程考核',notices:'教务公告',remind:'时间提醒'}
 function page(kind,content){
  const back=kind==='plans'||modal==='study'||window.GKPanelTrail?.from('study')?'':btn('academic:plans',I('chevron-left',17)+'学业规划','text')
  show(titleMap[kind],'<section class="study">'+back+content+'</section>','academic'+kind[0].toUpperCase()+kind.slice(1))
 }
 const gradePrompt=()=>link('study:grade','chart-column','查询课程成绩','读取成绩后再查看这项分析。')
 const progressPrompt=()=>link('study:completion','goal','查询学业进度','使用学校当前培养方案的学分要求。')
 function plans(){
  const {grades,progress}=GKStudyUI.academicContext()
  const r=requirements(progress,grades),flags=retakes(grades)
  let summary=''
  if(r.gap!=null||ready(grades))summary=metric([['学分差额',fmt(r.gap)],['未通过记录',ready(grades)?String(flags.failed.length):'—']])
  page('plans',summary+
   actionGrid('academic-goals',[['academic:forecast','calculator','绩点试算',0],['academic:history','chart-column','学期趋势',1],
    ['academic:review','graduation-cap','毕业预检',3],['academic:risk','clipboard-list','补考与重修',2]])+
   section('课程与提醒')+
   group(row('academic:assessment','library','课程考核','查教学大纲与分项成绩',5)+
    row('academic:notices','bell','教务公告','选课、评教与考试安排',0)+
    row('academic:remind','calendar-plus','时间提醒','把确认过的时间加入日历',1)))
 }
 function history(){
  const {grades}=GKStudyUI.academicContext()
  if(!ready(grades))return page('history',gradePrompt())
  const terms=trend(grades)
  if(!terms.length)return page('history',hint('现有成绩缺少可按学期比较的有效记录。')+link('academic:analysis','chart-column','查看成绩分析','核对参与统计的课程'))
  const info=terms.length===1?'目前只有一个学期可统计。':'按学期排列，缺少有效数据的项目显示横线。'
  page('history',hint(info)+timeline('academic-gpa')+timeline('academic-average')+
   section('学期明细')+terms.map(x=>'<article class="studyCard"><h3>'+E(x.term)+'</h3>'+
    metric([['算术均分',fmt(x.average)],['绩点学分',fmt(x.points)],['均分学分',fmt(x.credits)]])+'</article>').join('')+
    link('academic:analysis','chart-column','查看课程分析','按课程属性和学期筛选'))
 }
 function review(){
  const {progress,grades}=GKStudyUI.academicContext()
  const r=requirements(progress,grades)
  let body=hint('仅供参考，以学校正式审核结果为准。已修学分按已出成绩且通过的课程统计，同一课程编号只计一次。')
  const earnedLabel=r.partial?'已修学分（已知）':'已修学分'
  if(ready(progress))body+=metric([[earnedLabel,fmt(r.earned)],['毕业要求',fmt(r.required)],['学分差额',fmt(r.gap)]])
  else if(r.earned!=null)body+=metric([[earnedLabel,fmt(r.earned)]])
  if(!Array.isArray(grades))body+=gradePrompt()
  else if(r.partial)body+=hint('部分成绩或学分无法核实，仅汇总已知通过课程的学分，暂不推算差额。')
  else if(r.earned==null)body+=hint('暂未取得可核实的成绩。')
  if(!ready(progress))body+=progressPrompt()
  else{
   if(r.ratio!=null)body+='<progress max="1" value="'+r.ratio+'"></progress>'
   if(r.required==null)body+=hint('未取得唯一的培养方案合计，暂不推算总学分差额。')
   else if(r.gap!=null)body+=hint(r.gap>0?'按已通过成绩计算，还差 '+fmt(r.gap)+' 学分。修读中的课程暂不计入。':'按已通过成绩计算，总学分已达到列示要求，还需核对各模块、必修课程和其他毕业条件。')
   if(r.groups.length)body+=section('培养方案中仍有差额的模块')+
    group(r.groups.slice(0,16).map(x=>row('study:completion','book-open',x.name,
     (x.specified?'未修 ':'距要求还差 ')+fmt(x.missing)+' 学分'+(x.taking==null?'':' · 修读中 '+fmt(x.taking)),2)).join(''))+
    hint('各模块按学校培养方案列示，可能重叠，请勿相加。学校原始学分见学业进度。')
   else body+=link('study:completion','goal','核对培养方案','查看各课程模块和修读状态')
  }
  if(ready(grades)){
   const pending=retakes(grades).failed
   if(pending.length)body+=link('academic:risk','circle-alert','核对未通过记录',pending.length+' 条历史记录，需结合后续成绩确认。',4)
  }
  body+=section('学校审核')+group(row('study:progress','clipboard-list','毕业情况','核对学校提供的当前状态',1)+row('study:conclusion','graduation-cap','毕业与学位结论','以学校公布结果为准',3))+
   hint('学位审核还涉及必修与专业方向课程等要求。不能用全部课程的平均绩点代替。')
  page('review',body)
 }
 function risk(){
  const {grades,exams}=GKStudyUI.academicContext()
  const records=retakes(grades)
  let body=!ready(grades)?gradePrompt():hint('按学校成绩记录逐条列出。后续成绩可能已变更，请核对补考与重修结果。')
  const captions={failed:'未通过记录',delayed:'缓考记录',history:'补考与重修记录',unknown:'成绩需核对'}
  if(ready(grades)&&!Object.values(records).some(x=>x.length))body+='<div class="box">暂未发现需核对的成绩记录。</div>'
  for(const [k,rows]of Object.entries(records))if(rows.length){
   body+=section(captions[k]+' · '+rows.length)+group(rows.slice(0,14).map(x=>row('study:grade','book-open',x.name,[x.term,x.examType,x.score].filter(Boolean).join(' · '),k==='failed'?4:0)).join(''))
   if(rows.length>14)body+=hint('其余记录可在课程成绩中查看。')
  }
  const pending=list(exams).filter(e=>/补考|重修|缓考/.test(e.name)&&e.date+' '+e.end>=K.now().date+' '+K.now().time)
  if(pending.length)body+=section('已知考试')+group(pending.slice(0,6).map(e=>row(e.source==='inclass'?'study:inclass':'study:exam','calendar-clock',e.name,e.date+' '+e.begin,2)).join(''))
  body+=section('下一步')+actionGrid('academic-steps',[['study:exam','calendar-clock','考试安排',1],['addExam','calendar-plus','添加考试',0],
    ['service:repeat','book-open','重修报名',2],['service:delay','clock','缓考申请',3]])+hint('可将已经确认的考试添加到本机。报名与申请需进入学校系统自行确认。')
  page('risk',body)
 }
 function forecastPage(values={},res=null){
  const {grades}=GKStudyUI.academicContext()
  const metrics=performanceOf(grades)?.all
  let head=!metrics?gradePrompt():!metrics.pointCredits?hint('缺少已公布的绩点或计入学分，暂不能试算。'):''
  if(head)return page('forecast',head)
  head=metric([['当前绩点',fmt(metrics.gpa,3)],['计入学分',fmt(metrics.pointCredits)]])
  if(res){
   // Round a minimum upwards so rounding never promises an unattainable goal.
   const goal=res.possible?fmt(Math.ceil(res.need*1000-1e-8)/1000,3):'超出上限'
   head+=metric([['未来需达均绩',goal],['最高可达',fmt(res.max,3)]])
   if(!res.possible)head+=hint('按所选课程情况和未来学分，每门课最高计 '+fmt(res.cap)+' 绩点，暂时达不到目标。')
   if(res.points!=null)head+=metric([['预计课程绩点',fmt(res.points,2)],['试算累计绩点',fmt(res.future,3)]])
  }
  const number=(name,label,max,required=true)=>'<label>'+E(label)+'<input type="number" inputmode="decimal" step="any" min="0" max="'+max+'" name="'+name+'" value="'+E(values[name]||'')+'" '+(required?'required':'')+'></label>'
  const fields='<div class="fieldrow">'+number('target','目标绩点',5)+number('credits','未来计入学分',500)+'</div>'+
    number('score','预计成绩（选填）',100,false)+
    '<label>课程情况<select name="mode">'+[['normal','普通百分制'],['through25','重修 · 2025 级及以前'],['from26','重修 · 2026 级起']].map(([v,label])=>opt(v,label,values.mode||'normal')).join('')+'</select></label>'
  page('forecast',head+form('academicForm',fields,'试算')+
   hint('目标反推按未来学分加权。填入预计成绩后，假设未来学分均取得该成绩，仅模拟新增计入学分，不替换已有重修记录。')+
   hint('重修合格后，2025 级及以前按 0 绩点、2026 级起按 1.00 绩点试算。已公布成绩仍采用教务绩点。'))
 }
 function assessment(){
  const {grades,term}=GKStudyUI.academicContext()
  const known=term?list(grades).filter(r=>GKSchool.parseTerm(r.term)===term):[]
  let body=hint('按当前课程查找适用的大纲，核对专业与班级后查看“考核方式”或“成绩评定”。分项得分以学校发布为准。')
  const names=new Set(),courses=[]
  if(!demo)for(const x of items){
   if(x.event||names.has(x.name))continue
   names.add(x.name)
   const matches=known.filter(r=>norm(r.name)===norm(x.name))
   const row=x.school&&matches.length===1?matches[0]:null
   const method=[row?.code,row?.method].map(v=>String(v||'').trim()).filter(Boolean).join(' · ')
   const parts=row?GKStudyUI.academicParts?.(row)||[]:[]
   const info=parts.map(p=>[p.name,p.weight,p.score?'得分 '+p.score:''].filter(Boolean).join(' ')).join(' · ')
   courses.push({name:x.name,action:'syllabus:'+x.key,sub:[method,info,GKOutline.hint(x,t,true)].filter(Boolean).join(' · ')||'按课程名称查找大纲'})
  }
  if(courses.length)body+=group(courses.slice(0,32).map(c=>row(c.action,'library',c.name,c.sub,1)).join(''))
  if(courses.length>32)body+=hint('更多课程可按名称搜索。')
  body+=actionGrid('academic-results',[['outline','library','搜索大纲',3],['study:grade','chart-column','分项成绩',0]])+
   hint('已查分项仅匹配同一学期内名称唯一的成绩记录。考核要求请以适用班级的大纲为准。')
  page('assessment',body)
 }
 function notices(){
  const rows=root.GKNotices?.office?.()||[]
  page('notices',(rows.length?group(rows.slice(0,12).map(n=>row('academic:bulletin:'+n.url.split('/').slice(-2).join('-').replace('.htm',''),'bell',n.title,'教务部 · '+n.date,0)).join('')):
    hint('暂未读取到教务部公告。进入校园通知后可以刷新。'))+
   actionGrid('academic-notices',[['academic:office','bell','校园通知',0],['academic:remind','calendar-plus','时间提醒',1]])+
   hint('公告日期是发布日期。请在学校确认办理对象及截止时间。'))
 }
 function remind(name=''){
  const title=String(name).slice(0,90)
  page('remind',hint('按学校公布的时间填写。导出后请在系统日历确认导入，并开启日历提醒。')+
   form('academicReminder','<label>事项<input name="title" maxlength="90" required value="'+E(title)+'" placeholder="输入要提醒的事项"></label>'+
    '<div class="fieldrow"><label>日期<input name="date" type="date" required value="'+K.now().date+'"></label>'+
    '<label>时间<input name="time" type="time" required></label></div>'+
    '<label>提前提醒<select name="lead">'+[5,15,30,60,1440].map(n=>opt(n,n===1440?'1 天':n+' 分钟',15)).join('')+'</select></label>','导出日历提醒'))
 }
 function reminder(values,clock=Date.now()){
  const name=String(values.title??'').trim(),time=String(values.time||''),date=values.date,lead=Number(values.lead)
  if(!name||name.length>90||/[\u0000-\u001f\u007f]/.test(name)||!K.validDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||![5,15,30,60,1440].includes(lead))return null
  const start=Date.parse(date+'T'+time+':00+08:00')
  if(!Number.isFinite(start)||start-lead*60000<=clock)return null
  const iso=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
  // Reuse the calendar's escaping, UTF-8 folding and VALARM. Allow an
  // event at 23:59 without wrapping its end into the morning of the same day.
  return K.toICS([{name,date,begin:time,end:time,key:'academic-'+K.uid(),kind:'教务',week:1,note:''}],lead)
   .replace('DTEND:'+iso(start),'DTEND:'+iso(start+60000))
   .replace('DESCRIPTION:第1周','DESCRIPTION:i莞大 · 教务提醒')
 }
 function submit(id,f){
  if(id==='academicReminder'){
   if(modal!=='academicRemind')return true
   const data=reminder(f)
   if(!data)fail('请填写事项和日期，提前提醒的时刻需要晚于现在。')
   else output('i莞大-教务提醒.ics','text/calendar',data)
   return true
  }
  if(id!=='academicForm')return false
  if(modal!=='academicForecast')return true
  const target=num(f.target),credits=num(f.credits),score=norm(f.score)===''?null:num(f.score)
  if(target==null||target>5||!credits||credits>500||norm(f.score)!==''&&(score==null||score>100)){
   fail('目标绩点为 0 至 5，学分须大于 0，预计成绩为 0 至 100。')
   return true
  }
  const {grades}=GKStudyUI.academicContext()
  const projection=forecast({grades,credits,target,score,mode:f.mode||'normal'})
  forecastPage(f,projection)
  return true
 }
 function action(code){
  if(typeof code!=='string'||!code.startsWith('academic:'))return false
  const op=code.slice(9)
  if(op==='analysis'){GKStudyUI.openAnalysis();return true}
  if(op==='office'){
   if(!root.GKNotices?.action('noticeList'))toast('请在手机应用里查看学校通知。')
   else root.GKNotices.action('noticeFilter:教务')
   return true
  }
  if(op.startsWith('bulletin:')&&modal==='academicNotices'){
   const token=op.slice(9)
   if(!root.GKNotices?.readOffice?.(token))toast('通知已更新，请重新打开公告列表。')
   return true
  }
  const fn={plans,forecast:forecastPage,history,risk,review,assessment,notices,remind}
  if(Object.prototype.hasOwnProperty.call(fn,op))fn[op]()
  return true
 }
 const dependencies={plans:['grade','completion'],history:['grade'],risk:['grade','exam','inclass'],
  assessment:['grade'],review:['grade','completion'],forecast:['grade']}
 let pending=null
 function invalidate(key){
  const name=modal
  if(!name.startsWith('academic')||pending===name)return
  const op=name.slice(8).toLowerCase(),needs=dependencies[op]
  if(!needs||key&&!needs.includes(key))return
  pending=name
  queueMicrotask(()=>{
   if(pending!==name)return
   pending=null
   if(modal===name)action('academic:'+op)
  })
 }
 const api={invalidate,build,forecast,prospective,requirements,retakes,trend,figure,action,submit,reminder}
 if(node)module.exports=api
 else root.GKAcademics=api
})(globalThis)
