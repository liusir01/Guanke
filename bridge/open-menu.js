/* Called manually in the official system. Never fill a form or click a submit button. */
(function(target){
 'use strict'
 if(location.origin!=='https://jwx.dgut.edu.cn'||location.pathname!=='/framework/xsMainV.htmlx')return false
 const field=document.getElementById('xsSearch')
 if(!field||!field.getClientRects().length||field.type==='password')return false
 field.focus();field.click()
 const locate=()=>{
  let parent=field.parentElement
  for(let i=0;parent&&i<4;parent=parent.parentElement,i++){
   const rows=Array.from(parent.querySelectorAll('li,dd,[role=option]')).filter(el=>el.getClientRects().length&&el.innerText.trim()===target&&!el.querySelector('button,input,form'))
   if(rows.length===1){rows[0].scrollIntoView({block:'nearest'});rows[0].click();return true}
  }
  return false
 }
 if(!locate())setTimeout(locate,350)
 return true
})
