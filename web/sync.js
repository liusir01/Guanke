/* i莞大 · 校方只读课表与变动。仅处理页面明示的内容。 */
(function(g){
'use strict'
const K=g.K||require('./core.js'),read=g.fromSchool||require('./official.js')
const text=x=>String(x??'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim()
const tight=x=>text(x).replace(/\s+/g,'')
const nameKey=x=>tight(x).replace(/^\((?:面授公选|网络公选|线上公选|公共选修|混合公选|网课|公选)\)/,'')
const absent=s=>/^(?:[-/—–]+|无|空|null|未安排)?$/i.test(tight(s))
const roomKey=x=>tight(K.shortRoom(text(x))).toUpperCase().replace(/[－–—-]/g,'')
const eq=(a,b)=>nameKey(a)===nameKey(b)
const inside=(t,date)=>K.validDate(date)&&K.week(t,date)>0&&K.week(t,date)<=t.count
function fail(code){const e=Error(code);e.code=code;throw e}
function parseTerm(value){
 const m=tight(value).match(/(20\d\d)[-~至—](20\d\d)(?:学年度?)?(?:[-_/第]?)([12一二春秋])(?:季)?(?:学期)?/)
 if(!m||+m[1]+1!==+m[2])return ''
 return m[1]+'-'+m[2]+'-'+(/[1一秋]/.test(m[3])?1:2)
}
function readTerm(source,overrideStart){
 const code=parseTerm(source?.term)
 if(!code)fail('term')
 if(source?.all!==true)fail('weeks')
 const start=overrideStart||K.TERMS[code]||source.start
 if(!K.validDate(start)||K.day(start)!==1)fail('calendar')
 const result=read({...source,term:code,all:true})
 if(result.warnings.some(w=>!w.includes('校历')))fail('course')
 const t=result.term
 t.start=start
 if(!t.courses.length||t.courses.some(c=>!nameKey(c.name)))fail('course')
 const seen=new Set()
 t.courses=t.courses.filter(c=>{
  const k=JSON.stringify([nameKey(c.name),c.teacher,c.day,c.first,c.last,c.room,c.weeks])
  if(seen.has(k))return false
  seen.add(k);return true
 })
 return {code,term:K.cleanTerm(t)}
}
function headers(labels){
 if(!Array.isArray(labels)||labels.length>70)fail('headers')
 const keys={before:{},after:{},common:{}}
 for(let i=0;i<labels.length;i++){
  const s=tight(labels[i]).replace(/[()（）【】[\]·：:\/|＞>\-]/g,'')
  if(/调停课原因|事由|申请人|原因|申请时间|提交日期|操作|审批日期|备注|申请日期|更新时间|审批人|审核人/.test(s))continue
  if(/^(?:课程|科目|课程名|课程名称|教学课程|课程信息|调课课程|课程名称及代码)$/.test(s)){keys.name=i;continue}
  if(s==='调课方式'&&keys.kind!==undefined)continue
  if(/(?:调停|调课|停课|变动|异动|调整|变更|调补|调停补)(?:课)?(?:类别|类型|性质|方式)|^(?:类型|类别|异动|调停补课)$/.test(s)){keys.kind=i;continue}
  if(/(?:状态|审核结果|审批结果|是否通过|审批意见|是否生效)/.test(s)){keys.status=i;continue}
  if(/(?:学年学期|学期)$/.test(s)){keys.term=i;continue}
  const side=/调整后|更改后|变动后|调后|调课后|变更后|新|现(?:上课)?|补课|调至|改后|调入/.test(s)?'after':
   /调整前|变更前|变动前|调前|调课前|原|之前|停课|调出/.test(s)?'before':'common'
  const key=/教师|老师|任课人/.test(s)?'teacher':/地点|教室|场地|上课地址/.test(s)?'room':
   /星期|周几|周内/.test(s)?'day':/时间|安排|上课信息|周次及节次|时段|上课情况/.test(s)?'time':
   /节次|节数|节段|课节|节$/.test(s)?'period':/日期|年月日/.test(s)?'date':/周次|周序|周数|周$/.test(s)?'week':''
  if(key){keys[side][key]=i;continue}
  if(/^(?:原上课|原课程|调整前|调课前|调整后|调课后|新课程|新上课|调后|调前)$/.test(s))keys[side].time=i
 }
 if(keys.name===undefined||![keys.before,keys.after,keys.common].some(m=>['date','week','time','period'].some(k=>k in m)))fail('headers')
 return keys
}
function dayNumber(day){
 if(!day)return 0
 const s=tight(day).replace(/^(?:星期|周|礼拜)/,'').replace('天','日')
 if(/^[1-7]$/.test(s))return +s
 return s.length===1?K.DAYS.indexOf(s)+1:0
}
function position(t,fields,old){
 const str=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,absent(v)?'':text(v)]))
 const v=[str.date,str.time,str.week?str.week.replace(/周次?$/,'')+'周':'',str.day?'星期'+str.day.replace(/^(?:周|星期|礼拜)/,''):'',str.period?str.period.replace(/节次?$/,'')+'节':''].filter(Boolean).join(' ')
 const plain=tight(v).replace(/[～~至到—–－]/g,'-')
 if(!plain&&!str.room&&!str.teacher)return null
 const dates=[...plain.matchAll(/(20\d\d)[-年/.](\d{1,2})[-月/.](\d{1,2})日?/g)]
 if(dates.length>1)fail('dates')
 const dm=dates[0]
 let date=dm?`${dm[1]}-${K.z(+dm[2])}-${K.z(+dm[3])}`:''
 if(date&&!inside(t,date))fail('dates')
 const remain=dm?plain.replace(dm[0],''):plain
 const wd=remain.match(/(?:星期|礼拜|周)([一二三四五六日天])/)||v.match(/(?:星期|礼拜|周)\s*([1-7])(?=\s|$|第|\[)/)
 const d=dayNumber(str.day||wd?.[1])
 let wk=remain.match(/第?(\d{1,2})周/)
 if(/(?:^|[^\d])\d{1,2}[-,、]\d{1,2}周/.test(remain))fail('multiweek')
 if(wk&&(+wk[1]<1||+wk[1]>t.count))fail('dates')
 if(date&&(d&&d!==K.day(date)||wk&&+wk[1]!==K.week(t,date)))fail('dates')
 if(!date&&(wk||d)){
  const ww=wk?+wk[1]:old&&K.week(t,old.date)
  const dd=d||(old&&K.day(old.date))
  if(ww&&dd)date=K.dateOf(t,ww,dd)
 }
 if(!date&&old&&!wk&&!d)date=old.date
 const dayless=remain.replace(/第?\d{1,2}周/,'').replace(/(?:周|星期|礼拜)[一二三四五六日天1-7]/,'')
 const pm=dayless.match(/(?:^|[^\d])(?:第)?(\d{1,2}(?:(?:-|,|、)\d{1,2})*)节/)||dayless.match(/[\[【(](?:第)?(\d{1,2}(?:[-,、]\d{1,2})*)[\]】)]/)||dayless.match(/(?:^|第)(\d{1,2}-\d{1,2})$/)
 let first=0,last=0
 if(pm){
  const ns=pm[1].split(/[-,、]/).map(Number)
  if((/[,、]/.test(pm[1])||ns.length>2)&&ns.some((n,i)=>i&&ns[i-1]!==n-1))fail('period')
  first=ns[0];last=ns[ns.length-1]
 }else{
  const hm=dayless.match(/(\d{1,2}:\d\d)-(\d{1,2}:\d\d)/)
  if(hm){
   const a=hm[1].padStart(5,'0'),b=hm[2].padStart(5,'0')
   for(let i=1;i<=11;i++){
    const times=K.times({room:str.room||old?.room||'',first:i,last:i})
    if(times.begin===a)first=i
    if(times.end===b)last=i
   }
   if(!first||!last)fail('period')
  }else if(old){
   if(dayless.replace(/[第()[\]【】日:：,，]/g,'').match(/\d/))fail('period')
   first=old.first;last=old.last
  }
 }
 if((first||last)&&!(first>=1&&first<=last&&last<=11))fail('period')
 if(plain&&!(d||wk||dm||first&&last&&pm||dayless.includes(':')))fail('dates')
 return {date,week:wk?+wk[1]:0,day:d,first,last,room:str.room||'',teacher:str.teacher||''}
}
const isExtra=kind=>/^(?:部分|临时|单独|课程|安排|教学)?(?:补课|补排|补上|增课|加课|新增|增开|增加|补|加)(?:课|排课)?$/.test(kind)
const sameTeacher=(a,b)=>!a||!b||tight(a)===tight(b)
// 东莞理工的页面单独列出原排课范围、调整周次和调后周次。
// 30506 表示星期三 05–06 节。按周次逐一配对，不能把整个原排课范围都移走。
// The two week columns are parallel lists. Sorting each column separately
// can silently swap the destinations of a multi-week record.
function pairedWeeks(raw){
 const value=tight(raw).replace(/[、，;；]/g,',')
 const weeks=K.parseWeeks(value)
 if(!weeks.length||!value.includes(','))return weeks
 const parts=value.split(',').map(v=>K.parseWeeks(v))
 const order=parts.flat().filter(n=>weeks.includes(n))
 if(parts.some(x=>!x.length)||new Set(order).size!==weeks.length||order.length!==weeks.length)fail('multiweek')
 return order
}
function dgutRows(p){
 const heads=p.headers.map(tight)
 const index=key=>heads.indexOf(key)
 const before=index('调前时间'),after=index('调后时间'),when=index('调整周次'),target=index('调后周次'),initial=index('上课周次'),kind=index('调课类型')
 if(before<0||after<0||when<0||target<0||kind<0)return p.rows
 const decode=v=>{
  const s=tight(v)
  if(absent(s))return ''
  const m=s.match(/^([1-7])((?:\d\d){1,11})$/)
  if(!m)fail('period')
  const ns=m[2].match(/\d\d/g).map(Number)
  if(ns.some(n=>n<1||n>11)||(ns.length>2&&ns.some((n,i)=>i>0&&ns[i-1]+1!==n))||ns[ns.length-1]<ns[0])fail('period')
  return '星期'+K.DAYS[+m[1]-1]+' 第'+ns[0]+'-'+ns[ns.length-1]+'节'
 }
 const out=[]
 for(const [line,src] of p.rows.entries()){
  if(!Array.isArray(src)||src.length!==heads.length||src.some(v=>typeof v!=='string'||v.length>700))fail('row')
  const status=tight(src[index('状态')])
  if(/撤回|撤销|取消|作废|拒绝|驳回|不通过|未通过|不同意|未生效|待审|未审|审批中|审核中|无效|退回|未提交/.test(status))continue
  const type=tight(src[kind]),cancel=/停课|停上/.test(type)&&!/补/.test(type)
  const extra=isExtra(type)
  const pre=extra?'':decode(src[before]),post=cancel?'':decode(src[after])
  let from=extra?[]:pairedWeeks(src[when])
  const original=K.parseWeeks(src[initial]||'')
  if(!from.length&&!extra&&absent(src[when])&&(/全|整/.test(type)||original.length===1))from=original
  if(!extra&&(!pre||!from.length))fail('multiweek')
  let to=cancel?[]:pairedWeeks(src[target])
  if(!cancel&&!to.length&&absent(src[target])&&/地点|教室|场地|教师/.test(type))to=from.slice()
  if(!cancel&&(!to.length||!extra&&from.length!==to.length))fail('multiweek')
  if(!cancel&&!post&&!/地点|教室|场地|教师/.test(type))fail('period')
  for(let i=0;i<Math.max(from.length,to.length);i++){
   const r=src.slice()
   if(initial>=0)r[initial]=''
   r[when]='';r[target]=''
   r[before]=extra?'':'第'+from[i]+'周 '+pre
   r[after]=cancel?'':'第'+to[i]+'周 '+(post||pre)
   if(cancel&&index('调后地点')>=0)r[index('调后地点')]=''
   r.record=line+1
   out.push(r)
  }
 }
 return out
}

function parseChanges(t,code,pages){
 if(!Array.isArray(pages)||!pages.length||pages.length>25)fail('missing')
 const changes=[],seen=new Set()
 let relevant=0,declared=false
 for(const [pi,p] of pages.entries()){
  if(!p||!Array.isArray(p.rows)||p.rows.length>500||p.more!== (pi+1<pages.length))fail('pages')
  const keys=headers(p.headers)
  const supplementOnly=keys.kind===undefined&&!Object.keys(keys.before).length&&
    p.headers.some(h=>/^补课(?:日期|时间|周次|星期|节次)/.test(tight(h)))
  if(p.term&&parseTerm(p.term)!==code&&keys.term===undefined)fail('different-term')
  if(parseTerm(p.term)===code)declared=true
  if(!p.rows.length&&!(pages.length===1&&p.empty===true&&declared))fail('empty')
  for(const r of dgutRows(p)){
   if(!Array.isArray(r)||r.length!==p.headers.length||r.some(v=>typeof v!=='string'||v.length>700))fail('row')
   if(keys.term!==undefined&&parseTerm(r[keys.term])!==code){if(!parseTerm(r[keys.term]))fail('different-term');continue}
   relevant++
   const kind=supplementOnly?'补课':tight(r[keys.kind]),status=tight(r[keys.status])
   if(/撤回|撤销|已取消|已作废|拒绝|驳回|不通过|未通过|不同意|未生效|待审|未审|审批中|审核中|无效|退回|未提交|已废弃/.test(status+kind))continue
   if(keys.status!==undefined&&!/^(?:(?:已|审批|审核|已审核|已审批|学校审核|教务处审核|院系审核|最终审核|终审)?(?:通过|同意|生效|批准|完成|审核|审批)|正常|有效|是|已执行|已处理|已发布)$/.test(status))fail('status')
   const name=text(r[keys.name]).replace(/^\[[^\]]+\]\s*/,'')
   if(!name||name.length>120)fail('name')
   const take=m=>Object.fromEntries(Object.entries(m).filter(([,idx])=>!absent(r[idx])).map(([k,idx])=>[k,text(r[idx])]))
   const common=take(keys.common),before=take(keys.before),after=take(keys.after)
   const teacher=before.teacher||common.teacher||''
   delete common.teacher
   const cancel=/^停(?:课)?|停课|取消课程|停上/.test(kind)&&!/补/.test(kind)
   const extra=isExtra(kind)
   if(kind&&!extra&&!/调|变更|变动|停|补|加|新增|增开|换|取消课程|更改|修改/.test(kind))fail('kind')
   // An added lesson may cite a prior meeting for context. Only an
   // explicit reschedule or cancellation removes a scheduled lesson.
   const from=extra?null:position(t,{...common,...before})
   const to=cancel?null:position(t,{...(extra&&!after.time&&!after.date&&!after.week?common:{}),...after},from)
   if(extra&&to&&!to.room&&common.room)to.room=common.room
   if(!from&&!to||!from&&!extra||!cancel&&!to||cancel&&Object.keys(after).length)fail('incomplete')
   if(!from&&!to?.date||from&&!from.date&&!from.week)fail('dates')
   if(!from&&(!to.first||!to.last))fail('period')
   if(!declared&&keys.term===undefined&&!r.some(s=>/20\d{2}[-年/.]\d{1,2}[-月/.]\d{1,2}/.test(s)))fail('different-term')
   const c={name,teacher,kind:!to?'停课':!from?'补课':'调课',from,to}
   if(JSON.stringify(c).length>1600)fail('row')
   const key=JSON.stringify(c)
   if(!seen.has(key)){seen.add(key);if(r.record)c.record=(pi+1)+'-'+r.record;changes.push(c)}
  }
 }
 if(!relevant&&!declared)fail('different-term')
 if(changes.length>500)fail('pages')
 return changes
}
// Read only an explicit, whole-day mapping. "调休上班" alone, scope-limited
// notices and a bare weekday do not define which teaching week to project.
function noticeDays(t,notes,calendar=false){
 const moves=[]
 const date=String.raw`(?:(?:20\d\d[年./-])?\d{1,2}[月./-]\d{1,2}日?(?:\((?:星期|周)[一二三四五六日天]\))?|第[一二三四五六七八九十\d]{1,3}(?:教学)?周(?:星期|周)[一二三四五六日天])`
 const days=new RegExp(date,'g')
 const digit=s=>'一二三四五六七八九'.indexOf(s||'-')+1
 function number(s){
  if(/^\d{1,2}$/.test(s))return +s
  if(/^[一二]?十[一二三四五六七八九]?$|^三十$/.test(s)){
   const [tens,units]=s.split('十')
   return (digit(tens)||1)*10+digit(units)
  }
  return s.length===1?digit(s):0
 }
 function readDay(raw){
  const wd=raw.match(/(?:星期|周)([一二三四五六日天])\)?$/)
  const d=dayNumber(wd?.[1])
  const wm=raw.match(/^第(.+?)(?:教学)?周(?:星期|周)/)
  if(wm){
   const w=number(wm[1])
   return w>0&&w<=t.count&&d?K.dateOf(t,w,d):''
  }
  const m=raw.match(/^(?:(20\d\d)[年./-])?(\d{1,2})[月./-](\d{1,2})/)
  if(!m)return ''
  const y=+t.start.slice(0,4),tail='-'+K.z(+m[2])+'-'+K.z(+m[3])
  const day=(m[1]?[+m[1]]:[y,y+1]).map(n=>n+tail).find(v=>inside(t,v))
  return day&&(!d||d===K.day(day))?day:''
 }
 for(const raw of notes||[]){
  const line=tight(text(raw).replace(/\n/g,';'))
  if(!line||line.length>480||/年级|学院|专业|部分|校区|研究生|行政班|实验|选修|另行|不补|取消|撤销|待定|自行|酌情|除外|上午|下午|晚上|第\d+节|视情况/.test(line))continue
  for(const part of line.split(/[。;；\n]/)){
   if(!part)continue
   for(const str of part.replace(/[,，](?=补上|补|按|改上|上第|调至)/g,'').split(/[,，]/)){
    const found=str.match(days)
    if(found?.length!==2)continue
    const text=str.replace(days,'@').replace(/^(?:\d+[、.]|(?:国庆节?|中秋节?|劳动节|元旦|清明节|端午节|节假日)?(?:调休|补课|调课|教学)(?:安排|通知)?[:：])?/,'')
     .replace(/^(?:全校|全体本科生|本科生|本科|学校)?(?:统一)?/,'')
    const direct=/^@(?:的)?(?:全部|全天)?(?:课|课程|教学安排)?(?:调整到|调整至|调至|调到|移至|改至|改到|顺延至|提前至|安排在|改在|在)@(?:补上|补课|上课|进行)?$/.test(text)
    const reverse=/^@(?:上|补|补上|补课|补回|改上|按|按原|执行|按照|安排上)@的?(?:全部|全天)?(?:课|课程|课表|教学安排|教学计划)(?:上课|执行|进行)?$/.test(text)
    if(!direct&&!reverse||!/(?:课|教学|调至|调到|补上)/.test(text))continue
    const pair=found.map(readDay)
    if(!pair[0]||!pair[1]||pair[0]===pair[1])continue
    moves.push({from:pair[direct?0:1],to:pair[direct?1:0],...(calendar?{calendar:true}:{})})
   }
  }
 }
 return moves
}
function calendarDays(t,code,page){
 if(!page||!Array.isArray(page.rows)||!page.rows.length||page.rows.length>35||page.more)return null
 const declared=parseTerm(page.term)
 if(declared?declared!==code:page.term!=='校方当前教学日历'||page.rows.length<3)return null
 let anchored=0
 for(const [i,row] of page.rows.entries()){
  if(!row||Number(row.week)!==i+1||typeof row.remark!=='string')return null
  for(const [v,d] of [[row.start,1],[row.end,7]]){
   const m=tight(v).match(/^(?:(\d{1,2})月)?(\d{1,2})日?$/)
   const actual=K.dateOf(t,i+1,d)
   if(!m||+m[2]!==+actual.slice(-2)||m[1]&&+m[1]!==+actual.slice(5,7))return null
   if(m[1])anchored++
  }
 }
 if(!anchored||!declared&&(anchored<2||K.TERMS[code]!==t.start||!inside(t,K.now().date)))return null
 return K.dayMoves(t,[...noticeDays(t,t.notes),...noticeDays(t,page.rows.map(r=>r.remark),true)])
}
// 将新课表与授课规则对应。稳定 ID 可以保住颜色、短课名、备注和本地调课。
function assign(t,old){
 const rest=(old?.courses||[]).filter(c=>!c.extra)
 const adopted=new Set(),colors=new Map()
 for(const n of t.courses){
  const candidates=rest.filter(o=>!adopted.has(o.id)&&eq(o.name,n.name)&&o.first===n.first&&o.last===n.last&&o.day===n.day)
  const score=o=>(o.teacher===n.teacher?5:0)+(o.room===n.room?3:0)+(o.weeks.join()==n.weeks.join()?6:0)+(o.school?1:0)
  // A week/room edit must not hand custom labels to another teacher.
  const exact=n.teacher?candidates.filter(c=>tight(c.teacher)===tight(n.teacher)):[]
  const pool=exact.length?exact:candidates.filter(c=>!n.teacher||!c.teacher)
  let best=pool.sort((a,b)=>score(b)-score(a))[0]
  // A whole section can move to another weekday/period. Only inherit notes
  // if the old and new school timetables identify the same unique section.
  if(!best&&n.teacher){
   const sameSection=c=>eq(c.name,n.name)&&tight(c.teacher)===tight(n.teacher)
   const prior=rest.filter(c=>c.school&&sameSection(c))
   if(prior.length===1&&!adopted.has(prior[0].id)&&t.courses.filter(sameSection).length===1&&
      prior[0].weeks.join()===n.weeks.join())best=prior[0]
  }
  if(best&&(best.school||(!old.courses.some(c=>c.school)&&(!best.teacher||!n.teacher||best.teacher===n.teacher)))){
   adopted.add(best.id)
   Object.assign(n,{id:best.id,note:best.note,short:best.short,color:best.color,bell:best.bell})
   colors.set(nameKey(n.name),n.color)
  }
  n.school=true
 }
 for(const c of t.courses)if(!adopted.has(c.id)&&colors.has(nameKey(c.name)))c.color=colors.get(nameKey(c.name))
 if(!old)return
 t.id=old.id;t.title=old.title;t.count=Math.max(t.count,old.count);t.events=old.events.map(e=>({...e}))
 t.courses.push(...rest.filter(c=>!c.school&&!adopted.has(c.id)).map(c=>({...c})))
 for(const o of old.overrides)if(!o.school){
  if(old.courses.some(c=>c.id===o.id&&c.extra))continue // Reattach after extra lessons have stable IDs.
  if(!t.courses.some(c=>c.id===o.id&&c.weeks.includes(o.w)))fail('local-conflict')
  t.overrides.push({...o})
 }
}
const fieldKey=(pos)=>pos?[pos.date,pos.first,pos.last,roomKey(pos.room)].join('/'):''
const at=(x,pos)=>!!pos&&(!pos.date||x.date===pos.date)&&(!pos.week||x.week===pos.week)&&(!pos.day||x.day===pos.day)&&
 (!pos.first||pos.first===x.first&&pos.last===x.last)&&(!pos.room||roomKey(pos.room)===roomKey(x.room))
function apply(t,changes,old){
 const base=t.courses.filter(c=>c.school)
 const slots=K.slots({...t,courses:base,events:[],overrides:[],makeups:[]})
 const history=[],todo=[...changes],byName=new Map()
 const remember=x=>{
  const k=nameKey(x.name)
  if(!byName.has(k))byName.set(k,[])
  byName.get(k).push(x)
 }
 slots.forEach(remember)
 const slotKey=x=>x.id+'/'+x.origin
 // Rebuild the school layer first, then verify it against the occurrence
 // that the user actually edited. An unrelated new change still conflicts.
 const masked=t.overrides.filter(o=>o.schoolBase)
 t.overrides=t.overrides.filter(o=>!o.schoolBase)
 const indexes=new Map(t.overrides.map((o,i)=>[o.id+'/'+o.w,i]))
 // 部分教务表按最新一条在前排序。先应用找得到来源的一条，再重试依赖它的记录。
 const setOverride=o=>{
  const k=o.id+'/'+o.w,i=indexes.get(k)
  if(i!==undefined&&!t.overrides[i].school)fail('local-conflict')
  if(i===undefined){indexes.set(k,t.overrides.length);t.overrides.push(o)}
  else t.overrides[i]=o
 }
 function insert(c,pos){
  const staff=pos.teacher||c.teacher
  const peers=base.filter(b=>eq(b.name,c.name)&&sameTeacher(b.teacher,staff))
  const peer=staff&&peers.find(b=>tight(b.teacher)===tight(staff))||peers[0]
  const rooms=new Set(peers.map(b=>b.room)),teachers=new Set(peers.map(b=>b.teacher))
  if(!inside(t,pos.date)||!pos.first||!pos.last)fail('dates')
  const week=K.week(t,pos.date),day=K.day(pos.date)
  const previous=old?.courses.filter(v=>v.extra&&eq(v.name,c.name)&&v.day===day&&v.first===pos.first&&
    v.last===pos.last&&v.weeks[0]===week&&sameTeacher(staff,v.teacher)&&
    (!pos.room||roomKey(pos.room)===roomKey(v.room))&&!t.courses.some(n=>n.id===v.id))
  const prior=previous?.length===1?previous[0]:null
  const n={id:prior?.id||K.uid(),name:c.name,day,first:pos.first,last:pos.last,weeks:[week],
    room:pos.room||(rooms.size===1?peer.room:''),teacher:staff||(teachers.size===1?peer.teacher:''),
    short:prior?.short??peer?.short??'',color:prior?.color??peer?.color??(base.length%8),bell:prior?.bell||'auto',note:prior?.note||'',school:true,extra:true}
  t.courses.push(n)
  K.slots({...t,courses:[n],events:[],overrides:[],makeups:[]}).forEach(remember)
 }
 function process(c,final){
  const candidates=(byName.get(nameKey(c.name))||[]).filter(x=>!x.gone)
  let a=candidates.filter(x=>at(x,c.from)&&sameTeacher(x.teacher,c.teacher))
  if(a.length>1&&c.teacher){
   const exact=a.filter(x=>tight(x.teacher)===tight(c.teacher))
   if(exact.length)a=exact
  }
  if(a.length>1)fail('ambiguous')
  const origin=a[0]
  if(c.from&&!origin&&!final)return false
  const from=origin?{...c.from,date:origin.date,week:origin.week,day:origin.day,first:origin.first,last:origin.last}:c.from
  const targetDate=c.to&&(c.to.date||origin&&K.dateOf(t,c.to.week||origin.week,c.to.day||origin.day))
  const dest=c.to&&{...c.to,date:targetDate,first:c.to.first||origin?.first,last:c.to.last||origin?.last,
   room:c.to.room||origin?.room||'',teacher:c.to.teacher||origin?.teacher||c.teacher||''}
  if(dest&&(!inside(t,dest.date)||!dest.first||!dest.last))fail('dates')
  if(dest){dest.day=K.day(dest.date);dest.week=K.week(t,dest.date)}
  const existing=dest?candidates.filter(x=>x!==origin&&at(x,dest)&&sameTeacher(x.teacher,dest.teacher)):[]
  if(existing.length>1)fail('ambiguous')
  const already=existing[0]
  if(origin){
   const o={id:origin.id,w:origin.origin,school:true,skip:!dest||!!already}
   if(!o.skip)Object.assign(o,{date:dest.date,first:dest.first,last:dest.last,room:dest.room,bell:origin.bell||'auto',teacher:dest.teacher})
   setOverride(o)
   if(o.skip)origin.gone=true
   else Object.assign(origin,dest)
  }else if(!already){
   if(!c.from)insert(c,dest)
   else if(c.to){
    // 原节次已从学期表移除，且没有可验证的目标时，保持上次成功版本。
    if(!base.some(n=>eq(n.name,c.name))||candidates.some(x=>at(x,{...c.from,room:''})))fail('source')
    insert(c,dest)
   }else if(!base.some(n=>eq(n.name,c.name))||candidates.some(x=>at(x,{...c.from,room:''})))fail('source')
  }
  if(already&&!indexes.has(slotKey(already))){
   setOverride({id:already.id,w:already.origin,school:true,skip:false,date:already.date,first:already.first,last:already.last,room:already.room,bell:already.bell,
    ...(!c.from?{extra:true}:{})})
  }
  history.push({...c,from,to:dest||null})
  return true
 }
 while(todo.length){
  let progress=0
  for(let i=0;i<todo.length;)if(process(todo[i],false)){todo.splice(i,1);progress++}else i++
  if(!progress){for(const c of todo)process(c,true);break}
 }
 for(const local of masked){
  const i=indexes.get(local.id+'/'+local.w),prior=local.schoolBase
  if(i===undefined){
   const {schoolBase,...edit}=local
   t.overrides.push(edit) // school withdrew the change, undo now restores the base course
  }else{
   const fresh=t.overrides[i]
   if(fresh.skip||fieldKey(fresh)!==fieldKey(prior)||(fresh.teacher||'')!==(prior.teacher||'')||!!fresh.extra!==!!prior.extra)fail('local-conflict')
   t.overrides[i]={...local,schoolBase:fresh}
  }
 }
 // Local one-off edits to a supplementary lesson belong to that exact
 // lesson. Never silently discard or transfer them when the school changes it.
 for(const o of old?.overrides||[]){
  if(o.school||!old.courses.some(c=>c.id===o.id&&c.extra))continue
  if(!t.courses.some(c=>c.id===o.id&&c.extra&&c.weeks.includes(o.w))||indexes.has(o.id+'/'+o.w))fail('local-conflict')
  t.overrides.push({...o})
 }
 return {term:K.cleanTerm(t),history}
}
function prepare(input,old){
 const t=K.cleanTerm(input.term)
 if(old&&old.start!==t.start)fail('calendar')
 if(old?.courses.some(c=>c.school)){
  const prev=old.courses.filter(c=>c.school&&!c.extra)
  if(prev.length>=4&&t.courses.length*2<prev.length)fail('short')
  if(!prev.some(a=>t.courses.some(b=>eq(a.name,b.name))))fail('changed')
 }
 assign(t,old)
 const makeupDays=K.dayMoves(t,[...noticeDays(t,t.notes),...(old?.makeups||[]).filter(v=>v.calendar)])
 if(makeupDays.length)t.makeups=makeupDays
 return K.cleanTerm(t)
}
// Only fields which identify the school's scheduled meetings participate in
// this guard. Colours, notes, bell settings, personal events and manual
// adjustments are read afresh when the last change page arrives.
function schoolVersion(t,includeExtra=true){
 const rows=t.courses.filter(c=>c.school&&(includeExtra||!c.extra)).map(c=>
  [c.id,c.name,c.teacher,c.day,c.first,c.last,c.room,c.weeks,!!c.extra])
 return JSON.stringify([t.id,t.start,t.count,rows.sort((a,b)=>a[0].localeCompare(b[0]))])
}
function stage(input,old,previous=[]){
 const term=prepare(input,old)
 if(!old)return {term,history:[]}
 const adjusted=old.courses.some(c=>c.extra)||old.overrides.some(o=>o.school||o.schoolBase)
 if(!adjusted&&!previous?.length)return {term,history:[]}
 if(!Array.isArray(previous))fail('keep-changes')
 if(schoolVersion(term,false)===schoolVersion(old,false)){
  // Keep the exact effective timetable until a complete, confirmed response
  // is available. This also preserves locally edited supplementary lessons.
  term.courses.push(...old.courses.filter(c=>c.extra))
  term.overrides=old.overrides
  return {term:K.cleanTerm(term),history:previous}
 }
 if(!previous.length)fail('keep-changes')
 try{
  const result=apply(term,previous,old)
  return {term:result.term,history:previous}
 }catch(_){fail('keep-changes')}
}
function reconcile(live,code,pages){
 // Never re-import the original capture over edits made during the request.
 // Strip only the previous school overlay, and regenerate it all at once.
 const t=K.cleanTerm(live)
 const extraIDs=new Set(t.courses.filter(c=>c.extra).map(c=>c.id))
 t.courses=t.courses.filter(c=>!c.extra)
 t.overrides=t.overrides.filter(o=>!o.school&&!extraIDs.has(o.id))
 return {...apply(t,parseChanges(t,code,pages),live),issue:''}
}
function merge(input,old,pages,previous){
 const t=prepare(input,old)
 let changes,issue=''
 try{changes=parseChanges(t,input.code,pages)}catch(e){issue=e.code||'unknown'}
 // 变动列表损坏时不能把已经核实过的变动抹掉。
 if(issue&&old&&(previous?.length||old.courses.some(c=>c.school&&c.extra)||old.overrides.some(o=>o.school||o.schoolBase)))fail('keep-changes')
 if(issue)return {term:K.cleanTerm(t),history:[],issue}
 try{return {...apply(K.cleanTerm(t),changes,old),issue:''}}
 catch(e){
  if(old?.courses.some(c=>c.school)||previous?.length)throw e
  return {term:K.cleanTerm(t),history:[],issue:e.code||'unknown'}
 }
}
const api={parseTerm,readTerm,parseChanges,stage,reconcile,schoolVersion,merge,headers,position,fieldKey,calendarDays}
g.GKSchool=api
if(typeof module!=='undefined')module.exports=api
})(globalThis)
