'use strict'
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const www=path.resolve(process.env.GUANKE_WEB||path.join(__dirname,'../web'))
const K=require(path.join(www,'core.js'))
const I=require(path.join(www,'importer.js'))
const text=require(path.join(www,'paste.js'))
const school=require(path.join(www,'official.js'))
const XLSX=require(path.join(www,'sheet.js'))
const empty=()=>({id:'term',start:'2026-08-31',count:20,title:'示范',courses:[],events:[],notes:[],overrides:[]})
const sample=()=>({name:'示范',id:'test',room:'7号楼(7B-101)',teacher:'',first:3,last:4,day:2,weeks:[1,3,5],color:2,bell:'auto',note:''})
const lesson=()=>({...empty(),courses:[sample()]})
const header=['周次',...'一二三四五六日'].map((e,i)=>i?'星期'+e:e)
const row=first=>[first,'','','','','','','']
test('北京时间、开学边界、周日换周和跨年',()=>{
 let t=empty()
 a.equal(K.day('2026-08-31'),1);a.equal(K.day('2026-09-06'),7)
 a.equal(K.week(t,'2026-08-30'),0);a.equal(K.week(t,'2026-09-06'),1)
 a.equal(K.week(t,'2026-09-07'),2);a.equal(K.week(t,'2026-12-26'),17)
 a.equal(K.dateOf(t,20,5),'2027-01-15')
 a.equal(K.now(Date.parse('2026-09-06T15:59:00Z')).date,'2026-09-06')
 a.equal(K.now(Date.parse('2026-09-06T16:00:00Z')).date,'2026-09-07')
 a.ok(!K.validDate('2026-02-29'));a.ok(K.validDate('2028-02-29'))
 for(let w=1;w<=20;w++)for(let d=1;d<=7;d++){let date=K.dateOf(t,w,d);a.equal(K.week(t,date),w);a.equal(K.day(date),d)}
})
test('单双周、分段、中文标点和非法周次',()=>{
 a.deepEqual(K.parseWeeks('1至7周（单）'),[1,3,5,7])
 a.deepEqual(K.parseWeeks('1-8周(双)'),[2,4,6,8])
 a.deepEqual(K.parseWeeks('2、4，8-10周'),[2,4,8,9,10])
 a.deepEqual(K.parseWeeks('第11周'),[11])
 for(let x of ['0','4-2','1-31','a','1-x',''])a.deepEqual(K.parseWeeks(x),[])
 for(let r of [[1],[1,2],[1,3,5,7],[2,5,7,8,9]])a.deepEqual(K.parseWeeks(K.weekText(r)),r)
})
test('7号楼错峰、常规时间与单节',()=>{
 const c=sample()
 a.deepEqual(K.times(c),{begin:'10:30',end:'12:05'})
 a.deepEqual(K.times({...c,bell:'normal'}),{begin:'10:25',end:'12:00'})
 a.equal(K.times({...c,room:'莞城7号楼'}).begin,'10:25')
 a.equal(K.times({...c,room:'17号楼'}).begin,'10:25')
 a.equal(K.times({...c,room:'7B-302',first:4}).begin,'11:20')
 a.equal(K.times({...c,last:3}).end,'11:15')
 a.equal(K.times({...c,first:5,last:7}).end,'17:10')
 a.equal(K.times({...c,first:11,last:11}).end,'22:00')
})
test('原始 Excel 合并格、同格多课、备注、姓名和学号不入库',()=>{
 const r1=row('0102节\n01、02小节'),r2=row('0304节')
 r1[1]='示例课\n任课老师;1-6周;6号楼(6A-301)\n第二课\n其他教师;7-10周;'
 r1[3]='实验课\n任课老师;1-16周;7A-301\n'
 const rows=[['示例姓名 学生个人课表'],['学年学期：2026-2027-1 100123465'],header,r1,r2,['备注：未排课 1-16周;未约时间;']]
 const ws=XLSX.utils.aoa_to_sheet(rows)
 ws['!merges']=[{s:{r:3,c:3},e:{r:4,c:3}}]
 const book=XLSX.utils.book_new()
 XLSX.utils.book_append_sheet(book,ws,'sheet')
 for(let bookType of ['xls','xlsx']){
  const bytes=XLSX.write(book,{type:'array',bookType})
  const result=I.workbook(bytes,XLSX)
  a.equal(result.term.courses.length,3)
  a.equal(result.term.courses[2].last,4)
  a.equal(result.term.notes.length,2)
  a.ok(!JSON.stringify(result.term).includes('示例姓名'))
  a.ok(!JSON.stringify(result.term).includes('100123465'))
  a.ok(result.warnings.length>0)
 }
 a.throws(()=>I.workbook(new Uint8Array([10,10]),XLSX))
 a.throws(()=>I.table([]));a.throws(()=>I.table([header]))
})
test('学校理论课表按明示小节处理，合并列补齐星期',()=>{
 const x=row('0102节 (01、02小节)'),y=row('0304节 (03、04小节)')
 x[3]={text:'实验课 老师:王老师;时间:1-16周[1-3节];地点:6号楼A座(6A-101)',span:2}
 y[6]='作业课 老师:陈老师;时间:3-6周[3节];地点:()'
 y.splice(3,1)
 const r=school({rows:[header,x,y,['备注','未排；说明;']],all:true,term:'2026-2027-1'})
 a.deepEqual(r.warnings,[]);a.equal(r.term.courses[0].last,3)
 a.equal(r.term.courses[1].day,6);a.equal(r.term.courses[1].room,'');a.equal(r.term.courses[1].last,3)
 a.equal(K.slots(r.term).length,20);a.equal(r.term.notes.length,2)
 a.throws(()=>school({rows:[header,x,[]].map(r=>r.slice(0,4))}))
})
test('个人中心课表文字与重复行',()=>{
 let s='视频创作\n教师：老师\n05~07节\n[1-6周] 星期二\n7号楼7A-201\n'
 let v=text(s+s)
 a.equal(v.term.courses[0].day,2);a.equal(v.term.courses[0].room,'7号楼(7A-201)')
 a.equal(v.term.courses.length,1)
 a.throws(()=>text('没有课表'))
})
test('调课、跳过、冲突、相邻不冲突和日期排序',()=>{
 const t=lesson()
 t.overrides.push({id:'test',w:3,skip:true},{id:'test',w:1,skip:false,date:'2026-09-07',first:5,last:6,room:'6A-202'})
 t.events.push({id:'exam',name:'考试',kind:'考试',date:'2026-09-07',begin:'14:31',end:'17:00',room:'',color:2})
 let a1=K.slots(K.cleanTerm(t))
 a.equal(a1.length,3);a.equal(a1[0].week,2);a.equal(a1[0].origin,1)
 a.equal(a1.filter(s=>s.conflict).length,2)
 t.events[0].begin='16:10'
 a.equal(K.slots(K.cleanTerm(t)).filter(s=>s.conflict).length,0)
 a.equal(K.slots(t)[2].week,5)
})
test('日历导出不污染事件字段，按 UTF-8 的 75 字节折行',()=>{
 let t=lesson()
 t.courses[0].name='中文长课程名'.repeat(9)+'\nBEGIN:VEVENT'
 t.courses[0].note='A,B;C\\D'
 const s=K.toICS(K.slots(t),15)
 a.ok(s.includes('DTSTART:20260901T023000Z'))
 a.equal(s.match(/\r\nBEGIN:VEVENT\r\n/g).length,3)
 a.equal((s.match(/TRIGGER:-PT15M/g)||[]).length,3)
 a.ok(!K.toICS(K.slots(t),0).includes('VALARM'))
 a.ok(s.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
})
test('非法备份、重复 ID、无效节次与越界日期均拒绝',()=>{
 for(const x of [{count:31},{start:'2026-09-01'},{courses:[sample(),sample()]},{courses:[{...sample(),weeks:[0]}]},{courses:[{...sample(),first:7,last:5}]},{courses:[{...sample(),id:'"><button'}]},{notes:[1]},{overrides:[{id:'test',w:2,skip:true}]}])a.throws(()=>K.cleanTerm({...lesson(),...x}))
})
test('学生端目录与学校链接保持一致',()=>{
 const context={window:{}}
 vm.runInNewContext(fs.readFileSync(path.join(www,'services.js'),'utf8'),context)
 const entries=context.window.GKServices,urls=context.window.GKLinks
 a.equal(new Set(entries.map(x=>x[1])).size,8);a.equal(entries.length,41)
 a.equal(new Set(entries.map(x=>x[0])).size,entries.length)
 for(let [,u] of Object.values(urls)){let url=new URL(u);a.equal(url.protocol,'https:');a.ok(url.hostname.endsWith('.dgut.edu.cn'))}
})
test('原站读取脚本仅接受教务域的学期理论课表，拒绝认证页',()=>{
 const script=fs.readFileSync(path.join(__dirname,'../bridge/read-school.js'),'utf8')
 const x=row('0102节');x[1]='课表课 老师:王老师;时间:1-14周[1-2节];地点:6A-103'
 let mock=[header,x].map(r=>({cells:r.map(s=>({innerText:s,rowSpan:1,querySelectorAll:()=>[]}))}))
 const table={innerText:'星期一 星期五 时间:1-2节',rows:mock,closest:()=>null,getClientRects:()=>[1]}
 const win={location:new URL('https://jwx.dgut.edu.cn/xskb/xskb_list.do'),document:{body:{innerText:'2026-2027-1'},querySelectorAll:name=>name==='table'?[table]:[]}}
 const read=()=>vm.runInNewContext(script,{location:win.location,window:win})
 a.equal(school(read()).term.courses[0].day,1)
 win.location=new URL('https://auth.dgut.edu.cn/authserver/login');a.equal(read(),null)
 win.location=new URL('https://jwx.dgut.edu.cn/framework/xsMainV.htmlx');a.equal(read(),null)
})
test('课程简称只用于展示，调课保留原始名称、备注和日历标识',()=>{
 const t=lesson()
 t.courses[0].short='简称'
 const n=K.cleanTerm(t),s=K.slots(n)
 a.equal(s[0].short,'简称')
 const moved=K.cleanTerm({...n,overrides:[{id:'test',w:1,date:'2026-09-12',first:9,last:11,room:'6A-202'}]})
 const v=K.slots(moved).find(x=>x.origin===1)
 a.equal(v.week,2);a.equal(v.day,6);a.equal(v.begin,'19:30');a.equal(v.end,'22:00')
 a.equal(v.key,s[0].key);a.equal(v.teacher,s[0].teacher)
 a.equal(v.note,s[0].note)
 const ics=K.toICS([v],0)
 a.ok(ics.includes('SUMMARY:示范'));a.ok(!ics.includes('简称'));a.ok(!ics.includes('VALARM'))
 a.throws(()=>K.cleanTerm({...t,courses:[{...t.courses[0],short:'字'.repeat(21)}]}))
})
test('离线资源完整，缓存仅包含本地静态文件',()=>{
 const sw=fs.readFileSync(path.join(www,'sw.js'),'utf8')
 const ls=JSON.parse(sw.match(/const FILES=(\[.*\])/)[1].replaceAll("'",'"'))
 a.equal(ls.length,new Set(ls).size)
 for(const file of ls){
  if(file==='./')continue
  a.match(file,/^[a-zA-Z0-9_.-]+$/)
  a.ok(fs.statSync(path.join(www,file)).isFile(),file)
 }
 const html=fs.readFileSync(path.join(www,'index.html'),'utf8')
 for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g))a.ok(ls.includes(m[1]),m[1])
 a.ok(!ls.some(f=>f.endsWith('.json')||f.endsWith('.ics')))
})
test('教务定位按钮限于已打开的学生首页，不触发输入和提交',()=>{
 const script=fs.readFileSync(path.join(__dirname,'../bridge/open-menu.js'),'utf8')
 let clicks=0
 const menu={innerText:'示例查询',getClientRects:()=>[1],querySelector:()=>null,scrollIntoView(){},click(){clicks++}}
 const parent={querySelectorAll:()=>[menu],parentElement:null}
 const field={parentElement:parent,focus(){},click(){},getClientRects:()=>[1],type:'text'}
 const locate=location=>vm.runInNewContext(script,{location:new URL(location),document:{getElementById:()=>field},setTimeout(){}})('示例查询')
 a.equal(locate('https://auth.dgut.edu.cn/'),false)
 a.equal(locate('https://jwx.dgut.edu.cn/'),false)
 a.equal(clicks,0)
 a.equal(locate('https://jwx.dgut.edu.cn/framework/xsMainV.htmlx'),true)
 a.equal(clicks,1)
 field.type='password'
 a.equal(locate('https://jwx.dgut.edu.cn/framework/xsMainV.htmlx'),false)
 a.equal(clicks,1)
})
