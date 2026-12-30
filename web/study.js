/* Transform only the explicitly requested columns. Only the volatile student card may include an ID. No credentials,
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
const safeChoice=v=>isText(v)&&v.trim()===v&&v.length>0&&v.length<=90&&!/[\x00-\x1F\x7F-\x9F<>]/.test(v)
const validChoices=v=>Array.isArray(v)&&v.length<=3&&Array.from(v).every(safeChoice)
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
  if(d.plan!=null){
   if(d.step!==3||!isText(d.plan))return false
   const prefix=/^(?:\[|【)?(20\d\d)(?:级)?(?:\]|】)?/
   const major=d.choices[2].replace(/\s+/g,'').replace(prefix,'')
   const year=prefix.exec(d.plan)?.[1]
   if(year&&year!==d.choices[1].slice(0,4)||d.plan.replace(prefix,'')!==major+'人才培养方案')return false
  }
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
 if(card&&(/\d{8,}/.test(d.term)||/\d{8,}/.test(d.notice||'')))return false
 const academicLabels=['学院','所属院系','所在院系','院系','专业','专业名称','班级','所在班级','层次','培养层次','学制','校区','年级','学籍状态','在校状态','入学日期']
 const unique=new Set()
 return d.rows.every(r=>{
  if(!validFields(r,academicKeys[kind]))return false
  if(!card)return true
  if(kind==='record'&&(r.name==='姓名'||r.name==='教务账号')){
   if(unique.has(r.name))return false
   unique.add(r.name)
   if(r.name==='教务账号')return /^(?:•••• [0-9]{4}|(?!1[3-9][0-9]{9}$)[0-9]{8,13})$/.test(r.value)
   return /^[A-Za-z\u3400-\u9fff· ]{1,20}$/.test(r.value)&&/[A-Za-z\u3400-\u9fff]/.test(r.value)&&
    !/姓名|学号|账号|身份证|密码|保密|未填|未知|暂无|请选择|未设置/.test(r.value)
  }
  return academicLabels.includes(r.name)
 })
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
// Only explicit publication states. A separate published grade point can
// be valid even if the school has left the mark column blank.
const pendingMark=/^(?:成绩)?(?:暂?未评(?:分|定)?|待评(?:分|定)?|待审核|审核中|未审核|待确认|暂无成绩|(?:待|未)(?:公布|发布|录入)|未出分|待定)$/
// Keep the raw response intact for identity and total checks. Apply only when displaying it.
function visibleParts(parts){
 const clean=v=>{
  const s=gradeText(v)
  if(pendingMark.test(s.normalize('NFKC').replace(/\s+/g,'')))return ''
  return /^(?:[-·–—―‐_\/\s]+|暂无(?:成绩|数据)?|未(?:公布|发布|录入|给出|填写|设置)|待公布|无|null|undefined|n\/a)$/i.test(s.normalize('NFKC'))?'':s
 }
 // A genuine zero mark must remain visible unless the component is explicitly
 // weighted at zero. Do not use parseFloat on a partially understood weight.
 return parts.map(({name,score,weight})=>{
  const label=clean(weight).normalize('NFKC').replace(/\s+/g,'')
   .replace(/^\((.+)\)$/,'$1')
   .replace(/^(?:成绩|分数|考核)?(?:占比|权重|比例|比重|占总评比例)(?:\(%\))?[:=]?/,'')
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
// DGUT 学籍管理规定第 26、27 条 https://jwb.dgut.edu.cn/info/1211/33201.htm
// The grade list only covers published courses. Never infer a missing point
// from a mark, an admission year, or a qualitative label.
const normalized=v=>gradeText(v).normalize('NFKC').replace(/\s+/g,'')
const validPoint=p=>p!=null&&p<=5
function gradeValues(row){
 const credit=num(row.credit),p=num(row.points),s=num(row.score)
 const points=validPoint(p)?p:null,mark=s!=null&&s<=100?s:null
 return {credit,points,mark,creditPoint:credit&&points!=null?credit*points:null}
}
function totals(values){
 let total=0,pointCredits=0,marks=0,markCredits=0,pointRows=0,markRows=0,credits=0,sum=0
 for(const {credit:c,creditPoint,mark,reason} of values){
  if(!c||reason)continue
  credits+=c
  if(creditPoint!=null){pointCredits+=c;total+=creditPoint;pointRows++}
  if(mark!=null){markCredits+=c;marks+=mark*c;markRows++;sum+=mark}
 }
 return {credits,pointCredits,pointRows,markCredits,markRows,weighted:markCredits?marks/markCredits:null,
  gpa:pointCredits?total/pointCredits:null,total,average:markRows?sum/markRows:null}
}
function metrics(rows){
 const {total,average,...summary}=totals(gradeEntries(rows))
 return summary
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
// Attribute and nature are separate columns. "选修" alone does not identify
// an elective family. Preserve narrower labels, especially 限选 and 任选.
const uniqueLabels=a=>[...new Set(a.map(normalized).filter(x=>x&&!/^(?:[-—/]+|无|暂无|未分类)$/.test(x)))]
function gradeCategory(r){
 const labels=uniqueLabels([r.attribute,r.category])
 const words=labels.map(x=>x.replace(/(?:课程|课)$/,''))
 const required=words.some(x=>/必修$/.test(x))
 const elective=/选修|任选|限选|专选|公选|通选/
 const general=uniqueLabels([r.elective])[0]
 if(required&&words.some(x=>elective.test(x)))return {title:labels.join(' · '),family:'conflict'}
 if(required)return {title:'必修',family:'required'}
 const mode=words.join(' ').match(/限定选修|任意选修|限选|任选/)?.[0]||'选修'
 const explicit=words.filter(x=>elective.test(x)&&!['选修','限选','任选','限定选修','任意选修'].includes(x))
 let title=explicit.find(x=>/限选|任选|限定选修|任意选修/.test(x))||explicit[0]||''
 if(title==='专选')title='专业'+mode
 if(title==='公选')title='公共'+mode
 if(title==='通选')title='通识'+mode
 if(mode!=='选修'&&/选修$/.test(title)&&!/限定选修|任意选修/.test(title))title=title.slice(0,-2)+mode
 if(!title&&words.some(x=>elective.test(x))){
  const domain=words.find(x=>!elective.test(x))
  const prefix=normalized(r.name).match(/^\((面授公选|网络公选|线上公选|公共选修|混合公选|公选)\)/)?.[1]
  if(domain)title=domain+mode
  else if(prefix){
   const inferred=prefix==='公选'?'公共选修':prefix
   title=mode==='选修'?inferred:inferred.endsWith('公选')?inferred+'（'+mode+'）':inferred.replace(/选修$/,'')+mode
  }else title=general?'通识'+mode:mode
 }
 if(!title)title=labels.join(' · ')||(general?'通识选修':'未注明类别')
 if(general&&!title.includes(general))title+=' · '+general
 const family=/^专业(?:方向|基础|拓展)?(?:选修|任选|限选|限定选修|任意选修)/.test(title)?'major':'other'
 return {title,family}
}
// Publication and pass/fail are independent of whether a course contributes
// points, credits, or both. Zeroes alone cannot identify a placeholder.
function gradeState(r){
 const mark=normalized(r.score)
 const meta=[r.flag,r.examType].map(normalized).join(' ')
  .replace(/不计入(?:平均)?(?:学分)?绩点|不计入(?:加权)?(?:均分|平均分|平均成绩)/g,'')
 const state=mark+' '+meta
 if(/原始成绩|无效|作废|已撤销|成绩撤销|撤销成绩|取消成绩|不计入/.test(state)||state.split(' ').includes('撤销'))return 'invalid'
 if(state.split(' ').some(s=>pendingMark.test(s)))return 'pending'
 if(/(?:^| )(?:计划|拟修|在读|预估)(?: |$)|待定|待公布|未公布|待发布|未发布|未录入|待录入|未出分|在修|修读中|正修读|未修读|未考试/.test(state))return 'pending'
 if(/缺考|旷考|作弊|违纪|挂科|不及格|未及格|不合格|未合格|未通过|不通过|未达标|不达标/.test(state)||/^(?:不及|F|FAIL)$/i.test(mark))return 'failed'
 if(!mark||/^(?:[-—–/]+|暂无(?:成绩)?|缓考|免修|无|null|undefined|n\/a)$/i.test(mark))return 'missing'
 const score=num(mark)
 if(score!=null&&score<=100)return score<60?'failed':'passed'
 return /^(?:优(?:秀)?|良(?:好)?|中(?:等)?|及(?:格)?|合格|已?通过|达标|[A-D][+-]?|P|PASS)$/i.test(mark)?'passed':'unknown'
}
function exclusion(r){
 const state=gradeState(r)
 const flags=normalized([r.flag,r.score,r.examType].join(' '))
 if(state==='invalid'||/不计入|不计绩点/.test(flags))return '不计入的记录'
 if(state==='pending'||/免修/.test(flags)||normalized(r.score)==='缓考')return '暂无有效成绩'
 if([r.attribute,r.category,r.flag,r.method].some(x=>/^(?:自学(?:课程|课)?|课外学分(?:课程)?)$/.test(normalized(x))))return '自学课程或课外学分'
 if(!num(r.credit))return '缺少有效学分'
 return ''
}
const courseCode=raw=>{
 const value=normalized(raw).toUpperCase()
 return /^(?:[-·–—―‐_\/]+|无|暂无|未填|未提供|null|undefined|n\/a)$/i.test(value)?'':value
}
// Programme modules can overlap. A single explicit total is the only source
// of the graduation requirement. Its school-reported "got" stays on that page.
function isPlanTotal(name){
 const title=normalized(name).replace(/^课程体系:/,'').replace(/:$/,'').replace(/\(学分\)$/,'')
 // Match the entire caption. A compulsory-course subtotal can end in the
 // same words as the programme total, but cannot stand in for it.
 return /^(?:(?:人才)?培养方案|毕业(?:要求)?)?(?:(?:学分)?(?:合计|总计)|总学分)$/.test(title)||
  /^(?:(?:人才)?培养方案(?:学分要求|要求学分)|毕业(?:要求|要求学分|学分要求|最低学分(?:要求)?)|最低毕业学分)$/.test(title)
}
function planTotal(rows){
 const totals=Array.isArray(rows)?rows.filter(r=>isPlanTotal(r?.name)):[]
 return totals.length===1?totals[0]:null
}
// Use the published result itself, independent of grade points, course type
// and the student's selection of rows for a GPA calculation.
function creditSummary(records){
 if(!Array.isArray(records))return {earned:null,partial:false}
 let confirmed=records.length===0,partial=false
 const passes=[],codesByTitle=new Map(),credits=new Map()
 for(const r of records){
  if(!r)continue
  if([r.score,r.flag,r.examType].some(v=>/不计学分|不记学分|不予认定/.test(normalized(v))))continue
  const state=gradeState(r)
  if(state==='invalid'||state==='pending'||state==='missing')continue
  if(state==='unknown'){partial=true;continue}
  confirmed=true
  if(state==='failed')continue
  const code=courseCode(r.code),name=normalized(r.name)
  const title=name?JSON.stringify([normalized(r.term),name]):''
  if(!code&&!title){partial=true;continue}
  if(code&&title){
   if(!codesByTitle.has(title))codesByTitle.set(title,new Set())
   codesByTitle.get(title).add(code)
  }
  passes.push({code,title,credit:num(r.credit)})
 }
 // One award per course code, even across terms and retakes. With no code
 // use the term and title only, so an unrelated semester cannot be merged.
 for(const {code,title,credit} of passes){
  const matches=codesByTitle.get(title)
  if(!code&&matches?.size>1){partial=true;continue}
  const id=code||matches?.values().next().value
  const key=id?'code:'+id:'title:'+title
  if(!credits.has(key))credits.set(key,new Set())
  if(credit!=null)credits.get(key).add(credit)
 }
 let earned=0
 for(const values of credits.values()){
  if(values.size!==1){partial=true;continue}
  earned+=values.values().next().value
 }
 return {earned:!confirmed||partial&&!earned?null:Number(earned.toFixed(10)),partial}
}
// Resolve duplicate course codes across the entire snapshot before applying
// a semester/search filter. A deliberate manual exclusion can resolve a tie.
function gradeEntries(records){
 const counts=new Map()
 const entries=records.map(row=>{
  // A placeholder is not a course ID shared by every uncoded course.
  const code=courseCode(row.code)
  const reason=exclusion(row)
  if(code&&!reason)counts.set(code,(counts.get(code)||0)+1)
  return {row,code,reason,...gradeCategory(row),...gradeValues(row)}
 })
 for(const e of entries){
  if(!e.reason&&counts.get(e.code)>1)e.reason='同一课程有多次成绩'
 }
 return entries
}
function gradeSummary(title,entries){
 const stats=totals(entries)
 return {title,...stats,count:stats.pointRows,entries,omitted:entries.length-stats.pointRows}
}
function gradeGroups(entries,key){
 const groups=new Map()
 for(const e of entries){
  const label=key(e)
  if(!groups.has(label))groups.set(label,[])
  groups.get(label).push(e)
 }
 return Array.from(groups,([label,items])=>gradeSummary(label,items))
}
function gradeProfiles(records){return analyzeGrades(gradeEntries(records))}
function analyzeGrades(entries){
 const required=entries.filter(e=>e.family==='required'),major=entries.filter(e=>e.family==='major')
 const groups=[gradeSummary('必修',required),gradeSummary('专业选修',major),gradeSummary('必修与专业选修',required.concat(major))]
 const all=gradeSummary('全部课程',entries)
 const uncertain=groups[2].omitted+entries.filter(e=>e.family==='conflict').length
 const categories=gradeGroups(entries,e=>e.title)
 const terms=gradeGroups(entries,e=>e.row.term||'未注明学期').sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true}))
 return {groups,uncertain,all,omitted:all.omitted,categories,terms}
}
const api={creditSummary,planTotal,isPlanTotal,gradeState,gradeProfiles,analyzeGrades,gradeEntries,gradeCategory,gradeValues,gradeSummary,gradeGroups,kinds,academic,validChoices,valid,partsValid,visibleParts,matchesGrade,metrics,examInfo,examSlot,roomSlots,search,num}
if(typeof module!=='undefined')module.exports=api;else root.GKStudy=api
})(globalThis)
