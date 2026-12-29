'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const S=require('../web/study.js'),K=require('../web/core.js')
const mark=(name,score,credit='2',extra={})=>({name,score,credit,points:'',term:'2026-2027-1',...extra})
test('已修学分只认明确通过的已出成绩，全部未出分、无数据和确认零值分开',()=>{
 for(const records of [null,undefined,[mark('待','')],[mark('迟','待定'),mark('慢','未录入')],[mark('课','—','2',{points:'4'})]]){
  a.equal(S.creditSummary(records).earned,null)
 }
 a.equal(S.creditSummary([]).earned,0)
 const failed=['59.99','0','不合格','未通过','缺考','不及格','未及格','挂科','F'].map((score,i)=>mark('未过'+i,score))
 a.deepEqual(S.creditSummary(failed),{earned:0,partial:false})
 const excluded=['作废','无效','不计学分','原始成绩','缺考','不通过','修读中','待录入','未达标','计划'].map((flag,i)=>mark('无效'+i,'90','5',{flag}))
 a.equal(S.creditSummary([mark('不算绩点','良好','2',{flag:'不计入平均学分绩点'})]).earned,2)
 const passed=['优','优秀','良','良好','中','中等','及格','合格','通过','６０','100','60.5'].map((score,i)=>mark('过'+i,score,'０．５'))
 const more=[mark('补','合格','2',{points:'0',examType:'重修'}),mark('计','90','1',{flag:'不计绩点'}),
  mark('自','85','1',{attribute:'自学课程'}),mark('外','优','1',{category:'课外学分'})]
 const records=[...excluded,...failed,...more,...passed,mark('未出','', '4',{points:'5'}),mark('待定','待公布')]
 const before=JSON.stringify(records)
 a.deepEqual(S.creditSummary(records),{earned:11,partial:false})
 a.equal(JSON.stringify(records),before)
})
test('已修按课程代码跨学期去重，无代码按同学期同名去重，冲突或缺失学分仅报已知',()=>{
 const first={code:'Ｐ１',term:'2025-2026-2'}
 const repeat={code:'p1',points:'0',flag:'重修'}
 const rows=[mark('旧名','45','3',first),mark('新名','合格','3',repeat),mark('新名','75','3',repeat),
  mark('无编码','良好','1',{code:'—'}),mark('无 编码','良好','1'),mark('无编码','良','1',{term:'2025-2026-1'}),
  mark('同名','优','1.5',{code:'A'}),mark('同名','通过','2.5',{code:'B'})]
 a.deepEqual(S.creditSummary(rows),{earned:9,partial:false})
 const dup=mark('旧名','65','3',first)
 a.equal(S.creditSummary([...rows,dup]).earned,9)
 const mixed=[...rows,mark('已通过但学分冲突','80','2',first),mark('缺学分','优','')]
 a.deepEqual(S.creditSummary(mixed),{earned:6,partial:true})
 a.deepEqual(S.creditSummary([...mixed].reverse()),{earned:6,partial:true})
 a.deepEqual(S.creditSummary([mark('未知','合格','')]),{earned:null,partial:true})
 a.deepEqual(S.creditSummary([mark('同一门','90','1.5',{code:'A'}),mark('同一门','90','1.5')]),{earned:1.5,partial:false})
})
test('课号的全角、空格和大小写不影响跨学期重修的判定，单选保留教务原值',()=>{
 const first=mark('同课','90','3',{term:'2025-2026-2',points:'4',code:'ＡＢＣ－００１'})
 const retry=mark('同课','70','3',{points:'0',flag:'重修',code:'abc -001'})
 const rows=[first,retry],saved=JSON.stringify(rows)
 a.deepEqual(S.creditSummary(rows),{earned:3,partial:false})
 const entries=S.gradeEntries(rows)
 a.deepEqual(entries.map(e=>e.reason),['同一课程有多次成绩','同一课程有多次成绩'])
 for(const subset of [entries,entries.slice(0,1),entries.slice(1)]){
  const g=S.analyzeGrades(subset).all
  a.deepEqual([g.gpa,g.average,g.weighted],[null,null,null])
 }
 const picked=S.gradeProfiles([retry]).all
 a.deepEqual([picked.gpa,picked.average,picked.weighted,picked.pointCredits],[0,70,70,3])
 a.equal(JSON.stringify(rows),saved)
})
test('撤销、未发布和在修的占位行不抢占有效课号，也不污染算术或加权均分',()=>{
 const pass=mark('甲','90','3',{code:'A',points:'4'})
 const zero=mark('乙','0','1',{code:'B',points:'0'})
 for(const flag of ['已撤销','取消成绩','未发布','待发布','待录入','未出分','在修','正在修读','修读中','未考试','预估']){
  const rows=[pass,zero,{...pass,score:'0',points:'0',flag},mark('丙','95','2',{points:'4.5',examType:flag})]
  a.equal(S.valid('grade',{term:'全部学期',rows}),true)
  a.deepEqual(S.creditSummary(rows),{earned:3,partial:false},flag)
  const g=S.gradeProfiles(rows).all
  a.deepEqual([g.gpa,g.weighted,g.average,g.pointRows,g.markRows],[3,67.5,45,2,2],flag)
 }
})
test('未评和待审核的占位绩点不进入均分与绩点，也不挤掉同课号已公布成绩',()=>{
 const published=[mark('甲','优秀','2',{code:'A',points:'4'}),mark('乙','及格','1',{code:'B',points:'0'}),mark('丙','80','2',{code:'C',points:'3'})]
 const baseline=S.metrics(published)
 a.equal(baseline.gpa,2.8)
 for(const status of ['未评','待评','待审核','待确认','待评分','暂未评定','暂无成绩','成绩未发布']){
  a.deepEqual(S.visibleParts([{name:'课堂表现',score:status,weight:''}]),[])
  a.deepEqual(S.visibleParts([{name:'课堂表现',score:status,weight:'25%'}]),[{name:'课堂表现',score:'',weight:'25%'}])
  for(const field of ['score','flag','examType']){
   const extra=mark('待处理','0','2',{code:'D',points:'0',[field]:status})
   for(const code of ['D','A','C']){
    const rows=[...published,{...extra,code}]
    a.equal(S.gradeState(rows.at(-1)),'pending',status)
    a.deepEqual(S.metrics(rows),baseline)
    const {all}=S.gradeProfiles(rows)
    a.deepEqual([all.total,all.pointCredits,all.gpa,all.weighted,all.average],[14,5,2.8,80,80])
    a.deepEqual(S.creditSummary(rows),{earned:5,partial:false})
   }
  }
 }
 // A separate published point may exist without a mark column.
 a.equal(S.metrics([mark('丁','','2',{points:'3.5'})]).gpa,3.5)
})
test('绩点、均分采用各自的有效学分，不把空项和等级成绩当成零',()=>{
 const g=S.metrics([{credit:'3',points:'3.6',score:'88'},{credit:'1',points:'0',score:'45'},{credit:'2',points:'',score:'优'},{credit:'1',points:'4',score:'合格'},{credit:'0',points:'3',score:'80'}])
 a.equal(g.credits,7);a.equal(g.pointCredits,5);a.equal(g.markCredits,4)
 a.equal(g.gpa,2.96);a.equal(g.weighted,77.25)
 a.equal(S.metrics([]).weighted,null);a.equal(S.metrics([{credit:'3',points:'缺考',score:'缺考'}]).gpa,null)
})
test('明确为零的占比和空项不显示，保留有效零分与定性结果',()=>{
 const rows=[['',''],['—','--'],['未公布','0%'],[null,'０．０％'],[' ','0.00'],['未录入','25%'],['0',''],['0','0%'],['缺考','—'],['良好','30%'],['未公布','0.1%']].map(([score,weight],i)=>({name:String(i),score,weight}))
 const saved=JSON.stringify(rows)
 a.deepEqual(S.visibleParts(rows).map(r=>[r.name,r.score,r.weight]),[
  ['5','','25%'],['6','0',''],['8','缺考',''],['9','良好','30%'],['10','','0.1%']
 ])
 a.deepEqual(S.visibleParts(rows.slice(0,5)),[])
 a.equal(JSON.stringify(rows),saved)
})
test('含特殊成绩标记时不猜测成绩或绩点',()=>{
 const marks=[{credit:'2',score:'87（缓考）',points:'-1'},{credit:'-1',score:'90',points:'4'},{credit:'3',score:'101',points:'+'}]
 a.deepEqual(S.metrics(marks),{credits:5,pointCredits:0,pointRows:0,markCredits:0,markRows:0,weighted:null,gpa:null})
})
test('考试时间支持多种学校格式，日期或时间不完整时不自行补齐',()=>{
 for(const v of ['2026-12-30 8:30-10:30','2026/12/30（周三） 08：30 ～ 10：30','2026年12月30日 08:30至10:30'])
  a.deepEqual(S.examSlot(v),{date:'2026-12-30',begin:'08:30',end:'10:30'})
 for(const v of ['2026-02-30 09:10-10:10','12-30 8:30-10:30','2026-12-30 12:10-10:10','2026-12-30 24:10-25:10','2026-12-30 08:00-10:00 2027-01-02 08:00-10:00','周三待定'])
  a.equal(S.examSlot(v),null,v)
})
test('考试跨日倒计时、时间重叠和重复日程',()=>{
 const r={name:'光影原理',when:'2026-12-30 8:30-10:30'},term={start:'2026-08-31',count:20}
 const e={...S.examSlot(r.when),name:r.name,kind:'考试'}
 let result=S.examInfo(r,term,[e,{...e,name:'调色'},{...e,name:'上节',end:'08:30'},{...e,name:'下节',begin:'10:30'}],{date:'2026-12-29',time:'21:50'})
 a.equal(result.state,'明天');a.equal(result.duplicate,e);a.equal(result.conflicts.length,1)
 a.ok(result.within);a.equal(S.examInfo(r,term,[],{date:e.date,time:'08:30'}).state,'考试中')
 a.equal(S.examInfo(r,{...term,count:6},[],{date:e.date,time:'10:30'}).within,false)
})
const rooms={term:'2026-2027-1',week:12,groups:[[1,2],[3,4],[5,6],[7,8],[9,10],[11]],rows:[{name:'A 楼',marks:'10'+'0'.repeat(40)},{name:'B 楼',marks:'0'.repeat(41)+'1'},{name:'C 楼',marks:'010'+'0'.repeat(39)}]}
test('教室成组节次、跨组和周日最后一节分别查占用',()=>{
 a.ok(S.valid('classroom',rooms))
 a.deepEqual(S.roomSlots(rooms,1,2,3).map(x=>x.name),['B 楼'])
 a.deepEqual(S.roomSlots(rooms,7,11,11).map(x=>x.name),['A 楼','C 楼'])
 a.deepEqual(S.roomSlots(rooms,1,1,2).map(x=>x.name),['B 楼','C 楼'])
 a.deepEqual(S.roomSlots(rooms,1,4,1),[]);a.deepEqual(S.roomSlots(rooms,0,1,1),[])
})
test('拒绝长度错误、占用状态未知或分组缺失的房间快照',()=>{
 for(const marks of ['','0'.repeat(43),'0'.repeat(41)+'?'])a.ok(!S.valid('classroom',{...rooms,rows:[{name:'教室',marks}]}))
 a.ok(!S.valid('classroom',{...rooms,groups:[[1,2]]}))
 a.ok(!S.valid('classroom',{...rooms,week:0}))
})
test('仅可识别的列表允许空结果，空的学业和教室页均不作为成功',()=>{
 for(const k of S.kinds){
  a.equal(S.valid(k,{term:'学期',rows:[]}),false)
  a.equal(S.valid(k,{term:'学期',rows:[],empty:true}),['grade','exam','attendance','plan','teach','level','result','inclass','list','verify','status','progress'].includes(k))
 }
 a.ok(!S.valid('profile',{term:'学期',rows:[{name:'test'}]}))
 a.ok(!S.valid('grade',{term:'学期',rows:[{name:'无成绩栏'}]}))
})
test('学业体系可按课程名跨模块搜索，忽略占用掩码',()=>{
 const module={name:'通识',need:'6',got:'3',left:'3',status:'正在修读',courses:[{name:'创作 A'}]}
 a.ok(S.valid('completion',{term:'培养方案',rows:[module]}))
 a.equal(S.search([module],'通识 a').length,1);a.equal(S.search(rooms.rows,'000').length,0)
 a.equal(K.week({start:'2026-08-31'},'2026-12-30'),18)
})
test('学业对比只接收同级候选，保留重名汇总和无法唯一对应的小组明细',()=>{
 const term='模拟专业人才培养方案'
 const choices=['模拟学院','2025','[2025]模拟专业']
 const valid=data=>S.valid('comparison',{term,...data})
 for(let step=0;step<3;step++){
  const candidate={step,choices:choices.slice(0,step),rows:[{name:choices[step]}]}
  a.ok(valid(candidate))
  a.equal(valid({...candidate,step:step+1}),false)
  a.equal(valid({...candidate,rows:[...candidate.rows,...candidate.rows]}),false)
  a.equal(valid({...candidate,rows:[{name:'伪造',action:'compareEdit:0'}]}),false)
 }
 const summary={name:'同名体系',need:'6',got:'3',taking:'1',left:'2',status:'未修满',courses:[]}
 const course={name:'模拟课程',code:'EX',credit:'3',status:'已修',attr:'模拟',degree:'否',term:'模拟学期',score:'0',nature:'模拟'}
 const unmatched={name:'同名体系',need:'',got:'',taking:'',left:'',status:'',courses:[course]}
 const result={step:3,choices,rows:[summary,{...summary,need:'8',left:'4'},unmatched]}
 a.ok(valid(result))
 a.equal(valid({...result,choices:[...choices,'额外字段']}),false)
 a.equal(valid({...result,choices:['模拟学院','2025','<script>']}),false)
 a.equal(valid({...result,rows:[{...unmatched,courses:[{...course,extra:'越界字段'}]}]}),false)
 a.equal(result.rows.at(-1).courses[0].score,'0')
})
test('教务回跳限主框架和固定 GET 目标，保留 TLS 限制',()=>{
 const fs=require('node:fs'),path=require('node:path')
 const src=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
 const dir='android/app/src/main/java/app/guanke/campus/'
 const base=src(dir+'BaseScreen.java'),campus=src(dir+'CampusSync.java'),ios=src('ios/Guanke.m')
 for(const f of [ios,base]){
  a.ok(f.includes('http://jwx.dgut.edu.cn/framework/xsMainV.htmlx'))
  a.ok(f.includes('"GET"'));a.doesNotMatch(f,/proceed\(\)|allowsAnyHTTPSCertificate|NSAllowsArbitraryLoads/)
 }
 a.match(campus,/returnsToHTTPS>=3/);a.match(ios,/returnsToHTTPS<3/)
 a.doesNotMatch(campus,/addJavascriptInterface|onReceivedSslError/)
 a.doesNotMatch(src('ios/Info.plist'),/NSAllowsArbitraryLoads/)
})
test('同步只读桥固定查询范围，屏蔽敏感的考试与考勤列',()=>{
 const fs=require('node:fs'),path=require('node:path')
 const source=fs.readFileSync(path.join(__dirname,'../bridge/school-sync.js'),'utf8')
 // The student name validation deliberately rejects labels mistakenly
 // placed in a name control. Do not allow these terms as query fields.
 const nameRejection='/姓名|学号|账号|身份证|密码|保密|未填|未知|暂无|请选择|未设置/.test(value))continue'
 a.ok(source.includes(nameRejection))
 a.doesNotMatch(source.replace(nameRejection,''),/准考证号|考勤人|身份证|手机号|密码|document\.cookie|sessionStorage|localStorage|fetch\(|XMLHttpRequest|\.submit\(/)
 for(const p of ['/kscj/cjcx_frm','/xsks/xsksap_query','/kqgl/xskq_list.do','/xxwcqk/xxwcqk_idxontx.do','/kbxx/jsjy_query'])a.ok(source.includes(p))
})
test('零占比优先于得分，半角全角和空格的写法一致',()=>{
 const weights=['0','0.00','0 %','０．００％',' 0 . 0 ％ ','.0%','-0%','＋0.0％','占比：0%','比例0.0％','0%\uE6C2','0.0（%）','成绩比例：0%','﹙0.0％﹚','\u200B０．００００\u2060％','比重:0%','0.00‰','０\u200b％']
 const rows=weights.flatMap(weight=>['','0','良','93','缓考'].map(score=>({name:'期中',weight,score})))
 a.deepEqual(S.visibleParts(rows),[])
 const keep=[['0','20%'],['0','0.1%'],['95',''],['','30%'],['优','40%']].map(([score,weight])=>({name:'成绩',score,weight}))
 a.deepEqual(S.visibleParts(keep),keep)
})
test('等级成绩用教务绩点、学分加权，均分单独计算，公选课在全部课程中可查',()=>{
 const rows=[
  ['良','３．５','２','必修'],['优','4.0','1','专业选修'],['合格','2','1','公选课'],
  ['中','0','1','必修'],['良','','3','专选'],['85','3','3','必修'],['70','2','1','专业选修']
 ].map(([score,points,credit,attribute],i)=>({name:'例'+i,code:'T'+i,score,points,credit,attribute}))
 const selected=S.metrics(rows)
 a.equal(selected.pointRows,6);a.equal(selected.pointCredits,9);a.equal(selected.gpa,24/9)
 a.equal(selected.markRows,2);a.equal(selected.markCredits,4);a.equal(selected.weighted,81.25)
 a.equal(S.metrics(rows.slice(0,5)).weighted,null)
 const report=S.gradeProfiles(rows)
 a.equal(report.all.gpa,selected.gpa);a.equal(report.all.weighted,selected.weighted)
 a.equal(report.all.total,24);a.equal(report.omitted,1)
 a.equal(report.groups[2].total,22);a.equal(report.groups[2].pointCredits,8)
 a.equal(report.groups[0].gpa,16/6);a.equal(report.groups[1].gpa,3)
})
test('图标和全角占位不算成绩，非零占比的零分仍保留',()=>{
 const rows=[['－－','／'],['\u200b','－'],['\ue123','\u200b'],['0','成绩比例： 0.1（%）'],['良','0–20%']]
 a.deepEqual(S.visibleParts(rows.map(([score,weight])=>({name:'考核',score,weight}))),[
  {name:'考核',score:'0',weight:'0.1%'},{name:'考核',score:'良',weight:'0–20%'}])
 const rows2=[{attribute:'必修',credit:'2',points:'3.500000',score:'良',retake:'无'},
  {attribute:'专业选修',credit:'1',points:'0\u200b',score:'0',retake:'否'}]
 const {all}=S.gradeProfiles(rows2)
 a.equal(all.total,7);a.equal(all.gpa,7/3);a.equal(all.weighted,0);a.equal(all.markCredits,1)
})
