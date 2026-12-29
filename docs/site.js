'use strict'
;(()=>{
 const pick=s=>document.querySelector(s)
 const system=window.matchMedia('(prefers-color-scheme: dark)'),theme=pick('.theme')
 function appearance(dark){
  document.documentElement.dataset.theme=dark?'dark':'light'
  theme.setAttribute('aria-pressed',String(dark))
  theme.title=dark?'切换到浅色':'切换到深色'
  pick('meta[name="theme-color"]').content=dark?'#0b192e':'#f3f9ff'
 }
 appearance(system.matches)
 theme.hidden=false
 theme.addEventListener('click',()=>appearance(theme.getAttribute('aria-pressed')!=='true'))
 system.addEventListener?.('change',e=>appearance(e.matches))
 // Jump straight into the answer, including from a shared link.
 function showGuide(hash){
  if(!['#upgrade','#xiaomi','#compare'].includes(hash))return
  const answer=pick(hash)
  answer.open=true
  answer.querySelector('summary').focus({preventScroll:true})
 }
 document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>showGuide(link.hash)))
 window.addEventListener('hashchange',()=>showGuide(location.hash))
 showGuide(location.hash)
 const menu=pick('.menu'),links=pick('#links')
 function close(){links.classList.remove('open');menu.setAttribute('aria-expanded','false')}
 menu.addEventListener('click',()=>menu.setAttribute('aria-expanded',String(links.classList.toggle('open'))))
 document.addEventListener('click',e=>{if(!menu.contains(e.target))close()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&links.classList.contains('open')){close();menu.focus()}})
 // The radio controls and screenshots work before this script loads.
 const choices=[...document.querySelectorAll('.switcher')]
 for(const input of choices)input.addEventListener('keydown',event=>{
  if(event.key!=='Home'&&event.key!=='End')return
  event.preventDefault()
  const dest=choices[event.key==='Home'?0:choices.length-1]
  dest.checked=true
  dest.focus({preventScroll:true})
 })
 // Content is always visible. Enhance each block once, with no scroll listener.
 if('IntersectionObserver' in window && window.matchMedia('(prefers-reduced-motion: no-preference)').matches){
  const reveal=new IntersectionObserver((entries,observer)=>{
   for(const entry of entries){
    if(!entry.isIntersecting)continue
    observer.unobserve(entry.target)
    entry.target.classList.add('revealed')
   }
  },{threshold:.08})
  for(const block of document.querySelectorAll('.tablet>*,.widgets>*'))reveal.observe(block)
 }
 // Reuse the embedded previews. The hero remains usable with no script,
 // on slow connections and when loading a full screenshot fails.
 const stage=pick('.stage'), deck=stage.querySelector('.tryout')
 const target=stage.querySelector('.is-android'), screen=target.querySelector('img')
 const first={src:screen.src,alt:screen.alt,href:target.href,name:target.getAttribute('aria-label')}
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
 const buttons=Array.from(deck.querySelectorAll('button'))
 let blink=null
 function present(button){
  if(button.getAttribute('aria-pressed')==='true')return
  const k=button.dataset.show
  const img=pick('#display img[data-preview="'+k+'"]')
  if(!img&&k!=='android')return
  screen.src=img?img.src:first.src
  screen.alt=img?img.alt:first.alt
  target.href=img?img.closest('a').href:first.href
  target.dataset.zoom=k
  target.setAttribute('aria-label',img?img.closest('a').getAttribute('aria-label'):first.name)
  deck.style.setProperty('--selection',buttons.indexOf(button))
  for(const other of buttons)other.setAttribute('aria-pressed',String(button===other))
  if(blink)blink.cancel()
  if(!reduced.matches&&screen.animate){
   blink=screen.animate([{opacity:.54,transform:'translateY(4px) scale(.978)'},{opacity:1,transform:'none'}],
    {duration:340,easing:'cubic-bezier(.19,.83,.25,1)'})
  }
 }
 for(const [i,b] of buttons.entries()){
  b.addEventListener('click',()=>present(b))
  b.addEventListener('keydown',e=>{
   if(!['ArrowRight','ArrowLeft'].includes(e.key))return
   e.preventDefault()
   const item=buttons[(i+buttons.length+(e.key==='ArrowRight'?1:-1))%buttons.length]
   item.focus({preventScroll:true})
   present(item)
  })
 }
 deck.hidden=false
 // Pointer movement only affects the decorative sky, never the hit targets.
 const sky=pick('.sky'),plane=pick('.flight'),sun=pick('.orb')
 if(window.matchMedia('(hover:hover) and (pointer:fine)').matches){
  let frame=0,x=0,y=0
  const draw=()=>{
   frame=0
   const r=sky.getBoundingClientRect()
   const u=x&&!reduced.matches?Math.min(1,Math.max(-1,(x-r.left)/r.width*2-1)):0
   const v=y&&!reduced.matches?Math.min(1,Math.max(-1,(y-r.top)/r.height*2-1)):0
   plane.style.transform='translate3d('+u*22+'px,'+v*16+'px,0) rotate('+(-8+u*10)+'deg)'
   sun.style.translate=(-u*12)+'px '+(-v*10)+'px'
  }
  const move=(a,b)=>{x=a;y=b;if(!frame)frame=requestAnimationFrame(draw)}
  sky.addEventListener('pointermove',e=>{if(!reduced.matches)move(e.clientX,e.clientY)},{passive:true})
  sky.addEventListener('pointerleave',()=>move(0,0))
  if(reduced.addEventListener)reduced.addEventListener('change',()=>move(0,0))
 }
 const modal=pick('dialog'),large=modal.querySelector('img')
 if(typeof modal.showModal!=='function')return
 // Snapshot the sources before the hero's Android preview can be switched.
 const previews=new Map([...document.querySelectorAll('img[data-preview]')].map(img=>
  [img.dataset.preview,{src:img.src,alt:img.alt,href:img.closest('a').href}]))
 const keys=[...previews.keys()]
 const count=modal.querySelector('.slides span')
 let current=0
 let returnTo,ticket=0
 // Attach the local recording only on request. Stopping playback also
 // releases the media buffer when the visitor returns to the gallery.
 const film=pick('a[data-film]'),exit=modal.querySelector('.close')
 let video
 function stopVideo(){
  if(!video)return
  const v=video
  video=null
  v.pause()
  v.removeAttribute('src')
  v.load()
  v.remove()
  modal.classList.remove('film')
  large.hidden=false
  modal.setAttribute('aria-label','查看应用界面')
  exit.setAttribute('aria-label','关闭大图')
 }
 film?.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
  event.preventDefault()
  returnTo=film
  stopVideo()
  ticket++
  const v=document.createElement('video')
  video=v
  v.controls=true
  v.playsInline=true
  v.muted=true
  v.setAttribute('aria-label','安卓课表滑动实录。日程移进底栏时变为模糊背景，滑出时恢复壁纸。')
  v.addEventListener('error',()=>{
   if(video!==v||!modal.open)return
   stopVideo()
   modal.close()
   window.location.assign(film.href)
  },{once:true})
  large.hidden=true
  modal.classList.add('film')
  modal.setAttribute('aria-label','课表滑动与实时模糊')
  exit.setAttribute('aria-label','关闭录屏')
  modal.append(v)
  v.src=film.href
  modal.showModal()
  v.play().catch(()=>{})
 })
 function showSlide(index){
  current=(index+keys.length)%keys.length
  const key=keys[current],preview=previews.get(key)
  const id=++ticket
  large.alt=preview.alt
  large.src=preview.src
  count.textContent=(current+1)+' / '+keys.length
  const original=new Image()
  original.onload=()=>{
   if(id===ticket&&modal.open)large.src=original.src
  }
  original.src=preview.href
 }
 for(const arrow of modal.querySelectorAll('[data-delta]')){
  arrow.addEventListener('click',()=>showSlide(current+Number(arrow.dataset.delta)))
 }
 modal.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
   e.preventDefault()
   modal.close()
   return
  }
  if(video||!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault()
  showSlide(current+(e.key==='ArrowRight'?1:-1))
 })
 for(const control of document.querySelectorAll('a[data-zoom]')){
  control.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
   const index=keys.indexOf(control.dataset.zoom)
   if(index<0)return
   event.preventDefault()
   stopVideo()
   returnTo=control
   showSlide(index)
   modal.showModal()
  })
 }
 modal.querySelector('.close').onclick=()=>modal.close()
 modal.addEventListener('click',e=>{if(e.target===modal)modal.close()})
 modal.addEventListener('close',()=>{
  if(modal.open)return
  ticket++
  stopVideo()
  large.removeAttribute('src')
  if(document.activeElement===document.body)returnTo?.focus({preventScroll:true})
 })
})()
