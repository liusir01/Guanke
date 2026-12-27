'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const test=require('node:test')
const env={window:{}}
for(const f of ['outline-data.js','outline.js','grid.js','symbols.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web',f),'utf8'),env,{filename:f})
const {GKCatalog:c,GKOutline:o,GKGrid:g}=env.window
const term={start:'2026-08-31'}
test('Only independent public DGUT directories, known attachments and bounded archives',()=>{
 assert.equal(c.schema,1);assert.ok(c.departments.length>=17)
 assert.equal(new Set(c.departments.map(d=>d[0])).size,c.departments.length)
 for(const [slug,name,p] of c.departments){
  assert.match(slug,/^[a-z0-9-]+$/);assert.ok(name);assert.match(p,/^\/[\w/]+\.htm$/)
 }
 for(const [dept,p,semester] of c.pages){
  assert.ok(c.departments[dept]);assert.match(p,/^\/info\/\d+\/\d+\.htm$/)
  assert.match(String(semester),/^(?:0|20\d{2}[12])$/)
 }
 for(const [page,owner,id,ext] of c.files){
  assert.ok(c.pages[page]);assert.ok(Number.isSafeInteger(owner)&&owner>0&&owner<2147483647)
  assert.match(id,/^[0-9A-F]{32}$/);assert.match(ext,/^(pdf|docx?|zip)$/)
 }
 for(const row of c.items){
  const [title,i,category,cohort,ext,offset,packed,size,crc,method]=row
  assert.ok(title.length>=2);assert.doesNotMatch(title,/[<>{}@\\]|\d{5}|手机号|姓名|教师|老师|学号/)
  assert.ok(c.files[i]);assert.match(category,/^[spa]$/);assert.match(cohort,/^[\d级班到至、,\- ]*$/)
  if(c.files[i][3]!=='zip'){assert.equal(row.length,4);continue}
  assert.equal(row.length,10);assert.match(ext,/^(pdf|docx?)$/)
  assert.ok([offset,packed,size,crc,method].every(Number.isSafeInteger))
  assert.ok(offset>=0&&offset<2**32&&packed>0&&size>0&&Math.max(packed,size)<=16*1024*1024)
  assert.ok(crc>=0&&crc<2**32&&[0,8].includes(method))
 }
})
test('Local course matching distinguishes semesters, class suffixes and non-syllabi',()=>{
 assert.equal(o.termOf(term),20261)
 assert.equal(o.termOf({start:'2026-03-02'}),20252);assert.equal(o.season(20252),'2026 春')
 assert.equal(o.season(0),'学期未注明')
 assert.equal(o.normalize('（面授公选）综合英语（Ⅱ）'),o.normalize('综合英语-2'))
 assert.notEqual(o.normalize('综合英语I'),o.normalize('综合英语Ⅱ'))
 assert.notEqual(o.normalize('高等数学A'),o.normalize('高等数学B'))
 assert.equal(o.lookup('',term).length,0);assert.equal(o.lookup('无资料的示例课程',term,true).length,0)
 const a=o.lookup('广告创意',term),b=o.lookup('机械原理',term)
 assert.equal(a[0].term,20261);assert.equal(a[0].kind,'s')
 assert.ok(a.some(x=>x.ext==='pdf')&&a.some(x=>x.ext==='docx'))
 assert.ok(b.some(x=>x.kind==='p')&&b[0].kind!=='p')
 assert.ok(new Set(b.map(x=>x.school)).size>1)
 assert.equal(o.lookup('机械',term,true).length,0);assert.ok(o.lookup('机械',term).length>2)
 const names=new Set(c.items.map(r=>o.normalize(r[0])))
 assert.ok(names.size>1500)
 const onlyPlans=c.items.find(([name])=>o.lookup(name,term,true).every(r=>r.kind==='p'))
 assert.ok(onlyPlans)
 assert.match(o.hint({name:onlyPlans[0]},term),/仅找到同名授课计划/)
})
test('Solid borderless defaults survive migrations, style changes and reset',()=>{
 const initial=g.normalize(null)
 assert.equal(g.active(initial)[0],'solid');assert.equal(initial.lines,0)
 assert.equal(initial.align,1);assert.equal(initial.anchor,2)
 assert.deepEqual(g.normalize({edge:true,border:2,align:6,teacher:999}),initial)
 let style=g.change(initial,'gap','10')
 for(const [k,v]of Object.entries({teacher:1,room:0,vertical:7,anchor:1,align:0,inset:3}))style=g.change(style,k,String(v))
 for(const key of ['paper','coast','vivid','solid']){
  const alt=g.change(style,'preset',key)
  assert.equal(alt.gap,10);assert.equal(alt.teacher,1);assert.equal(alt.align,0);assert.equal(alt.vertical,7)
  assert.equal('edge' in alt,false)
 }
 assert.deepEqual(g.change(style,'reset',''),initial)
})
test('Status colors follow data across sorts and leave unknown scales unclassified',()=>{
 const {grade,status}=env.window.GKStatus
 assert.deepEqual([100,90,89.5,80,77,70,69,60,59.9,0].map(x=>grade(x)),[1,1,0,0,3,3,2,2,4,4])
 for(const n of ['待公布','未录入','',null])assert.equal(grade(n),7)
 assert.equal(grade(0,'缓考'),7);assert.equal(grade(83,'缺考'),4)
 assert.equal(grade('合格'),1);assert.equal(grade('不合格'),4)
 assert.equal(grade('425'),-1);assert.equal(grade('18/20'),-1)
 assert.equal(status('18'),-1);assert.equal(status('0%'),-1)
 assert.deepEqual(['调课','补课','停课','2 项冲突'].map(status),[0,3,2,4])
 assert.deepEqual(['出勤','病假','迟到','缺勤','未登记'].map(status),[1,3,2,4,7])
 assert.deepEqual(['明天','已结束','已达标','未达标'].map(status),[0,7,1,4])
})
