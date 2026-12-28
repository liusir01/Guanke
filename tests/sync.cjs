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

test('单独补课引用调前地点或原节次时仍保留原课，跨周落在周末',()=>{
 const row=F.coded(1,'声音基础','甲','部分补课','1-18','10102','7B207','4','5','60304','7B-309')
 const r=S.merge(input(),null,[schoolPage([row])])
 a.equal(r.issue,'')
 a.equal(r.history[0].kind,'补课')
 a.ok(slots(r).some(x=>x.date==='2026-09-21'&&x.first===1&&!x.extra))
 const added=slots(r).filter(x=>x.extra)
 a.equal(added.length,1)
 a.deepEqual([added[0].date,added[0].week,added[0].day,added[0].first,added[0].room,added[0].begin],
   ['2026-10-03',5,6,3,'7B-309','10:30'])
 const next=S.merge(input(),r.term,[schoolPage([row,row])],r.history)
 a.deepEqual(slots(next),slots(r))
 const locationOnly=[...extra];locationOnly[4]='6A-311'
 a.equal(slots(data([locationOnly])).filter(x=>x.extra).length,1)
 a.equal(slots(data([],r)).length,26)
})
test('课表已经含补课，同一节不重复，标记仅保留到该次课',()=>{
 const existing=['声音基础','甲','补课','','','第4周 周一 1-2节','7B207','通过']
 const r=data([existing,existing])
 a.equal(r.issue,'');a.equal(slots(r).length,26)
 const read=K.slots(K.cleanTerm(JSON.parse(JSON.stringify(r.term))))
 a.deepEqual(read.filter(x=>x.extra).map(x=>x.date),['2026-09-21'])
 a.equal(slots(data([],r)).some(x=>x.extra),false)
})
test('不同教师同名不吞课，补课记录换序保持自己的备注',()=>{
 const x=['声音基础','丁','补课','','','第4周 周一 1-2节','7B207','通过']
 const y=['声音基础','丙','补课','','','第4周 周一 1-2节','7B207','通过']
 const r=data([x,y])
 a.equal(slots(r).filter(n=>n.date==='2026-09-21').length,3)
 for(const c of r.term.courses)if(c.extra)c.note=c.teacher
 const r2=data([y,x],r)
 a.ok(slots(r2).filter(x=>x.extra).every(x=>x.note===x.teacher))
 const wrong=move.slice();wrong[1]='丁'
 const bad=data([wrong])
 a.ok(bad.issue);a.equal(slots(bad).length,26)
 const missing=data([['声音基础','丙','补课','','','第4周 周六 1-2节','','通过']])
 a.equal(slots(missing).find(x=>x.extra).room,'')
 a.throws(()=>S.merge(input(),r2.term,null,[]),/keep-changes/)
})
test('仅提供调后周次或调后星期时，从唯一源课次补齐另一项',()=>{
 for(const [text,date] of [['第5周 3-4节','2026-09-28'],['星期六 3-4节','2026-09-26']]){
  const row=move.slice();row[3]='第4周 1-2节';row[5]=text
  const r=data([row])
  a.equal(r.issue,'');a.equal(r.history[0].from.date,'2026-09-21')
  a.equal(slots(r).find(x=>x.change).date,date)
 }
 const f=F.coded(1,'声音基础','甲','部分调课','1-18','10102','7B207','4,6','8,5','60304','6A-111')
 const r=S.merge(input(),null,[schoolPage([f])])
 a.deepEqual(r.history.map(v=>[v.from.week,v.to.week]),[[4,8],[6,5]])
})
test('单独的补课日期和时间列，缺少校方日期时拒绝推算',()=>{
 const headers=['课程名称','教师','补课日期','补课节次','补课地点','审核状态']
 const row=['色彩构成','乙','2026-09-20','3-4','6A-301','已通过']
 const read=()=>S.merge(input(),null,[page([row],{headers})])
 const r=read()
 a.equal(r.issue,'');a.equal(slots(r).filter(x=>x.date==='2026-09-20'&&x.extra).length,1)
 row[2]=''
 a.ok(read().issue)
})
const withNotice=(line,rows=[])=>{
 const sourceTable=source()
 sourceTable.rows.push(['备注',line])
 return S.merge(S.readTerm(sourceTable),null,[page(rows)])
}
test('明确的整日补课按原教学周投射，周末、跨周、单双周、导出与提醒一致',()=>{
 const r=withNotice('9月20日（星期日）补上9月30日（星期三）的课；第六周星期六按第五周周一的课表上课')
 a.equal(r.issue,'')
 const q=slots(r).filter(x=>x.makeupFrom)
 a.deepEqual(q.map(x=>[x.makeupFrom,x.date,x.week,x.day,x.origin,x.extra]),
  [['2026-09-30','2026-09-20',3,7,5,true],['2026-09-28','2026-10-10',6,6,5,true]])
 a.equal(slots(r).length,26)
 a.ok(!slots(r).some(x=>['2026-09-30','2026-09-28'].includes(x.date)))
 a.deepEqual(K.slots(K.cleanTerm(r.term)),slots(r))
 const exportData=K.toICS(q)
 a.match(exportData,/DTSTART:20260920T022500Z/);a.match(exportData,/补课/)
 const alerts=require('../web/planner.js').plan(q,10,0)
 a.equal(alerts.length,2);a.ok(alerts[0].title.startsWith('补课'))
 a.equal(alerts[0].at,Date.parse('2026-09-20T10:15:00+08:00'))
 const even=withNotice('9月20日补9月23日的课')
 a.equal(slots(even).filter(x=>x.extra).length,0)
})
test('个人停课和明确改期优先，已排实课保留实际教室，不挪动个人日程',()=>{
 const notice='9月21日（周一）的课程调整至9月26日（周六）补上'
 const r=withNotice(notice,[move])
 a.ok(!slots(r).some(x=>x.date==='2026-09-26'))
 const s=withNotice(notice,[['声音基础','甲','停课',move[3],move[4],'','','通过']])
 a.equal(slots(s).some(x=>x.date==='2026-09-26'),false)
 const q=withNotice(notice)
 q.term.events.push({id:'xx',kind:'考试',date:'2026-09-21',name:'测试',begin:'08:30',end:'09:15',room:'',note:'',color:1})
 q.term.courses.push({...q.term.courses[0],id:'exists',weeks:[4],day:6,room:'7A-118'})
 const day=slots(q).filter(x=>x.date==='2026-09-26')
 a.equal(day.length,1);a.equal(day[0].room,'7A-118');a.equal(day[0].makeupFrom,'2026-09-21')
 a.equal(slots(q).find(x=>x.event).date,'2026-09-21')
})
test('仅有国家调休、限定范围、矛盾日期、模糊提示或外学期均不擅自排课',()=>{
 for(const s of ['9月20日调休上班','9月20日补周一的课','2026-09-20补2027-02-22的课',
  '9月20日（周六）补9月21日的课','部分专业9月20日补9月21日的课','9月20日上午补9月21日的课',
  '9月20日补9月21日的课，9月26日补9月21日的课','9月20日不补9月21日的课','上课安排另行通知']){
  a.equal(withNotice(s).term.makeups,undefined,s)
 }
})
test('教学日历的周界与学期对齐后只采纳明确日期，更新与撤回不污染本地日程',()=>{
 const t=data([]).term
 const rows=K.range(1,20).map(w=>({name:'第'+w+'周',week:String(w),start:K.md(K.dateOf(t,w,1),true),end:K.md(K.dateOf(t,w,7),true),remark:''}))
 rows[2].remark='9月20日补9月21日的课'
 a.equal(S.calendarDays(t,term,{term:'2025-2026-1',rows}),null)
 a.equal(S.calendarDays(t,term,{term,rows,more:true}),null)
 const shifts=S.calendarDays(t,term,{term,rows})
 a.deepEqual(shifts,[{from:'2026-09-21',to:'2026-09-20',calendar:true}])
 t.makeups=shifts
 const again=S.merge(input(),t,[page([])],[])
 a.equal(slots(again).find(x=>x.extra).date,'2026-09-20')
 rows[2].remark=''
 a.deepEqual(S.calendarDays(t,term,{term,rows}),[])
 rows[0].start='8月30日'
 a.equal(S.calendarDays(t,term,{term,rows}),null)
})

test('跨周整日补课已排实课，单次停课、改期、撤销只影响唯一课次',()=>{
 const R=require('../web/semester.js')
 const r=withNotice('9月20日补9月21日的课')
 r.term.courses.push({...r.term.courses[0],id:'exists',weeks:[3],day:7,room:'7A-118'})
 const check=(dates,n)=>{
  r.term=K.cleanTerm(r.term)
  const items=slots(r)
  a.deepEqual(items.filter(x=>x.id==='exists'||x.date==='2026-09-20'||x.date==='2026-09-21').map(x=>x.date),dates)
  a.equal(R.build({term:r.term,items}).planned,n)
 }
 check(['2026-09-20'],26)
 K.editOccurrence(r.term,'exists',3,{skip:true})
 check([],25)
 K.editOccurrence(r.term,'exists',3,{date:'2026-09-28',first:3,last:4,room:'A'})
 check(['2026-09-28'],26)
 const changed=slots(r).find(x=>x.id==='exists')
 a.equal(changed.week,5);a.equal(changed.origin,3);a.equal(changed.day,1)
 K.editOccurrence(r.term,'exists',3)
 check(['2026-09-20'],26)
})
test('本地先调整原课，校方随后补排对应课次时不重新出现，也不重复计入提醒',()=>{
 const r=withNotice('9月20日补9月21日的课')
 const source=r.term.courses[0]
 K.editOccurrence(r.term,source.id,4,{skip:true})
 const placed={...source,id:'later',weeks:[3],day:7,room:'6A-200'}
 for(const order of [[...r.term.courses,placed],[placed,...r.term.courses]]){
  const t=K.cleanTerm({...r.term,courses:order})
  const selected=()=>K.slots(t).filter(x=>x.id==='later'||x.id===source.id&&x.origin===4)
  a.equal(selected().length,0)
  K.editOccurrence(t,source.id,4,{date:'2026-09-29',first:1,last:2,room:'6C-305'})
  a.deepEqual(selected().map(x=>[x.key,x.date,x.room]),[[source.id+'_4','2026-09-29','6C-305']])
  a.equal(require('../web/planner.js').plan(selected(),10,0).length,1)
  K.editOccurrence(t,source.id,4)
  a.deepEqual(selected().map(x=>[x.id,x.date,x.room]),[['later','2026-09-20','6A-200']])
 }
})
test('本地改动保留校方调课，重读、同步和撤销均恢复到最新有效安排',()=>{
 const r=data([move]),id=r.term.courses[0].id
 const target=t=>K.slots(t).find(x=>x.id===id&&x.origin===4)
 const actual=target(r.term)
 K.editOccurrence(r.term,id,4,{date:'2026-10-03',first:1,last:2,room:'A'})
 K.editOccurrence(r.term,id,4,{skip:true})
 r.term=K.cleanTerm(JSON.parse(JSON.stringify(r.term)))
 a.equal(target(r.term),undefined)
 const stage=S.stage(input(),r.term,r.history)
 const fresh=S.reconcile(stage.term,term,[page([move])])
 a.equal(target(fresh.term),undefined)
 a.throws(()=>data([[...move.slice(0,6),'7A-303','已通过']],fresh),/local-conflict/)
 const reset=data([],fresh)
 K.editOccurrence(reset.term,id,4)
 a.equal(target(reset.term).date,'2026-09-21')
 K.editOccurrence(fresh.term,id,4)
 a.deepEqual(target(fresh.term),actual)
 a.deepEqual(target(data([move],fresh).term),actual)
})
