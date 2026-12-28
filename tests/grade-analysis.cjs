'use strict'
// Local fixtures only. Test analysis independently of the two native adapters.
const test=require('node:test'),a=require('node:assert/strict')
const S=require('../web/study.js')
const first='2025-2026-2',second='2026-2027-1'
const grade=(name,score,points,credit,attribute,category,term=first,extra={})=>
 ({name,code:name,score,points,credit,attribute,category,term,...extra})
const rows=[
 grade('例甲','良','３．５','2','必修','专业课'),
 grade('例乙','95','4.5','1','选修','专业课'),
 grade('例丙','0','0','1','选修','公共课',second),
 grade('例丁','80','','3','选修','通识',second),
 grade('例戊','优','','2','任选','专业课',second),
 grade('例己','90','4','2','课外学分','',second),
 grade('例庚','98','4.8','1','自学课程','',second)
]
test('平均学分绩点、加权均分和算术均分分别核对，缺绩点不丢失百分制成绩',()=>{
 const original=JSON.stringify(rows)
 const {all,categories,terms}=S.gradeProfiles(rows)
 a.equal(all.total,11.5)
 a.equal(all.gpa,11.5/4)
 a.equal(all.pointRows,3)
 a.equal(all.markRows,3)
 a.equal(all.average,175/3)
 a.equal(all.markCredits,5)
 a.equal(all.weighted,335/5)
 a.equal(all.gpa,S.metrics(rows).gpa)
 a.equal(terms[0].gpa,11.5/3)
 a.equal(terms[1].gpa,0)
 a.equal(terms[1].weighted,60)
 a.deepEqual(categories.map(g=>g.title),['必修','专业选修','公共选修','通识选修','专业任选','课外学分','自学课程'])
 a.equal(categories[0].weighted,null)
 a.equal(categories[3].weighted,80)
 a.equal(categories[3].gpa,null)
 a.equal(JSON.stringify(rows),original)
 a.ok(!Object.hasOwn(all,'rank'))
})
test('保留限选、任选、专业方向、通选课类别和未明确归属的选修',()=>{
 const cases=[
  ['限选','专业课','','专业限选'],['专业选修','任选','','专业任选'],
  ['选修课','专业方向课程','','专业方向选修'],['选修','公共选修课','','公共选修'],
  ['选修','通识选修','人文艺术','通识选修 · 人文艺术'],['选修','通识选修','自然科学','通识选修 · 自然科学'],
  ['限选','','美育类','通识限选 · 美育类'],['任选','','美育类','通识任选 · 美育类'],
  ['选修','','','选修'],['专业选修','必修','','专业选修 · 必修']
 ]
 for(const [attribute,category,elective,expected] of cases){
  a.equal(S.gradeCategory({attribute,category,elective}).title,expected)
 }
 a.equal(S.gradeCategory({name:'（公选）电影',attribute:'任选'}).title,'公共任选')
 a.equal(S.gradeCategory({name:'(网络公选)历史',attribute:'限选'}).title,'网络公选（限选）')
})
test('缺失课号的占位符不让不同课程被误判为重复修读',()=>{
 for(const code of ['','—','-','－－','/','／','— —','暂无','N/A','\u200b—']){
  const courses=rows.slice(0,2).map(r=>({...r,code,credit:'2'}))
  const {all}=S.gradeProfiles(courses)
  a.equal(all.gpa,4,code)
  a.equal(all.weighted,95,code)
  a.equal(all.omitted,0,code)
 }
 a.equal(S.gradeProfiles(rows.slice(0,2).map(r=>({...r,code:'AB-101'}))).all.omitted,2)
})
test('学期筛选不能让重复课程混入计算，保留学校给出的重修绩点',()=>{
 const before=grade('同课','40','0','2','必修','专业课')
 const after=grade('同课','80','1','2','必修','专业课',second,{flag:'重修'})
 const entries=S.gradeEntries([before,after])
 a.equal(S.analyzeGrades(entries.slice(1)).all.gpa,null)
 a.equal(S.gradeProfiles([{...before,flag:'原始成绩'},after]).all.gpa,1)
 a.equal(S.gradeProfiles([{...after,points:'0'}]).all.gpa,0)
 a.equal(S.gradeProfiles([{...after,points:'5.1'}]).all.gpa,null)
 a.equal(S.gradeProfiles([{...after,points:'5.1'}]).all.weighted,80)
})
test('权重明确为零时隐藏任何得分，保留零分和未知范围',()=>{
 const weights=['（比例：０％）','权重(%)：0.00',' ０ . ０ ％ ','占比：0.000%','0','比重(0%)','0.05%','0–20%','']
 const parts=weights.map((weight,i)=>({name:'练习'+i,weight,score:i===6?'0':'90'}))
 a.deepEqual(S.visibleParts(parts),parts.slice(6))
})

for(const engine of ['chromium','webkit'])test(engine+' · 两端原生成绩筛选、分组、勾选与详情在同一查询范围内',async t=>{
 const path=require('node:path'),{pathToFileURL}=require('node:url')
 const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
 const ios=engine==='webkit'
 const b=await require('playwright-core')[engine].launch({headless:true,executablePath:ios?undefined:process.env.GK_CHROME})
 t.after(()=>b.close())
 const p=await b.newPage({serviceWorkers:'block',viewport:{width:320,height:740}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
 await p.addInitScript(ios=>{
  window.starts=[]
  const layout=s=>{window.ui=JSON.parse(s);if(ui.fault)throw Error('grade model')}
  const sync=s=>{const m=JSON.parse(s);if(m.cmd==='start')starts.push(m)}
  if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{sync:{postMessage:sync},layout:{postMessage:layout},school:{postMessage(){}},dock:{postMessage(){}}}}})
  else window.GuankeDevice={sync,layout,school(){},theme(){},preview(){}}
  window.emit=(cmd,key='',value='')=>{
   const evt=[cmd,String(key),value]
   window.gkNativeEvent(ios?JSON.stringify(evt):evt)
  }
  window.deliver=(type,data)=>{
   const reply={phase:'grade',type,data}
   window.gkSyncReport(starts.at(-1).ticket,ios?reply:JSON.stringify(reply))
  }
 },ios)
 await p.goto(home)
 await require('./fixtures.cjs').enterTable(p,'ui')
 const tap=action=>p.evaluate(a=>emit('do',a),action)
 const model=()=>p.evaluate(()=>ui.modal.rows)
 const value=async label=>(await model()).filter(n=>n.type==='stats').flatMap(n=>n.choices).find(x=>x.title===label)?.value
 const filter=async(key,label)=>{
  const field=(await model()).filter(n=>n.type==='filters').flatMap(n=>n.choices).find(x=>x.key===key)
  const option=field.choices.find(x=>x.title===label)
  a.ok(option,label)
  await p.evaluate(([id,v])=>emit('field',id,v),[field.id,option.value])
 }
 await tap('tab:school');await tap('study:grade')
 await p.evaluate(rows=>deliver('study',{term:'全部学期',rows,total:rows.length,more:false}),rows)
 a.equal(await value('平均学分绩点'),'2.875')
 a.equal(await value('已修学分'),'11')
 const card=(await model()).find(r=>r.type==='grade'&&r.title==='例乙')
 a.deepEqual([card.attribute,card.courseAttribute,card.category,card.creditPoint],['专业选修','选修','专业课','4.5'])
 await tap('gradeAnalysis')
 a.equal(await value('平均学分绩点'),'2.875')
 a.equal(await value('加权均分'),'67')
 a.equal(await value('算术均分'),'58.33')
 a.ok((await model()).some(n=>n.rowKey==='analysis-summary'&&n.emphasis))
 const firstScreen=await model()
 a.equal(firstScreen.filter(n=>n.type==='stats').length,1)
 a.deepEqual(firstScreen.find(n=>n.rowKey==='analysis-summary').choices.map(c=>c.title),['平均学分绩点','加权均分','算术均分'])
 a.equal(firstScreen.find(n=>n.rowKey==='analysis-meta').title,'已修学分 11　绩点 3 门 · 4 学分　均分 3 门 · 5 学分')
 for(const [key,check] of [
  ['points',async()=>a.equal(await value('最低绩点'),'0')],
  ['rules',async()=>a.equal(await value('学分绩点和'),'11.5')],
  ['entries',async()=>a.ok((await model()).some(n=>n.title==='例甲'&&n.value==='7'))],
  ['categories',async()=>a.ok((await model()).some(n=>n.type==='figure'&&n.title==='各类别平均学分绩点'))]
 ]){
  const detail=async()=> (await model()).find(n=>n.rowKey==='analysis-'+key)
  a.equal((await detail()).open,false)
  await tap((await detail()).action)
  a.equal((await detail()).open,true)
  await check()
  await tap((await detail()).action)
  a.equal((await detail()).open,false)
 }
 a.ok((await model()).some(n=>n.type==='figure'&&n.title==='各学期平均学分绩点'))
 a.doesNotMatch(JSON.stringify(await model()),/排名|原页/)
 await filter('analysisTerm',second)
 a.equal(await value('平均学分绩点'),'0')
 a.equal(await value('加权均分'),'60')
 a.match((await model()).find(n=>n.rowKey==='analysis-meta').title,/已选 · 已修学分 8/)
 await filter('analysisGroup','通识选修')
 a.equal(await value('平均学分绩点'),'—')
 a.equal(await value('加权均分'),'80')
 a.match((await model()).find(n=>n.rowKey==='analysis-meta').title,/已选 · 已修学分 3/)
 await p.evaluate(()=>emit('back'))
 await tap('gradePick')
 const selected=(await model()).find(n=>n.type==='grade'&&n.title==='例甲')
 await p.evaluate(id=>emit('field',id,'0'),selected.id)
 await tap('gradeAnalysis')
 a.equal(await value('平均学分绩点'),'2.25')
 await p.evaluate(()=>emit('back'))
 await filter('category','专业选修')
 await tap('gradeAnalysis')
 a.equal(await value('平均学分绩点'),'4.5')
 a.equal(await p.evaluate(()=>starts.length),1)
 await p.evaluate(()=>emit('back'))
 await tap('parts:0')
 await p.evaluate(row=>deliver('gradeParts',{...row,index:2,total:row.score,parts:[
  {name:'期中',score:'100',weight:'0%'},{name:'期末',score:'0',weight:'100%'}
 ]}),rows[1])
 a.equal(await value('学分绩点'),'4.5')
 a.deepEqual((await model()).filter(n=>n.type==='part').map(n=>[n.title,n.value]),[['期末','0']])
 await p.evaluate(()=>emit('back'))
 await filter('filter',first)
 await filter('order','绩点从高到低')
 const refresh=async records=>{
  await tap('studyRefresh')
  await p.evaluate(rows=>deliver('study',{term:'全部学期',rows,total:rows.length,more:false}),records)
  return (await model()).filter(n=>n.type==='filters').flatMap(n=>n.choices).map(f=>f.display)
 }
 a.deepEqual(await refresh(rows),[first,'专业选修','绩点降序'])
 a.equal(await value('平均学分绩点'),'4.5')
 a.deepEqual(await refresh(rows.slice(2)),['全部学期','全部类别','绩点降序'])
 a.equal(await value('平均学分绩点'),'0')
 a.equal((await model()).filter(n=>n.type==='grade').length,rows.length-2)
 a.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/例甲|例乙|例丙/)
 a.deepEqual(errors,[])
})
