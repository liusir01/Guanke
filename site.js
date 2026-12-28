'use strict'
;(()=>{
 const pick=s=>document.querySelector(s)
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
 const modal=pick('dialog'),large=modal.querySelector('img')
 if(typeof modal.showModal!=='function')return
 const previews=new Map([...document.querySelectorAll('img[data-preview]')].map(img=>[img.dataset.preview,img]))
 let returnTo,ticket=0
 for(const control of document.querySelectorAll('a[data-zoom]')){
  control.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
   const preview=previews.get(control.dataset.zoom)
   if(!preview)return
   event.preventDefault()
   returnTo=control
   const id=++ticket
   large.alt=preview.alt
   large.src=preview.src
   modal.showModal()
   // Only upgrade the open dialog after the full-size image is ready.
   const original=new Image()
   original.onload=()=>{
    if(id===ticket&&modal.open)large.src=original.src
   }
   original.src=control.href
  })
 }
 modal.querySelector('.close').onclick=()=>modal.close()
 modal.addEventListener('click',e=>{if(e.target===modal)modal.close()})
 modal.addEventListener('close',()=>{
  if(modal.open)return
  ticket++
  large.removeAttribute('src')
  if(document.activeElement===document.body)returnTo?.focus({preventScroll:true})
 })
})()
