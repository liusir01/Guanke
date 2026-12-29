'use strict'
const VERSION='guanke-v3-20261229-31-overview'
const FILES=['./','index.html','app.webmanifest','app.js','native.js','dashboard.js','notice-parser.js','notices.js','semester.js','academics.js','centers.js','outline.js','outline-data.js','symbols.js','grid.js','calendar.js','planner.js','app.css','sync.js','sync-ui.js','study.css','study.js','update.js','study-ui.js','glass.js','glass.css','icons.js','core.js','importer.js','paste.js','official.js','read.worker.js','sheet.js','services.js','week-image.js','icon-192.png','icon-512.png','icon-180.png','lake.svg','logo.svg','Lucide-LICENSE.txt','SheetJS-LICENSE.txt']
const allowed=new Set(FILES.map(path=>new URL(path,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(VERSION)
 await Promise.all(FILES.map(async path=>{
   const u=new URL(path,self.registration.scope)
   const res=await fetch(u,{cache:'reload',credentials:'same-origin'})
   if(!res.ok||res.redirected||new URL(res.url).origin!==location.origin)throw Error('asset')
   if(path==='./'||path==='index.html'){
     if(!(await res.clone().text()).includes('id="shell"'))throw Error('not app')
   }
   await cache.put(u,res)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('guanke-v1-')&&k!==VERSION)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const r=event.request
 if(r.method!=='GET'||!allowed.has(r.url))return
 event.respondWith(caches.open(VERSION).then(async cache=>(await cache.match(r))||fetch(r)))
})
