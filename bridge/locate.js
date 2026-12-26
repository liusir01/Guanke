(function locate(group,sub,target){
 'use strict'
 if(location.origin!=='https://jwx.dgut.edu.cn'||location.pathname!=='/framework/xsMainV.htmlx'||!target||target==='个人中心')return false
 if([group,sub,target].some(s=>typeof s!=='string'||s.length>65))return false
 let top=false,section=false,steps=0
 const text=s=>s.replace(/\s+/g,'')
 const hit=(prefix,name)=>{
  if(!name)return false
  const nodes=Array.from(document.querySelectorAll(prefix+' > span')).filter(el=>
   el.getClientRects().length&&text(el.innerText)===text(name)&&!el.closest('form,button,input,[hidden],[aria-hidden=true]'))
  if(nodes.length!==1)return false
  nodes[0].click();return true
 }
 const attempt=()=>{
  if(++steps>12||location.pathname!=='/framework/xsMainV.htmlx'||document.querySelector('input[type=password]'))return
  const open=Array.from(document.querySelectorAll('iframe[title]')).some(el=>el.getClientRects().length&&text(el.title)===text(target))
  if(open||hit('li.menu-three',target))return
  if(!section&&hit('.menu-two-label',sub))section=true
  else if(!section&&!top&&hit('.menu-one-label',group))top=true
  setTimeout(attempt,360)
 }
 attempt();return true
})
