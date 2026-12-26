/* User taps 读取课表 in the isolated school browser. Only read visible timetable cells. */
(function(){
 'use strict'
 if(location.protocol!=='https:'||location.hostname!=='jwx.dgut.edu.cn')return null
 function find(win,depth){
  if(depth>3)return null
  try{
   const doc=win.document
   if(win.location.origin!=='https://jwx.dgut.edu.cn')return null
   if(win.location.pathname.toLowerCase()==='/xskb/xskb_list.do'){
    const visible=n=>n.getClientRects().length&&!n.closest('[hidden]')
    const table=Array.from(doc.querySelectorAll('table')).reverse().find(e=>visible(e)&&/星期一[\s\S]*星期五/.test(e.innerText)&&/时间\s*[:：]/.test(e.innerText))
    if(table&&table.rows.length<=60){
     const rows=Array.from(table.rows,r=>Array.from(r.cells,c=>{
      const lines=Array.from(c.querySelectorAll('li')).filter(visible).map(i=>i.innerText.trim())
      return {text:c.innerText.trim().slice(0,4000),span:c.rowSpan,lines}
     }))
     const labels=Array.from(doc.querySelectorAll('input[readonly],input[placeholder],select')).filter(x=>visible(x)&&['text','select-one'].includes(x.type)).map(x=>x.tagName==='SELECT'?x.selectedOptions[0]?.textContent:x.value)
     const term=labels.find(x=>/^20\d\d-\d{4}-[12]$/.test(x))||doc.body.innerText.match(/\b20\d\d-\d{4}-[12]\b/)?.[0]
     const all=labels.some(l=>l&&l.includes('全部'))
     return {rows,term,all}
    }
   }
   for(const el of doc.querySelectorAll('iframe,frame')){
    if(!el.getClientRects().length)continue
    const data=find(el.contentWindow,depth+1)
    if(data)return data
   }
  }catch(_){}
  return null
 }
 return find(window,0)
})()
