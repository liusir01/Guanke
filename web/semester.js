'use strict'
// Read-only projections from the same adjusted schedule as the timetable.
// Neither the elapsed calendar nor a past meeting is attendance data.
;(function(root){
 const node=typeof module!=='undefined'
 const K=node?require('./core.js'):root.K
 const locate=(node?require('./dashboard.js'):root.GKDashboard).location
 const stats=new WeakMap(),summaries=new WeakMap()
 const make=(n,f)=>Array.from({length:n},(_,i)=>f(i))
 const countBy=(m,x)=>{if(x)m.set(x,(m.get(x)||0)+1)}
 const label=(m,fn=x=>x)=>{
  let max=0,top=[]
  for(const [name,count]of m){
   if(count>max){top=[];max=count}
   if(count===max&&max)top.push(fn(name))
  }
  return top.length>2?top.slice(0,2).join('、')+'等'+top.length+'处':top.join('、')
 }
 function knownBuilding(room){
  const t=String(room||'').normalize('NFKC').trim()
  // Do not turn an arbitrary room number into a campus or a building.
  const explicit=t.match(/^(?:第?[一二三四五六七八九十\d]{1,3}号(?:教学|实验)?楼|[\u4e00-\u9fa5]{0,8}(?:教学楼|实验楼|实训楼|体育馆|图书馆|体育场|综合楼|艺术楼|学院楼))/)
  if(explicit)return explicit[0]
  const code=t.match(/^(\d{1,2})\s*(?:[A-Fa-f]区?[- ]?\d{3,4}|[-－]\d{3,4})(?:$|[^0-9])/)
  return code?code[1]+' 号楼':''
 }
 function compact(term,slots){
  const cached=summaries.get(term)
  if(cached&&(!slots||cached.slots===slots))return cached.data
  const title=term.title
  let planned=0,lessons=0
  for(const x of slots||K.slots(term))if(!x.event){planned++;lessons+=x.last-x.first+1}
  const data={title,planned,lessons}
  summaries.set(term,{slots,data})
  return data
 }
 function index(term,items){
  const previous=stats.get(term)
  if(previous&&(!items||previous.items===items))return previous
  const n=term.count,days=make(7,i=>({day:i+1,count:0,lessons:0,early:0}))
  const weeks=make(n,i=>({week:i+1,count:0,lessons:0}))
  const heat=make(K.TIMES.length,()=>make(7,()=>0)),busy=make(7,()=>make(3,()=>new Set()))
  const names=new Map(),places=new Map(),campuses=new Map(),ends=[]
  let early=0,lessons=0
  for(const x of items||K.slots(term)){
   if(x.event)continue
   const d=x.day-1,w=x.week-1
   if(!days[d]||!weeks[w])continue
   const periods=x.last-x.first+1
   const key=x.name.trim(),entry=names.get(key)||{name:key,count:0,lessons:0}
   entry.count++;entry.lessons+=periods;names.set(key,entry)
   weeks[w].count++;weeks[w].lessons+=periods;days[d].count++;days[d].lessons+=periods
   lessons+=periods
   if(x.begin<'09:00'){early++;days[d].early++}
   for(let p=x.first;p<=x.last;p++){
    if(heat[p-1])heat[p-1][d]++
    busy[d][p<=4?0:p<=8?1:2].add(w)
   }
   const loc=locate(x);countBy(campuses,loc.campus);countBy(places,knownBuilding(loc.room))
   ends.push(x.date+' '+x.end)
  }
  ends.sort()
  const free=busy.map(parts=>parts.map(v=>n-v.size))
  const busiest=Math.max(...days.map(d=>d.count))
  const busyDay=busiest?days.filter(x=>x.count===busiest).map(x=>'周'+K.DAYS[x.day-1]).join('、'):''
  const distribution=[...names.values()].sort((a,b)=>b.lessons-a.lessons||b.count-a.count)
   .map(x=>({...x,share:lessons?x.lessons/lessons:0}))
  const data={title:term.title,start:term.start,end:K.plus(term.start,7*n-1),count:n,
   courses:new Set(term.courses.map(x=>x.name.trim()).filter(Boolean)).size,planned:ends.length,
   lessons,early,busyDay,campus:label(campuses),building:label(places),weeks,days,distribution,heat,free}
  const projection={items,data,ends};stats.set(term,projection)
  summaries.set(term,{slots:items,data:{title:term.title,planned:data.planned,lessons}})
  return projection
 }
 function build({term,items,stamp=K.now(),demo=false,terms=[]}={}){
  if(demo||!term||!K.validDate(term.start)||!Number.isInteger(term.count)||term.count<1||term.count>30)return null
  const {data,ends}=index(term,items)
  const {date,time}=stamp,until=date+' '+time
  let lo=0,hi=ends.length
  while(lo<hi){const mid=(lo+hi)>>>1;if(ends[mid]<=until)lo=mid+1;else hi=mid}
  const week=Math.min(data.count+1,Math.max(0,K.week(term,date)))
  const state=week<1?'before':week>data.count?'after':'active'
  const elapsed=K.diff(date,data.start)+K.mins(time)/1440
  const progress=Math.max(0,Math.min(1,elapsed/(data.count*7)))
  const remainingDays=Math.max(0,K.diff(data.end,date))
  const history=terms.length>1?terms.slice().sort((a,b)=>a.start.localeCompare(b.start))
   .map(other=>compact(other,other===term?items:null)):[]
  return {...data,asOf:date,week,state,progress,remainingDays,past:lo,remaining:data.planned-lo,history}
 }
 // Draw the minimum data required for a useful anonymous keepsake. No
 // account fields, free text, course titles, dates of events or locations.
 function poster(canvas,r){
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('canvas')
  const w=960
  canvas.width=w;canvas.height=1680
  const ink='#112d49',sub='#476483',blue='#185acc',teal='#138577'
  function rect(x,y,width,height,color,radius=0){
   if(!(width>0&&height>0))return
   ctx.beginPath();ctx.fillStyle=color
   if(ctx.roundRect)ctx.roundRect(x,y,width,height,Math.min(radius,height/2,width/2))
   else ctx.rect(x,y,width,height)
   ctx.fill()
  }
  function text(s,x,y,size,color=ink,weight=500,align='left'){
   ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui, sans-serif'
   ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillText(s,x,y)
  }
  const shade=ctx.createLinearGradient(0,0,w,390)
  shade.addColorStop(0,'#114da9');shade.addColorStop(1,'#443ba7')
  rect(0,0,w,1680,'#eef4fc')
  rect(0,0,w,370,shade)
  text('莞课   /   我的学期',62,76,32,'#e5f4ff',650)
  text(r.start.replaceAll('-','.')+'  —  '+r.end.replaceAll('-','.'),898,76,26,'#e5f4ff',550,'right')
  text('这学期的课，排成了这样',62,173,57,'#ffffff',740)
  text('共 '+r.count+' 个教学周   ·   早八 '+r.early+' 次   ·   统计截至 '+r.asOf,62,254,30,'#e3eeff')
  rect(40,317,880,242,'#ffffff',36)
  ;[['课程',r.courses],['计划课次',r.planned],['总节数',r.lessons],['剩余课次',r.remaining]].forEach(([s,n],i)=>{
   text(String(n),155+i*216,401,50,i===1?blue:ink,710,'center')
   text(s,155+i*216,466,29,sub,500,'center')
  })
  rect(92,510,776,10,'#e8f0fa',6);rect(92,510,776*r.progress,10,teal,6)
  rect(40,591,880,344,'#ffffff',36)
  text('每周计划课次',86,650,35,ink,680)
  const maximum=Math.max(1,...r.weeks.map(x=>x.count))
  text('单周最多 '+Math.max(...r.weeks.map(x=>x.count))+' 次',874,650,27,sub,520,'right')
  const step=780/r.weeks.length
  r.weeks.forEach((x,i)=>{
   const h=142*x.count/maximum,mid=90+(i+.5)*step
   rect(mid-step*.33,855-Math.max(4,h),step*.66,Math.max(4,h),x.count===0?'#e7eef7':x.week===r.week?teal:blue,7)
   if(!i||i===r.weeks.length-1||(x.week%Math.ceil(r.count/6)===0&&i<=r.count-3&&i>1))
    text(String(x.week),mid,891,24,sub,500,'center')
  })
  rect(40,967,880,574,'#fff',36)
  text('课程时间热力图',86,1025,35,ink,680)
  text('颜色越深，排课越多',874,1025,25,sub,500,'right')
  const peak=Math.max(1,...r.heat.flat())
  for(let j=0;j<7;j++)text('周'+K.DAYS[j],215+94*j,1098,25,sub,500,'center')
  r.heat.forEach((row,i)=>{
   const y=1132+33*i
   text(String(i+1),111,y+12,22,sub,500,'center')
   row.forEach((v,j)=>rect(173+94*j,y,84,25,v?'rgba(23,89,201,'+(0.2+v/peak*.8)+')':'#edf2f8',7))
  })
  text('按本机课表统计计划安排，不代表实际出勤。',64,1608,26,sub,490)
  text('莞课',895,1607,31,blue,700,'right')
 }
 async function share(r){
  if(!r)return
  try{
   const canvas=document.createElement('canvas')
   poster(canvas,r)
   show('分享学期报告','<p class="hint">已隐藏个人资料、课程名称和上课地点。</p><canvas id="weekPrint" data-semester="1" aria-label="匿名学期报告" style="width:100%;height:auto;border-radius:16px"></canvas><div class="pictureSave">'+btn('saveImage',I('file-down',19)+'保存报告','primary block')+'</div>','weekImage')
   const target=document.querySelector('#weekPrint')
   target.width=canvas.width;target.height=canvas.height
   target.getContext('2d').drawImage(canvas,0,0)
   canvas.width=canvas.height=0
   root.GKNative?.schedule()
  }catch(_){if(typeof modal!=='undefined'&&modal==='weekImage')close();toast('报告暂时无法生成，请稍后重试')}
 }
 const api={build,share,poster}
 if(node)module.exports=api
 else root.GKSemester=api
})(globalThis)
