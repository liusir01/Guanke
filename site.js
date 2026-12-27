'use strict'
;(()=>{
 const pick=s=>document.querySelector(s)
 const menu=pick('.menu'),links=pick('#links')
 function close(){links.classList.remove('open');menu.setAttribute('aria-expanded','false')}
 menu.addEventListener('click',()=>menu.setAttribute('aria-expanded',String(links.classList.toggle('open'))))
 document.addEventListener('click',e=>{if(!menu.contains(e.target))close()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&links.classList.contains('open')){close();menu.focus()}})
 const options=[...document.querySelectorAll('.feature')]
 const visuals={
  "free": [
    "腾得出哪几节？",
    "查空闲界面按周列出每个节次的占用状态"
  ],
  "grades": [
    "不止一个总分",
    "双列成绩卡片，数字和等级成绩分开展示"
  ],
  "alerts": [
    "提前十分钟，刚刚好",
    "课程和考试的独立提醒设置"
  ],
  "outline": [
    "同名课程，看清适用班级",
    "教学大纲按专业与班级分组标注"
  ],
  "analysis": [
    "学分修到哪了？",
    "学业进度和各类别的学分明细"
  ]
}
 const card=pick('#display'),picture=card.querySelector('img')
 function fade(el){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  el.classList.remove('fadein')
  requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('fadein')))
 }
 const source=name=>'./previews/'+name+'.png'
 let ticket=0
 function select(b){
  const k=b.dataset.key
  if(!Object.hasOwn(visuals,k)||b.getAttribute('aria-pressed')==='true')return
  const token=++ticket
  options.forEach(c=>c.setAttribute('aria-pressed',String(b===c)))
  card.querySelector('h3').textContent=visuals[k][0]
  card.querySelector('p').textContent=b.querySelector('small').textContent
  fade(card.querySelector('.featureCopy'))
  card.querySelectorAll('[data-zoom]').forEach(el=>{el.dataset.zoom=k})
  picture.alt=visuals[k][1]
  picture.loading='eager'
  picture.src=source(k)
  picture.decode().then(()=>{if(token===ticket)fade(picture)}).catch(()=>{})
 }
 for(const [i,b]of options.entries()){
  b.addEventListener('click',()=>select(b))
  b.addEventListener('keydown',e=>{
   if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Home','End'].includes(e.key))return
   e.preventDefault()
   const n=options.length,j=e.key==='Home'?0:e.key==='End'?n-1:(i+n+(['ArrowDown','ArrowRight'].includes(e.key)?1:-1))%n
   options[j].focus();select(options[j])
  })
 }
 const modal=pick('dialog'),large=modal.querySelector('img')
 let returnTo
 for(const control of document.querySelectorAll('[data-zoom]')){
  control.addEventListener('click',()=>{
   const key=control.dataset.zoom
   if(!Object.hasOwn(visuals,key)&&!['ipad','iphone','android'].includes(key))return
   if(!modal.showModal){window.location.assign(source(key));return}
   returnTo=control
   large.alt=visuals[key]?.[1]||control.querySelector('img')?.alt||'iPad 横屏课表'
   large.src=source(key)
   modal.showModal()
  })
 }
 modal.querySelector('.close').onclick=()=>modal.close()
 modal.addEventListener('click',e=>{if(e.target===modal)modal.close()})
 modal.addEventListener('close',()=>{if(modal.open)return;large.removeAttribute('src');returnTo?.focus({preventScroll:true})})
})()
