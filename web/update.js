'use strict'
;(function(root){
 const version='3.2.10'
 const repo='https://github.com/spark-official701/Guanke'
 const supported=v=>typeof v==='string'&&/^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/.test(v)
 function compare(a,b){
  if(!supported(a)||!supported(b))throw Error('version')
  const x=a.split('.').map(Number),y=b.split('.').map(Number)
  return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]
 }
 function releaseVersion(source){
  if(source?.draft!==false||source.prerelease!==false||!Array.isArray(source.assets))throw Error('release')
  const v=String(source.tag_name||'').replace(/^v/,'')
  if(!supported(v)||source.tag_name!=='v'+v)throw Error('tag')
  return v
 }
 function filename(v,android){return 'Guanke-'+v+(android?'-android.apk':'-ios-unsigned.ipa')}
 function metadata(source,android){
  const v=releaseVersion(source)
  const file=filename(v,android)
  const url=repo+'/releases/download/v'+v+'/'+file
  const assets=source.assets.filter(x=>x?.name===file&&x.state==='uploaded'&&x.browser_download_url===url)
  if(assets.length!==1||!Number.isSafeInteger(assets[0].size)||assets[0].size<10000||assets[0].size>33554432)throw Error('asset')
  const digest=assets[0].digest
  if(typeof digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(digest))throw Error('digest')
  const link={v,hash:digest.slice(7),size:assets[0].size}
  if(Number.isSafeInteger(assets[0].id)&&assets[0].id>0)link.assetId=assets[0].id
  return link
 }
 // A release can be public while one of its two installers is still pending.
 function inspect(source,android){
  const v=releaseVersion(source)
  if(compare(v,version)<=0)return {v}
  if(!source.assets.some(x=>x?.name===filename(v,android)&&x.state==='uploaded'))return {v,waiting:true}
  return metadata(source,android)
 }
 // Only the public change list is displayed. Links, markup and installation
 // sections never become executable commands or download targets.
 function releaseNotes(value){
  if(typeof value!=='string'||value.length>12000)return []
  const lines=value.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').split('\n')
  const result=[]
  let code=false
  for(let line of lines){
   line=line.trim()
   if(/^(```|~~~)/.test(line)){code=!code;continue}
   if(code||!line||/^[-*_]{3,}$/.test(line))continue
   const heading=line.replace(/^#{1,6}\s*/,'').replace(/[*_]/g,'').trim()
   if(/^(?:如何安装|安装(?:与更新|说明|方式|指南)?|下载(?:地址|说明|与安装)?|校验(?:值|信息)?|文件校验|注意事项|完整日志|install(?:ation)?|downloads?|assets?|checksums?|full changelog)\s*[:：]?\s*$/i.test(heading))break
   if(/^#{1,6}\s/.test(line)||/^(?:本次更新|更新内容|更新日志|主要更新|变更记录|What's New|Release Notes|v?\d+\.\d+\.\d+)\s*[:：]?$/i.test(heading))continue
   line=line.replace(/^([-+*•·]|\d{1,3}[.、)])\s*/,'')
    .replace(/!?\[([^\]\n]{0,160})\]\([^)\n]{0,500}\)/g,'$1')
    .replace(/<[^>\n]{0,240}>/g,'').replace(/https?:\/\/\S+/gi,'')
    .replace(/[*`]/g,'').replace(/\s+/g,' ').trim()
   if(!line||!/[A-Za-z0-9\u3400-\u9fff]/.test(line))continue
   const chars=Array.from(line)
   if(chars.length>180)line=chars.slice(0,179).join('')+'…'
   if(!result.includes(line))result.push(line)
   if(result.length===8)break
  }
  return result
 }
 if(typeof module!=='undefined'){module.exports={compare,metadata,version,inspect,releaseNotes};return}
 const android=!!root.GuankeDevice?.release
 const ios=!!root.webkit?.messageHandlers?.release
 const available=android||ios
 const key='guanke-updates-v1'
 const DAY=86400000
 let task='',message='',latest=null,last=0,userCheck=false,notes=[]
 let queued=false,viewed='',idleTimer=null,schoolOpen=false
 let trouble='',watch=null,id=0,origin='',initialized=false,checkedAtLaunch=false
 const newer=()=>!!latest&&compare(latest.v,version)>0
 const waiting=()=>newer()&&latest.waiting===true
 const pending=()=>newer()&&!waiting()
 const current=()=>!!last&&!newer()&&Date.now()>=last&&Date.now()-last<DAY
 function read(){
  try{
   const s=JSON.parse(localStorage.getItem(key)||'{}')
   if(s.version!==version||!Number.isSafeInteger(s.at)||s.at<=0||s.at>Date.now())return
   const x=s.latest
   if(!supported(x?.v))return
   if(compare(x.v,version)<=0)latest={v:x.v}
   else if(x.waiting===true)latest={v:x.v,waiting:true}
   else if(typeof x.hash==='string'&&/^[a-f0-9]{64}$/.test(x.hash)&&Number.isSafeInteger(x.size)&&x.size>=10000&&x.size<=33554432)latest={v:x.v,hash:x.hash,size:x.size}
   else return
   if(latest.hash&&Number.isSafeInteger(x.assetId)&&x.assetId>0)latest.assetId=x.assetId
   if(Array.isArray(s.notes)&&s.notes.length<=8&&s.notes.every(n=>typeof n==='string'&&n.length<=360))notes=releaseNotes(s.notes.join('\n'))
   last=s.at;origin=['github','gitee','snapshot'].includes(s.origin)?s.origin:''
  }catch(_){}
 }
 function write(){if(!last||!latest)return;try{localStorage.setItem(key,JSON.stringify({version,at:last,latest,origin,notes}))}catch(_){}}
 function title(){
  if(task==='check')return '正在检查更新'
  if(task==='download')return '正在下载安装包'
  if(trouble)return trouble
  if(waiting())return '新版 '+latest.v+' 正在发布'
  if(pending())return '发现新版本 '+latest.v
  if(current())return '已是最新版'
  return last?'可重新检查更新':'检查新版本'
 }
 const summary=()=>task||trouble||newer()||current()?title()+' · '+version:'当前版本 '+version
 function post(cmd){
  if(cmd==='check'||cmd==='download'){
   const active=++id
   clearTimeout(watch)
   watch=setTimeout(()=>{if(id===active&&task===cmd)result({type:'timeout',id:active})},cmd==='check'?21000:190000)
  }
  const raw=JSON.stringify(cmd==='download'?{cmd,id,...latest}:cmd==='check'?{cmd,id}:{cmd})
  if(android)root.GuankeDevice.release(raw)
  else root.webkit.messageHandlers.release.postMessage(raw)
 }
 function view(){
  const channel=origin==='gitee'?'Gitee':origin==='github'?'GitHub':origin==='snapshot'?'备用线路':''
  const stamp=last?md(now(last).date)+' '+now(last).time+(channel?' · '+channel:''):''
  const ready=pending()
  const size=ready?(latest.size/1048576).toFixed(2)+' MB':''
  const changes=latest&&compare(latest.v,version)>=0?notes.slice():[]
  const detail=message||(waiting()?(android?'安卓版':'苹果版')+'还在上传。':ready&&!android?'下载后请自行签名安装。':'')
  return {title:title(),version,stamp,detail,changes,task,ready,size,trouble,
   noteTitle:newer()?'更新日志':'本版更新',check:trouble||waiting()?'重新检查':'立即检查',
   download:android?'下载并安装':'下载未签名 IPA'}
 }
 // Only a validated response for this launch can queue a prompt. A cached
 // version can still be inspected manually but never starts a download.
 function canPrompt(){
  return queued&&!task&&!trouble&&pending()&&viewed!==latest.v&&!modal&&
   !schoolOpen&&!document.hidden&&root.GKNative?.canShowUpdate?.()
 }
 function idle(){
  if(!queued||idleTimer!==null||!canPrompt())return
  // Allow a sheet transition to finish. A new form can open in the meantime.
  idleTimer=setTimeout(()=>{
   idleTimer=null
   if(canPrompt())panel()
  },360)
 }
 function cancelPrompt(){
  queued=false
  if(idleTimer!==null)clearTimeout(idleTimer)
  idleTimer=null
 }
 function panel(){
  cancelPrompt()
  const v=view()
  if(pending())viewed=latest.v
  const list=v.changes.length?'<section class="studyExplain"><h3>'+v.noteTitle+'</h3><ul>'+v.changes.map(s=>'<li>'+E(s)+'</li>').join('')+'</ul></section>':''
  const more=v.ready?'<details class="studyExplain"><summary>'+v.size+' · SHA-256</summary><p style="overflow-wrap:anywhere">'+E(latest.hash)+'</p></details>':''
  show('应用更新','<div class="studyTop"><b>'+E(v.title)+'</b><small>当前版本 '+version+'</small><strong>'+(!task&&!trouble&&current()?'✓':'')+'</strong></div>'+
   (v.stamp?'<small>'+E(v.stamp)+'</small>':'')+
   (task?'<div class="studyLoading" role="status"><i></i>'+(task==='check'?'正在核对版本…':'正在下载并校验…')+'</div>':
   (v.detail?'<p class="note'+(trouble?' warn':'')+'">'+E(v.detail)+'</p>':'')+
   list+more+'<div class="columns">'+
   (v.ready?btn('versionDownload',I('download',18)+v.download,'primary'):'')+
   btn('versionCheck',I('refresh-cw',18)+v.check,v.ready?'text':'primary')+'</div>'),'version')
  root.GKNative?.schedule()
 }
 function check(manual){
  if(!available||task)return
  if(!manual&&(checkedAtLaunch||navigator.onLine===false))return
  checkedAtLaunch=true
  task='check';message='';trouble='';userCheck=manual
  if(manual)panel()
  try{post('check')}catch(_){result({type:'error'})}
 }
 function result(raw){
  if(!task)return
  let response=raw
  try{if(typeof response==='string')response=JSON.parse(response)}catch(_){response=null}
  if(response?.id!=null&&response.id!==id)return
  const download=task==='download'
  clearTimeout(watch);watch=null;task=''
  try{
   if(download){
    if(response?.type!=='ready')throw Error('download')
    message=android?'请在系统提示中确认安装。':'请在分享菜单中保存或打开 IPA。'
   }else{
    if(response?.type!=='metadata')throw Error('query')
    const candidate=inspect(response.release,android)
    const backup=response.origin==='snapshot'||response.origin==='gitee'
    // A version announced without a file is not a usable update. If the
    // native resolver found a complete upgrade, that file wins over an
    // announcement, even when the latter has a higher version number.
    const availableUpgrade=latest?.waiting&&candidate.hash&&compare(candidate.v,version)>0
    if(backup&&compare(candidate.v,version)<0||latest&&compare(candidate.v,latest.v)<0&&!availableUpgrade||
       latest?.hash&&candidate.waiting||
       latest?.v===candidate.v&&latest.hash&&(candidate.waiting||candidate.hash!==latest.hash||candidate.size!==latest.size)){
     trouble='版本列表正在更新'
     message='稍后再检查。'
     if(modal==='version')panel()
     else if(tab==='me'&&!modal){render();root.GKNative?.schedule()}
     if(userCheck&&!modal)toast(title())
     return
    }
    const received=releaseNotes(response.release.body)
    if(received.length||latest?.v!==candidate.v)notes=received
    latest=candidate;origin=['gitee','snapshot'].includes(response.origin)?response.origin:'github'
    last=Date.now()
    write()
    if(pending()&&!userCheck&&viewed!==latest.v&&modal!=='version'){
     queued=true
     if(canPrompt()){panel();return}
    }
   }
  }catch(_){
   const type=response?.type
   trouble=download?'下载未完成':type==='timeout'?'检查超时':type==='limited'?'检查受限':'检查失败'
   message=type==='signature'?'安装包与当前签名或版本不匹配。':
    type==='verify'?'安装包校验失败，请重新下载。':
    type==='installer'?'未能打开安装程序，请检查安装权限后重试。':
    type==='limited'?'请求较多，请稍后再试。':
    type==='timeout'?'请检查网络后重试。':
    type==='missing'?'暂无正式版本。':
    type==='busy'?'稍后再试。':
    type==='metadata'?'安装包信息不完整。':
    '无法连接更新服务。'
  }
  if(modal==='version')panel()
  else if(tab==='me'&&!modal){render();root.GKNative?.schedule()}
  if(userCheck&&!download&&!modal)toast(title())
 }
 const links=Object.freeze({
  aboutSite:'https://spark-official701.github.io/Guanke/',
  aboutGitHub:'https://github.com/spark-official701/Guanke',
  aboutGitee:'https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases',
  aboutFeedback:'https://github.com/spark-official701/Guanke/issues',
  aboutLog:'https://spark-official701.github.io/Guanke/#log'
 })
 function action(code){
  if(Object.prototype.hasOwnProperty.call(links,code)){
   try{
    if(available)post(code)
    else window.open(links[code],'_blank','noopener,noreferrer')
   }catch(_){toast('未能打开网页，请检查浏览器设置')}
   return true
  }
  if(!available)return false
  switch(code){
   case 'version':
    // A manually opened check takes ownership of the existing request.
    if(task==='check')userCheck=true
    if(!task&&(!last||Date.now()-last>=DAY)&&!trouble)check(true)
    else panel()
    return true
   case 'versionCheck':check(true);return true
   case 'versionDownload':
    if(!task&&pending()){task='download';message='';trouble='';userCheck=true;panel();try{post('download')}catch(_){result({type:'error'})}}
    return true
   case 'versionHash':
    if(pending()&&!task)show('校验信息','<h3>SHA-256</h3><p style="overflow-wrap:anywhere">'+E(latest.hash)+'</p>'+btn('version','返回应用更新','primary'),'versionDigest')
    return true
  }
  return false
 }
 function init(){
  if(!available||initialized)return
  initialized=true
  read()
  root.gkRelease=result
  root.gkUpdateSchool=visible=>{schoolOpen=!!visible;if(!schoolOpen)idle()}
  // One check per cold launch. Opening the panel early consumes the same check.
  // Returning from a browser, reconnecting or leaving the app open never polls.
  setTimeout(()=>check(false),1600)
 }
 root.GKUpdate={available,version,action,summary,view,init,idle}
})(globalThis)
