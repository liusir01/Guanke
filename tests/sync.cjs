'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const K=require('../web/core.js'),S=require('../web/sync.js')
const term='2026-2027-1'
const headers=['课程名称','任课教师','调停课类型','原上课时间','原上课地点','调整后时间','调整后地点','审核状态']
const source=()=>({term,all:true,rows:[
 ['节次','星期一','星期二','星期三','星期四','星期五','星期六','星期日'],
 ['第一节',{text:'声音基础 老师:甲;时间:1-18周[1-2节];地点:7号楼(7B-207)',span:2},'','','','','',''],
 ['第二节','','','','','',''],
 ['第三节','','','色彩构成 教师：乙；时间：1-15周(单)【3-4节】；地点：6A-311','','','',''],
 ['备注','实验课另行安排']
]})
const page=(rows,extra={})=>({term,headers,rows,more:false,empty:!rows.length,...extra})
const move=['声音基础','甲','调课','第4周 星期一 1-2节','7B207','第4周 周五 3-4节','6C-302','已通过']
const stop=['色彩构成','乙','停课','2026-09-16 [3-4节]','6A-311','','','审核通过']
const extra=['色彩构成','乙','补课','','','2026-09-22 第5至6节','7A-107','已通过']
const input=()=>S.readTerm(source())
const data=(rows,prev)=>S.merge(input(),prev?.term,[page(rows)],prev?.history)
const slots=r=>K.slots(r.term)
test('识别学年语法、单双周和合并列',()=>{
 a.equal(S.parseTerm('2026-2027学年第一学期'),term)
 a.equal(S.parseTerm('2026-2029-1'),'')
 const t=input().term
 a.equal(t.courses[1].day,3);a.equal(t.start,'2026-08-31')
 a.equal(K.slots(t).length,26)
})
test('错误学期、未覆盖所有周次和部分课程不可覆盖',()=>{
 a.throws(()=>S.readTerm({...source(),all:false}),/weeks/)
 a.throws(()=>S.readTerm({...source(),term:'2027-2028-2'}),/calendar/)
 const c=source();c.rows[1][2]='错列'
 a.throws(()=>S.readTerm(c),/course/)
})
test('自动调课、停课、补课和教室切换',()=>{
 const r=data([move,stop,extra])
 a.equal(r.issue,'')
 a.equal(r.history.length,3)
 const l=slots(r)
 a.equal(l.length,26)
 a.equal(l.find(x=>x.date==='2026-09-25').room,'6C-302')
 a.equal(l.filter(x=>x.date==='2026-09-21'||x.date==='2026-09-16').length,0)
 a.ok(l.some(x=>x.date==='2026-09-22'&&x.extra))
})
test('重复合并保留课程与补课标识，清除已撤销的调停课',()=>{
 const first=data([move,move,stop,extra])
 const again=data([move,stop,extra],first)
 a.deepEqual(slots(first),slots(again))
 const reset=data([],again)
 a.equal(reset.history.length,0);a.equal(reset.term.overrides.length,0)
 a.ok(slots(reset).some(x=>x.date==='2026-09-21'))
})
test('撤回、未通过、审核中、已作废不改变课表',()=>{
 for(const status of ['已撤回','未通过','审核中','已作废','审批不通过','未审核']){
  const r=data([[...move.slice(0,-1),status]])
  a.equal(r.history.length,0);a.equal(r.term.overrides.length,0)
 }
})
test('网络失败和未知空表不覆盖已核实的停课',()=>{
 const ok=data([stop])
 for(const pages of [null,[],[page([],{empty:false})],[page([],{term:'2025-2026-2'})],[page([move],{more:true})],[page([],{headers:['地点']})]]){
  a.throws(()=>S.merge(input(),ok.term,pages,ok.history),/keep-changes/)
 }
 const first=S.merge(input(),null,null)
 a.ok(first.issue);a.equal(slots(first).length,26)
})
test('调停课的多页数据全部就绪后才提交',()=>{
 const r=S.merge(input(),null,[page([move],{more:true}),page([stop])])
 a.equal(r.history.length,2);a.equal(r.term.overrides.length,2)
})
test('拆开的星期、节次、教室字段和时间制式',()=>{
 const titles=['课程名称','类型','原周次','原星期','原节次','新上课日期','新节次','新上课地点']
 const r=S.merge(input(),null,[page([['声音基础','调课','4','一','01,02','2026/9/26','03~04','7A-302']],{headers:titles})])
 a.equal(r.issue,'');a.equal(slots(r).find(x=>x.date==='2026-09-26').begin,'10:30')
 const m=[...move];m[5]='2026年9月25日 10:25-12:00'
 a.equal(data([m]).history[0].to.first,3)
})
test('保留本地日程、新增课、颜色和备注',()=>{
 const r=data([move])
 const c=r.term.courses[0]
 Object.assign(c,{short:'声音',color:6,note:'第 3 周交作业'})
 r.term.courses.push({...c,school:false,name:'校外写生',id:'manual'})
 r.term.events.push({id:'local',kind:'考试',name:'笔试',date:'2026-10-21',begin:'10:00',end:'10:40',room:'自习室',color:4,note:''})
 const n=data([stop],r)
 a.equal(n.term.courses[0].id,c.id)
 a.equal(n.term.courses[0].short,'声音')
 a.equal(n.term.courses[0].note,c.note);a.equal(n.term.courses[0].color,6)
 a.ok(n.term.courses.some(x=>x.id==='manual'));a.equal(n.term.events[0].name,'笔试')
})
test('已有手动调整与校方相撞时提示，保持原数据',()=>{
 const r=data([]);r.term.overrides.push({id:r.term.courses[0].id,w:4,skip:true})
 const prev=JSON.stringify(r)
 a.throws(()=>data([move],r),/local-conflict/)
 a.equal(JSON.stringify(r),prev)
})
test('教室单独变更、不插入重复的目标课',()=>{
 const n=data([[...move.slice(0,5),'','7A-302','已通过']])
 a.equal(n.issue,'')
 a.equal(slots(n).find(x=>x.date==='2026-09-21').room,'7A-302')
 const i=input()
 i.term.courses.push({...i.term.courses[0],id:'target',weeks:[4],first:3,last:4,room:'6C-302',day:5})
 const r=S.merge(i,null,[page([move])])
 a.equal(slots(r).filter(o=>o.date==='2026-09-25').length,1)
 a.equal(slots(r).filter(o=>o.date==='2026-09-21').length,0)
})
test('连续调课按来源匹配，可逆序到达',()=>{
 const second=[...move.slice(0,3),move[5],move[6],'第4周 周六 5-6节','6A-206','通过']
 const r=data([second,move])
 a.equal(r.issue,'')
 a.equal(slots(r).find(x=>x.date==='2026-09-26').room,'6A-206')
 a.equal(slots(r).filter(x=>x.date==='2026-09-25').length,0)
})
test('不识别越界日期、歧义周次、缺列和无法解析的状态',()=>{
 for(const bad of ['第53周 周一 1-2节','2026-02-30 3-4节','第4周 周一 3,6节','第1-5周 周四 1-2节','2026-09-25 第9-15节']){
  const row=[...move];row[5]=bad;a.ok(data([row]).issue,bad)
 }
 a.ok(data([[...stop.slice(0,-1),'正在公示']]).issue);a.ok(data([stop.slice(0,-1)]).issue)
})
const F=require('./fixtures.cjs')
const schoolPage=rows=>page(rows,{headers:F.titles})
test('校方编码 30506、调整周次与跨周配对，只移动指定课次',()=>{
 const i=input()
 i.term.courses[0]={...i.term.courses[0],day:3,first:5,last:6,weeks:K.parseWeeks('1-5,8-16')}
 const codes=[F.coded(1,'声音基础','甲','部分调课','1-5,8-16','30506','7B-207','14','14','40102','7B-207')]
 const r=S.merge(i,null,[schoolPage(codes)])
 a.equal(r.issue,'');a.equal(r.history.length,1)
 a.equal(slots(r).filter(x=>x.name==='声音基础'&&x.day===3).length,13)
 a.ok(slots(r).some(x=>x.name==='声音基础'&&x.week===14&&x.day===4&&x.first===1&&x.last===2))
})
test('真实校方表头，历史同类三行覆盖四次改期，学期表已生效时不再加课',()=>{
 const i=input()
 const make=(id,name,day,first,last,room,weeks)=>({...i.term.courses[0],id,name,day,first,last,room,weeks:K.parseWeeks(weeks)})
 i.term.courses=[make('a0','语音实践',3,5,6,'6号楼(6A-101)','1-5,8-13,15-16'),make('a1','语音实践',4,1,2,'6号楼(6A-101)','14'),make('a2','语音实践',4,1,2,'6号楼(6B-302)','10-11'),
 make('b0','空间设计',1,9,10,'7号楼(7A-208)','1-10,12-16'),make('b1','空间设计',2,9,10,'7号楼(7B-318)','16')]
 const codes=[
 F.coded(1,'语音实践','甲','部分调课','1-5,8-16','30506','6A-101','14','14','40102','6A-101'),
 F.coded(2,'空间设计','甲','部分调课','1-16','10910','7A-208','11','16','20910','7B-318'),
 F.coded(3,'语音实践','甲','部分调课','1-16','30506','6A-101','6-7','10-11','40102','6B-302')]
 const r=S.merge(i,null,[schoolPage(codes)])
 a.equal(r.issue,'');a.equal(r.history.length,4)
 a.equal(new Set(r.history.map(c=>c.record)).size,3)
 a.equal(r.term.courses.length,i.term.courses.length)
 a.equal(slots(r).length,32)
 a.equal(slots(r).filter(s=>s.change).length,4)
 a.deepEqual(slots(r).map(x=>[x.date,x.first,x.room]),K.slots(i.term).map(x=>[x.date,x.first,x.room]))
 const refresh=S.merge(i,r.term,[schoolPage(codes)],r.history)
 a.deepEqual(slots(refresh),slots(r))
})
test('校方调停课列表出现停课、变动行缺失、时段不合法或未通过',()=>{
 const rows=[F.coded(1,'色彩构成','乙','部分停课','1-15','30304','6A-311','3,7','','','')]
 const r=S.merge(input(),null,[schoolPage(rows)])
 a.equal(r.issue,'');a.equal(r.history.length,2);a.equal(slots(r).length,24)
 const bad=F.coded(1,'声音基础','甲','部分调课','1-18','10102','7B-207','2-4','10','20102','6A-107')
 a.ok(S.merge(input(),null,[schoolPage([bad])]).issue)
 bad[11]='6-8';bad[12]='80102'
 a.ok(S.merge(input(),null,[schoolPage([bad])]).issue)
 bad[15]='审核不通过'
 a.equal(S.merge(input(),null,[schoolPage([bad])]).history.length,0)
})
