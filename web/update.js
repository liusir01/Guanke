'use strict'
;(function(root){
 const version='3.2.4'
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
 if(typeof module!=='undefined'){module.exports={compare,metadata,version,inspect};return}
 const android=!!root.GuankeDevice?.release
 const ios=!!root.webkit?.messageHandlers?.release
 const available=android||ios
 const key='guanke-updates-v1'
 const DAY=86400000
 let task='',message='',latest=null,last=0,userCheck=false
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
   last=s.at;origin=['github','gitee','snapshot'].includes(s.origin)?s.origin:''
  }catch(_){}
 }
 function write(){try{localStorage.setItem(key,JSON.stringify({version,at:last,latest,origin}))}catch(_){}}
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
  if(cmd!=='releases'){
   const active=++id
   clearTimeout(watch)
   watch=setTimeout(()=>{if(id===active&&task===cmd)result({type:'timeout',id:active})},cmd==='check'?21000:190000)
  }
  const raw=JSON.stringify(cmd==='download'?{cmd,id,...latest}:cmd==='check'?{cmd,id}:{cmd})
  if(android)root.GuankeDevice.release(raw)
  else root.webkit.messageHandlers.release.postMessage(raw)
 }
 function panel(){
  const channel=origin==='gitee'?'Gitee':origin==='github'?'GitHub':origin==='snapshot'?'备用线路':''
  const stamp=last?'上次检查 '+md(now(last).date)+' '+now(last).time+(channel?' · '+channel:''):'尚未完成检查'
  const tip=android?'核对包名、签名、大小、版本号和 SHA-256 后，由系统确认安装。':'核对大小与 SHA-256 后，使用自己的签名工具签名安装通用 IPA。'
  const info=pending()?'<p>安装包 '+(latest.size/1048576).toFixed(2)+' MB</p><details class="studyExplain"><summary>查看 SHA-256</summary><p style="overflow-wrap:anywhere">'+E(latest.hash)+'</p></details>':''
  const detail=message||(waiting()?'新版正在上传，'+(android?'安卓 APK':'苹果 IPA')+' 暂时还不能下载。':pending()?tip:current()?'没有需要安装的更新。':'每次启动时自动检查一次，也可以手动检查。')
  show('应用更新','<div class="studyTop"><b>'+E(title())+'</b><small>当前版本 '+version+'</small><strong>'+(!task&&!trouble&&current()?'✓':'')+'</strong></div>'+
   '<small>'+E(stamp)+'</small>'+
   (task?'<div class="studyLoading" role="status"><i></i>'+(task==='check'?'正在核对版本…':'正在下载并校验…')+'</div>':
   '<p class="note'+(trouble?' warn':'')+'">'+E(detail)+'</p>'+info+
   (pending()?btn('versionDownload',I('download',18)+(android?'下载并安装':'下载未签名 IPA'),'primary block'):'')+
   btn('versionCheck',trouble||waiting()?'重新检查':'立即检查',(pending()?'text':'primary')+' block top'))+
   '<p class="hint">启动时优先从 Gitee 检查一次。网络不通时会换用 GitHub 或官网。不会上传课表、成绩或登录信息。</p>'+
   btn('versions',I('external-link',16)+'查看正式发布页','text block top'),'version')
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
    message=android?'校验通过，已交给系统安装。':'校验通过，请在分享菜单中存储或打开 IPA。'
   }else{
    if(response?.type!=='metadata')throw Error('query')
    const candidate=inspect(response.release,android)
    const backup=response.origin==='snapshot'||response.origin==='gitee'
    // A lagging mirror cannot replace an installer that is already verified.
    if(backup&&compare(candidate.v,version)<0||latest&&compare(candidate.v,latest.v)<0||
       latest?.v===candidate.v&&latest.hash&&(candidate.waiting||candidate.hash!==latest.hash||candidate.size!==latest.size)){
     trouble='版本列表正在更新'
     message='各下载渠道的版本信息尚未同步，请稍后再试。'
     if(modal==='version')panel()
     else if(tab==='me'&&!modal){render();root.GKNative?.schedule()}
     if(userCheck&&!modal)toast(title())
     return
    }
    latest=candidate;origin=['gitee','snapshot'].includes(response.origin)?response.origin:'github'
    last=Date.now()
    write()
    if(pending()&&!userCheck&&!modal)toast('发现莞课 '+latest.v+'，前往「我的 → 应用更新」下载。')
   }
  }catch(_){
   const type=response?.type
   trouble=download?'下载未完成':type==='timeout'?'检查超时':type==='limited'?'检查受限':'检查失败'
   message=type==='signature'?'安装包签名或版本与本机不匹配，已停止安装。':
    type==='verify'?'安装包校验失败，下载文件已丢弃。':
    type==='installer'?'系统未能启动安装，可在正式发布页下载安装包。':
    type==='limited'?'下载服务暂时限制了查询频率，请稍后再试，或直接查看正式发布页。':
    type==='timeout'?'更新线路响应超时，请检查网络后重试。':
    type==='missing'?'仓库暂时没有可查询的正式版本。':
    type==='busy'?'上一次请求还在结束，请稍后重试。':
    type==='metadata'?'版本或安装包校验信息不完整，请稍后重试。':
    '暂时无法连接更新服务，请检查网络后重试。'
  }
  if(modal==='version')panel()
  else if(tab==='me'&&!modal){render();root.GKNative?.schedule()}
  if(userCheck&&!download&&!modal)toast(title())
 }
 function action(code){
  if(!available)return false
  switch(code){
   case 'version':if(!task&&(!last||Date.now()-last>=DAY)&&!trouble)check(true);else panel();return true
   case 'versionCheck':check(true);return true
   case 'versionDownload':
    if(!task&&pending()){task='download';message='';trouble='';userCheck=true;panel();try{post('download')}catch(_){result({type:'error'})}}
    return true
   case 'versions':post('releases');return true
  }
  return false
 }
 function init(){
  if(!available||initialized)return
  initialized=true
  read()
  root.gkRelease=result
  // One check per cold launch. Opening the panel early consumes the same check.
  // Returning from a browser, reconnecting or leaving the app open never polls.
  setTimeout(()=>check(false),1600)
 }
 root.GKUpdate={available,version,action,summary,init}
})(globalThis)
