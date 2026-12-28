'use strict'
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const U=require('../web/update.js')
const src=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
function release(v=U.version){
 return {tag_name:'v'+v,draft:false,prerelease:false,assets:['android.apk','ios-unsigned.ipa'].map(ext=>{
  const name='Guanke-'+v+'-'+ext
  return {state:'uploaded',name,size:802400,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/spark-official701/Guanke/releases/download/v'+v+'/'+name}
 })}
}
test('只按三段式数字版本比较，拒绝降级和预发行标签',()=>{
 a.ok(U.compare('2.10.0','2.9.12')>0)
 a.ok(U.compare('3.0.1','3.0.2')<0)
 a.equal(U.compare(U.version,U.version),0)
 for(const v of ['v2','1.2.3-rc','01.0.0','1.2.3.4','3.2.x','../1.2.3'])a.throws(()=>U.compare(v,U.version))
})
test('两个平台只选择固定仓库、对应系统及完整校验值的正式资产',()=>{
 for(const android of [true,false]){
  const obj=release('3.0.1')
  a.deepEqual(U.metadata(obj,android),{v:'3.0.1',hash:'a'.repeat(64),size:802400})
  for(const patch of [{draft:true},{prerelease:true},{tag_name:'v4.1.1'},{assets:[]}])a.throws(()=>U.metadata({...obj,...patch},android))
  for(const patch of [{size:0},{size:33554433},{state:'new'},{digest:null},{digest:'sha256:test'},{browser_download_url:'https://example.org/Guanke.apk'}]){
   a.throws(()=>U.metadata({...obj,assets:obj.assets.map(a=>({...a,...patch}))},android))
  }
 }
})
test('版本和设备声明在项目、更新器与两端安装包中一致',()=>{
 const plist=src('ios/Info.plist'),android=src('android/app/src/main/AndroidManifest.xml')
 const build=plist.match(/<key>CFBundleVersion<\/key><string>(\d+)<\/string>/)[1]
 a.ok(plist.includes('<string>'+U.version+'</string>')&&android.includes('versionName="'+U.version+'"')&&android.includes('versionCode="'+build+'"'))
 a.ok(src('ios/Guanke.xcodeproj/project.pbxproj').includes('TARGETED_DEVICE_FAMILY = "1,2"'))
 a.ok(src('web/app.js').includes('莞课 '+U.version))
})
test('每次冷启动检查一次，恢复联网与返回前台不轮询，只有主动操作能下载',()=>{
 const jobs=[],saved=new Map()
 const load=()=>{
  const events=new Map(),timers=[]
  const register=(name,fn)=>events.set(name,fn)
  const g={document:{hidden:false,addEventListener:register},addEventListener:register,navigator:{onLine:true},GuankeDevice:{release:s=>jobs.push(JSON.parse(s))},modal:'',tab:'table',GKLink:{isBusy:()=>false},toast(){},
   localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},clearTimeout(){},setTimeout:(fn,ms)=>timers.push({fn,ms}),setInterval:()=>a.fail('不得轮询')}
  vm.createContext(g);vm.runInContext(src('web/update.js'),g);g.GKUpdate.init();g.GKUpdate.init()
  a.equal(timers.length,1)
  const launch=timers.shift()
  launch.fn();launch.fn()
  a.equal(events.size,0)
  return g
 }
 const g=load();a.deepEqual(jobs,[{cmd:'check',id:1}])
 g.gkRelease({type:'metadata',origin:'gitee',release:release('3.3.0')})
 a.match(g.GKUpdate.summary(),/3\.3\.0/)
 const again=load();a.equal(jobs.length,2)
 again.gkRelease({type:'metadata',origin:'gitee',release:release('3.3.0')})
 a.match(again.GKUpdate.summary(),/3\.3\.0/);a.ok(jobs.every(x=>x.cmd==='check'))
 a.doesNotMatch([...saved.values()].join(''),/cookie|student|grade|teacher|course|password/i)
})
test('Android 安装器校验应用标识、递增版本、文件摘要及签名，iOS 仅分享未签名文件',()=>{
 const aSrc=src('android/app/src/main/java/app/guanke/campus/ReleaseUpdate.java'),ios=src('ios/Guanke.m')
 for(const s of ['MessageDigest.getInstance("SHA-256")','installed.packageName.equals(next.packageName)','after>before','getApkContentsSigners','FLAG_GRANT_READ_URI_PERMISSION'])a.ok(aSrc.includes(s))
 a.ok(ios.includes('ephemeralSessionConfiguration')&&ios.includes('CC_SHA256')&&ios.includes('[self share:out]'))
 a.doesNotMatch(aSrc,/addJavascriptInterface|CookieManager|getCookie|setHostnameVerifier|setSSLSocketFactory/)
})
test('打开应用、回前台、恢复联网都不会自行同步课表，账号凭据不跨 WebView',()=>{
 const sync=src('web/sync-ui.js')
 a.ok(sync.includes('age<1250')&&sync.includes('age<6500')&&sync.includes("post('recover')"))
 a.doesNotMatch(sync.slice(sync.indexOf('function init()')),/begin\(|setInterval|syncNow/)
 const java=src('android/app/src/main/java/app/guanke/campus/CampusSync.java')
 a.doesNotMatch(java,/\.getCookie\(|\.setCookie\(|\.addJavascriptInterface\(/)
 a.ok(src('ios/Guanke.m').includes('configuration.websiteDataStore=[WKWebsiteDataStore defaultDataStore]'))
})
test('先核对正式版本，同版或旧版不要求安装包，新版缺本端文件时提示等待',()=>{
 for(const android of [true,false]){
  const older=release('2.2.0'),same=release(),next=release('3.3.0')
  a.deepEqual(U.inspect({...same,assets:[]},android),{v:U.version})
  a.deepEqual(U.inspect({...older,assets:[]},android),{v:'2.2.0'})
  a.deepEqual(U.inspect({...next,assets:[next.assets[android?1:0]]},android),{v:'3.3.0',waiting:true})
  a.deepEqual(U.inspect(next,android),U.metadata(next,android))
  a.throws(()=>U.inspect({...same,draft:true},android))
  a.throws(()=>U.inspect({...next,assets:next.assets.map(x=>({...x,digest:'invalid'}))},android))
 }
})
test('手动检查显示明确结果、可重试、忽略过时回调，关闭后重开仍能看到最新状态',()=>{
 for(const apple of [false,true]){
  const jobs=[],saved=new Map(),timer=[]
  const load=()=>{
   const send=raw=>jobs.push(JSON.parse(raw))
   const g={document:{hidden:false,addEventListener(){}},addEventListener(){},navigator:{onLine:true},modal:'',tab:'me',GKLink:{isBusy:()=>false},toast(){},render(){},
    localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},clearTimeout(){},setTimeout:f=>timer.push(f),setInterval(){},
    E:x=>x,I:()=>'',btn:(id,label)=>label,segmented:()=>'',md:()=>'',now:()=>({date:'',time:''}),show:(title,body,mode)=>{g.body=body;g.modal=mode}}
   if(apple)g.webkit={messageHandlers:{release:{postMessage:send}}}
   else g.GuankeDevice={release:send}
   vm.createContext(g);vm.runInContext(src('web/update.js'),g);g.GKUpdate.init()
   return g
  }
  const g=load()
  g.GKUpdate.action('version')
  a.match(g.body,/正在检查更新/);a.equal(jobs.length,1)
  const finish=response=>g.gkRelease(JSON.stringify({...response,id:jobs.at(-1).id}))
  finish({type:'metadata',release:release()})
  a.match(g.body,/<b>已是最新版<\/b>/)
  a.match(g.GKUpdate.summary(),/已是最新版/)
  const again=load();again.GKUpdate.action('version');a.match(again.body,/已是最新版/);a.equal(jobs.length,1)
  g.GKUpdate.action('versionCheck')
  timer.at(-1)();a.match(g.body,/检查超时/);a.doesNotMatch(g.body,/已是最新版/)
  g.GKUpdate.action('versionCheck')
  g.gkRelease({id:jobs.at(-2).id,type:'metadata',release:release()});a.match(g.body,/正在检查更新/)
  finish({type:'limited'});a.match(g.body,/检查受限/);a.doesNotMatch(g.body,/已是最新版/)
  g.GKUpdate.action('versionCheck');finish({type:'error'});a.match(g.body,/检查失败/);a.doesNotMatch(g.body,/已是最新版/)
  g.GKUpdate.action('versionCheck');finish({type:'metadata',release:{...release('3.3.0'),assets:[]}})
  a.match(g.body,/正在发布/);a.doesNotMatch(g.body,/下载并安装|下载未签名 IPA/)
  g.GKUpdate.action('versionCheck');finish({type:'metadata',release:release('3.3.0')})
  a.match(g.body,/发现新版本 3\.3\.0/);a.match(g.body,apple?/下载未签名 IPA/:/下载并安装/)
  a.ok(jobs.every(x=>x.cmd==='check'))
  g.GKUpdate.action('versionDownload');a.equal(jobs.at(-1).cmd,'download')
  finish({type:'verify'});a.match(g.body,/安装包校验失败/)
 }
})
test('备用清单仅传递安全的附件编号，落后的副本不得覆盖新版或已就绪的文件',()=>{
 for(const android of [true,false]){
  const store=new Map(),sent=[]
  const open=()=>{
   const send=raw=>sent.push(JSON.parse(raw))
   const app={document:{hidden:false,addEventListener(){}},navigator:{onLine:true},addEventListener(){},toast(){},modal:'',tab:'me',render(){},setTimeout(){},clearTimeout(){},setInterval(){},GKLink:{isBusy:()=>false},
    localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    E:x=>x,I:()=>'',btn:(id,label)=>label,segmented:()=>'',md:()=>'',now:()=>({date:'',time:''}),show:(title,body,mode)=>{app.body=body;app.modal=mode}}
   if(android)app.GuankeDevice={release:send}
   else app.webkit={messageHandlers:{release:{postMessage:send}}}
   vm.createContext(app);vm.runInContext(src('web/update.js'),app);app.GKUpdate.init();return app
  }
  const app=open()
  const deliver=(r,origin='snapshot')=>{
   app.GKUpdate.action('versionCheck')
   app.gkRelease({id:sent.at(-1).id,type:'metadata',origin,release:r})
  }
  app.GKUpdate.action('version')
  app.gkRelease({id:sent.at(-1).id,type:'metadata',origin:'snapshot',release:release('2.0.0')})
  a.doesNotMatch(app.body,/已是最新版/);a.equal(store.size,0)
  deliver(release());a.match(app.body,/已是最新版/);a.match(app.body,/备用线路/)
  const r=release('3.4.1')
  r.assets.forEach((x,i)=>x.id=8452+i)
  deliver(r,'github')
  const valid=[...store.values()][0]
  for(const artifact of [release('3.4.0'),{...r,assets:[]},{...r,assets:r.assets.map(a=>({...a,digest:'sha256:'+'f'.repeat(64)}))}]){
   deliver(artifact)
   a.equal([...store.values()][0],valid)
   a.doesNotMatch(app.body,/已是最新版/)
  }
  const fresh=open();fresh.GKUpdate.action('version')
  a.match(fresh.body,/3\.4\.1/);fresh.GKUpdate.action('versionDownload')
  const job=sent.at(-1)
  a.equal(job.assetId,android?8452:8453);a.equal(job.cmd,'download')
  a.ok(!('url' in job))
  for(const id of ['https://example.org',-1,0,0.5,Number.MAX_SAFE_INTEGER+1]){
   const record={...r,assets:r.assets.map(a=>({...a,id}))}
   a.ok(!('assetId' in U.metadata(record,android)))
  }
 }
})
