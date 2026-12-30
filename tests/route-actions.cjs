'use strict'
// Drive the shipped Android JS channel and web models. All intercepted
// device callbacks stay in memory, including file selection and download.
const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')
const base=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
let browser
test.before(async()=>{
 browser=await chromium.launch({executablePath:process.env.GK_CHROME,headless:true,
  args:['--disable-background-networking'],timeout:15000})
})
test.after(async()=>{await browser?.close()})

const flatten=rows=>(rows||[]).flatMap(row=>[row,...flatten(row.choices)])
const actions=rows=>flatten(rows).map(r=>r.action).filter(Boolean)
function unique(rows,action){
 const hits=flatten(rows).filter(r=>r.action===action)
 assert.equal(hits.length,1,action+' 应恰好显示一次')
 return hits[0]
}
async function fixture(t){
 const p=await browser.newPage({viewport:{width:390,height:810},offline:true,serviceWorkers:'block',acceptDownloads:false})
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.setDefaultTimeout(5500)
 t.after(async()=>{await p.close();assert.deepEqual(errors,[])})
 await p.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort())
 await p.addInitScript(()=>{
  window.messages=[];window.files=[];window.pickers=0
  window.GuankeDevice={
   layout:raw=>window.model=JSON.parse(raw),
   sync:raw=>window.messages.push(JSON.parse(raw)),
   save:(name,data)=>window.files.push({name,data}),
   school:()=>{throw Error('不应打开外部学校页面')}
  }
  document.addEventListener('click',e=>{if(e.target.id==='file')window.pickers++},true)
 })
 await p.goto(base+'index.html')
 const state=async event=>{
  const model=await p.evaluate(async event=>{
   if(event)window.gkNativeEvent(event)
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
   return window.model
  },event)
  assert.ok(model&&!model.fault,'必须生成正常客户端模型')
  return model
 }
 const tap=key=>state(['do',key,''])
 const snapshot=()=>p.evaluate(()=>({terms:db.terms,current:db.current,campus:db.campus}))
 const bind=async()=>{
  await p.evaluate(()=>{
   const code='2026-2027-1',local=K.blank()
   local.start=K.TERMS[code];local.title='本地模拟学期'
   local.events=[{id:'fixture-event',name:'测试安排',date:local.start,begin:'11:00',end:'11:30',kind:'活动',room:'',color:1,note:'保留此安排'}]
   db.terms=[K.cleanTerm(local)];db.current=db.terms[0].id
   db.campus={active:true,lastCode:code,sheets:{[code]:{id:db.current,courseAt:Date.now()-5000}}}
   selectData();render()
  })
  return state()
 }
 return {p,state,tap,snapshot,bind}
}

test('访客首页的查看课表进入示例课表，只在点击登录后请求同步',async t=>{
 const {p,tap}=await fixture(t)
 const {home}=await tap('tab:agenda')
 assert.ok(home.demo)
 assert.equal(home.hero.action,'syncNow')
 assert.equal(home.syncAction,'')
 const today=home.metrics.find(m=>m.id==='today')
 assert.equal(today.detail,'查看课表')
 const table=await tap(today.action)
 assert.equal(table.tab,'table')
 assert.ok(table.week.demo)
 assert.deepEqual(await p.evaluate(()=>messages),[])
 const back=await tap('tab:agenda')
 const active=await tap(back.home.hero.action)
 assert.ok(active.home.busy)
 assert.deepEqual(await p.evaluate(()=>messages.filter(m=>m.cmd==='start').map(m=>[m.phase,m.interactive])),[['course',true]])
})

test('同步只留下同步和校方调课，退出只在账号管理出现，取消后返回原页',async t=>{
 const {p,tap,bind,snapshot}=await fixture(t)
 const grid=m=>m.modal.rows.find(r=>r.rowKey==='sync-actions').choices
 const guest=await tap('tab:me')
 const entry=unique(guest.rows,'syncPanel')
 const panel=await tap(entry.action)
 assert.deepEqual(actions(grid(panel)),['syncNow','syncOfficial'])
 await tap('close')
 const me=await bind()
 const before=await snapshot()
 const linked=await tap(unique(me.rows,'syncPanel').action)
 assert.deepEqual(actions(grid(linked)),['syncNow','syncOfficial'])
 assert.ok(!actions(linked.modal.rows).includes('syncOff'))
 await tap('close')
 const account=await tap(unique(me.rows,'centerAccount').action)
 assert.ok(!actions(account.modal.rows).some(key=>['study:record','service:profile','centerEdit'].includes(key)))
 const exit=unique(account.modal.rows,'syncOff')
 assert.equal(exit.type,'item')
 assert.equal(exit.destructive,true)
 assert.equal(exit.signal,4)
 assert.match(exit.sub,/保留本机课表/)
 const confirm=await tap(exit.action)
 assert.equal(unique(confirm.modal.rows,'syncDisconnect').type,'danger')
 assert.equal(confirm.modal.title,'退出教务账号')
 const cancel=unique(confirm.modal.rows,'close')
 assert.equal(cancel.title,'取消')
 assert.equal(unique(confirm.modal.rows,'syncDisconnect').title,'确认退出')
 assert.equal((await tap(cancel.action)).modal.title,account.modal.title)
 assert.equal((await tap('close')).tab,'me')
 assert.deepEqual(await snapshot(),before)
 assert.equal(await p.evaluate(()=>messages.some(m=>m.cmd==='logout')),false)
})

test('导入与备份直接选文件并通过 restore 预览，取消不改原学期或绑定，本地管理无重复操作',async t=>{
 const {p,tap,bind,state,snapshot}=await fixture(t)
 const guest=await tap('tab:me')
 const tools=await tap(unique(guest.rows,'dataTools').action)
 assert.deepEqual(actions(tools.modal.rows),['pick','paste'])
 await tap('close')
 const me=await bind()
 const before=await snapshot()
 assert.deepEqual(me.rows.find(r=>r.rowKey==='profile-settings').choices.map(r=>r.action),['settings','dataTools','centerPrivacy'])
 assert.ok(!actions(me.rows).some(key=>['centerData','backup','export','weekImage','grid:open','bells'].includes(key)))
 const open=await tap(unique(me.rows,'dataTools').action)
 assert.equal(open.modal.title,'数据与备份')
 assert.deepEqual(actions(open.modal.rows),['pick','paste','backup','export'])
 await tap(unique(open.modal.rows,'backup').action)
 const saved=await p.evaluate(()=>files.at(-1))
 assert.match(saved.name,/\.json$/)
 const data=JSON.parse(saved.data)
 assert.equal(data.format,'guanke-1')
 assert.equal(data.terms[0].events[0].note,'保留此安排')
 assert.ok(!Object.hasOwn(data,'campus'))
 data.terms[0].title='待确认的模拟备份'
 // The chooser stays intercepted. As on Android, bytes arrive on a separate
 // restore callback, never by reading a real local file or invoking the OS.
 p.on('filechooser',()=>{})
 await tap(unique(open.modal.rows,'pick').action)
 assert.equal(await p.evaluate(()=>pickers),1)
 const encoded=Buffer.from(JSON.stringify(data)).toString('base64')
 await state(['restore','',encoded])
 await p.waitForFunction(()=>window.model?.modal?.title==='确认导入')
 const preview=(await state()).modal
 assert.ok(preview.rows.some(r=>r.type==='stats'&&r.choices.some(x=>x.title==='项日程'&&x.value==='1')))
 const mode=preview.rows.find(r=>r.name==='how')
 assert.equal(mode.value,'keep')
 assert.deepEqual(mode.choices.map(c=>[c.value,c.on]),[['keep',true],['replace',false]])
 assert.ok(JSON.stringify(preview.rows).includes('待确认的模拟备份'))
 assert.deepEqual(await snapshot(),before)
 const restored=await tap('close')
 assert.equal(restored.modal.title,open.modal.title)
 assert.deepEqual(await snapshot(),before)
 await tap('close')
 const ignored=await state(['restore','',encoded])
 assert.ok(!ignored.modal)
 assert.deepEqual(await snapshot(),before)
})

test('教务保留四个主入口，目录、搜索与二级分类都能找到同一查询且无重复网页项',async t=>{
 const {tap,state}=await fixture(t)
 const school=await tap('tab:school')
 const main=school.rows.find(r=>r.rowKey==='school-major')
 assert.deepEqual(main.choices.map(r=>[r.title,r.action]),[
  ['课程成绩','study:grade'],['等级考试','study:level'],['教学大纲','outline'],['学业进度','study:completion']
 ])
 const directory=unique(school.rows,'allServices')
 assert.equal(school.action,'allServices')
 assert.equal(school.actionLabel,'搜索教务服务')
 assert.equal(directory.title,'更多服务')
 assert.deepEqual(actions(school.rows.find(r=>r.rowKey==='school-services').choices),
  ['study:classroom','study:exam','study:attendance','calendarInfo','schoolGroup:enrollment','schoolGroup:graduation','allServices'])
 const quick=await tap(unique(school.rows,'schoolGroup:graduation').action)
 unique(quick.modal.rows,'study:comparison')
 await tap('close')
 const full=await tap(directory.action)
 const search=full.modal.rows.find(r=>r.input==='search')
 assert.ok(search)
 assert.deepEqual(actions(full.modal.rows),['schoolGroup:common','academic:plans','schoolGroup:classes',
  'schoolGroup:enrollment','schoolGroup:graduation','schoolGroup:campus'])
 const query=async text=>{
  const field=(await state()).modal.rows.find(r=>r.input==='search')
  const result=await state(['field',String(field.id),text])
  const keys=actions(result.modal.rows)
  assert.equal(keys.length,new Set(keys).size)
  return result.modal.rows
 }
 for(const item of main.choices)unique(await query(item.title),item.action)
 const exams=await query('考试')
 unique(exams,'study:exam');unique(exams,'study:level')
 assert.ok(!actions(exams).some(key=>['service:exam','service:level'].includes(key)))
 for(const [word,key,title] of [['学业对比','study:comparison','学业对比'],['课程成绩','study:grade','课程成绩']]){
  const target=unique(await query(word),key)
  assert.equal((await tap(target.action)).modal.title,title)
  const restored=(await tap('close')).modal
  assert.equal(restored.title,'全部服务')
  assert.equal(restored.rows.find(r=>r.input==='search').value,word)
  unique(restored.rows,key)
 }
 for(const [keyword,key] of [['课程清单','find'],['学期管理','terms'],['调停课','changes'],['作息时间','bells'],['备份','dataTools'],['查空闲','free'],['教务同步','syncPanel']]){
   unique(await query(keyword),key)
 }
 const classes=await tap(unique(await query(''),'schoolGroup:classes').action)
 assert.deepEqual(actions(classes.modal.rows),['study:list','study:teach','study:plan'])
 await tap('close')
 const reset=await query('')
 const group=await tap(unique(reset,'schoolGroup:graduation').action)
 unique(group.modal.rows,'study:comparison')
 assert.deepEqual(actions(group.modal.rows),actions(quick.modal.rows))
 const back=await tap('close')
 assert.deepEqual(actions(back.modal.rows),actions(full.modal.rows))
 await tap('close')
 const viaTitle=await tap(school.action)
 assert.deepEqual(actions(viaTitle.modal.rows),actions(full.modal.rows))
})

test('隐私安全与我的学期保留图标列表，删除确认和取消成对显示',async t=>{
 const {tap,bind,snapshot}=await fixture(t)
 await bind()
 const before=await snapshot()
 for(const [screen,action,description] of [['centerPrivacy','centerRemove',/手动填写/],['terms','delTerm',/只移除本机/]]){
  const panel=await tap(screen)
  const item=unique(panel.modal.rows,action)
  assert.equal(item.type,'item')
  assert.ok(item.destructive&&item.signal===4&&item.tone===4)
  assert.ok(item.glyph&&item.symbol)
  assert.match(item.sub,description)
  const confirm=await tap(action)
  const pair=confirm.modal.rows.find(r=>r.type==='actions')
  assert.ok(pair)
  assert.equal(pair.choices.length,2)
  const [cancel,remove]=pair.choices
  assert.equal(cancel.title,'取消')
  assert.equal(remove.type,'danger')
  assert.notEqual(cancel.glyph,remove.glyph)
  if(action==='centerRemove')assert.deepEqual([cancel.glyph,cancel.symbol],['x','xmark'])
  await tap(cancel.action)
  await tap('close')
 }
 assert.deepEqual(await snapshot(),before)
})
