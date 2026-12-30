'use strict'
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const U=require('../web/update.js')
const src=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8')
// Compile the Android selector and download budgeting code against a local
// transport. The fixture does not create network requests or touch app data.
test('Android 多源比较不让旧清单或缺包抢先，下载保留备用线路时间',t=>{
 const {spawnSync}=require('node:child_process'),os=require('node:os')
 const bin=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const probe=spawnSync(bin('javac'),['-version'],{encoding:'utf8'})
 if(probe.error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 a.equal(probe.status,0,probe.stderr)
 const java=src('android/app/src/main/java/app/guanke/campus/ReleaseSources.java')
 function part(begin,end){
  const first=java.indexOf(begin),last=end?java.indexOf(end,first+1):java.length
  a.ok(first>=0&&last>first,begin)
  return java.slice(first,last)
 }
 const program=`
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
${part('final class ReleaseSources','private static long number(')}
${part('static final class Target','static Target requested(')}
${part('boolean matches(Target other)','static final class Release {')}
${part('private void disconnectPending()', 'private static boolean redirect(')}
    private static final class Release {
        int source;
        String v;
        Target apk;
        Release(int id,String version,boolean complete)throws Exception {
            source=id;v=version;
            if(complete)apk=new Target(v,String.format("%064d",1),50000,9);
        }
    }
    final Release[] replies=new Release[4];
    final int[] lag=new int[4];
    final List<Integer> requests=Collections.synchronizedList(new ArrayList<Integer>());
    long routeEnd;
    Release readRelease(int source,long end)throws Exception {
        requests.add(source);
        if(lag[source]>0)Thread.sleep(lag[source]);
        if(replies[source]==null)throw new IOException();
        return replies[source];
    }
    void read(String url,OutputStream dst,int size,boolean metadata,long end){routeEnd=end;}
    static void check(boolean condition){if(!condition)throw new AssertionError();}
    static ReleaseSources setup(String... versions)throws Exception{
        ReleaseSources p=new ReleaseSources();
        for(int i=0;i<versions.length;i++)if(versions[i]!=null){
            String text=versions[i];
            p.replies[i]=new Release(i,text.replace("?",""),!text.endsWith("?"));
        }
        return p;
    }
    Release choose(Target expected)throws Exception{
        try{return latest(1,expected,"3.2.4");}finally{close();}
    }
    public static void main(String[] args)throws Exception{
        String prior="3.2.3",same="3.2.4",newer="3.2.5",high="3.2.6";
        ReleaseSources p=setup(high,null,null,newer);
        check(p.choose(null).source==GITEE);
        check(p.requests.equals(Arrays.asList(GITEE)));
        p=setup(same,prior,newer,same);p.lag[2]=420;
        check(p.choose(null).source==2&&p.requests.size()==4);
        p=setup(newer,high+"?",same,prior);p.lag[0]=510;
        check(p.choose(null).source==0);
        p=setup(same,newer,high,same);p.lag[2]=430;
        check(p.choose(null).v.equals(high));
        p=setup(high+"?",null,prior,same);
        Release waiting=p.choose(null);
        check(waiting.v.equals(high)&&waiting.apk==null);
        p=setup(same,same,same,same);
        check(p.choose(null).source==GITEE);
        p=setup(newer,null,null,null);
        check(p.choose(null).source==0);
        p=setup(same,newer,null,prior);
        Target wanted=p.replies[1].apk;
        check(p.choose(wanted).source==1);
        p=setup(newer,newer,newer,newer);
        try{p.choose(new Target(newer,String.format("%064d",2),50000,9));throw new AssertionError();}
        catch(Invalid good){}
        p=setup(null,null,null,same);
        Arrays.fill(p.lag,0,3,8000);
        long start=now();
        check(p.choose(null).source==GITEE);
        check(now()-start>=3000&&now()-start<5800);
        p=setup();
        try{
            long end=now()+145000,last=0;
            for(int route:new int[]{GITEE,0,1,2}){
                p.fetch(wanted,route,null,end);
                check(p.routeEnd>last&&p.routeEnd<=end);
                if(route==GITEE)check(end-p.routeEnd>100000);
                last=p.routeEnd;
            }
            check(last==end);
            p.fetch(wanted,GITEE,null,end+1);
            check(end-p.routeEnd>100000);
        }finally{p.close();}
    }
${part('private static boolean upgrade(')}
`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-release-'))
 try{
  const file=path.join(dir,'ReleaseSources.java')
  fs.writeFileSync(file,program)
  const compile=spawnSync(bin('javac'),['--release','8','-encoding','UTF-8','-d',dir,file],{encoding:'utf8',timeout:30000})
  a.equal(compile.status,0,compile.error?.message||compile.stderr)
  const result=spawnSync(bin('java'),['-cp',dir,'ReleaseSources'],{encoding:'utf8',timeout:25000})
  a.equal(result.status,0,result.error?.message||result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
function release(v=U.version){
 return {tag_name:'v'+v,draft:false,prerelease:false,assets:['android.apk','ios-unsigned.ipa'].map(ext=>{
  const name='Guanke-'+v+'-'+ext
  return {state:'uploaded',name,size:802400,digest:'sha256:'+'a'.repeat(64),browser_download_url:'https://github.com/spark-official701/Guanke/releases/download/v'+v+'/'+name}
 })}
}
test('只按三段式数字版本比较，拒绝降级和预发行标签',()=>{
 a.ok(U.compare('2.10.0','2.9.12')>0)
 a.ok(U.compare(U.version,'3.2.9')>0)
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
 a.deepEqual([U.version,build],['3.2.10','34'])
 a.ok(plist.includes('<string>'+U.version+'</string>')&&android.includes('versionName="'+U.version+'"')&&android.includes('versionCode="'+build+'"'))
 const project=src('ios/Guanke.xcodeproj/project.pbxproj')
 a.deepEqual([...new Set([...project.matchAll(/CURRENT_PROJECT_VERSION = (\d+);/g)].map(m=>m[1]))],[build])
 a.deepEqual([...new Set([...project.matchAll(/MARKETING_VERSION = ([\d.]+);/g)].map(m=>m[1]))],[U.version])
 a.ok(src('ios/Guanke.xcodeproj/project.pbxproj').includes('TARGETED_DEVICE_FAMILY = "1,2"'))
 a.ok(src('web/app.js').includes('i莞大 \'+E(GKUpdate.version)'))
 a.match(src('web/native.js'),/type:'aboutBrand'.*value:GKUpdate\.version/)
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
test('本次更新只保留去重的变更项，跳过代码、安装与校验段落',()=>{
 for(const heading of ['## 安装说明','**下载与安装**','### 文件校验','## Installation']){
  const body=['## 本次更新','- **课表切周更快**','- 课表切周更快','~~~','不要展示代码','~~~','2. 适配横屏',heading,'- 下载后自行签名'].join('\r\n')
  a.deepEqual(U.releaseNotes(body),['课表切周更快','适配横屏'])
 }
})
test('日志限制正文长度、条数和单条字符数，截断时保留完整的 Unicode 字符',()=>{
 for(const body of [null,{},['更新说明'],'长'.repeat(12001)])a.deepEqual(U.releaseNotes(body),[])
 a.deepEqual(U.releaseNotes('长'.repeat(12000)),['长'.repeat(179)+'…'])
 const lines=Array.from({length:10},(_,i)=>'改进第'+i+'项')
 lines[0]='课'+'📚'.repeat(180)
 a.deepEqual(U.releaseNotes(lines.join('\n')),['课'+'📚'.repeat(178)+'…',...lines.slice(1,8)])
})

// Each VM represents one launch. Only the device's local storage survives.
function updateSession(android,store=new Map()){
 const jobs=[],panels=[],timers=[],notices=[]
 const send=raw=>jobs.push(JSON.parse(raw))
 const app={modal:'',tab:'table',navigator:{onLine:true},document:{hidden:false},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  setTimeout:fn=>timers.push(fn),clearTimeout(){},toast:text=>notices.push(text),
  GKNative:{canShowUpdate:()=>true,schedule(){}},
  E:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
  I:()=>'',btn:(id,label)=>label,md:()=>'',now:()=>({date:'',time:''}),
  show(title,body,mode){panels.push(body);app.modal=mode}}
 if(android)app.GuankeDevice={release:send}
 else app.webkit={messageHandlers:{release:{postMessage:send}}}
 vm.createContext(app);vm.runInContext(src('web/update.js'),app);app.GKUpdate.init()
 function respond(origin,v,body){
  const item=release(v)
  if(body!==undefined)item.body=body
  item.assets.forEach((x,i)=>x.id=4567+i)
  const job=jobs.at(-1)
  a.equal(job.cmd,'check')
  const response={id:job.id,type:'metadata',origin,release:item}
  app.gkRelease(android?response:JSON.stringify(response))
 }
 return {app,jobs,panels,notices,respond,timers,launch:timers.shift(),...app.GKUpdate}
}
test('更新页不再打开官网，关于页仍能单独发出官网命令',()=>{
 for(const android of [true,false]){
  const session=updateSession(android)
  session.launch();session.respond('github','3.4.0');session.action('version')
  a.equal(session.app.modal,'version')
  a.doesNotMatch(session.panels.at(-1),/打开官网|i莞大官网/)
  a.equal(session.action('versions'),false)
  a.deepEqual(session.jobs,[{cmd:'check',id:1}])
  session.app.modal='about'
  a.equal(session.action('aboutSite'),true)
  a.deepEqual(session.jobs.at(-1),{cmd:'aboutSite'})
 }
})
for(const android of [true,false])for(const origin of ['gitee','github']){
 const channel=origin==='gitee'?'Gitee':'GitHub'
 test((android?'Android':'iOS')+' 从 '+channel+' 读取新版日志，每次冷启动只弹一次，下载仅传安装包信息',()=>{
  const store=new Map(),session=updateSession(android,store)
  const body='## 本次更新\n- [横屏课表](https://example.invalid/notes)\n- 提醒更准\n## 安装说明\n- 先备份数据'
  const changes=['横屏课表','提醒更准']
  session.launch()
  session.respond(origin,'3.4.0',body)
  a.equal(session.panels.length,1);a.equal(session.app.modal,'version')
  a.deepEqual([...session.view().changes],changes)
  a.ok(session.view().stamp.endsWith(channel))
  a.match(session.panels[0],/更新日志.*<li>横屏课表<\/li><li>提醒更准<\/li>/)
  a.doesNotMatch(session.panels[0],/先备份数据|example\.invalid/)
  a.deepEqual(session.jobs,[{cmd:'check',id:1}])

  const next=updateSession(android,store)
  a.deepEqual([...next.view().changes],changes)
  a.equal(next.jobs.length,0)
  next.launch();next.respond(origin,'3.4.0',body)
  a.equal(next.panels.length,1);a.deepEqual(next.notices,[])
  next.app.modal=''
  next.idle();next.launch()
  a.equal(next.panels.length,1)
  next.action('version')
  a.match(next.panels[0],android?/下载并安装/:/下载未签名 IPA/)
  next.action('versionDownload')
  a.deepEqual(next.jobs,[{cmd:'check',id:1},{cmd:'download',id:2,v:'3.4.0',hash:'a'.repeat(64),size:802400,assetId:android?4567:4568}])
 })
}
test('后台更新不抢占当前表单，原生界面忙碌时也不弹窗，不把未读日志标成已读',()=>{
 for(const form of [true,false]){
  const store=new Map(),session=updateSession(true,store)
  session.launch()
  if(form)session.app.modal='editCourse'
  else session.app.GKNative.canShowUpdate=()=>false
  session.respond('gitee','3.4.0','- 新增课程提醒')
  a.equal(session.app.modal,form?'editCourse':'');a.deepEqual(session.panels,[])
  a.deepEqual([...session.view().changes],['新增课程提醒'])
  const idle=updateSession(true,store)
  idle.launch();idle.respond('github','3.4.0')
  a.equal(idle.panels.length,1);a.match(idle.panels[0],/新增课程提醒/)
 }
})
for(const android of [true,false]){
 const os=android?'Android':'iOS'
 test(os+' · 启动弹窗等候登录、表单、切后台和二级页面关闭，不轮询、不抢焦点',()=>{
  for(const reason of ['form','busy','school','hidden']){
   const s=updateSession(android)
   const block=on=>{
    if(reason==='form')s.app.modal=on?'arrangement':''
    if(reason==='busy')s.app.GKNative.canShowUpdate=()=>!on
    if(reason==='school')s.app.gkUpdateSchool(on)
    if(reason==='hidden')s.app.document.hidden=on
   }
   s.launch();block(true);s.respond('gitee','3.4.0','- 课表和日程')
   a.equal(s.timers.length,1) // completed request's watchdog, no retry timer
   a.equal(s.panels.length,0);a.deepEqual(s.notices,[])
   s.idle();a.equal(s.timers.length,1)
   block(false);s.idle();s.idle()
   a.equal(s.timers.length,2)
   s.app.modal='editCourse';s.timers.pop()()
   a.equal(s.app.modal,'editCourse');a.equal(s.panels.length,0)
   s.app.modal='';s.idle();s.timers.pop()()
   a.equal(s.panels.length,1);a.match(s.panels[0],/课表和日程/)
   s.app.modal='';s.idle();s.idle();s.launch();a.equal(s.panels.length,1)
   a.deepEqual(s.jobs,[{cmd:'check',id:1}])
  }
 })
 test(os+' · 无日志的有效升级仍可提示，过期的已读状态不屏蔽本次启动',()=>{
  const store=new Map(),s=updateSession(android,store)
  s.launch();s.respond('gitee','3.4.0','')
  a.equal(s.panels.length,1);a.match(s.panels[0],/发现新版本 3\.4\.0/)
  a.doesNotMatch(s.panels[0],/更新日志|打开官网/)
  const raw=JSON.parse(store.get('guanke-updates-v1'))
  store.set('guanke-updates-v1',JSON.stringify({...raw,seen:'3.4.0'}))
  const next=updateSession(android,store)
  a.equal(next.panels.length,0)
  next.launch();next.respond('snapshot','3.4.0')
  a.equal(next.panels.length,1)
  a.equal('seen' in JSON.parse(store.get('guanke-updates-v1')),false)
 })
 test(os+' · 手动打开、关闭或转到校验页不会再次自动打开',()=>{
  const s=updateSession(android);s.launch();s.action('version');s.app.modal=''
  s.respond('gitee','3.4.0','- 提升稳定性');s.idle()
  a.equal(s.panels.length,1);a.equal(s.app.modal,'');a.equal(s.jobs.length,1)
  const r=updateSession(android);r.launch()
  r.app.modal='profile';r.respond('gitee','3.4.0','- 新版')
  r.app.modal='';r.idle()
  const delayed=r.timers.pop()
  r.action('version');r.action('versionHash');delayed()
  a.equal(r.app.modal,'versionDigest');a.equal(r.panels.length,2)
  r.app.modal='';r.idle();a.equal(r.jobs.length,1);a.equal(r.panels.length,2)
 })
 test(os+' · 离线、无本端文件、未校验或同版本均不自动弹出',()=>{
  const store=new Map(),ready=updateSession(android,store)
  ready.launch();ready.respond('gitee','3.3.0','新版')
  const offline=updateSession(android,store);offline.app.navigator.onLine=false
  offline.launch();offline.idle();a.equal(offline.jobs.length,0);a.equal(offline.panels.length,0)
  const error=updateSession(android,store);error.launch()
  error.app.gkRelease({type:'error',id:1});error.idle();a.equal(error.panels.length,0)
  for(const candidate of [release(),{...release('3.4.0'),assets:[]},{...release('3.4.0'),draft:true},
   {...release('3.4.0'),assets:release('3.4.0').assets.map(x=>({...x,digest:'invalid'}))}]){
   const s=updateSession(android)
   s.launch();s.app.gkRelease({type:'metadata',id:1,origin:'gitee',release:candidate})
   s.idle();a.equal(s.panels.length,0);a.equal(s.notices.length,0)
   a.deepEqual(s.jobs,[{cmd:'check',id:1}])
  }
 })
}
test('同版本空日志沿用缓存，跨版本清空旧内容，当前版本可手动查看本版更新',()=>{
 const store=new Map(),session=updateSession(false,store)
 session.launch();session.respond('github',U.version,'修复周次显示')
 a.deepEqual(session.panels,[]);session.action('version')
 a.match(session.panels[0],/本版更新.*修复周次显示/)
 session.action('versionCheck');session.respond('gitee','3.4.0','改进成绩查询')
 session.action('versionCheck');session.respond('github','3.4.0','')
 a.deepEqual([...session.view().changes],['改进成绩查询'])
 a.deepEqual([...updateSession(false,store).view().changes],['改进成绩查询'])
 session.action('versionCheck');session.respond('gitee','3.4.1')
 a.deepEqual([...session.view().changes],[])
 a.doesNotMatch(session.panels.at(-1),/修复周次显示|改进成绩查询|更新日志/)
 a.deepEqual([...updateSession(false,store).view().changes],[])
})
test('HTML、图片、Markdown 链接只作为文本展示，不产生可执行链接或下载命令',()=>{
 const session=updateSession(true)
 const body=['- <a href="https://example.invalid">课表</a><img src="x" onerror="bad">','- [查询](javascript:bad)','- ![预览](https://example.invalid/pic)','- 学分 < 10 & 提醒'].join('\n')
 session.launch();session.respond('github','3.4.0',body)
 a.deepEqual([...session.view().changes],['课表','查询','预览','学分 < 10 & 提醒'])
 a.match(session.panels[0],/<li>学分 &lt; 10 &amp; 提醒<\/li>/)
 a.doesNotMatch(session.panels[0],/<(?:a|img|script)\b|href=|onerror|javascript:|example\.invalid/i)
 a.deepEqual(session.jobs,[{cmd:'check',id:1}])
})
test('iOS 同版核对只启用一个短截止时间，旧响应和未上传的 IPA 不抢先结束',()=>{
 const ios=src('ios/Guanke.m')
 const transfer=ios.split('@implementation GKReleaseTransfer')[1].split('@end')[0]
 const consider=transfer.split('- (void)considerMetadata:')[1].split('- (void)URLSession:')[0]
 a.match(transfer,/if\(!self\.expected&&self\.bestMetadata\)result=self\.bestMetadata/)
 a.match(transfer,/if\(!self\.active\.count\)\[self finish:/)
 a.match(transfer,/GKReleaseMetadata\(attempt\.body\)[\s\S]+?considerMetadata:item source:attempt\.index installed:installed/)
 a.match(consider,/if\(!self\.reply\|\|self\.expected\)return/)
 a.match(consider,/BOOL upgrade=ready&&relation==NSOrderedDescending/)
 a.match(consider,/source==1&&relation==NSOrderedAscending/)
 a.match(consider,/if\(upgrade&&\(source==0\|\|\(!previous&&\(source==1\|\|!self\.active\.count\)\)\)\)/)
 a.match(consider,/if\(!self\.comparing&&relation!=NSOrderedAscending\)\{\s*self\.comparing=YES;\s*\[self after:3\.3 perform:/)
 a.match(consider,/\[op finish:op\.bestMetadata verified:nil\][\s\S]*?\[self nextSource\]/)
 a.equal(consider.match(/\[self finish:/g)?.length,1)
 // The native ranking function uses only integer comparisons and returns.
 // Run those exact predicates without Foundation, network I/O or a device.
 const body=ios.match(/static BOOL GKPreferMetadata\([^{]+\)\{([^{}]+)\}/)[1]
 a.match(consider,/GKPreferMetadata\(upgrade,self\.bestUpgrade,order,ready,previousReady,source,self\.bestSource\)/)
 const prefer=vm.runInNewContext('(function(upgrade,currentUpgrade,order,ready,currentReady,source,currentSource){'+body+'})',
  {NSOrderedSame:0,NSOrderedDescending:1})
 const item=(v,source,ready=true)=>({v,source,ready,upgrade:ready&&U.compare(v,U.version)>0})
 const best=list=>list.reduce((x,y)=>prefer(y.upgrade,x.upgrade,Math.sign(U.compare(y.v,x.v)),y.ready,x.ready,y.source,x.source)?y:x)
 const mirror=item(U.version,0),old=item('2.1.0',1),partial=item('3.12.0',1,false)
 const ready=item('3.9.0',2),newer=item('3.10.0',3),equal=item(U.version,1)
 for(const list of [[mirror,old,ready,partial],[partial,mirror,ready],[mirror,partial,old,ready]]){
  a.equal(best(list),ready)
 }
 a.equal(best([mirror,old,partial]),partial)
 a.equal(best([mirror,partial,newer,ready]),newer)
 a.equal(best([old,equal,mirror]),mirror)
 a.equal(best([ready,item(ready.v,0,false)]),ready)
 a.equal(best([ready,item(ready.v,0)]).source,0)
 a.deepEqual(U.inspect({...release(partial.v),assets:[]},false),{v:partial.v,waiting:true})
})
test('Android 安装器校验应用标识、递增版本、文件摘要及签名，iOS 仅分享未签名文件',()=>{
 const aSrc=src('android/app/src/main/java/app/guanke/campus/ReleaseUpdate.java'),ios=src('ios/Guanke.m')
 for(const s of ['MessageDigest.getInstance("SHA-256")','installed.packageName.equals(next.packageName)','after>before','getApkContentsSigners','FLAG_GRANT_READ_URI_PERMISSION'])a.ok(aSrc.includes(s))
 a.ok(ios.includes('ephemeralSessionConfiguration')&&ios.includes('CC_SHA256')&&ios.includes('[self share:out retries:'))
 a.ok(ios.includes('if(out&&!presented)reply[@"type"]=@"installer"')&&ios.includes('vc.presentingViewController!=nil&&vc.viewIfLoaded.window!=nil'))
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
  a.deepEqual(U.inspect(release('3.2.9'),android),{v:'3.2.9'})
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
test('跨启动检查 · 上一轮仅有版本号不阻止领取已发布的升级文件，同版文件仍防替换',()=>{
 for(const android of [true,false]){
  const saved=new Map(),first=updateSession(android,saved)
  first.launch()
  first.app.gkRelease({type:'metadata',id:first.jobs.at(-1).id,origin:'gitee',release:{...release('3.4.0'),assets:[]}})
  a.match(first.view().title,/正在发布/)
  const next=updateSession(android,saved)
  a.equal(next.view().ready,false)
  next.launch()
  next.respond('snapshot','3.3.0','## 本次更新\n- 新颜色标签')
  a.equal(next.view().ready,true)
  a.match(next.view().title,/发现新版本 3\.3\.0/)
  a.deepEqual([...next.view().changes],['新颜色标签'])
  const previous=JSON.parse(saved.get('guanke-updates-v1')).latest
  const incomplete=updateSession(android,saved)
  incomplete.launch()
  incomplete.app.gkRelease({type:'metadata',id:incomplete.jobs.at(-1).id,origin:'gitee',release:{...release('3.4.0'),assets:[]}})
  a.deepEqual(JSON.parse(saved.get('guanke-updates-v1')).latest,previous)
  incomplete.action('versionDownload')
  a.equal(incomplete.jobs.at(-1).v,'3.3.0')
  a.equal(incomplete.jobs.at(-1).hash,previous.hash)
  a.equal(incomplete.jobs.at(-1).assetId,android?4567:4568)
 }
})
test('iOS 下载 · 给剩余线路分配时间，释放已结束的任务并沿用串行回调',()=>{
 const ios=src('ios/Guanke.m').split('@implementation GKReleaseTransfer')[1].split('@end')[0]
 a.match(ios,/if\(size\)self\.downloadDeadline=\[NSDate dateWithTimeIntervalSinceNow:170\]/)
 a.match(ios,/routes=self\.sources\.count-attempt\.index;/)
 a.match(ios,/__weak NSURLSessionDataTask \*pending=task;/)
 const guard=ios.split('after:left/routes perform:')[1].split('}];')[0]
 a.match(guard,/live=operation.active\[@\(running.taskIdentifier\)\]/)
 a.match(guard,/live\.accepted=NO;\s*\[running cancel\]/)
 a.doesNotMatch(guard,/nextSource/)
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
