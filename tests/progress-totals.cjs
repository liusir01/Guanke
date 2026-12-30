'use strict'
// Every school response is invented and intercepted locally.
const test=require('node:test'),assert=require('node:assert/strict')
const S=require('../web/study.js'),A=require('../web/academics.js')
const {base}=require('./fixtures.cjs'),{moduleDetail}=require('./query-pages.cjs')
const bridge=require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../bridge/school-sync.js'),'utf8')
const credit=(name,need='160')=>({name,need,got:'46',taking:'2',left:'112',status:'',courses:[]})
test('毕业要求仅取唯一明确总计，排除课程分组和同值重复',()=>{
 const modules=[credit('专业必修合计','50'),credit('学分小计','42'),credit('毕业设计','6'),credit('辅修培养方案总计','55')]
 for(const name of ['合计','总计','课程体系：学分合计','总 学 分','人才培养方案总计','培养方案学分合计','毕业要求','毕业要求（学分）','毕业最低学分要求','毕业要求总学分','\uE139毕业学分要求：']){
  const total=credit(name,'１５０．５'),records=[...modules,total]
  assert.equal(S.planTotal(records),total,name)
  assert.equal(A.requirements(records).required,150.5)
  assert.deepEqual(A.requirements(records).groups.map(x=>x.name),modules.map(x=>x.name))
  for(const need of ['150.5','140',''])assert.equal(A.requirements([...records,credit('总计',need)]).required,null)
 }
 assert.equal(A.requirements(modules).required,null)
 assert.equal(A.requirements([credit('合计','')]).required,null)
})
test('同学期合并后按学分加权，保留原文、真实零值及仅有均分的学期',()=>{
 const grade=(term,credit,points,score)=>({name:term,term,credit,points,score})
 const grades=[grade('2025-2026-2','2','0','0'),grade('2025-2026学年第一学期','3','4','90'),
  grade('2025-2026-1','1','2','70'),grade('全部学期','8','5','100'),grade('—','3','3','80'),
  grade('2026-2027-1','1','','62'),grade('2026-2027-2','3','0','未发布')]
 const snapshot=JSON.stringify(grades)
 assert.deepEqual(A.trend(grades).map(x=>[x.term,x.gpa,x.weighted,x.points]),[
  ['2025-2026学年第一学期',3.5,85,4],['2025-2026-2',0,0,2],['2026-2027-1',null,62,0]])
 assert.equal(JSON.stringify(grades),snapshot)
})
for(const engine of ['chromium','webkit'])test(engine+' · 本人学业完成页读取独立合计，排除对比页、重复值和无关数字',async t=>{
 const b=await require('playwright-core')[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 t.after(()=>b.close())
 const p=await b.newPage({serviceWorkers:'block'})
 const target=base+moduleDetail,compare=base+'/xxwcqk/xxwcqk_idxonlb.do'
 const line=(cls,values)=>'<div class="'+cls+'">'+values.map(v=>'<div>'+v+'</div>').join('')+'</div>'
 const table=(caption='合计',need='１６０．５',header='要求学分')=>'<div class="mod-total-area"><div class="total-list">'+
  line('list-header-tr',['课程体系','已修学分',header,'还需学分','备注'])+
  line('list-tr',['专业基础合计','8','10','2','PRIVATE'])+line('list-tr',[caption,'65',need,'95.5','PRIVATE'])+'</div></div>'
 const card=(name,label)=>'<div class="mod-item-detail"><div class="header-content">'+
  '<div class="header-content-title">课程体系：'+name+'</div><div class="study-info-label">'+label+
  '</div><div class="study-numbers">已修 10 还需 2</div></div></div>'
 const detail=card('专业基础','学分要求：12')
 let page='',ticket=0
 await p.route('**/*',route=>[target,compare].includes(route.request().url())?route.fulfill({contentType:'text/html;charset=utf-8',body:page}):route.abort())
 const read=async(html,path=target)=>{
  page='<!doctype html><meta charset="utf-8"><div class="mod-curriculum-system">'+html+'</div>'
  await p.goto(path)
  await p.evaluate(()=>{window.tick=5000;Date.now=()=>tick})
  const poll=()=>p.evaluate('window.tick+=1500;'+bridge+'({phase:"completion",ticket:'+ticket+'})')
  ticket++
  await poll()
  return poll()
 }
 const report=await read(table('培养方案总计')+detail)
 assert.equal(report.type,'study')
 assert.ok(S.valid('completion',report.data))
 assert.equal(A.requirements(report.data.rows).required,160.5)
 assert.equal(S.planTotal(report.data.rows).taking,'')
 assert.equal(report.data.rows.find(x=>x.name==='专业基础').need,'12')
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE/)
 const required=async body=>A.requirements((await read(body)).data.rows).required
 assert.equal(await required(table('毕业要求','156','应修学分')),156)
 assert.equal(await required(detail+table()+table('毕业要求')),null)
 assert.equal(await required(detail+card('毕业要求','2025 级课程共 50 门')),null)
 assert.equal(await required(detail+card('合计','学分要求：150 或 160')),null)
 assert.equal(await required(detail+card('合计','学分要求：15 16')),null)
 assert.equal(await required(detail+table('合计','150','已修学分')),null)
 assert.equal(await required(detail+table('毕业设计','6')),null)
 assert.equal(await required(detail+'<div class="mod-total-area"><div class="study-info-label">毕业要求总学分：158 学分</div></div>'),158)
 assert.equal((await read(table()+detail,compare)).type,'wait')
})
