'use strict'
// Grid preferences apply only to timetable cells. They never change lessons,
// week numbers, the start/end clock, or a student's teaching adjustments.
window.GKGrid=(()=>{
 const palettes={standard:[0,1,2,3,4,5,6,7],coast:[0,5,3,1,5,0,1,3],sunset:[2,3,4,7,3,2,4,7],grove:[1,5,6,0,1,6,5,0],lavender:[3,0,4,5,0,3,5,4],ink:[0,0,0,0,0,0,0,0]}
 const basics={vertical:5,inset:5,align:1,anchor:2,bold:1,time:0,radius:10,gap:5,frame:1,lines:0,font:0,teacher:0,room:1}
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
  ['bold','字重','pencil-line','bold',[[0,'常规'],[1,'加粗']]],
  ['time','上课时间','clock','clock',[[1,'显示'],[0,'隐藏']]],
  ['frame','背景边框','layout-grid','square.grid.2x2',[[0,'关闭'],[1,'开启']]],
  ['lines','分隔线','rows-3','line.3.horizontal',[[0,'轻浅'],[1,'加深']]],
  ['font','字号','pencil-ruler','textformat.size',[[-1,'偏小'],[0,'标准'],[1,'偏大'],[2,'大字']]],
  ['palette','配色','palette','paintpalette',[['standard','默认配色'],['coast','海湾'],['sunset','晚霞'],['grove','青林'],['lavender','紫藤'],['ink','单色']]],
  ['depth','底色','brush','paintbrush',[[0,'淡雅'],[1,'柔和'],[2,'鲜明']]],
  ['room','教室','map-pin','mappin.and.ellipse',[[1,'显示'],[0,'隐藏']]],
  ['teacher','教师','user-round','person',[[1,'显示'],[2,'隐藏'],[0,'自动']]]
 ]
 const titles=[['solid','纯色','shapes','square.fill'],['paper','清浅','cloud-sun','cloud.sun'],['coast','海湾','activity','water.waves'],['vivid','鲜明','palette','paintpalette']]
 const choice=(title,action,on,glyph,symbol,tone=0)=>({title,action,on,glyph,symbol,tone})
 function normalize(raw){
  const out={...presets.solid}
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
 function rows(style,expanded,tab='layout'){
  const current=active(style)
  const result=[
   {type:'preview',style,choices:[
    ['高等数学','6B201',0],['大学英语','6A106',1],['大学体育','体育馆',2],['程序设计','实验室',3]
   ].map(([title,sub,c])=>({title,sub,tone:tone(style,c),teacher:'教师',time:'08:30'}))},
   {type:'strip',choices:titles.map(([k,title,g,s],i)=>choice(title,'grid:preset:'+k,k===current?.[0],g,s,i))},
   {type:'styleSwitch',title:'背景边框',glyph:'layout-grid',symbol:'square.grid.2x2',on:style.frame===1,action:'grid:frame:'+(style.frame===1?0:1)},
   {type:'inline',title:current?'使用「'+current[1]+'」样式':'自定义样式',action:'grid:expand',value:expanded?'收起细节':'调整细节',glyph:'settings-2',symbol:'slider.horizontal.3'}
  ]
  if(expanded){
   const tabs=[['layout','排版','columns-3','rectangle.split.3x1'],['text','内容','notebook-text','textformat'],['paint','样式','palette','paintpalette']]
   result.push({type:'strip',choices:tabs.map(([k,title,g,s])=>choice(title,'grid:section:'+k,tab===k,g,s))})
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
   if(tab==='text'){addMenus(['teacher','room','time']);addMenus(['font','bold'])}
   else if(tab==='paint'){addRange('radius');addMenus(style.frame?['palette','depth','lines']:['palette','depth'])}
   else{
    addMenus(['align','anchor'])
    result.push({type:'strip',choices:[['compact','紧凑','rows-3','rectangle.compress.vertical'],['normal','标准','layout-grid','square.grid.2x2'],['roomy','舒展','columns-3','rectangle.expand.vertical']].map(([key,title,glyph,symbol])=>
     choice(title,'grid:spacing:'+key,Object.entries(spacing[key]).every(([k,v])=>style[k]===v),glyph,symbol))})
    for(const k of ['gap','vertical','inset'])addRange(k)
   }
  }
  result.push({type:'strip',choices:[choice('恢复默认','grid:reset',false,'rotate-ccw','arrow.counterclockwise'),choice('完成','close',true,'check','checkmark')]})
  return result
 }
 function change(style,field,value){
  if(field==='reset')return {...presets.solid}
  if(field==='spacing'&&Object.prototype.hasOwnProperty.call(spacing,value))return {...normalize(style),...spacing[value]}
  if(field==='preset'&&Object.prototype.hasOwnProperty.call(presets,value))return {...normalize(style),palette:presets[value].palette,depth:presets[value].depth}
  const c=controls.find(([key])=>key===field)
  if(!c)return null
  const valid=c[4].find(([v])=>String(v)===value)
  return valid?{...normalize(style),[field]:valid[0]}:null
 }
 return {normalize,active,tone,rows,change}
})()
