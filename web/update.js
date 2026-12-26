'use strict'
;(function(root){
 const version='2.2.0'
 const repo='https://github.com/liusir01/Guanke'
 const supported=v=>typeof v==='string'&&/^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/.test(v)
 function compare(a,b){
  if(!supported(a)||!supported(b))throw Error('version')
  const x=a.split('.').map(Number),y=b.split('.').map(Number)
  return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]
 }
 function metadata(source,android){
  if(source?.draft!==false||source.prerelease!==false||!Array.isArray(source.assets))throw Error('release')
  const v=String(source.tag_name||'').replace(/^v/,'')
  if(!supported(v)||source.tag_name!=='v'+v)throw Error('tag')
  const file='Guanke-'+v+(android?'-android.apk':'-ios-unsigned.ipa')
  const url=repo+'/releases/download/v'+v+'/'+file
  const assets=source.assets.filter(x=>x?.name===file&&x.state==='uploaded'&&x.browser_download_url===url)
  if(assets.length!==1||!Number.isSafeInteger(assets[0].size)||assets[0].size<10000||assets[0].size>33554432)throw Error('asset')
  const digest=assets[0].digest
  if(typeof digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(digest))throw Error('digest')
  return {v,hash:digest.slice(7),size:assets[0].size}
 }
 if(typeof module!=='undefined'){module.exports={compare,metadata,version};return}
 const android=!!root.GuankeDevice?.release
 const ios=!!root.webkit?.messageHandlers?.release
 const available=android||ios
 let task='',message='',latest=null,last=0,attempted=0,userCheck=false
 const key='guanke-updates-v1'
 let auto=true
 function read(){
  try{
   const s=JSON.parse(localStorage.getItem(key)||'{}')
   auto=s.enabled!==false
   if(s.version===version&&typeof s.at==='number'&&s.at<=Date.now()){
    last=s.at
    if(s.latest&&supported(s.latest.v)&&/^[a-f0-9]{64}$/.test(s.latest.hash)&&Number.isSafeInteger(s.latest.size)&&s.latest.size>0&&s.latest.size<=33554432)latest=s.latest
   }
  }catch(_){}
 }
 function write(){try{localStorage.setItem(key,JSON.stringify({enabled:auto,version,at:last,latest}))}catch(_){}}
 const pending=()=>latest&&compare(latest.v,version)>0
 const summary=()=>pending()?'有新版本 '+latest.v:'当前版本 '+version+(auto?' · 自动检查':' · 手动检查')
 function post(cmd){
  const raw=JSON.stringify(cmd==='download'?{cmd,...latest}:{cmd})
  if(android)root.GuankeDevice.release(raw)
  else root.webkit.messageHandlers.release.postMessage(raw)
 }
 function panel(){
  const desc=pending()?('发现新版 '+latest.v):task==='check'?'正在检查版本':last?'已安装 '+version:'莞课 '+version
  const stamp=last?'上次成功检查 '+md(now(last).date)+' '+now(last).time:'尚未检查'
  const tip=android?'安装包在本机核对大小、SHA-256、应用包名、签名和版本。通过后由安卓系统确认安装。':'下载未签名 IPA，核对大小和 SHA-256 后打开分享菜单。请使用自己的签名工具签名安装。'
  const info=pending()?'<p>安装包 '+(latest.size/1048576).toFixed(2)+' MB</p><details class="studyExplain"><summary>查看 SHA-256</summary><p style="overflow-wrap:anywhere">'+E(latest.hash)+'</p></details>':''
  show('应用更新','<div class="brandHead"><img width="52" height="52" alt="" src="icon-192.png"><div><h2>'+E(desc)+'</h2><small>'+E(stamp)+'</small></div></div>'+
   info+'<p class="note">'+E(message||(pending()?tip:'前台启动后每天最多自动检查一次，不影响课表和教务同步。'))+'</p>'+
   (task?'<div class="studyLoading" role="status"><i></i>'+(task==='check'?'连接 GitHub Releases…':'正在下载并校验…')+'</div>':
   (pending()?btn('versionDownload',I('download',18)+(android?'下载并安装':'下载未签名 IPA'),'primary block'):'')+
    btn('versionCheck','立即检查',(pending()?'text':'secondary')+' block top'))+
   '<label>自动检查正式版</label>'+segmented('versionAuto',[['yes','开启'],['no','关闭']],auto?'yes':'no','full')+
   '<p class="hint">仅访问 liusir01/Guanke 的公开发布信息，不发送学号、课表、成绩或学校登录信息。'+E(tip)+'</p>'+
   btn('versions',I('external-link',16)+'查看正式发布页','text block top'),'version')
 }
 function check(manual){
  if(!available||task)return
  if(!manual&&(!auto||document.hidden||!navigator.onLine||Date.now()-last<86400000||Date.now()-attempted<3600000||modal||GKLink.isBusy()))return
  attempted=Date.now();task='check';message='';userCheck=manual
  if(manual)panel()
  try{post('check')}catch(_){result({type:'error'})}
 }
 function result(raw){
  if(!task)return
  const download=task==='download'
  task=''
  let response=raw
  try{
   if(typeof response==='string')response=JSON.parse(raw)
   if(download){
    if(response?.type!=='ready')throw Error('download')
    message=android?'校验通过，已交给系统安装。':'校验通过，请在分享菜单中存储或打开 IPA。'
   }else{
    if(response?.type!=='metadata')throw Error('query')
    latest=metadata(response.release,android)
    last=Date.now()
    if(pending()){message=''}else message='当前已是最新正式版。'
    write()
    if(pending()&&!userCheck&&!modal)toast('发现莞课 '+latest.v+'，前往「我的 → 应用更新」下载。')
   }
  }catch(_){
   message=response?.type==='signature'?'安装包签名或版本与本机不匹配，已停止安装。':
    response?.type==='verify'?'安装包校验失败，下载文件已丢弃。':
    response?.type==='installer'?'系统未能启动安装，仍可在正式发布页下载安装包。':
    download?'下载没有完成，请检查网络后重试。':'未取得可校验的正式版。请检查网络，或查看正式发布页。'
  }
  if(modal==='version')panel()
  else if(tab==='me'&&!modal)render()
 }
 function action(code){
  if(!available)return false
  switch(code){
   case 'version':panel();return true
   case 'versionCheck':check(true);return true
   case 'versionDownload':
    if(!task&&pending()){task='download';message='';panel();try{post('download')}catch(_){result({type:'error'})}}
    return true
   case 'versions':post('releases');return true
   case 'versionAuto:yes':case 'versionAuto:no':
    auto=code.endsWith(':yes');write();panel();return true
  }
  return false
 }
 function init(){
  if(!available)return
  read()
  root.gkRelease=result
  let timer
  const schedule=()=>{clearTimeout(timer);if(!document.hidden)timer=setTimeout(()=>check(false),7500)}
  schedule()
  document.addEventListener('visibilitychange',schedule)
  root.addEventListener('online',schedule)
  setInterval(()=>check(false),3600000)
 }
 root.GKUpdate={available,action,summary,init}
})(globalThis)
