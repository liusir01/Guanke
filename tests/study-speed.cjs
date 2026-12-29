'use strict'
// No school or network access. Replay the same immutable records through both
// native adapters and count requests, progress publications and fulfilled rows.
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
async function fixture(t,engine){
 const ios=engine==='webkit'
 const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 t.after(()=>browser.close())
 const context=await browser.newContext({serviceWorkers:'block',locale:'zh-CN'})
 await context.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 const p=await context.newPage(),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(ios=>{
  window.clock=Date.now();Date.now=()=>clock
  window.starts=[];window.writes=0
  const sync=raw=>{const q=JSON.parse(raw);if(q.cmd==='start')starts.push(q)}
  const layout=raw=>{window.model=JSON.parse(raw);writes++}
  if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
   sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}
  }}})
  else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  window.tap=key=>{const event=['do',key,''];window.gkNativeEvent(ios?JSON.stringify(event):event)}
  window.current=()=>starts.at(-1)
  window.reply=(type,data,req=current())=>{
   const event={type,phase:req.phase,data}
   window.gkSyncReport(req.ticket,ios?event:JSON.stringify(event))
  }
  window.termCode='2026-2027-1'
  window.send=(rows,extra={})=>reply('study',{term:termCode,total:rows.length,more:false,rows,...extra})
  window.grades=(start,n=10)=>Array.from({length:n},(_,i)=>({term:termCode,name:'合成课程'+(i+start),points:'3',score:'80',credit:'2'}))
  window.rooms=(week,name='示例教室')=>send([{name:name+week,marks:'0'.repeat(14)}],{week,groups:[[1,2],[3,4,5,6,7,8,9,10,11]]})
  window.weekPick=week=>{
   const el=document.querySelector('[data-study=roomWeek]')
   el.value=String(week)
   el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  window.options=(...names)=>{
   const {choices}=current()
   send(names.map(name=>({name})),{choices,step:choices.length})
  }
  window.flushModel=()=>new Promise(resolve=>setTimeout(resolve,0))
 },ios)
 await p.goto(home)
 await require('./fixtures.cjs').enterTable(p,'model')
 t.after(()=>assert.deepEqual(errors,[]))
 return p
}

for(const engine of ['chromium','webkit']){
 test(engine+' · 首页只使用当前会话完整查询，试算、取消、过期和切换互相隔离',async t=>{
  const p=await fixture(t,engine)
  await p.evaluate(async()=>{
   const check=(ok,label)=>{if(!ok)throw Error(label)}
   const home=()=>GKStudyUI.homeSnapshot()
   const empty=()=>home().gpa===null&&home().pointCredits===null&&home().gradeCount===0&&
      home().earned===null&&home().required===null&&!home().exams.length
   const now=clock
   const schedule=GKNative.schedule,timeout=window.setTimeout
   let notifications=0,expire
   GKNative.schedule=()=>{notifications++;schedule()}
   window.setTimeout=(fn,delay,...args)=>{
    if(delay===900080)expire=fn
    return timeout(fn,delay,...args)
   }
   check(empty()&&!starts.length,'empty state must not query')
   tap('tab:school');tap('study:grade')
   const mark=(code,points,credit,extra={})=>({name:'测试学分'+code,code,term:termCode,score:'80',points,credit,...extra})
   send([mark('cancel','5','2')],{total:2,more:true})
   const cancelled=current()
   check(empty(),'preview is not a GPA')
   tap('studyCancel');reply('study',{term:termCode,rows:[mark('late','4','2')],total:2,more:false},cancelled)
   check(empty(),'discard cancelled replies')
   tap('study:grade')
   send([mark('A','4','3'),mark('B','0','1',{score:'0'}),mark('D','5','3')],{total:6,more:true})
   check(empty(),'no first-page totals')
   send([mark('D','4','3',{term:'2025-2026-2'}),mark('E','5','1',{attribute:'课外学分'}),mark('F','','3')],{total:6})
   tap('gradePick')
   const include=document.querySelector('[data-include="0"]')
   include.checked=false;include.dispatchEvent(new Event('change',{bubbles:true}))
   const graded=home(),startCount=starts.length
   check(graded.gpa===3&&graded.pointCredits===4&&graded.gradeCount===2,'full grades with duplicates, missing points and zero')
   check(graded.earned===10&&graded.required===null,'full passed credit independent of GPA, filtering and degree plan')
   check(Object.isFrozen(graded)&&!JSON.stringify(graded).includes('测试学分'),'no course rows')
   for(let i=0;i<100;i++)check(home()===graded,'reuse summary')
   check(starts.length===startCount,'snapshot must never request')
   tap('close');tap('study:completion')
   const group=(name,got,need)=>({name,got,need,left:'0',status:'',courses:[]})
   send([group('基础','40','50'),group('交叉','40','50')])
   check(home().earned===10&&home().required===null,'overlapping groups cannot be added')
   tap('studyRefresh');send([group('基础','12','40'),group('合计','0','１４０．５')])
   check(home().earned===10&&home().required===140.5,'only graduation requirement uses the plan total')
   check(document.querySelector('.progressOverview').innerText.includes('0'),'original plan still reports zero')
   tap('close');tap('study:exam')
   const exam={name:'合成考试',room:'甲教室',when:'2026-12-30 09:00 - 10:00',seat:'私密座位',remark:'备注不可传递'}
   send([exam,{...exam,when:'待定'}])
   tap('close');tap('study:inclass')
   const inclass={...exam,week:'18',day:'三',periods:'1-2'}
   send([inclass,{...inclass,name:'合成随堂考',when:'2026-12-29 8:00 - 9:00'}])
   const report=home()
   check(report.exams.length===2&&report.exams[0].begin==='08:00'&&report.exams[1].date==='2026-12-30','parsed ordered unique exams')
   check(Object.keys(report.exams[0]).sort().join(',')==='begin,date,end,name,room,source'&&report.exams[0].source==='inclass'&&Object.keys(report.exams[1]).sort().join(',')==='begin,date,end,name,room','only the requested exam fields and the section for in-class exams')
   check(Object.isFrozen(report.exams)&&report.exams.every(Object.isFrozen),'immutable exam summaries')
   tap('close');await flushModel()
   check(notifications>0,'publication on completed results')
   const n=notifications
   clock=now+900081
   check(home().gpa===3&&home().earned===10&&home().required===null&&!home().exams.length,'expiry before timer callback')
   expire();await flushModel()
   check(notifications===n+1,'coalesced expiry publication')
   clock=now+3600001;check(empty(),'grade expires separately')
   tap('study:grade');send([mark('zero','0','1',{score:'0'})]);tap('close')
   check(home().gpa===0&&home().pointCredits===1&&home().earned===0,'real zero GPA and no passed course')
   const id=t.id;t.id='other';check(empty(),'term isolation');t.id=id
   window.gkSchoolSession('interactive')
   check(empty(),'cleared on login interaction')
   tap('study:grade');send([mark('new','4','1')])
   check(home().gpa===4,'fresh session')
   tap('studyClear');check(empty(),'manual clear')
   tap('study:grade');send([],{empty:true})
   check(home().earned===0,'verified empty grade list')
   tap('studyRefresh');send([mark('pending','4','2',{score:'待定'})])
   check(home().earned===null,'pending results are not a confirmed zero')
   tap('studyRefresh');send([mark('passed','','1.5',{score:'合格'}),mark('missing','3','')])
   check(home().earned===1.5&&home().creditPartial,'partial credits explicitly labelled')
   tap('studyClear');check(empty(),'clear again')
   check(!/测试学分|合成考试|合成随堂考|私密座位/.test(JSON.stringify(localStorage)),'no disk writes')
  })
 })
 test(engine+' · 查询首屏一次填入，搜索和同帧筛选只更新一次列表',async t=>{
  const p=await fixture(t,engine)
  const result=await p.evaluate(async()=>{
   tap('tab:school');tap('study:classroom')
   const sheet=document.querySelector('#sheet')
   const observed=[]
   const changes=new MutationObserver(records=>observed.push(...records))
   changes.observe(sheet,{subtree:true,childList:true})
   rooms(5)
   const writes=()=>observed.splice(0).concat(changes.takeRecords()).filter(r=>r.target.id==='studyResults').length
   const separate=writes(),filled=sheet.querySelector('#studyResults').textContent.includes('示例教室5')
   const search=sheet.querySelector('#studySearch')
   search.value='不存在的教室';search.dispatchEvent(new Event('input',{bubbles:true}))
   const day=sheet.querySelector('[data-study=roomDay]')
   day.value=day.value==='1'?'2':'1';day.dispatchEvent(new Event('change',{bubbles:true}))
   const first=writes()
   await new Promise(resolve=>requestAnimationFrame(resolve))
   const extra=writes()
   changes.disconnect()
   return {separate,filled,first,extra,requests:starts.length}
  })
  assert.deepEqual(result,{separate:0,filled:true,first:1,extra:0,requests:1})
 })
 test(engine+' · 重开、同周重复选择、学业对比返回和成绩分页',async t=>{
  const p=await fixture(t,engine)
  const report=await p.evaluate(async()=>{
   tap('tab:school');tap('study:grade');tap('study:grade');await flushModel()
   const startsGrade=starts.length
   async function read(){
    const initial=writes
    let preview
    for(let i=0;i<10;i++){
     clock+=80
     send(grades(i*10),{total:100,more:i<9})
     await flushModel()
     if(i===0)preview=model.modal.rows.filter(r=>r.type==='grade'&&r.preview&&!r.action).length
    }
    return {preview,updates:writes-initial,cards:model.modal.rows.filter(r=>r.type==='grade'&&r.action).length}
   }
   const cold=await read()
   tap('close');tap('study:grade');await flushModel()
   const reopen=starts.length-startsGrade
   tap('studyRefresh');await flushModel()
   const warm=await read()
   tap('close')
   let before=starts.length
   GKStudyUI.open('classroom',4);rooms(4)
   for(const w of [4,5,4,5]){
    const old=starts.length
    weekPick(w)
    if(starts.length!==old)rooms(w)
   }
   const roomRequests=starts.length-before
   tap('studyRefresh')
   const refreshWeek=current().week
   rooms(5)
   tap('close')
   before=starts.length
   tap('study:comparison');options('合成学院','测试学院')
   tap('comparePick:0');options('示例年级')
   tap('comparePick:0');options('示例专业')
   tap('compareEdit:0')
   for(const choice of ['示例年级','示例专业']){
    const old=starts.length
    tap('comparePick:0')
    if(starts.length!==old)options(choice)
   }
   await flushModel()
   return {startsGrade,reopen,cold,warm,roomRequests,refreshWeek,choiceRequests:starts.length-before,choice:JSON.stringify(model.modal).includes('示例专业')}
  })
  t.diagnostic(JSON.stringify(report))
  assert.equal(report.startsGrade,1)
  assert.equal(report.reopen,0)
  assert.equal(report.cold.preview,10)
  assert.equal(report.cold.cards,30)
  assert.equal(report.warm.cards,30)
  assert.equal(report.warm.preview,0)
  assert.ok(report.cold.updates<=4)
  assert.ok(report.warm.updates<=2)
  assert.equal(report.roomRequests,2)
  assert.equal(report.refreshWeek,5)
  assert.equal(report.choiceRequests,3)
  assert.equal(report.choice,true)
 })
 test(engine+' · 超时、取消、换学期、候选失效和分页中途重登',async t=>{
  const p=await fixture(t,engine)
  await p.evaluate(()=>{
   const check=(ok,name)=>{if(!ok)throw Error(name)}
   const has=text=>document.querySelector('#sheet').textContent.includes(text)
   const last=()=>starts.length
   const requested=fn=>{const n=last();fn();return last()-n}
   const showRoom=(week,day)=>GKStudyUI.open('classroom',week,{day,first:1,last:2,start:t.start})
   tap('tab:school')
   showRoom(3,1)
   check(requested(()=>showRoom(3,2))===0,'one outstanding week request')
   rooms(3)
   check(document.querySelector('[data-study=roomDay]').value==='2','reuse for most recent day')
   tap('close')
   check(requested(()=>showRoom(3,4))===0&&has('示例教室3'),'reuse a complete week')
   tap('close')
   check(requested(()=>tap('study:classroom'))===1&&current().week===0,'default is not an arbitrary explicit week')
   rooms(6);weekPick(3);tap('close')
   check(requested(()=>tap('study:classroom'))===0&&has('示例教室6'),'remember verified default')
   tap('close')
   clock+=90001
   check(requested(()=>showRoom(3,1))===1,'never extend room freshness')
   rooms(4,'错误周')
   check(!has('错误周')&&!has('示例教室'),'wrong week')
   tap('studyRefresh');check(current().week===3,'requested week on retry')
   rooms(3,'正确周')
   tap('close')
   tap('study:comparison');options('甲学院','乙学院')
   tap('comparePick:0');options('同一年级')
   tap('comparePick:0');options('甲专业')
   tap('compareEdit:0');tap('comparePick:1');options('同一年级')
   check(requested(()=>tap('comparePick:0'))===1&&!has('甲专业'),'different parent')
   options('乙专业');tap('compareEdit:1');tap('studyRefresh');options('同一年级')
   check(requested(()=>tap('comparePick:0'))===1&&!has('乙专业'),'refresh discards descendants')
   options('新专业');tap('compareEdit:0');tap('comparePick:0')
   check(requested(()=>tap('comparePick:0'))===0&&has('甲专业'),'other branch intact')
   tap('comparePick:0');tap('studyCancel')
   check(requested(()=>tap('study:comparison'))===0&&has('甲学院'),'available root after cancellation')
   clock+=900001
   check(requested(()=>tap('comparePick:0'))===1,'no expired candidate')
   tap('studyCancel')
   tap('study:list')
   const lookup=word=>{document.querySelector('#catalogueTerm').value=word;tap('studyLookup')}
   const found=[{name:'合成课程',code:'ABC',day:'2',week:'5',periods:'1-2',room:'B',teacher:'示例'}]
   lookup('目录课程');send(found)
   tap('close')
   check(requested(()=>tap('study:list'))===0&&has('合成课程'),'reopen exact keyword without a request')
   const count=action=>document.querySelectorAll('#sheet [data-a="'+action+'"]').length
   check(count('studyLookup')===1&&!count('studyRefresh')&&!count('studySource'),'one explicit lookup')
   check(requested(()=>lookup('目录课程'))===1,'manual repeat refreshes the same keyword')
   check(!count('studyLookup')&&requested(()=>lookup('目录课程'))===0,'no duplicate while loading')
   reply('network')
   check(has('合成课程')&&count('studySource')===1&&count('studyLookup')===1&&!count('studyRefresh'),'fallback with same-keyword result')
   check(requested(()=>tap('studyRefresh'))===1,'explicit lookup refresh')
   send(found)
   check(requested(()=>lookup('不同课程'))===1,'new keyword')
   check(!has('合成课程'),'a new keyword cannot retain the previous rows')
   send(found);tap('close')
   tap('study:grade');send(grades(1),{total:20,more:true})
   const late=current()
   check(has('合成课程1'),'first verified page')
   tap('studyCancel')
   check(requested(()=>tap('study:grade'))===1&&!has('合成课程1'),'partial is never cached')
   reply('study',{rows:grades(11),total:20,more:false,term:termCode},late)
   check(!has('合成课程11'),'cancelled ticket')
   send(grades(100),{total:20,more:true})
   const pending=current()
   reply('login');clock+=1700;reply('login')
   check(!has('合成课程100'),'old session preview removed before authentication')
   reply('authInteraction');reply('trusted')
   check(current().ticket!==pending.ticket&&current().page===0,'restart at page one with fresh ticket')
   reply('study',{rows:grades(110),total:20,more:false,term:termCode},pending)
   send(grades(200))
   check(!has('合成课程100')&&!has('合成课程110')&&has('合成课程200'),'accounts never concatenated')
   tap('close')
   check(requested(()=>tap('study:grade'))===0,'complete grade cached')
   tap('parts:0')
   clock+=3600001
   reply('gradeParts',{name:'合成课程200',index:1,term:termCode,code:'',score:'80',total:'80',parts:[{name:'过期分项',score:'80',weight:'100%'}]})
   check(!has('合成课程200')&&!has('过期分项'),'expired detail cannot restore its parent')
   tap('close')
   check(requested(()=>tap('study:grade'))===1&&!has('合成课程200'),'grade lifetime')
   send(grades(300));tap('close')
   t.id='other-local-term'
   check(requested(()=>tap('study:grade'))===1&&!has('合成课程300'),'different term')
   const old=current()
   selectData()
   reply('study',{rows:grades(400),total:10,more:false,term:termCode},old)
   check(!GKLink.isBusy()&&!has('合成课程400'),'term transition invalidates ticket')
   showRoom(2,2);rooms(2);tap('close')
   tap('study:comparison');options('甲学院');tap('close')
   tap('study:grade');send(grades(500));tap('close')
   window.gkSchoolSession('interactive')
   check(requested(()=>tap('study:grade'))===1&&!has('合成课程500'),'cleared grade')
   tap('close')
   check(requested(()=>showRoom(2,2))===1&&!has('示例教室2'),'cleared room')
   tap('close')
   check(requested(()=>tap('study:comparison'))===1&&!has('甲学院'),'cleared choices')
   tap('studyClear')
   check(!/合成课程|示例教室|甲学院|目录课程|正确周|甲专业/.test(JSON.stringify(localStorage)),'no persistent records')
  })
 })
}

test('筛选索引仅为本次响应构造一次，普通可改动数组保持逐次读取',()=>{
 const {search}=require('../web/study.js')
 const index=new WeakMap()
 let reads=0
 const rows=Array.from({length:1100},(_,i)=>({get name(){reads++;return '示例课程 '+i},marks:'00110'}))
 for(const text of ['示','示例','示例课','课程','课程 1','课程 10'])assert.ok(search(rows,text,index).length)
 assert.equal(reads,1100)
 assert.equal(search(rows,'00110',index).length,0)
 const record={name:'甲'}
 assert.deepEqual(search([record],'甲'),[record]);record.name='乙'
 assert.deepEqual(search([record],'甲'),[])
 assert.deepEqual(search([{name:'新名称'}],'甲',index),[])
})
