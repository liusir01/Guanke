'use strict'
// Transport and script tests use synthetic messages only. No browser session,
// cookies or network access is needed.
const test=require('node:test')
const a=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const src=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const ios=src('ios/Guanke.m')
const android=src('android/app/src/main/java/app/guanke/campus/CampusSync.java')
const bridge=src('bridge/school-sync.js')
const controller=src('web/sync-ui.js')

test('读取只进入私有 WKContentWorld，安卓每次使用自带源代码',()=>{
 a.match(ios,/readerWorld=\[WKContentWorld worldWithName:/)
 a.match(ios,/evaluateJavaScript:script inFrame:nil inContentWorld:self\.readerWorld/)
 a.match(android,/target\.evaluateJavascript\(javascript\+/)
 a.doesNotMatch(android,/globalThis\.gkRead|\.addJavascriptInterface\(/)
 const scripts=ios.match(/NSString \*script=self\.readerInstalled\?\s*\[NSString stringWithFormat:@"([^"]+)",query\]:\s*\[NSString stringWithFormat:@"([^"]+)",self\.inspector,query\]/)
 a.ok(scripts)
 const config={phase:'course',ticket:'simulated'}
 const document={readyState:'loading'}
 const location={origin:'https://jwx.dgut.edu.cn',pathname:'/framework/xsMainV.htmlx'}
 const school=vm.createContext({location,document,gkRead:()=>{throw Error('page function called')}})
 const reader=vm.createContext({location,document})
 school.window=school;reader.window=reader
 function call(opts,install=false){
  const query=JSON.stringify(opts)
  const code=install?scripts[2].replace('%@',()=>bridge).replace('%@',()=>query):scripts[1].replace('%@',()=>query)
  if(!install)a.ok(Buffer.byteLength(code)<Buffer.byteLength(bridge)/10)
  return vm.runInContext(code,reader)
 }
 a.equal(call(config),null)
 a.equal(call(config,true).type,'wait')
 a.equal(call(config).type,'wait')
 a.notEqual(school.gkRead,reader.gkRead)
 const changes={...config,phase:'changes',bound:true}
 school.__gkCourseTicket=config.ticket
 a.equal(call(changes).type,'session')
 reader.__gkCourseTicket=config.ticket
 a.equal(call(changes).type,'wait')
 a.equal(call({...changes,ticket:'other'}).type,'session')
 vm.runInContext('delete globalThis.gkRead',reader)
 a.equal(call(config),null)
})

test('导航中断只释放原文档的在途读取，后台结果再次核对页面与任务',()=>{
 a.match(android,/boolean interrupted=reading==generation;\s*generation\+\+;reading=-1;ready=false;\s*if\(interrupted\)emit\("wait"\)/)
 a.match(ios,/BOOL interrupted=self\.readPending&&self\.inSync;\s*self\.epoch\+\+;self\.siteReady=NO;self\.readPending=NO;self\.readerInstalled=NO;\s*if\(interrupted\)\[self emit:@"wait"\]/)
 a.ok((android.match(/current\(target,epoch,token,stage\)/g)||[]).length>=2)
 a.ok((ios.match(/readingSite:target epoch:generation ticket:token phase:stage/g)||[]).length>=2)
 a.match(android,/if\(reading==generation\)return;/)
 a.match(ios,/if\(self\.readPending\)return;/)
 a.match(android,/REPORTS\.execute\(/)
 a.match(ios,/dispatch_async\(home\.reportQueue,/)
})

for(const apple of [false,true])test((apple?'iOS':'Android')+' 新页面就绪后接续查询，不等看门狗、不增加并发',()=>{
 const calls=[],timers=new Map()
 let serial=0
 const receive=s=>calls.push(JSON.parse(s))
 const g={GKStudy:{kinds:['grade']},document:{hidden:false,addEventListener(){}},
  addEventListener(){},db:{},uid:()=> 'synthetic-ticket',
  setTimeout:(fn,delay)=>{timers.set(++serial,{fn,delay});return serial},
  clearTimeout:n=>timers.delete(n)}
 if(apple)g.webkit={messageHandlers:{sync:{postMessage:receive}}}
 else g.GuankeDevice={sync:receive}
 g.window=g
 vm.runInNewContext(controller+'\nGKLink.init();window.link=GKLink',g)
 a.equal(calls.length,0)
 a.equal(g.link.queryStudy('grade'),true)
 const job=calls[0]
 a.equal(job.cmd,'start')
 function run(){
  a.equal(timers.size,1)
  const [id,t]=timers.entries().next().value;timers.delete(id);t.fn()
 }
 const report=type=>{
  const msg={phase:job.phase,type}
  g.gkSyncReport(job.ticket,apple?msg:JSON.stringify(msg))
 }
 run()
 a.equal(calls.at(-1).cmd,'poll')
 report('pageReady')
 a.equal(calls.length,2)
 report('wait')
 report('pageReady')
 a.ok(Array.from(timers.values())[0].delay<150)
 run()
 a.deepEqual(calls.map(c=>c.cmd),['start','poll','poll'])
 g.link.cancelStudy()
 report('pageReady')
 a.equal(timers.size,0)
 a.equal(calls.at(-1).cmd,'finish')
})
