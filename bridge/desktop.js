// Main-frame layout only. No requests, session access or form changes.
(()=>{
 if(window.top!==window||location.origin!=='https://jwx.dgut.edu.cn'||/login|oauth|authserver|logout|sso\//i.test(location.pathname))return
 if(!document.head||!document.documentElement||document.contentType!=='text/html')return
 const width='width=1280, minimum-scale=0.1, maximum-scale=5, user-scalable=yes'
 let meta=document.querySelector('meta[name="viewport" i]')
 if(!meta){
  meta=document.createElement('meta')
  meta.name='viewport'
  document.head.appendChild(meta)
 }
 if(meta.content!==width)meta.content=width
})()
