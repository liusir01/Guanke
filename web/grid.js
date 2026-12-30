'use strict'
// Grid preferences apply only to timetable cells. They never change lessons,
// week numbers, the start/end clock, or a student's teaching adjustments.
window.GKGrid=(()=>{
 const palettes={standard:[0,1,2,3,4,5,6,7],coast:[0,5,3,1,5,0,1,3],sunset:[2,3,4,7,3,2,4,7],grove:[1,5,6,0,1,6,5,0],lavender:[3,0,4,5,0,3,5,4],ink:[0,0,0,0,0,0,0,0]}
 const accents=['367BF5','079D83','ED793A','8763E9','E35580','008CB1','599124','AE7511']
 const rgb=value=>typeof value==='string'&&/^[0-9a-f]{6}$/i.test(value)?value.toUpperCase():null
 const basics={vertical:5,inset:5,align:1,anchor:2,bold:1,time:0,radius:10,gap:5,frame:1,lines:0,font:0,teacher:0,room:1,
  wall:0,veil:50,fill:100,stretch:0,meta:0,axis:0,past:0,name:0,location:0}
 const presets={
  solid:{...basics,palette:'standard',depth:1},
  paper:{...basics,palette:'standard',depth:0},
  coast:{...basics,palette:'coast',depth:1},
  vivid:{...basics,palette:'standard',depth:2}
 }
 // 快速间距只改留白，保留文字、底色、边框和显示内容。
 const spacing={
  compact:{gap:2,vertical:2,inset:3},
  normal:{gap:basics.gap,vertical:basics.vertical,inset:basics.inset},
  roomy:{gap:7,vertical:8,inset:6}
 }
 const values=(min,max)=>Array.from({length:max-min+1},(_,i)=>[i+min,String(i+min)])
 const controls=[
  ['radius','圆角','shapes','square.dashed',values(0,20)],
  ['gap','横向间距','columns-3','arrow.left.and.right',values(0,12)],
  ['vertical','纵向间距','rows-3','arrow.up.and.down',values(0,12)],
  ['inset','内边距','layout-grid','arrow.down.right.and.arrow.up.left',values(1,10)],
  ['align','文字对齐','list','text.aligncenter',[[0,'靠左'],[1,'居中'],[2,'靠右']]],
  ['anchor','上下位置','panel-top-close','arrow.up.and.down',[[0,'两端分布'],[1,'靠上'],[2,'居中'],[3,'靠下']]],
  ['bold','加粗课名','pencil-line','bold',[[0,'常规'],[1,'加粗']]],
  ['time','时间','clock','clock',[[0,'隐藏'],[1,'上课'],[2,'起止']]],
  ['frame','背景边框','layout-grid','square.grid.2x2',[[0,'关闭'],[1,'开启']]],
  ['lines','分隔线','rows-3','line.3.horizontal',[[0,'轻浅'],[1,'加深']]],
  ['font','课名字号','pencil-ruler','textformat.size',[[-1,'偏小'],[0,'标准'],[1,'偏大'],[2,'大字']]],
  ['palette','配色','palette','paintpalette',[['standard','默认配色'],['coast','海湾'],['sunset','晚霞'],['grove','青林'],['lavender','紫藤'],['ink','单色'],['custom','自定义']]],
  ['depth','底色','brush','paintbrush',[[0,'淡雅'],[1,'柔和'],[2,'鲜明']]],
  ['room','教室','map-pin','mappin.and.ellipse',[[1,'显示'],[0,'隐藏']]],
  ['teacher','教师','user-round','person',[[1,'显示'],[2,'隐藏'],[0,'自动']]],
  ['wall','壁纸','cloud-sun','photo',[[0,'默认'],[1,'天空'],[2,'青绿'],[3,'晚霞'],[4,'本机照片'],[5,'湖畔']]],
  ['veil','遮罩强度','brush','circle.lefthalf.filled',values(0,100)],
  ['fill','卡片不透明度','palette','square.fill',values(60,100)],
  ['stretch','行高','rows-3','arrow.up.and.down',[[-1,'紧凑'],[0,'标准'],[1,'舒展'],[2,'加高']]],
  ['meta','副文字号','notebook-text','textformat',[[-1,'偏小'],[0,'标准'],[1,'偏大']]],
  ['axis','网格方向','layout-grid','square.grid.2x2',[[0,'横竖'],[1,'仅横线'],[2,'仅竖线']]],
  ['past','淡化已结束的课','clock','clock',[[0,'正常'],[1,'淡化']]],
  ['name','显示课程全名','notebook-text','textformat',[[0,'优先简称'],[1,'全名']]],
  ['location','地点格式','map-pin','mappin.and.ellipse',[[0,'精简'],[1,'完整'],[2,'房号']]]
 ]
 const titles=[['solid','纯色','shapes','square.fill'],['paper','清浅','cloud-sun','cloud.sun'],['coast','海湾','activity','water.waves'],['vivid','鲜明','palette','paintpalette']]
 const choice=(title,action,on,glyph,symbol,tone=0)=>({title,action,on,glyph,symbol,tone})
 function normalize(raw){
  const colors=Array.isArray(raw?.colors)?raw.colors:[]
  const out={...presets.solid,colors:accents.map((fallback,i)=>rgb(colors[i])||fallback)}
  for(const [key,,,,values] of controls)if(values.some(([v])=>v===raw?.[key]))out[key]=raw[key]
  return out
 }
 function active(style){
  return titles.find(([key])=>['palette','depth'].every(k=>presets[key][k]===style[k]))
 }
 function tone(style,value){
  const n=Number.isInteger(value)&&value>=0&&value<=7?value:0
  return palettes[style.palette]?.[n]??n
 }
 const samples=[
  ['高等数学','6B201',0],['大学英语','6A106',1],['大学体育','体育馆',2],['程序设计','实验室',3]
 ].map(([title,sub,tone])=>({title,sub,tone,teacher:'教师',time:'08:30 – 10:10'}))
 function rows(style,expanded,tab='layout',courses=[]){
  style=normalize(style)
  const current=active(style)
  const actual=Array.isArray(courses)?courses.filter(c=>typeof c?.title==='string'&&c.title.trim()).slice(0,4):[]
  const choices=(actual.length?actual:samples).map(c=>({...c,tone:tone(style,c.tone)}))
  const toggle=key=>{
   const [,title,glyph,symbol]=controls.find(c=>c[0]===key)
   const on=style[key]===1
   return {type:'styleSwitch',title,glyph,symbol,on,action:'grid:'+key+':'+(on?0:1)}
  }
  const result=[]
  const label=key=>controls.find(c=>c[0]===key)[4].find(([value])=>value===style[key])?.[1]||''
  const entry=(key,title,sub,value,glyph,symbol)=>({type:'inline',rowKey:'grid-entry-'+key,title,sub,value,glyph,symbol,action:'grid:section:'+key})
  if(expanded&&tab==='wall'){
   result.push({type:'paperPreview',rowKey:'grid-paper-preview',style,choices:actual.map(c=>({...c,tone:tone(style,c.tone)}))})
  }else result.push({type:'preview',style,choices})
  if(!expanded){
   result.push({type:'strip',rowKey:'grid-presets',choices:titles.map(([k,title,g,s],i)=>choice(title,'grid:preset:'+k,k===current?.[0],g,s,i))})
   result.push(entry('layout','排版','行高、间距和对齐方式',label('stretch'),'columns-3','rectangle.split.3x1'),
    entry('text','内容','课名、教师、教室和时间',label('font'),'notebook-text','textformat'),
    entry('paint','配色','课程色、圆角和分隔线',label('palette'),'palette','paintpalette'),
    entry('wall','壁纸','全屏调节壁纸和卡片透明度',label('wall'),'cloud-sun','photo'))
  }else{
   const addMenus=keys=>{
    result.push({type:'filters',choices:keys.map(key=>{
     const [k,title,glyph,symbol,values]=controls.find(c=>c[0]===key)
     const choices=values.map(([v,name])=>choice(name,'grid:'+k+':'+v,style[k]===v,glyph,symbol))
     return {title,glyph,symbol,choices,value:choices.find(r=>r.on).title}
    })})
   }
   const addRange=key=>{
    const [k,title,glyph,symbol,values]=controls.find(c=>c[0]===key)
    result.push({type:'slider',title,glyph,symbol,action:'grid:'+k+':',value:style[k],min:values[0][0],max:values[values.length-1][0]})
   }
   if(tab==='text'){
    addMenus(['teacher','room','time'])
    addMenus(style.room?['font','meta','location']:['font','meta'])
    result.push(toggle('name'),toggle('bold'))
   }
   else if(tab==='paint'){
    addMenus(['palette','depth'])
    result.push({type:'courseColors',rowKey:'grid-colors',style})
    addRange('radius')
    result.push(toggle('frame'))
    if(style.frame)addMenus(['lines','axis'])
    result.push(toggle('past'))
   }
   else if(tab==='wall'){
    const builtins=controls.find(c=>c[0]==='wall')[4].filter(([value])=>value!==4)
    result.push({type:'strip',choices:builtins.map(([v,title],i)=>choice(title,'grid:wall:'+v,style.wall===v,
     ['shapes','cloud-sun','activity','palette','sailboat'][i],['square','cloud.sun','leaf','sunset','sailboat'][i],[0,0,1,2,0][i]))})
    result.push({type:'wallpaper',rowKey:'grid-photo',style})
    addRange('veil')
    addRange('fill')
   }
   else{
    addMenus(['align','anchor','stretch'])
    result.push({type:'strip',choices:[['compact','紧凑','rows-3','rectangle.compress.vertical'],['normal','标准','layout-grid','square.grid.2x2'],['roomy','舒展','columns-3','rectangle.expand.vertical']].map(([key,title,glyph,symbol])=>
     choice(title,'grid:spacing:'+key,Object.entries(spacing[key]).every(([k,v])=>style[k]===v),glyph,symbol))})
    for(const k of ['gap','vertical','inset'])addRange(k)
   }
  }
  if(!expanded)result.push({type:'strip',rowKey:'grid-actions',choices:[choice('恢复默认','grid:reset',false,'rotate-ccw','arrow.counterclockwise'),choice('完成','close',true,'check','checkmark')]})
  else if(tab==='wall')result.push({type:'strip',rowKey:'paper-actions',choices:[
   choice('取消','grid:paperCancel',false,'x','xmark'),choice('应用','grid:paperApply',true,'check','checkmark')
  ]})
  else result.push({type:'primary',rowKey:'grid-done',title:'完成',action:'grid:section:main',glyph:'check',symbol:'checkmark'})
  return result
 }
 function change(style,field,value,color){
  if(field==='reset')return normalize(null)
  if(field==='color'){
   const hex=rgb(color)
   if(!hex||!(typeof value==='string'?/^[0-7]$/.test(value):Number.isInteger(value)&&value>=0&&value<=7))return null
   const next=normalize(style)
   next.colors[value]=hex
   next.palette='custom'
   return next
  }
  if(field==='spacing'&&Object.prototype.hasOwnProperty.call(spacing,value))return {...normalize(style),...spacing[value]}
  if(field==='preset'&&Object.prototype.hasOwnProperty.call(presets,value))return {...normalize(style),palette:presets[value].palette,depth:presets[value].depth}
  const c=controls.find(([key])=>key===field)
  if(!c)return null
  const valid=c[4].find(([v])=>String(v)===value)
  return valid?{...normalize(style),[field]:valid[0]}:null
 }
 // Odd tracks are lessons, even tracks are the breaks before/between/after
 // them. Resolve the two edges separately so a bell belongs to exactly one
 // side of an interval. No pixel rounding until each renderer knows its size.
 const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
 function timedDays(groups,bell,gapSet){
  const periods=bell.map(pair=>pair.map(minute)),tracks=[],minuteBands=[]
  const first=Math.min(periods[0][0],...groups.map(g=>minute(g.begin)))
  const last=Math.max(periods[periods.length-1][1],...groups.map(g=>minute(g.end)))
  for(let i=0;i<=periods.length;i++){
   const a=i?periods[i-1][1]:first,b=i<periods.length?periods[i][0]:last
   tracks.push([a,b])
   if(i<periods.length)tracks.push(periods[i])
  }
  const point=(value,ending)=>{
   const m=minute(value)
   const i=tracks.findIndex(([a,b])=>b>a&&(ending?a<m&&m<=b:a<=m&&m<b))
   const [a,b]=tracks[i]
   return i+(m-a)/(b-a)
  }
  // Greedy interval partitioning. Touching edges reuse a lane. A connected
  // cluster shares its peak width, but an isolated exam uses the full day.
  groups.sort((a,b)=>a.day-b.day||a.begin.localeCompare(b.begin)||a.end.localeCompare(b.end))
  for(let i=0;i<groups.length;){
   const start=i,day=groups[i].day,ends=[]
   let until=groups[i].end
   while(i<groups.length&&groups[i].day===day&&groups[i].begin<until){
    const g=groups[i++]
    let lane=ends.findIndex(end=>end<=g.begin)
    if(lane<0)lane=ends.length
    ends[lane]=g.end
    if(g.end>until)until=g.end
    g.lane=lane
   }
   for(const g of groups.slice(start,i)){
    const x=g.main
    g.clash=ends.length>1
    // Plain courses keep their existing period layout. A shifted course
    // sharing a period with an exam may need the true start even without a clash.
    if(!x.event&&!g.clash&&!groups.some(p=>p.day===day&&p.hasEvent&&
     p.begin<bell[g.last-1][1]&&p.end>bell[g.first-1][0]))continue
    const from=point(g.begin,false),to=point(g.end,true)
    const duration=minute(g.end)-minute(g.begin)
    g.minute={from,to,lane:g.lane,lanes:ends.length,duration,summary:g.clash||duration<45}
   }
  }
  for(let i=0;i<=periods.length;i++){
   const [a,b]=tracks[i*2]
   // Only timed cards can open an extra break. A shifted course that ends
   // inside one (12:05) needs its final edge even if the exam starts earlier.
   if(b>a&&groups.some(g=>g.minute&&g.minute.from<i*2+1&&g.minute.to>i*2)){
    const scale=(b-a)/(periods[0][1]-periods[0][0])
    minuteBands.push({after:i,scale,occupied:gapSet.has(i)})
    gapSet.add(i)
   }
  }
  return minuteBands
 }
 // Position local events against the same bell table used by the time rail.
 // A row collision can be caused by rounding two short events to a period.
 // Only their original half-open time ranges can establish a real conflict.
 function placements(entries,times){
  const cells=[],gaps=[],gapSet=new Set()
  const bell=Array.isArray(times)?times:[]
  for(const item of entries){
   let first=item.first,last=item.last
   if(item.event){
    let after=0
    first=last=0
    for(let i=0;i<bell.length;i++){
     const [begin,end]=bell[i]
     if(end<=item.begin)after=i+1
     if(begin<item.end&&item.begin<end){if(!first)first=i+1;last=i+1}
    }
    if(!first){
     gaps.push({day:item.day,after,item})
     gapSet.add(after)
     continue
    }
   }
   cells.push({day:item.day,first,last,item})
  }
  function merge(source,gap){
   const byClock=(a,b)=>a.begin.localeCompare(b.begin)||a.end.localeCompare(b.end)
   source.sort((a,b)=>a.day-b.day||(gap?a.after-b.after:a.first-b.first)||byClock(a.item,b.item))
   const groups=[]
   for(const part of source){
    const prev=groups[groups.length-1]
    if(prev&&part.day===prev.day&&(gap?part.after===prev.after:part.first<=prev.last)){
     prev.items.push(part.item)
     if(!gap)prev.last=Math.max(prev.last,part.last)
    }else{
     const row=gap?{after:part.after}:{first:part.first,last:part.last}
     groups.push({...row,day:part.day,items:[part.item]})
    }
   }
   for(const g of groups){
    const group=g.items.sort(byClock)
    g.begin=group[0].begin;g.end='';g.clash=false
    for(const x of group){
     if(x.begin<g.end)g.clash=true
     if(x.end>g.end)g.end=x.end
    }
    // Lead with the course even when a personal event starts slightly earlier.
    g.main=group.find(x=>!x.event)||group[0]
    g.event=group.find(x=>x.event)
    g.hasEvent=!!g.event
    g.count=group.length
   }
   return groups
  }
  const examDays=new Set(bell.length?entries.filter(x=>x.event&&x.kind==='考试').map(x=>x.day):[])
  const precise=[],regular=source=>source.filter(p=>!examDays.has(p.day))
  const result={cells:merge(regular(cells),false),gaps:merge(regular(gaps),true)}
  if(examDays.size){
   gapSet.clear()
   for(const g of result.gaps)gapSet.add(g.after)
   for(const part of [...cells,...gaps])if(examDays.has(part.day)){
    const gap=part.after!=null
    const group=merge([part],gap)[0]
    precise.push(group)
    if(gap)result.gaps.push(group)
    else result.cells.push(group)
   }
   result.minuteBands=timedDays(precise,bell,gapSet)
   for(const rows of [result.cells,result.gaps])rows.sort((a,b)=>a.day-b.day||a.begin.localeCompare(b.begin))
  }
  return {...result,breaks:[...gapSet].sort((a,b)=>a-b)}
 }
 function slotTitle(group,name){
  const title=name(group.main)
  if(!group.hasEvent||group.count===1)return title
  const companion=group.main.event?group.items[1]:group.event
  return title+' · '+name(companion)+(group.count>2?' 等':'')
 }
 function slotFlag(group){
  const x=group.main
  if(group.count>1)return group.count+(group.clash?' 项冲突':' 项安排')
  return group.clash||x.conflict?'冲突':x.event?x.kind||'日程':x.extra?'补课':x.change?'调课':''
 }
 return {normalize,active,tone,rows,change,placements,slotTitle,slotFlag}
})()
