/* Transform only the explicitly requested columns. No identifiers, credentials,
 * school HTML or cookies are needed by these pure functions. */
(function(root){
'use strict'
const K=typeof module!=='undefined'?require('./core.js'):root.K
const academic=['record','verify','status','comparison','graduation','conclusion','progress']
const kinds=['grade','exam','attendance','completion','classroom','plan','result','inclass','level','teach','cal','list',...academic]
const isText=v=>typeof v==='string'&&v.length<=200
// The school may decorate a numeric cell with an icon font or invisible spacing.
const gradeText=v=>String(v??'').replace(/[\u200b-\u200f\u2060\ufeff\ue000-\uf8ff]/g,'').trim()
const num=v=>{
 const raw=gradeText(v).replace(/[０-９．]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
 return /^\d{1,4}(?:\.\d{1,12})?$/.test(raw)?Number(raw):null
}
// The comparison screen can only select labels that the school supplied.
// Never use a display label as a URL, script, selector or action identifier.
const safeChoice=v=>isText(v)&&!!v.trim()&&v.length<=90&&!/[\x00-\x1F\x7F<>]/.test(v)
const validChoices=v=>Array.isArray(v)&&v.length<=3&&v.every(safeChoice)
const validFields=(r,keys)=>r&&typeof r==='object'&&!Array.isArray(r)&&
 Object.keys(r).every(k=>keys.includes(k))&&keys.every(k=>isText(r[k]))&&!!r.name.trim()
const academicKeys={
 record:['name','value'],graduation:['name','value'],verify:['name','when','status'],
 status:['name','before','after'],progress:['name','category','year','when'],
 conclusion:['name','code','term','credit','hours','attr','nature','group','score']
}
function validAcademic(kind,d){
 if(d.notice!=null&&!isText(d.notice))return false
 if(kind==='conclusion'&&(!Number.isInteger(d.group)||d.group<1||d.group>4||!isText(d.verdict)||!isText(d.degree)))return false
 if(kind==='comparison'){
  if(!validChoices(d.choices)||d.step!==d.choices.length)return false
  if(!d.rows.length)return d.empty===true&&!!d.notice
  if(d.step!==3)return d.rows.length<=1100&&d.rows.every(r=>validFields(r,['name'])&&safeChoice(r.name))&&
   new Set(d.rows.map(r=>r.name)).size===d.rows.length
  return d.rows.every(r=>{
   if(!r||!Array.isArray(r.courses)||r.courses.length>350)return false
   const {courses,...summary}=r
   return validFields(summary,['name','need','got','taking','left','status'])&&
    courses.every(c=>validFields(c,['name','code','credit','status','attr','degree','term','score','nature']))
  })
 }
 if(!d.rows.length)return d.empty===true&&(!['record','graduation'].includes(kind)||!!d.notice)
 const card=kind==='record'||kind==='graduation'
 const academicLabels=['学院','所属院系','所在院系','院系','专业','专业名称','班级','所在班级','层次','培养层次','学制','校区','年级','学籍状态','在校状态','入学日期']
 return d.rows.every(r=>validFields(r,academicKeys[kind])&&(!card||academicLabels.includes(r.name)))
}
function valid(kind,d){
 if(!kinds.includes(kind)||!d||!isText(d.term)||!d.term||!Array.isArray(d.rows)||d.rows.length>1100)return false
 if(academic.includes(kind))return validAcademic(kind,d)
 if(!d.rows.length)return d.empty===true&&!['cal','classroom','completion'].includes(kind)
 if(kind==='classroom'){
  if(!Number.isInteger(d.week)||d.week<1||d.week>30||!Array.isArray(d.groups)||!d.groups.length||d.groups.length>11||
   d.groups.some(a=>!Array.isArray(a)||!a.length)||d.groups.flat().some((x,i)=>x!==i+1)||d.groups.flat().length!==11)return false
 }
 return d.rows.every(r=>{
  if(!r||!isText(r.name)||!r.name.trim())return false
  if(!Object.entries(r).every(([key,v])=>key==='courses'&&kind==='completion'||isText(v)))return false
  if(kind==='grade')return [r.term,r.credit,r.score,r.points].every(isText)
  if(kind==='plan')return [r.term,r.code,r.hours,r.credit].every(isText)
  if(kind==='level')return [r.score,r.rank,r.start,r.end].every(isText)
  if(kind==='result'||kind==='teach')return [r.code,r.teacher,kind==='result'?r.credit:r.hours].every(isText)
  if(kind==='cal')return [r.start,r.end,r.week,r.remark].every(isText)&&/^\d{1,2}$/.test(r.week)
  if(kind==='list')return [r.code,r.week,r.day,r.periods,r.room,r.teacher].every(isText)
  if(kind==='inclass')return [r.week,r.day,r.periods,r.when,r.room].every(isText)
  if(kind==='exam')return [r.when,r.room].every(isText)
  if(kind==='attendance')return [r.status,r.week,r.periods].every(isText)&&!!r.status
  if(kind==='classroom')return /^[01]+$/.test(r.marks)&&r.marks.length===d.groups.length*7
  return [r.need,r.got,r.left,r.status].every(isText)&&Array.isArray(r.courses)&&r.courses.length<=350&&
   r.courses.every(c=>c&&isText(c.name)&&Object.values(c).every(isText))
 })
}
// Never infer grade points from a mark. Each statistic has its own credit
// denominator so an ungraded course cannot silently count as a zero.
function partsValid(d){
 return !!d&&Number.isInteger(d.index)&&d.index>=1&&d.index<=1100&&
  [d.name,d.term,d.score,d.code,d.total].every(isText)&&!!d.name&&!!d.term&&
  Array.isArray(d.parts)&&d.parts.length>0&&d.parts.length<=30&&
  d.parts.every(p=>p&&isText(p.name)&&p.name.trim().length>0&&p.name.length<=30&&
   isText(p.score)&&p.score.length<=24&&isText(p.weight)&&p.weight.length<=20&&
   !/[<>]/.test(p.name+p.weight+p.score))&&
  new Set(d.parts.map(p=>p.name)).size===d.parts.length
}
// Keep the raw response intact for identity and total checks. Apply only when displaying it.
function visibleParts(parts){
 const clean=v=>{
  const s=gradeText(v)
  return /^(?:[-·–—―‐_\/\s]+|暂无(?:成绩|数据)?|未(?:公布|发布|录入|给出|填写|设置)|待公布|无|null|undefined|n\/a)$/i.test(s.normalize('NFKC'))?'':s
 }
 // A genuine zero mark must remain visible unless the component is explicitly
 // weighted at zero. Do not use parseFloat on a partially understood weight.
 return parts.map(({name,score,weight})=>{
  const label=clean(weight).normalize('NFKC').replace(/[\s]+/g,'')
   .replace(/^(?:成绩|分数|考核)?(?:占比|权重|比例|比重|占总评比例)[:=]?/,'')
   .replace(/\(([%‰])\)$/,'$1').replace(/^\((.+)\)$/,'$1')
  return {name,score:clean(score),weight:clean(label)}
 }).filter(({score,weight})=>
  !/^[+−-]?(?:0+(?:\.0*)?|\.0+)(?:%|‰)?$/.test(weight)&&(score!==''||weight!==''))
}
function matchesGrade(result,row,index){
 return partsValid(result)&&!!row&&result.index===index+1&&result.name===row.name&&
  result.term===row.term&&result.code===(row.code||'')&&result.score===row.score&&
  !(num(result.total)!=null&&num(row.score)!=null&&num(result.total)!==num(row.score))
}
function metrics(rows){
 let points=0,pointCredits=0,marks=0,markCredits=0,pointRows=0,markRows=0,credits=0
 for(const r of rows){
  const c=num(r.credit),g=num(r.points),s=num(r.score)
  if(!c)continue
  credits+=c
  if(g!=null&&g<=10){pointCredits+=c;points+=c*g;pointRows++}
  if(s!=null&&s<=100){markCredits+=c;marks+=s*c;markRows++}
 }
 return {credits,pointCredits,pointRows,markCredits,markRows,weighted:markCredits?marks/markCredits:null,gpa:pointCredits?points/pointCredits:null}
}
function examSlot(raw){
 const s=String(raw||'').replace(/：/g,':').replace(/\s+/g,' ').trim()
 const date=s.match(/(20\d\d)[年.\/\-](\d{1,2})[月.\/\-](\d{1,2})(?:日|\b)/)
 const hours=s.match(/(?:^|[^\d])([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|—|–|至|~|～)\s*([01]?\d|2[0-3]):([0-5]\d)(?!\d)/)
 if(!date||!hours||(s.match(/20\d\d[年.\/\-]/g)||[]).length!==1||(s.match(/\d{1,2}:\d\d/g)||[]).length!==2)return null
 const day=date[1]+'-'+K.z(+date[2])+'-'+K.z(+date[3])
 const begin=K.z(+hours[1])+':'+hours[2],end=K.z(+hours[3])+':'+hours[4]
 if(!K.validDate(day)||begin>=end)return null
 return {date:day,begin,end}
}
function examInfo(r,term,items,n=K.now()){
 const slot=examSlot(r.when)
 if(!slot)return {slot:null}
 const same=x=>x.date===slot.date&&x.begin===slot.begin&&x.end===slot.end&&x.name===r.name&&x.kind==='考试'
 const duplicate=items.find(same)
 const conflicts=items.filter(o=>!same(o)&&o.date===slot.date&&o.end>slot.begin&&o.begin<slot.end)
 const within=K.week(term,slot.date)>=1&&K.week(term,slot.date)<=term.count
 const delta=K.diff(slot.date,n.date)
 const state=delta===0?(n.time>=slot.end?'已结束':n.time>=slot.begin?'考试中':'今天'):delta<0?'已结束':delta===1?'明天':delta+' 天后'
 return {slot,duplicate,conflicts,within,delta,state}
}
function roomSlots(d,day,first,last){
 if(!Number.isInteger(day)||day<1||day>7||!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>11||first>last)return []
 const times=[]
 d.groups.forEach((group,idx)=>{
  if(group.some(n=>n>=first&&n<=last))times.push((day-1)*d.groups.length+idx)
 })
 if(!times.length)return []
 return d.rows.filter(r=>times.every(n=>r.marks[n]==='0'))
}
// An optional weak index belongs to an immutable query snapshot. Ordinary
// callers can still search mutable arrays without any retained text.
function search(rows,q,index){
 const keys=(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean)
 if(!keys.length)return rows
 return rows.filter(r=>{
  let combined=index?.get(r)
  if(combined==null){
   combined=Object.entries(r).filter(([k])=>k!=='marks').map(([,v])=>Array.isArray(v)?v.map(c=>[c.name,c.code,c.attr,c.status,c.term].join(' ')).join(' '):v).join(' ').toLowerCase()
   index?.set(r,combined)
  }
  return keys.every(x=>combined.includes(x))
 })
}
// This is a personal estimate. A transcript is not a cohort distribution.
// Exclude ambiguous retakes instead of guessing which attempt is effective.
function gradeProfiles(records){
 const groups=['必修','专业选修','必修与专业选修'].map(title=>({title,rows:[]}))
 const all={title:'全部课程',rows:[]}
 const courseCount=new Map()
 for(const r of records){
  const code=(r.code||'').trim()
  if(code)courseCount.set(code,(courseCount.get(code)||0)+1)
 }
 let uncertain=0,omitted=0
 for(const r of records){
  const words=[r.attribute,r.category].map(x=>String(x||'').normalize('NFKC').trim())
  const required=words.some(t=>/^(?:(?:公共|专业|学科|通识|专业基础|公共基础|实践|基础|核心|教育))?必修(?:课|课程)?$/.test(t))
  const elective=words.some(t=>/^(?:专业(?:任选|限选|选修)|专选)(?:课|课程)?$/.test(t))||
   words.some(t=>/^(?:选修|任选|限选)(?:课|课程)?$/.test(t))&&words.some(t=>/^专业(?:基础)?(?:课|课程)?$/.test(t))
  const code=(r.code||'').trim(),p=num(r.points)
  const retake=gradeText(r.retake).normalize('NFKC')
  if(code&&courseCount.get(code)>1||/原始|无效|作废|不计|待定|未公布|免修|缓考|重修|补考/.test([r.flag,r.score,r.examType].join(' '))||
     (/[0-9\u4e00-\u9fa5]/.test(retake)&&!/^(?:否|无|无补重修|正常|0)$/.test(retake))||!num(r.credit)||p==null||p>10){
   omitted++
   if(required||elective)uncertain++
   continue
  }
  // Include published GPAs for qualitative marks and public electives.
  // Marks and grade points never substitute for one another.
  all.rows.push(r)
  if(!required&&!elective)continue
  if(required===elective){uncertain++;continue}
  groups[required?0:1].rows.push(r);groups[2].rows.push(r)
 }
 const aggregate=g=>({title:g.title,count:g.rows.length,...metrics(g.rows),
  total:g.rows.reduce((a,r)=>a+num(r.credit)*num(r.points),0)})
 return {groups:groups.map(aggregate),uncertain,all:aggregate(all),omitted}
}
const api={gradeProfiles,kinds,academic,validChoices,valid,partsValid,visibleParts,matchesGrade,metrics,examInfo,examSlot,roomSlots,search,num}
if(typeof module!=='undefined')module.exports=api;else root.GKStudy=api
})(globalThis)
