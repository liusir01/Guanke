/* i莞大 · 学期、周次、课次展开和日历。所有日期按上海时间计算。 */
(function(root){
'use strict';
const DAYS = '一二三四五六日'
const TIMES = ['08:30-09:15','09:25-10:10','10:25-11:10','11:15-12:00','14:30-15:15','15:25-16:10','16:25-17:10','17:20-18:05','19:30-20:15','20:25-21:10','21:15-22:00'].map(x=>x.split('-'))
const TERMS = {'2025-2026-1':'2025-09-08','2025-2026-2':'2026-03-09','2026-2027-1':'2026-08-31','2026-2027-2':'2027-02-22'}
const z=n=>('0'+n).slice(-2)
const range=(a,b)=>Array.from({length:Math.max(b-a+1,0)},(_,i)=>i+a)
const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('')
const validDate=s=>typeof s==='string' && /^20\d\d-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
function now(ms=Date.now()){const d=new Date(ms+28800000);return {date:d.toISOString().slice(0,10),time:d.toISOString().slice(11,16),mins:d.getUTCHours()*60+d.getUTCMinutes()}}
const plus=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const diff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000)
const day=date=>(new Date(date).getUTCDay()+6)%7+1
const monday=date=>plus(date,1-day(date))
const week=(t,date=now().date)=>1+Math.floor(diff(date,t.start)/7)
const dateOf=(t,w,d)=>plus(t.start,7*(w-1)+d-1)
const md=(date,cn=false)=>+date.slice(5,7)+(cn?'月':'/')+(+date.slice(-2))+(cn?'日':'')
const mins=s=>+s.slice(0,2)*60+Number(s.slice(3,5))
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
const termTitle=k=>/^\d{4}-\d{4}-[12]$/.test(k)?(+k.slice(0,4)+(k.endsWith('2')?1:0))+(k.endsWith('1')?' 年秋季':' 年春季'):k
function blank(date=now().date){
 const keys=Object.keys(TERMS),k=keys.filter(k=>TERMS[k]<=date).pop()||keys[0]
 return {id:uid(),title:termTitle(k),start:TERMS[k],count:20,courses:[],notes:[],overrides:[],events:[]}
}
function parseWeeks(x,max=30){
 const clean=String(x).normalize('NFKC').replace(/[～~至到—–－]/g,'-').replace(/[、，；;]/g,',').replace(/[\s第周次(){}[\]]/g,'')
 const all=new Set()
 if (!clean) return []
 for (let part of clean.split(',')){
  // A marker belongs to its segment, e.g. 1-5周(单)、第8周.
  const parity=part.match(/[单双]/g)||[]
  if(parity.length>1)return []
  const p=parity[0]
  const val=part.replace(/[单双]/g,'')
  const m=val.match(/^(\d{1,2})(?:-(\d{1,2}))?$/)
  if(!m)return []
  const a=+m[1],b=+(m[2]||a)
  if(a<1||b>max||a>b)return []
  for(let i=a;i<=b;i++)if(!p||(p==='单'?i%2:!(i%2)))all.add(i)
 }
 return [...all].sort((a,b)=>a-b)
}
function weekText(ns){
 if(ns.length>=3 && ns.slice(1).every((n,i)=>n-ns[i]===2))return ns[0]+'–'+ns[ns.length-1]+'周'+(ns[0]%2?'单':'双')
 const a=[]
 for(let i=0;i<ns.length;i++){let n=ns[i];while(i+1<ns.length&&ns[i+1]===ns[i]+1)i++;a.push(n===ns[i]?n:n+'–'+ns[i])}
 return a.join('、')+'周'
}
const shortRoom=v=>{if(!v)return '地点待定'; const m=v.match(/[（(]([^()（）]+)[）)]\s*$/);return m?m[1]:v}
function shifted(c){
 if(c.bell==='normal')return false
 if(c.bell==='late')return true
 return !String(c.room).includes('莞城')&&/(^|松山湖(?:校区)?\s*|[（(\s])7(?:号(?:教学)?楼|[A-Fa-f][\-－]?\d{3})|第七教学楼/.test(c.room)
}
function times(c){
 const bell=i=>shifted(c)&&i===3?['10:30','11:15']:shifted(c)&&i===4?['11:20','12:05']:TIMES[i-1]
 return {begin:bell(c.first)[0],end:bell(c.last)[1]}
}
// Only the school can move an entire teaching day. Workdays from the public
// holiday calendar never participate. Keep the moves separate from one-off
// overrides so a corrected notice can be removed without losing the base course.
function dayMoves(t,values){
 if(!Array.isArray(values)||values.length>64)return []
 const unique=new Map(),use=new Map()
 const inside=d=>validDate(d)&&week(t,d)>=1&&week(t,d)<=t.count
 for(const v of values){
  if(!v||!inside(v.from)||!inside(v.to)||v.from===v.to)continue
  const key=v.from+'/'+v.to
  if(unique.has(key))continue
  unique.set(key,{from:v.from,to:v.to,...(v.calendar===true?{calendar:true}:{})})
  for(const d of [v.from,v.to])use.set(d,(use.get(d)||0)+1)
 }
 // Contradictory or chained dates require a more specific school record.
 return Array.from(unique.values()).filter(v=>use.get(v.from)===1&&use.get(v.to)===1)
}
function projectDays(t,rows,moves,overrides){
 if(!moves?.length)return rows
 const targets=new Map(moves.map(m=>[m.from,m.to]))
 const destinations=new Set(targets.values()),byTime=new Map()
 const key=(x,date)=>date+'/'+x.first+'/'+x.last+'/'+x.name.trim()
 for(const x of rows)if(x.school&&destinations.has(x.date)){
  const k=key(x,x.date)
  if(!byTime.has(k))byTime.set(k,[])
  byTime.get(k).push(x)
 }
 const out=[]
 for(const x of rows){
  const target=x.school&&!x.change&&targets.get(x.date)
  if(!target){out.push(x);continue}
  const placed=byTime.get(key(x,target))?.filter(y=>!x.teacher||!y.teacher||x.teacher===y.teacher)
  // Some semesters already include the rescheduled meeting in the base
  // timetable. Keep its assigned room, identity, and bell times.
  if(placed?.length===1){
   const actual=placed[0]
   // A local adjustment may predate a timetable refresh which first adds
   // the destination. Keep the identity the student edited until undo.
   const source=overrides.get(x.id+'/'+x.origin),dest=overrides.get(actual.id+'/'+actual.origin)
   if(source&&!source.school&&(!dest||dest.school)){
    Object.assign(actual,{id:x.id,origin:x.origin,key:x.key,weeks:x.weeks,short:x.short,note:x.note,color:x.color})
   }
   Object.assign(actual,{extra:true,change:true,makeupFrom:x.date})
   continue
  }
  if(placed?.length){out.push(x);continue}
  x.makeupFrom=x.date
  x.extra=x.change=true
  x.date=target;x.day=day(target);x.week=week(t,target)
  out.push(x)
 }
 return out
}
// A local edit can mask one school change. Retain it through repeated edits
// and restore it on undo, including its teacher, bell and supplementary flag.
function editOccurrence(t,id,w,edit){
 const i=t.overrides.findIndex(o=>o.id===id&&o.w===w)
 const old=t.overrides[i],base=old?.school?old:old?.schoolBase
 if(i>=0)t.overrides.splice(i,1)
 if(edit)t.overrides.push({...edit,id,w,...(base?{schoolBase:base}:{})})
 else if(base)t.overrides.push(base)
}
function slots(t){
 const index=new Map(t.overrides.map(o=>[o.id+'/'+o.w,o]))
 let out=[]
 for (let c of t.courses){
  for(let w of c.weeks){
   const entry=index.get(c.id+'/'+w)
   const o=entry?.school?entry:entry?.schoolBase
   if(o&&o.skip)continue
   let x={...c,origin:w,date:dateOf(t,w,c.day),change:!!o||!!c.extra,key:c.id+'_'+w}
   if(o?.school&&o.extra)x.extra=true
   if(o){Object.assign(x,{date:o.date,day:day(o.date),first:o.first,last:o.last,room:o.room,teacher:o.teacher||c.teacher,bell:o.bell||'auto'})}
   Object.assign(x,times(x),{week:week(t,x.date)})
   out.push(x)
  }
 }
 if(t.makeups?.length)out=projectDays(t,out,t.makeups,index)
 // Resolve pre-placed makeups before applying local edits. Otherwise hiding
 // their destination resurrects the source and moving it creates a duplicate.
 if(t.overrides.some(o=>!o.school))out=out.filter(x=>{
  const o=index.get(x.id+'/'+x.origin)
  if(!o||o.school)return true
  if(o.skip)return false
  Object.assign(x,{change:true,date:o.date,day:day(o.date),week:week(t,o.date),
   first:o.first,last:o.last,room:o.room,bell:o.bell||'auto'})
  Object.assign(x,times(x))
  return true
 })
 for(const e of t.events)out.push({...e,key:e.id,day:day(e.date),week:week(t,e.date),event:true})
 out.sort((a,b)=>a.date.localeCompare(b.date)||a.begin.localeCompare(b.begin)||a.end.localeCompare(b.end))
 for(let i=0;i<out.length;i++){
  for(let j=i+1;j<out.length&&out[j].date===out[i].date&&out[j].begin<out[i].end;j++)out[j].conflict=out[i].conflict=true
 }
 return out
}
function cleanTerm(src){
 const bad=()=>{throw Error('课表内容有误，请核对日期、节次和周数。')}
 function str(x,max=100){if(typeof x!=='string'||x.length>max)bad();return x.trim()}
 const arr=(x,n)=>{if(!Array.isArray(x)||x.length>n)bad();return x}
 const ids=new Set()
 function readId(id){if(!/^[a-zA-Z0-9-]{1,64}$/.test(id)||ids.has(id)||typeof id!=='string')bad(); ids.add(id);return id}
 if(!src||!validDate(src.start)||day(src.start)!==1||!int(src.count,1,30))bad()
 const t={title:str(src.title,45),start:src.start,count:src.count,id:readId(src.id)}
 if(!t.title)bad()
 const base=c=>{if(!c||!int(c.color,0,7)||!str(c.name,120))bad();return {name:str(c.name,120),id:readId(c.id),room:str(c.room),color:c.color,note:str(c.note||'',1500)}}
 const parts=c=>{if(!int(c.first,1,11)||!int(c.last,c.first,11))bad();return {first:c.first,last:c.last,bell:['late','normal'].includes(c.bell)?c.bell:'auto'}}
 t.courses=arr(src.courses,250).map(c=>{
  if(!int(c.day,1,7)||!arr(c.weeks,t.count).length||c.weeks.some((w,i)=>!int(w,1,t.count)||(i&&c.weeks[i-1]>=w)))bad()
  return {...base(c),...parts(c),teacher:str(c.teacher),short:str(c.short||'',20),day:c.day,weeks:[...c.weeks],...(c.school?{school:true}:{}),...(c.school&&c.extra?{extra:true}:{})}
 })
 t.notes=arr(src.notes||[],90).map(n=>str(n,480)).filter(Boolean)
 const inside=d=>validDate(d)&&week(t,d)>0&&week(t,d)<=t.count
 const moves=dayMoves(t,src.makeups)
 if(moves.length)t.makeups=moves
 const position=o=>{
  if(!inside(o.date))bad()
  return {...parts(o),date:o.date,room:str(o.room),...(o.school&&o.teacher?{teacher:str(o.teacher)}:{})}
 }
 const done=new Set()
 t.overrides=arr(src.overrides||[],7500).map(o=>{
  if(!t.courses.some(c=>c.id===o.id&&c.weeks.includes(o.w))||done.has(o.id+'/'+o.w))bad()
  done.add(o.id+'/'+o.w)
  let m={id:o.id,w:o.w,skip:!!o.skip,...(o.school?{school:true}:{})}
  if(!o.school&&o.schoolBase){
   const b=o.schoolBase
   if(!b.school||b.skip||b.id!==o.id||b.w!==o.w)bad()
   m.schoolBase={id:o.id,w:o.w,skip:false,school:true,...(b.extra?{extra:true}:{}),...position(b)}
  }
  if(m.skip)return m
  if(o.school&&o.extra)m.extra=true
  return {...m,...position(o)}
 })
 t.events=arr(src.events||[],360).map(e=>{
  if(!inside(e.date)||[e.begin,e.end].some(x=>typeof x!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(x))||e.begin>=e.end)bad()
  return {...base(e),...(e.kind==='考试'&&Number.isSafeInteger(e.addedAt)&&e.addedAt>0&&e.addedAt<4102444800000?{addedAt:e.addedAt}:{}),date:e.date,begin:e.begin,end:e.end,kind:['考试','作业','活动','其他'].includes(e.kind)?e.kind:'其他'}
 })
 return t
}
function toICS(items,alarm=15){
 const esc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c)
 const stamp=d=>new Date(d).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
 const list=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Guanke//My timetable v1//ZH','CALSCALE:GREGORIAN','X-WR-CALNAME:i莞大 · 课程日程']
 const ts=stamp(Date.now())
 for(const a of items){
  const time=s=>stamp(a.date+'T'+s+':00+08:00')
  list.push('BEGIN:VEVENT','UID:'+a.key+'@guanke.local','DTSTAMP:'+ts,'DTSTART:'+time(a.begin),'DTEND:'+time(a.end),'SUMMARY:'+esc((a.kind?a.kind+' · ':'')+a.name),'LOCATION:'+esc(a.room),'DESCRIPTION:'+esc(['第'+a.week+'周',a.teacher,a.extra?'补课':a.change?'调课':'',a.note].filter(Boolean).join(' · ')))
  if(alarm>0)list.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+alarm+'M','DESCRIPTION:'+esc(a.name),'END:VALARM')
  list.push('END:VEVENT')
 }
 list.push('END:VCALENDAR')
 const enc=new TextEncoder()
 return list.map(line=>{let n=0,v='';for(const c of line){let len=enc.encode(c).length;if(n+len>75){v+='\r\n ';n=1}v+=c;n+=len}return v}).join('\r\n')+'\r\n'
}
const api={DAYS,TIMES,TERMS,uid,range,z,now,validDate,plus,diff,day,monday,week,dateOf,md,mins,termTitle,blank,parseWeeks,weekText,shortRoom,shifted,times,dayMoves,editOccurrence,slots,cleanTerm,toICS}
if(typeof module!=='undefined')module.exports=api;else root.K=api
})(globalThis)
