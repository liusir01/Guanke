'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const A=require('../web/academics.js')
const K=require('../web/core.js')
const stamp={date:'2026-12-01',time:'08:35'}
const grade=(name,credit,score,points,extra={})=>({name,code:name,credit,score,points,term:'2026-2027-1',...extra})
const grades=[grade('甲','2','80','3'),grade('乙','1','良','3.5'),grade('丙','1','重修','0',{score:'及格',flag:'重修'})]
const progress=[{name:'合计',got:'80',need:'150',taking:'12'},{name:'通识',got:'48',need:'60',taking:'6',left:'6'},{name:'限选',got:'5',need:'20'}]
test('教务概览区分缺失和真实零值，合计不重复累加',()=>{
 const missing=A.build({}); for(const k of ['gpa','weighted','required','earned','ratio'])a.equal(missing[k],null)
 const r=A.build({grades,progress,stamp})
 a.equal(r.gpa,9.5/4);a.equal(r.weighted,80);a.equal(r.earned,4);a.equal(r.ratio,4/150)
 a.equal(A.build({grades,progress,stamp,demo:true}).earned,null)
 const zeros=A.build({grades:[grade('零','1','0','0')],progress:[{name:'合计',got:'0',need:'100'}]})
 a.deepEqual([zeros.gpa,zeros.weighted,zeros.earned,zeros.ratio],[0,0,0,0])
 const gaps=A.requirements(progress,grades)
 a.deepEqual(gaps.groups.map(x=>x.specified),[true,false])
 a.equal(gaps.gap,146);a.deepEqual(gaps.groups.map(x=>x.missing),[6,15])
 a.equal(A.requirements([progress[0],...progress],grades).gap,null)
 a.equal(A.requirements(progress.slice(1)).earned,null)
 a.equal(A.requirements([{name:'合计',got:'200',need:'3'}],grades).ratio,1)
 a.equal(A.requirements(progress).earned,null)
 a.equal(A.build({grades}).earned,4)
 a.equal(A.build({grades,progress:progress.slice(1)}).required,null)
 a.equal(A.build({grades,progress:[progress[0],{name:'合 计',need:'150'}]}).required,null)
 const incomplete=A.requirements(progress,[...grades,grade('缺学分','','优秀','')])
 a.deepEqual([incomplete.earned,incomplete.gap,incomplete.partial],[4,null,true])
})
test('不同年级的重修规则分开，合格零绩点不计为未通过，重复成绩不能覆盖历史',()=>{
 a.equal(A.prospective(70,'through25'),0);a.equal(A.prospective(70,'from26'),1)
 a.equal(A.prospective(59,'from26'),0);a.equal(A.prospective(91),4.1)
 a.equal(A.prospective(101),null)
 const flag=A.retakes([...grades,grade('补','2','58','0'),grade('缓','1','缓考',''),grade('未','1','','0')])
 a.deepEqual(flag.failed.map(x=>x.name),['补']);a.equal(flag.history[0].name,'丙')
 a.equal(flag.delayed[0].name,'缓');a.equal(flag.unknown[0].name,'未')
 a.equal(A.retakes([grade('及','1','及格','0')]).failed.length,0)
 const mix=A.build({grades:[...grades,grade('甲','2','95','4.5')]})
 a.equal(mix.gpa,1.75);a.equal(mix.weighted,null)
})
test('撤销与未出分的零值不触发挂科提醒，也不改变学期趋势和试算基数',()=>{
 const pass=grade('甲','3','90','4')
 for(const flag of ['已撤销','取消成绩','未发布','在修','待录入']){
  const grades=[pass,grade('乙','3','0','0',{term:'2025-2026-2',flag})]
  const view=A.build({grades,notices:[],stamp})
  a.deepEqual([view.gpa,view.weighted,view.earned,view.items],[4,90,3,[]],flag)
  a.deepEqual(A.trend(grades),A.trend([pass]),flag)
  const f=A.forecast({grades,credits:3,target:4,score:90})
  a.deepEqual([f.current,f.need,f.future],[3,4,4],flag)
 }
 const duplicates=[pass,{...pass,code:'Ａ01'},grade('丙','3','60','0',{code:'a01',flag:'重修'})]
 a.equal(A.forecast({grades:duplicates,credits:3,target:4}).current,3)
})
test('未通过提醒依据明确结果，区分免计绩点、真实零分、已出分的缓考和等级通过',()=>{
 const fails=['不通过','未合格','未达标','F','FAIL','缺考','0'].map((score,i)=>grade('未过'+i,'2',score,i%2?'0':''))
 fails.push(grade('不计绩点','1','59','0',{flag:'不计入平均学分绩点'}))
 const passed=['通过','已通过','合格','A','及','PASS'].map(score=>grade(score,'1',score,'0'))
 const retry=grade('重修','2','合格','0',{examType:'重修'})
 const delayed=grade('缓','1','缓考','')
 const grades=[...fails,...passed,retry,delayed,grade('已考','2','80','3',{examType:'缓考'}),grade('撤销','2','F','0',{flag:'已撤销'})]
 a.deepEqual(A.retakes(grades),{failed:fails,history:[retry],delayed:[delayed],unknown:[]})
 const view=A.build({grades,notices:[],stamp})
 a.deepEqual(view.items.map(x=>x.value),[fails.length+' 条','1 条'])
 a.equal(view.earned,10)
})
test('绩点反推与正推用相同计入学分，不改原成绩，给出不可能目标的边界',()=>{
 const saved=JSON.stringify(grades),r=A.forecast({grades,target:3,credits:2,score:92})
 a.equal(r.need,4.25);a.equal(r.possible,true);a.equal(r.future,(9.5+2*4.2)/6)
 a.equal(A.forecast({grades,target:5,credits:1}).possible,false)
 a.equal(A.forecast({grades,target:0,credits:3}).need,0)
 for(const [mode,cap]of [['through25',0],['from26',1]]){
  const f=A.forecast({grades,target:3,credits:2,score:100,mode})
  a.equal(f.cap,cap);a.equal(f.future,f.max);a.equal(f.possible,false)
 }
 a.equal(A.forecast({grades:null,target:2,credits:2}),null)
 a.equal(A.forecast({grades,target:2,credits:0}),null)
 a.equal(A.forecast({grades,target:2,credits:1,score:120}),null)
 a.equal(JSON.stringify(grades),saved)
 const rows=A.trend([...grades,grade('另一学期','1','68','1.8',{term:'2025-2026-2'})])
 a.equal(rows.length,2);a.equal(rows[0].weighted,68);a.equal(rows[1].gpa,9.5/4)
})
test('按优先级与时间排序，近期考试去重，公告不变成个人待办',()=>{
 const exam={name:'测试科目',date:stamp.date,begin:'09:00',end:'11:00'}
 const notices=[{date:'2026-11-30',title:'选课事项公告',source:'教务'}]
 const r=A.build({stamp,grades,progress,exams:[exam,{...exam,date:'2026-11-30'}],items:[{...exam,event:true,kind:'考试',key:'local'}],notices})
 a.deepEqual(r.items.map(x=>x.title),['测试科目','选课事项公告'])
 a.equal(r.items[1].action,'academic:notices')
 a.match(r.items[1].sub,/公告/);a.equal(A.build({notices,stamp:{...stamp,date:'2027-02-22'}}).items.length,0)
 a.equal(A.build({stamp,exams:[exam],items:[exam],demo:true}).items.length,0)
 a.equal(A.build({stamp,updatedAt:Date.parse('2026-12-01T08:13:00+08:00'),grades}).items[0].title,'课程成绩已查询')
})
test('用户确认的日历提醒以北京时间处理跨日，拒绝控制字符与已经过期的提醒',()=>{
 const at=Date.parse('2026-12-01T18:00:00+08:00')
 const f={title:'学期办理',date:'2026-12-01',time:'23:59',lead:'15'}
 const file=A.reminder(f,at)
 a.match(file,/DTSTART:20261201T155900Z/);a.match(file,/DTEND:20261201T160000Z/)
 a.match(file,/TRIGGER:-PT15M/);a.doesNotMatch(file,/第1周|@dgut/)
 for(const bad of [{title:'x\nLOCATION:injected'},{date:'2026-11-30'},{time:'18:10'},{time:'25:11'},{lead:'999'}])a.equal(A.reminder({...f,...bad},at),null)
})
