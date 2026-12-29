'use strict'
// Read-only dashboard projections. K.slots owns week parity, bell schedules,
// substitutions, holidays with explicit transfers and personal overrides.
;(function(root){
 const core=typeof module!=='undefined'?require('./core.js'):root.K
 const {week,day,md,mins,diff,DAYS}=core
 function greeting(minutes){
  return minutes<360?'凌晨好':minutes<720?'早上好':minutes<840?'中午好':minutes<1080?'下午好':'晚上好'
 }
 function duration(minutes){
  const hours=Math.floor(minutes/60),part=minutes%60
  return hours?hours+' 小时'+(part?' '+part+' 分':''):minutes+' 分钟'
 }
 function location(course){
  const full=String(course.room||'').trim()
  // A room code alone is not a campus identifier.
  const found=full.match(/(?:东莞理工学院\s*)?(松山湖|莞城)(?:校区|(?=$|[\s·\-—,，:：/、()（）\dA-Za-z]|第|图书馆|体育|教学|实验|学术|行政|校内))/)
  if(!found)return {room:full||'地点待定',campus:''}
  const room=full.replace(found[0],'').replace(/[（(]\s*[）)]/g,'').replace(/^[\s·\-—,，:：/、]+|[\s·\-—,，:：/、]+$/g,'').trim()
  return {room:room||(course.event?'地点待定':'教室待定'),campus:found[1]+'校区'}
 }
 // The term can contain thousands of slots. Find today's first index
 // directly in the sorted projection instead of filtering it on every tick.
 function onDate(items,date){
  let low=0,high=items.length
  while(low<high){
   const mid=(low+high)>>>1
   if(items[mid].date<date)low=mid+1;else high=mid
  }
  const today=[]
  while(low<items.length&&items[low].date===date)today.push(items[low++])
  return {today,next:items[low]||null}
 }
 function entry(x){
  return {name:x.name,event:!!x.event,kind:x.event?x.kind:'',action:'detail:'+x.key,...location(x)}
 }
 function nearestExam(term,study,stamp,period){
  let best=null
  function consider(x,local){
   if(!x||!core.validDate(x.date)||!x.begin||!x.end||x.begin>=x.end||x.date<stamp.date||x.date===stamp.date&&x.end<=stamp.time)return
   const n=week(term,x.date)
   if(n<1||n>term.count&&!(period?.start===term.start&&x.date<=period.end))return
   if(best&&(x.date>best.date||x.date===best.date&&x.begin>=best.begin))return
   best={...x,action:local?'detail:'+x.id:x.source==='inclass'?'study:inclass':'study:exam'}
  }
  for(const event of term.events||[])if(event.kind==='考试')consider(event,true)
  for(const exam of study.exams||[])consider(exam,false)
  return best
 }
 const number=value=>Number.isFinite(value)?String(+value.toFixed(2)):''
 function build({term,items,study,stamp=core.now(),calendar,demo=false,expanded=false,sync='',busy=false,syncAction='syncPanel',loginAction='syncNow',reading=''}){
  const date=stamp.date,minute=mins(stamp.time)
  const period=calendar?.schoolPeriod(date)
  const mark=calendar?.lookup(date)||{}
  const termName=demo?(period?(period.year+period.half)+' 年'+(period.half?'春季':'秋季')+'学期':''):term.title
  const n=demo?(period?week(period,date):0):week(term,date)
  const within=demo?!!period&&date<=period.end:n>=1&&n<=term.count
  const session=within?'第 '+n+' 周':demo?(mark.campus||''):n<1?'学期未开始':'学期已结束'
  const isExam=within&&period&&period.start===(demo?period.start:term.start)&&date<=period.end&&calendar?.academic?.(date)?.includes('复习考试')
  const dayNote=mark.off?mark.holiday:mark.campus||''
  const weekLabel=[session,dayNote&&dayNote!==session?dayNote:isExam?'复习考试':''].filter(Boolean).join(' · ')
  const slots=demo||!within?{today:[],next:null}:onDate(items,date)
  let firstUpcoming=true,remaining=0,courses=0
  const timeline=slots.today.map(x=>{
   const ended=x.end<=stamp.time,live=!ended&&x.begin<=stamp.time
   const key=ended?'ended':live?'active':firstUpcoming?'next':'later'
   if(!x.event){
    courses++
    if(!ended)remaining++
   }
   if(key==='next')firstUpcoming=false
   const labels=x.event?{ended:'已结束',active:'进行中',next:'下一项',later:'待开始'}:
    {ended:'已结束',active:'上课中',next:'下一节',later:'待上课'}
   return {...entry(x),begin:x.begin,end:x.end,state:key,label:labels[key],
    color:x.color,changed:!!(x.change||x.extra)}
  })
  const hasEvents=timeline.length>courses
  const focus=slots.today.find(x=>x.end>stamp.time)
  const hero={state:'free',label:'今日无课',name:'查看本周课表',event:false,kind:'',teacher:'',time:'',room:'',campus:'',
              countdown:'',hint:'',action:'homeTable'}
  if(demo){
   Object.assign(hero,{state:'login',label:'欢迎使用i莞大',name:busy?'正在同步课表':loginAction==='import'?'从课表备份开始':'查看今天的课与学业进度',
    hint:busy?'查看进度':loginAction==='import'?'导入课表':'登录教务',action:busy?syncAction:loginAction})
  }else{
   if(!within)Object.assign(hero,{state:'outside',label:session,name:n<1?md(term.start,true)+' 开学':'切换到其他学期',action:'terms'})
   else if(focus){
    const live=focus.begin<=stamp.time
    const remainingTime=duration(mins(live?focus.end:focus.begin)-minute)
    const label=focus.event?(live?'进行中':'即将开始'):(live?'正在上课':'即将上课')
    const prefix=focus.event?(live?'距结束 ':'距开始 '):(live?'距下课 ':'距上课 ')
    Object.assign(hero,{state:live?'active':'next',label,countdown:prefix+remainingTime})
   }else if(timeline.length)Object.assign(hero,{state:'ended',label:hasEvents?'今日安排结束':'今日课程结束'})
   else if(slots.next?.event)hero.label='下一项安排'
   else if(!term.courses.length)Object.assign(hero,{state:'manual',label:'我的课表',name:'还没有排课',hint:'添加课程',action:'newCourse'})
   const target=focus||slots.next||slots.today.reduce((last,x)=>!last||x.end>=last.end?x:last,null)
   if(target){
    const when=target.date===date?'':diff(target.date,date)===1?'明天 ':'周'+DAYS[day(target.date)-1]+' '+md(target.date)+' '
    Object.assign(hero,{...entry(target),teacher:target.event?'':target.teacher||'',
     time:target.begin+' – '+target.end,
     countdown:when?'下次 · '+when.trim():hero.countdown,
     hint:target.conflict?'时间冲突':target.extra?'补课':target.change?'已调课':''})
   }
  }
  const data=demo?{}:root.GKStudyUI?.dashboardSnapshot?.(study||{})||study||{}
  const exam=demo?null:nearestExam(term,data,stamp,period)
  const wait=exam?diff(exam.date,date):0
  const examDetail=!exam?'查看考试安排':exam.previous?'上次结果':wait?'还有 '+wait+' 天 · '+md(exam.date):
    exam.begin<=stamp.time?'考试中 · '+exam.end+' 结束':'距开考 '+duration(mins(exam.begin)-minute)
  const credit=number(data.earned),goal=number(data.required)
  const progress=credit&&goal&&data.required>0?Math.min(1,Math.max(0,data.earned/data.required)):-1
  const points=Number.isFinite(data.gpa)?data.gpa.toFixed(3):''
  const metrics=[
   {id:'today',title:'今日课程',value:demo?'—':courses+' 节',detail:demo?'查看课表':remaining?'剩余 '+remaining+' 节':courses?'全部结束':within?'查看日课表':'切换学期',
    action:'homeToday',glyph:'calendar-days',symbol:'calendar',tone:0,progress:-1},
   {id:'exam',title:'最近考试',value:exam?.name||'—',detail:examDetail,action:exam?.action||'study:exam',
    glyph:'clipboard-check',symbol:'doc.text',tone:2,progress:-1},
   {id:'credits',title:'已修学分',value:credit||'—',detail:(data.creditPartial?'仅已知通过成绩':credit?'已出分且通过':'待查通过成绩')+(goal?' · 要求 '+goal:''),progress,
    action:'study:completion',glyph:'graduation-cap',symbol:'graduationcap',tone:1},
   {id:'gpa',title:'当前绩点',value:points||'—',detail:points&&data.gradeCount?data.gradeCount+' 门 · '+number(data.pointCredits)+' 学分':'查看课程成绩',
    action:'study:grade',glyph:'chart-column',symbol:'chart.bar.fill',tone:3,progress:-1}
  ]
  const [,examMetric,creditMetric,gpaMetric]=metrics
  if(data.previousGrade&&points)gpaMetric.detail='上次结果'
  if(data.previousGrade&&credit||data.previousPlan&&goal){
   creditMetric.detail='上次结果'+(data.creditPartial?' · 部分学分':goal?' · 要求 '+goal:'')
  }
  if(reading==='grade'&&!points)gpaMetric.detail='正在查询…'
  if((reading==='grade'||reading==='completion')&&!credit&&!goal)creditMetric.detail='正在查询…'
  if(reading==='exam'&&!exam)examMetric.detail='正在查询…'
  const emptyTitle=demo?(loginAction==='import'?'等待导入课表':'等待同步课表'):!within?'今天不在所选学期':
   dayNote||'空闲的一天'
  const emptySub=demo?'已有课表备份也可以直接恢复':!within?'可在「我的」切换学期':
   '可以添加作业、考试或活动'
  return {greeting:greeting(minute),dateLabel:md(date,true)+'  星期'+DAYS[day(date)-1],term:termName,weekLabel,
   sync,syncAction,demo,busy,expanded,hero,metrics,timeline,hasEvents,emptyTitle,emptySub,emptyAction:''}
 }
 const api={build,location,duration}
 if(typeof module!=='undefined')module.exports=api
 else root.GKDashboard=api
})(globalThis)
