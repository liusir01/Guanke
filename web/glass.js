'use strict'
window.GKGlass=(()=>{
 if(window.GuankeDevice?.layout||window.webkit?.messageHandlers?.layout)return null
 const dock=document.getElementById('tabs'),html=document.documentElement
 let native=!window.gkCompatDock&&window.webkit?.messageHandlers?.dock
 window.gkUseSystemDockFallback=()=>{
  native=false;html.classList.remove('nativeDock');paint(nav,dim,dark)
 }
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const limited=()=>reduce.matches||document.documentElement.classList.contains('reduceMotion')
// Only the narrow rounded rim refracts the scene. Generate the two-channel
// displacement map once per viewport change, never on every pointer event.
let shape='',filterImage=null,warp=null
function refraction(){
 if(native||!window.GuankeDevice||!window.CSS?.supports('backdrop-filter','url(#gkOptics) blur(12px)')||
    !dock.clientWidth||matchMedia('(min-width:950px),(prefers-reduced-transparency:reduce),(prefers-contrast:more)').matches)return
 const width=dock.offsetWidth,height=dock.offsetHeight
 if(width<140||height<40||height>100||width>600||shape===width+'x'+height)return
 shape=width+'x'+height
 try{
  if(!filterImage){
   const make=(tag,attrs={})=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
    return el
   }
   const holder=make('svg',{width:0,height:0,'aria-hidden':'true',class:'opticDefs'})
   const defs=make('defs'),filter=make('filter',{id:'gkOptics',x:0,y:0,width:'100%',height:'100%','color-interpolation-filters':'sRGB'})
   filterImage=make('feImage',{x:0,y:0,width:'100%',height:'100%',preserveAspectRatio:'none',result:'displacement'})
   warp=make('feDisplacementMap',{in:'SourceGraphic',in2:'displacement',scale:22,xChannelSelector:'R',yChannelSelector:'G'})
   filter.append(filterImage,warp);defs.append(filter);holder.append(defs);document.body.prepend(holder)
  }
  const surface=document.createElement('canvas');surface.width=width;surface.height=height
  const ctx=surface.getContext('2d'),pixels=ctx.createImageData(width,height),rgb=pixels.data,radius=height/2
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const offset=4*(width*y+x)
   const dx=x+.5-clamp(radius,x+.5,width-radius),dy=y+.5-radius
   const distance=Math.hypot(dx,dy)||.01
   const u=clamp(0,(radius-distance)/13,1)
   const bend=Math.pow(1-u,2.2)*.47
   rgb[offset]=Math.round(127.5-255*dx/distance*bend)
   rgb[offset+1]=Math.round(127.5-255*dy/distance*bend)
   rgb[offset+2]=128;rgb[offset+3]=255
  }
  ctx.putImageData(pixels,0,0)
  filterImage.setAttribute('href',surface.toDataURL('image/png'))
  dock.classList.add('optical')
 }catch(_){dock.classList.remove('optical')}
}

 let nav='agenda',dim=false,dark=false,sent='',drag=null,last=-1,press=null,rendered=false
 const lens=document.createElement('i')
 lens.className='glassLens';lens.setAttribute('aria-hidden','true')
 const clamp=(a,n,b)=>Math.max(a,Math.min(n,b))
 function updateNative(){
  if(!native)return
  const signal=[nav,dim?'1':'0',dark?'1':'0'].join('|')
  if(signal===sent)return
  try{native.postMessage(signal);sent=signal;html.classList.add('nativeDock')}catch(_){html.classList.remove('nativeDock')}
 }
 function snap(){
  const selected=dock.querySelector('[aria-current]')
  if(native||!selected||!dock.clientWidth)return
  const x=selected.offsetLeft-lens.offsetLeft
  if(!rendered||limited()){lens.style.transition='none';requestAnimationFrame(()=>lens.style.removeProperty('transition'))}
  lens.style.setProperty('--lens',x+'px');last=x;rendered=true
 }
 function paint(tab,modal,night){
  nav=tab;dim=modal;dark=night
  if(native){updateNative();return}
  if(!dock.contains(lens)){
   if(last>=0){lens.style.transition='none';lens.style.setProperty('--lens',last+'px')}
   dock.append(lens)
   if(last>=0){lens.getBoundingClientRect();lens.style.removeProperty('transition')}
  }
  if(!drag)requestAnimationFrame(snap)
 }
 function showSheet(open){dim=open;updateNative()}
 function follow(e){
  if(!drag||e.pointerId!==drag.id)return
  // Directional activation: vertical scrolling must never commit a tab.
  const dx=Math.abs(e.clientX-drag.x),dy=Math.abs(e.clientY-drag.y)
  if(!drag.moved&&dy>9&&dy>dx){release(e,false);return}
  const {rect,unit,buttons}=drag
  const x=clamp(0,e.clientX-rect.left-7,4*unit-.01)
  const shift=clamp(0,x-unit/2,unit*3)
  drag.over=Math.floor(x/unit)
  drag.moved=drag.moved||Math.abs(e.clientX-drag.x)>6
  buttons.forEach((b,i)=>b.classList.toggle('aim',i===drag.over))
  lens.style.setProperty('--lens',shift+'px')
  lens.style.setProperty('--lx',clamp(10,100*(x-shift)/unit,90)+'%')
  lens.style.setProperty('--ly',clamp(0,100*(e.clientY-rect.top)/rect.height,100)+'%')
 }
 function release(e,commit=true){
  if(!drag||e.pointerId!==drag.id)return
  const {buttons,over,moved,rect}=drag;drag=null
  dock.classList.remove('tracking');if(warp)warp.setAttribute('scale','22')
  buttons.forEach(b=>b.classList.remove('aim'))
  if(commit&&moved&&e.clientY>=rect.top-36&&e.clientY<=rect.bottom+36){
   e.preventDefault()
   const suppress=ev=>{if(ev.isTrusted&&ev.detail){ev.preventDefault();ev.stopImmediatePropagation();dock.removeEventListener('click',suppress,true)}}
   dock.addEventListener('click',suppress,true)
   setTimeout(()=>dock.removeEventListener('click',suppress,true),380)
   buttons[over]?.click()
  }
  snap()
 }
 dock.addEventListener('pointerdown',e=>{
  const btn=e.target.closest('button')
  if(!btn||native||limited()||e.button!==0||matchMedia('(min-width:950px)').matches||!e.isPrimary)return
  const rect=dock.getBoundingClientRect()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,rect,unit:(rect.width-14)/4,buttons:[...dock.querySelectorAll('button')],moved:false}
  btn.setPointerCapture?.(e.pointerId);dock.classList.add('tracking');if(warp)warp.setAttribute('scale','25');follow(e)
 })
 let moveFrame=0,moveEvent
 dock.addEventListener('pointermove',e=>{
  if(!drag)return
  moveEvent=e
  if(!moveFrame)moveFrame=requestAnimationFrame(()=>{moveFrame=0;follow(moveEvent)})
 },{passive:true})
 dock.addEventListener('pointerup',e=>{follow(e);release(e)})
 dock.addEventListener('pointercancel',e=>release(e,false))
 let resizeJob=0
 const scheduleOptics=()=>{
  if(native)return
  cancelAnimationFrame(resizeJob)
  resizeJob=requestAnimationFrame(()=>{snap();refraction()})
 }
 window.addEventListener('resize',scheduleOptics)
 if(document.readyState==='complete')scheduleOptics()
 else window.addEventListener('load',scheduleOptics,{once:true})
 function glint(e){
  if(!press||press.id!==e.pointerId)return
  const {node,rect}=press
  node.style.setProperty('--glintX',Math.round(e.clientX-rect.left)+'px')
  node.style.setProperty('--glintY',Math.round(e.clientY-rect.top)+'px')
 }
 function recover(e){
  if(!press||press.id!==e.pointerId)return
  const {node}=press
  node.classList.remove('swell');press=null
  setTimeout(()=>{if(!node.classList.contains('swell'))node.classList.remove('glintTarget')},350)
 }
 document.addEventListener('pointerdown',e=>{
  const node=e.target.closest('.primary,.course,.icon,.days button,.segment button,.syncMini')
  if(!node||node.disabled||limited()||!e.isPrimary)return
  press={node,rect:node.getBoundingClientRect(),id:e.pointerId}
  glint(e);node.classList.add('glintTarget','swell')
 },{passive:true})
 let shineFrame=0,shineEvent
 document.addEventListener('pointermove',e=>{
  if(!press)return
  shineEvent=e
  if(!shineFrame)shineFrame=requestAnimationFrame(()=>{shineFrame=0;glint(shineEvent)})
 },{passive:true})
 document.addEventListener('pointerup',recover,{passive:true})
 document.addEventListener('pointercancel',recover,{passive:true})
 return {paint,showSheet}
})()
