/* 本机绘制，图片里不写学号、姓名、教师、个人备注或内部标识。 */
'use strict'
window.drawWeek=function(canvas,opt){
 const {days,week,dates,courses,events,theme}=opt
 const dark=theme==='dark', W=1260, left=136, side=28, span=(W-left-side)/days, row=168, top=324
 const colors=dark?
 [['#233f64','#ccdefe'],['#164842','#9aefdb'],['#55371c','#ffcd98'],['#3e325d','#ddc7ff'],['#542742','#ffbdd8'],['#173f53','#9adaff'],['#4b4120','#ffe196'],['#344722','#d0f09d']]:
 [['#deebff','#154999'],['#d4f5ea','#086854'],['#ffead9','#954012'],['#ede7ff','#5c38a3'],['#ffe0ed','#ac285d'],['#d6f3ff','#096384'],['#fff0bd','#835500'],['#e6f4ce','#426611']]
 const bg=dark?'#0f1828':'#eff5ff',ink=dark?'#edf4ff':'#152d51',sub=dark?'#b1c3de':'#526986',accent=dark?'#87b6ff':'#155ce0',surface=dark?'#17263d':'#ffffff',line=dark?'#33445f':'#dae5f5'
 const warnings=[],cells=[]
 for(let d=1;d<=days;d++){
  const a=courses.filter(x=>x.day===d).sort((a,b)=>a.first-b.first)
  for(let i=0;i<a.length;i++){
   const first=a[i].first,group=[a[i]]
   let last=a[i].last
   while(i+1<a.length&&a[i+1].first<=last){
    last=Math.max(last,a[++i].last);group.push(a[i])
   }
   if(group.length>1)warnings.push(...group)
   cells.push({d,first,last,group})
  }
 }
 const extras=[...warnings,...events].sort((a,b)=>a.day-b.day||a.begin.localeCompare(b.begin))
 const end=top+row*11
 if(extras.length>24)throw Error('本周附加日程较多，请改用日历导出，避免遗漏。')
 // A reset allocates a full backing store on WebKit. Reuse it for the
 // same export size. The opaque background below clears the previous frame.
 const height=end+145+(extras.length?extras.length*68+106:0)
 if(canvas.width!==W)canvas.width=W
 if(canvas.height!==height)canvas.height=height
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 if(!ctx)throw Error('当前设备不支持生成图片。')
 const round=(x,y,w,h,r,color)=>{
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x+r,y)
  ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r)
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();ctx.fill()
 }
 function text(str,x,y,size,color=ink,weight=600,align='left',maxWidth=W){
  ctx.fillStyle=color
  ctx.font=`${weight} ${size}px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif`
  ctx.textBaseline='middle';ctx.textAlign=align
  ctx.fillText(str,x,y,maxWidth)
 }
 const center=(s,x,y,size,c,bold=600,max=span-18)=>text(s,x,y,size,c,bold,'center',max)
 function lines(str,width,size){
  ctx.font=`700 ${size}px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif`
  const a=[];let s=''
  for(const x of [...str]){
   if(s&&ctx.measureText(s+x).width>width){a.push(s);s=''}
   s+=x
  }
  if(s)a.push(s)
  return a
 }
 function block(str,x,y,width,height,normal,min,color){
  let size=normal,a=lines(str,width,size)
  while(size>min&&size*1.14*a.length>height){size--;a=lines(str,width,size)}
  const n=Math.min(a.length,Math.max(1,Math.floor(height/(size*1.14))))
  for(let i=0;i<n;i++){
   let label=a[i]
   if(i===n-1&&n<a.length)label=[...label].slice(0,-1).join('')+'…'
   text(label,x,y+(i+.53)*size*1.14,size,color,700,'left',width)
  }
  return n*size*1.14
 }
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,canvas.height)
 round(43,34,17,114,9,accent)
 text('第 '+week+' 周',88,75,66,ink,760)
 text(dates[0].slice(0,4)+' 年  '+K.md(dates[0])+' – '+K.md(dates[6]),90,135,32,sub,500)
 const total=courses.reduce((n,x)=>n+x.last-x.first+1,0)
 text(opt.demo?'i莞大  ·  示例课表':'i莞大  ·  我的课表',W-49,70,39,accent,710,'right')
 text(`${courses.length} 次课  ·  ${total} 节`+(events.length?'  ·  '+events.length+' 项日程':''),W-49,131,31,sub,500,'right')
 round(20,188,W-40,end-166,42,surface)
 center('节次',78,253,33,sub)
 for(let i=0;i<days;i++){
  const mid=left+span*(i+.5)
  center('周'+K.DAYS[i],mid,233,39,i>=5?sub:ink,700)
  center(K.md(dates[i]),mid,282,31,sub,500)
 }
 const delayed=courses.some(x=>K.shifted(x)&&x.first<=4&&x.last>=3)
 for(let i=1;i<=11;i++){
  const y=top+(i-1)*row
  if(i>1 && opt.frame!==0){
   ctx.fillStyle=line;ctx.fillRect(left,y,W-left-side,(i===5||i===9)?4:1)
  }
  center(i,78,y+50,39,ink,730)
  center(K.TIMES[i-1][0],78,y+96,29,sub,500)
  center(K.TIMES[i-1][1],78,y+130,29,sub,500)
 }
 for(const c of cells){
  const h=(c.last-c.first+1)*row-11,x=left+(c.d-1)*span+5,y=top+(c.first-1)*row+6
  const entry=c.group[0], conflict=c.group.length>1, palette=colors[conflict?4:entry.color],width=span-32
  round(x,y,span-10,h,19,palette[0])
  const title=conflict?c.group.length+' 项冲突':entry.title
  const desc=conflict?'见下方':K.shortRoom(entry.room)
  const flag=!conflict&&(entry.conflict?'冲突':entry.extra?'补课':entry.change?'调课':K.shifted(entry)&&entry.first<=4&&entry.last>=3?'错峰':'')
  const linesHeight=block(title,x+11,y+12,width,h-68-(flag&&h>=220?47:0),days===7?36:39,25,palette[1])
  const pos=y+36+linesHeight
  text(desc,x+11,pos,31,palette[1],610,'left',width)
  if(flag){
   if(h>=220)text('· '+flag,x+11,pos+47,29,palette[1],620,'left',width)
   else round(x+10,y+h-9,span-30,6,3,palette[1])
  }
 }
 if(extras.length){
  text('本周日程与重叠课程',48,end+85,35,ink,720)
  extras.forEach((x,i)=>{
   const y=end+153+i*68
   text('周'+K.DAYS[x.day-1]+'   '+x.begin+'–'+x.end,48,y,32,sub)
   text((x.conflict?'冲突 · ':'')+(x.kind?x.kind+' · ':'')+x.title,370,y,34,ink,660,'left',555)
   text(K.shortRoom(x.room),W-48,y,31,sub,540,'right',242)
  })
 }
 const foot=delayed?'松山湖 7 号楼第 3、4 节按 10:30–11:15、11:20–12:05 上课':'时间按北京时间显示，调停课以学校最新通知为准'
 text(foot,50,canvas.height-57,30,sub,500,'left',W-100)
}
