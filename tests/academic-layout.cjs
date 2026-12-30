'use strict'
// Drive the shipped native adapters with an isolated timetable and fabricated
// study replies. Run the two browsers sequentially, without a school session.
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const pw=require('playwright-core'),{enterTable}=require('./fixtures.cjs')
const root=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
const lesson=(id,week,day,first,last,room='7A-302',props={})=>({
 id,name:'课程'+id,teacher:'甲老师',room,weeks:[week],day,first,last,color:1,...props
})
const schedule={
 id:'alignment',title:'合成学期',start:'2026-08-31',count:20,
 courses:[
  lesson('before',2,1,1,2),lesson('shift',2,1,3,4),lesson('after',2,1,5,6),
  lesson('other',2,2,3,4,'6A-302'),lesson('normal',2,3,3,4,'7A-302',{bell:'normal'}),
  lesson('extra',2,4,3,4,'7A-302',{school:true,extra:true}),lesson('move',2,1,7,8),
  lesson('clash',3,1,3,4),lesson('duplicate',3,1,4,4),
  lesson('busy',3,2,3,4,'7B-207',{school:true,extra:true}),
  lesson('oldTown',3,3,3,4,'莞城校区 7A-302'),
  lesson('third',3,4,3,3,'松山湖校区 7号楼'),lesson('fourth',3,4,4,4),
  lesson('span',3,5,1,4),lesson('suffix',3,5,7,8,'6B-203（松山湖校区）'),
  lesson('venue',3,5,9,10,'莞城校区（体育馆）')
 ],
 overrides:[{id:'move',w:2,date:'2026-09-11',first:3,last:4,room:'7A-302'}],
 events:[{id:'event',name:'时间重叠',kind:'活动',date:'2026-09-15',begin:'10:45',end:'11:15',room:'测试室',color:1}]
}
const grade=(name,term,code,score,extra={})=>({
 name,term,code,score,points:'3',credit:'2',category:'必修',attribute:'必修',...extra
})
const first='2025-2026-1',second='2025-2026-2'
const grades=[
 grade('同名课',first,'A01','50',{points:'0'}),
 grade('同名课',second,'A01','80',{examType:'重修'}),
 grade('单独课程',second,'B01','85',{method:'考试'}),
 grade('同学期课',second,'C01','70',{attribute:'选修',category:'专业选修'}),
 grade('同学期课',second,'C02','75',{flag:'补考',attribute:'选修',category:'公共选修'})
]

async function exercise(engine){
 const ios=engine==='webkit'
 const browser=await pw[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 try{
  const page=await browser.newPage({locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
  const failures=[]
  page.on('pageerror',err=>failures.push(err.message))
  await page.route('**/*',route=>{
   if(route.request().url().startsWith(root))return route.continue()
   failures.push('unexpected external request')
   return route.abort()
  })
  // Weeks one and two have empty weekends. Week three has a work Sunday.
  await page.clock.setFixedTime(new Date('2026-09-07T09:00:00+08:00'))
  await page.addInitScript(({ios,schedule})=>{
   localStorage.setItem('guanke-local-1',JSON.stringify({current:schedule.id,terms:[schedule],days:'auto'}))
   window.starts=[]
   const layout=raw=>{window.model=JSON.parse(raw);if(model.fault)throw Error('layout fault')}
   const sync=raw=>{const cmd=JSON.parse(raw);if(cmd.cmd==='start')starts.push(cmd)}
   if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{layout:{postMessage:layout},sync:{postMessage:sync}}}})
   else window.GuankeDevice={layout,sync,preview(){},theme(){}}
   window.emit=event=>gkNativeEvent(ios?JSON.stringify(event):event)
   window.deliver=(type,data)=>{
    const request=starts.at(-1),reply={phase:request.phase,type,data}
    gkSyncReport(request.ticket,ios?reply:JSON.stringify(reply))
   }
  },{ios,schedule})
  await page.goto(root+'index.html')
  await enterTable(page,'model',false)
  const tap=action=>page.evaluate(key=>emit(['do',key,'']),action)
  const board=()=>page.evaluate(()=>model.week.boards[1])
  const rows=()=>page.evaluate(()=>model.modal.rows)
  const marks=async()=>(await rows()).filter(row=>row.type==='grade')
  const week=await board()
  assert.deepEqual([week.week,week.cols,week.days.length],[2,5,5])
  for(const day of [6,7]){
   await tap('sideDay:'+day)
   const chosen=await board()
   assert.deepEqual([chosen.day,chosen.cols,chosen.days.length,chosen.days[day-1]?.title],[day,7,7,day===6?'周六':'周日'])
  }
  const previous=await page.evaluate(()=>model.week.boards[0].action)
  await tap(previous)
  const weekend=await board()
  assert.deepEqual([weekend.week,weekend.day,weekend.cols],[1,7,7])
  await tap('sideDay:1')
  assert.equal((await board()).cols,5)
  await tap('week:3')
  const other=await board()
  assert.deepEqual([other.day,other.cols,other.days[6]?.badge],[1,7,'班'])
  const check=(model,id,time,flag)=>{
   const card=model.courses.find(c=>c.action.endsWith(':'+id+'_'+model.week))
   assert.ok(card,id)
   assert.deepEqual([card.time,card.flag],[time,flag],id)
   return card
  }
  const shift=check(week,'shift','10:30 – 12:05','错峰')
  check(week,'before','08:30 – 10:10','')
  check(week,'after','14:30 – 16:10','')
  check(week,'other','10:25 – 12:00','')
  check(week,'normal','10:25 – 12:00','')
  check(week,'extra','10:30 – 12:05','补课')
  check(week,'move','10:30 – 12:05','调课')
  assert.match(check(other,'clash','10:30 – 12:05','2 项冲突').action,/^overlaps:/)
  const combined=check(other,'busy','10:30 – 12:05','2 项冲突')
  assert.equal(combined.hasEvent,false);assert.equal(combined.count,2)
  assert.equal(combined.shifted,true)
  assert.equal(combined.title,'课程busy')
  assert.doesNotMatch(JSON.stringify(combined),/时间重叠|测试室/)
  assert.match(combined.action,/^overlaps:/)
  await tap(combined.action)
  const detailKeys=await page.evaluate(()=>[...SHEET.querySelectorAll('[data-a]')].map(el=>el.getAttribute('data-a')))
  assert.ok(detailKeys.includes('detail:event')&&detailKeys.includes('detail:busy_3'))
  await tap('close')
  for (const [id,sub,full] of [
   ['oldTown','7A302','莞城校区 7A-302'],
   ['suffix','6B203','6B-203（松山湖校区）'],
   ['venue','体育馆','莞城校区（体育馆）']
  ]) {
   const c=other.courses.find(r=>r.action.endsWith(':'+id+'_3'))
   assert.deepEqual([c.sub,c.place],[sub,full],id)
  }
  check(other,'oldTown','10:25 – 12:00','')
  check(other,'third','10:30 – 11:15','错峰')
  check(other,'fourth','11:20 – 12:05','错峰')
  check(other,'span','08:30 – 12:05','错峰')
  await tap('week:2');await tap(shift.action)
  assert.ok((await rows()).some(r=>r.type==='facts'&&r.choices.some(f=>f.title==='作息时间'&&f.value.includes('错峰'))))
  await tap('close');await tap('tab:school');await tap('study:grade')
  await page.evaluate(rows=>deliver('study',{term:'全部学期',rows,total:rows.length,more:false}),grades)
  const initial=await marks()
  assert.deepEqual(initial.map(r=>r.term),grades.map(r=>r.term))
  assert.match(initial[0].termHint,/第 1 学期/)
  assert.match(initial[1].termHint,/第 2 学期 · 重修$/)
  assert.equal(initial[1].flag,'重修')
  assert.equal(initial[2].termHint,'')
  assert.deepEqual(initial.map(r=>r.gradeKind),['required','required','required','major','general'])
  assert.deepEqual(initial.slice(-2).map(r=>r.attribute),['专业选修','公共选修'])
  assert.match(initial[3].termHint,/C01/)
  assert.match(initial[4].termHint,/补考/)
  await tap('gradePick')
  const prior=(await marks())[0]
  assert.ok(prior.selectable&&prior.on)
  await page.evaluate(id=>emit(['field',String(id),'0']),prior.id)
  const trial=await marks()
  assert.deepEqual(trial.map(r=>r.on),[false,true,true,true,true])
  assert.deepEqual(trial.map(r=>r.termHint),initial.map(r=>r.termHint))
  assert.deepEqual(trial.map(r=>r.gradeKind),initial.map(r=>r.gradeKind))
  // The original attempt disappears from the filtered grid. Its surviving
  // namesake still needs a term hint, and part lookup must use the original index.
  const termFilter=(await rows()).filter(r=>r.type==='filters').flatMap(r=>r.choices).find(r=>r.key==='filter')
  const option=termFilter.choices.find(o=>o.title===second)
  await page.evaluate(([id,value])=>emit(['field',String(id),value]),[termFilter.id,option.value])
  const filtered=await marks()
  assert.deepEqual(filtered.map(r=>r.termHint),initial.slice(1).map(r=>r.termHint))
  assert.equal(filtered[1].title,grades[2].name)
  await tap(filtered[1].action)
  await page.evaluate(row=>deliver('gradeParts',{...row,index:3,total:row.score,parts:[
   {name:'平时',score:'80',weight:'50%'},{name:'期末',score:'90',weight:'50%'}
  ]}),grades[2])
  const details=await rows()
  const heading=details.find(r=>r.type==='metric'&&r.title===grades[2].name)
  assert.ok(heading)
  assert.deepEqual(heading.sub.split(/\s*·\s*/),[second,'B01','考试'])
  assert.deepEqual([heading.gradeKind,heading.attribute],['required','必修'])
  assert.deepEqual(details.filter(r=>r.type==='part').map(r=>r.value),['80','90'])
  assert.deepEqual(await page.evaluate(()=>starts.map(r=>[r.phase,r.part])),[['grade',0],['grade',3]])
  assert.deepEqual(failures,[])
 }finally{await browser.close()}
}
for(const engine of ['chromium','webkit']){
 test(engine+' · 周末列、错峰标识优先级、同名成绩与分项去重',()=>exercise(engine))
}
