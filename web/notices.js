'use strict'
// Public bulletins are independent from the student's session and backups.
// Only validated headings survive a relaunch. Read excerpts on demand.
;(function(root){
 const feeds={教务:'https://jwb.dgut.edu.cn/tzgg/jwtz.htm',学校:'https://www.dgut.edu.cn/index/tzgg.htm'}
 const parser=root.GKNoticeParser
 const android=root.GuankeDevice?.notices,apple=root.webkit?.messageHandlers?.notices
 if(!parser||(!android&&!apple))return
 const key='guanke-public-notices-v1',hour=3600000,maxAge=14*24*hour
 const data=Object.create(null),failed=new Map(),pending=new Map(),details=new Map()
 let counter=0,loading=false,scheduled=false,initialized=false,filter='全部',current=null,revision=0
 let entries=[],shown=[],ui=null
 function uniqueID(){return ++counter}
 function send(request){
  const value=JSON.stringify(request)
  if(android)root.GuankeDevice.notices(value)
  else apple.postMessage(value)
 }
 function request(url){
  return new Promise(resolve=>{
   const id=uniqueID()
   const finish=html=>{
    clearTimeout(timer);pending.delete(id)
    resolve(typeof html==='string'&&html.length<=350*1024?html:'')
   }
   const timer=setTimeout(()=>finish(''),18000)
   pending.set(id,finish)
   try{send({id,url})}catch(_){finish('')}
  })
 }
 root.gkNotices=raw=>{
  try{
   const reply=typeof raw==='string'?JSON.parse(raw):raw
   if(Number.isSafeInteger(reply?.id))pending.get(reply.id)?.(reply.error?'':reply.html)
  }catch(_){}
 }
 function tidy(input,source,today){
  if(!Array.isArray(input)||input.length>64)return []
  const urls=new Set(),clean=[]
  for(const entry of input){
   if(!parser.validate(entry)||entry.source!==source||entry.date>today)continue
   const {title,date,url}=entry
   const uniq=entry.indirect?title+date:url
   if(urls.has(uniq))continue
   urls.add(uniq)
   clean.push({title,date,url,source,...(entry.indirect===true?{indirect:true}:{})})
  }
  return clean.slice(0,16)
 }
 function sort(){
  const seen=new Set()
  entries=Object.keys(feeds).flatMap(s=>data[s]?.items||[])
   .sort((a,b)=>a.date===b.date?0:a.date>b.date?-1:1)
   .filter(n=>{const tag=n.title.replace(/\s+/g,'')+n.date;if(seen.has(tag))return false;seen.add(tag);return true})
 }
 function init(callbacks){
  if(initialized)return
  ui=callbacks;initialized=true
  const at=Date.now(),today=ui.now().date
  try{
   const raw=root.localStorage.getItem(key)
   const saved=raw&&raw.length<48000?JSON.parse(raw):null
   for(const s of Object.keys(feeds)){
    const entry=saved?.[s]
    if(!Number.isSafeInteger(entry?.at)||entry.at>at||at-entry.at>maxAge)continue
    const items=tidy(entry.items,s,today)
    if(items.length)data[s]={items,at:entry.at}
   }
  }catch(_){}
  sort()
 }
 function due(s){
  const t=Date.now(),previous=failed.get(s)||0
  if(previous<=t&&t-previous<15*60000&&previous)return false
  const wait=data[s]?.at
  return !wait||wait>t||t-wait>=2*hour||ui.now(wait).date!==ui.now(t).date
 }
 // Prime public headlines even when the user opens directly on the timetable.
 // Redraw only a visible home header. The device may be editing another page.
 const mayRead=()=>ui.prefetch?ui.prefetch():ui.visible()
 function warm(){
  if(!initialized||loading||scheduled||!mayRead()||!Object.keys(feeds).some(due))return
  scheduled=true
  setTimeout(()=>{
   scheduled=false
   if(mayRead()&&root.navigator?.onLine!==false)refresh(false)
  },850)
 }
 function display(){
  if(ui.modal()==='noticeList')ui.present('校园通知','noticeList')
  else if(!ui.modal()&&ui.visible())ui.repaint()
 }
 async function refresh(manual){
  if(loading)return
  const sources=Object.keys(feeds).filter(s=>manual||due(s))
  if(!sources.length)return
  loading=true
  if(manual)display()
  // A slow campus host must not block an available teaching notice.
  // Coalesce replies from the same turn, keeping the list revision atomic.
  let remaining=sources.length,queued=false
  const publish=()=>{
   if(queued)return
   queued=true
   Promise.resolve().then(()=>{
    queued=false
    if(!remaining)loading=false
    revision++
    for(const s of sources)if(data[s]&&Date.now()-data[s].at>maxAge)delete data[s]
    sort()
    try{root.localStorage.setItem(key,JSON.stringify(data))}catch(_){}
    display()
   })
  }
  await Promise.all(sources.map(async s=>{
   try{
    const html=await request(feeds[s])
    const date=ui.now().date
    const items=html?tidy(parser.list(html,s,date),s,date):[]
    if(items.length){data[s]={items,at:Date.now()};failed.delete(s);return}
    failed.set(s,Date.now())
   }catch(_){failed.set(s,Date.now())}
   finally{remaining--;publish()}
  }))
 }
 function headline(){
  if(!initialized)return null
  warm()
  const n=entries[0]
  return n?{title:n.title,date:ui.md(n.date),source:n.source,action:'noticeList'}:
   {source:'校园',title:'查看教务与学校通知',date:'',action:'noticeList'}
 }
 function view(forceList=false){
  if(!forceList&&ui.modal()==='noticeArticle'&&current)return {article:current}
  shown=entries.filter(n=>filter==='全部'||n.source===filter)
  const stamps=Object.keys(feeds).map(s=>data[s]?.at||0).filter(Boolean)
  const last=stamps.length?ui.now(Math.min(...stamps)):null
  const missing=[...failed.keys()].filter(s=>s===filter||filter==='全部')
  const status=loading?'正在更新通知…':missing.length?
   (missing.length===1?missing[0]:'校园')+'通知暂未更新':last?
    (ui.now().date===last.date?'今天':ui.md(last.date))+' '+last.time+' 更新':'来自学校官网与教务部'
  return {filter,items:shown,loading,status,revision}
 }
 async function detail(record){
  if(!parser.validate(record))return
  const value={...record,lines:details.get(record.url)||[],loading:false}
  current=value
  value.loading=!record.indirect&&!value.lines.length
  ui.present('通知详情','noticeArticle')
  if(!value.loading)return
  try{
   const raw=await request(record.url)
   if(raw)value.lines=parser.article(raw)
   if(value.lines.length){
    if(details.size>=5)details.delete(details.keys().next().value)
    details.set(value.url,value.lines)
   }
  }catch(_){value.lines=[]}
  value.loading=false
  if(current===value&&ui.modal()==='noticeArticle')ui.present('通知详情','noticeArticle')
 }
 function list(){
  current=null
  revision++
  ui.present('校园通知','noticeList')
  if(!entries.length&&!loading)refresh(true)
 }
 function action(code){
  if(!initialized||typeof code!=='string'||!code.startsWith('notice'))return false
  if(code==='noticeList'&&(!ui.modal()||ui.modal()==='noticeArticle'||ui.modal().startsWith('academic'))){
   if(!ui.modal())filter='全部'
   list()
  }else if(ui.modal()==='noticeList'){
   if(code==='noticeRefresh')refresh(true)
   else if(/^noticeFilter:(全部|学校|教务)$/.test(code)){
    filter=code.split(':')[1];revision++;display()
   }else if(/^noticeRead:\d+:\d+$/.test(code)){
    const [,rev,i]=code.split(':')
    if(+rev===revision&&shown[+i])detail(shown[+i])
   }
  }else if(ui.modal()==='noticeArticle'&&current){
   if(code==='noticeSource'&&parser.validate(current)){
    try{send({id:uniqueID(),url:current.url,open:true})}catch(_){ui.error('未能打开官网')}
   }else if(code==='noticeRetry'&&!current.loading)detail(current)
  }
  return true
 }
 function office(){
  return entries.filter(n=>n.source==='教务'&&!n.indirect).map(n=>({...n}))
 }
 function readOffice(key){
  if(!initialized||ui.modal()!=='academicNotices'||!/^\d{1,8}-\d{1,12}$/.test(key))return false
  const url='https://jwb.dgut.edu.cn/info/'+key.replace('-','/')+'.htm'
  const item=entries.find(x=>x.source==='教务'&&x.url===url&&!x.indirect)
  if(!item)return false
  filter='教务';detail(item);return true
 }
 root.GKNotices={init,headline,view,action,warm,current:()=>current,office,readOffice}
})(globalThis)
