'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const test=require('node:test')

function harness(){
 const requests=[],input={value:''},env={window:{},modal:'',items:[],demo:false,t:{start:'2026-08-31',courses:[]}}
 env.GuankeDevice=env.window.GuankeDevice={outline(payload){requests.push(JSON.parse(payload))}}
 env.show=(title,body,key)=>{env.modal=key;input.value=''}
 env.detail=key=>{env.modal='detail';env.opened=key}
 env.$=()=>input
 env.toast=()=>{}
 for(const f of ['outline-data.js','outline.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web',f),'utf8'),env,{filename:f})
 const {GKCatalog:c,GKOutline:o}=env.window
 const rows=()=>JSON.parse(JSON.stringify(o.rows({type:'field',value:input.value})))
 const search=term=>{o.action('outline');input.value=term;o.action('outlineResults');return rows()}
 return {env,c,o,rows,requests,search}
}
test('公共体育总纲和各学期进度表分开索引，课程别名不误匹配体育专业课',()=>{
 const {o,env,c}=harness(),fall=env.t,spring={start:'2026-03-09'}
 for(const name of ['体育','公体','公体课','公共体育课','大学体育Ⅰ','体育(一)','体育（Ⅱ）','体育课4','公共体育课程教学大纲']){
  const all=o.lookup(name,fall,true),first=all[0]
  assert.ok(all.length>70,name)
  assert.ok(all.every(r=>r.program==='公共体育课'))
  assert.ok(first.general&&first.kind==='s'&&first.term===20261)
  assert.match(o.hint({name},fall),/本学期教学大纲/)
  const file=c.files[c.items[first.id][1]]
  assert.equal(file[3],'zip')
  assert.equal(c.pages[file[0]][1],'/info/1112/14706.htm')
  assert.equal(c.items[first.id][4],'docx')
  assert.ok(all.filter(x=>x.term===20261&&!x.general).every(x=>x.kind==='p'))
  assert.ok(all.some(x=>x.term===20251&&x.kind==='s'&&!x.general))
  const seasonal=o.lookup(name,spring,true)
  assert.equal(seasonal[0].term,20252)
  assert.ok(seasonal[0].kind==='p')
  assert.match(o.hint({name},spring),/本学期授课计划/)
 }
 for(const [name,sport] of [['公体课·体育游戏','体育游戏'],['体育（二）羽毛球','羽毛球'],['体育课（游泳）','游泳与体能'],['大学体育课（篮球专项）','篮球'],['公体课·健身气功','健身气功'],['匹克球（公体课）','匹克球']]){
  const a=o.lookup(name,fall)
  assert.ok(a.some(x=>x.name===sport&&x.term===20261&&x.kind==='p'),name)
  assert.ok(a.every(x=>x.general||x.name===sport),name)
 }
 for(const name of ['体育心理学','体育旅游','体育社会学'])assert.ok(o.lookup(name,fall).every(x=>x.program!=='公共体育课'))
 assert.ok(o.lookup('体育（未收录项目）',fall).every(x=>x.general))
 assert.equal(o.lookup('篮球',fall)[0].term,20261)
})
test('从课表打开公体课、查看专项、返回总纲，只有主动打开文件时才请求公开附件',()=>{
 const {o,env,c,requests,rows}=harness()
 env.items.push({name:'体育（3）',key:'sample'})
 o.action('syllabus:sample')
 const menu=rows(),main=menu.find(r=>r.action?.startsWith('outlinePick:'))
 assert.match(main.title,/公共体育课程教学大纲/)
 assert.match(main.sub,/非体育专业/)
 const sport=menu.flatMap(r=>r.choices||[]).find(x=>x.title==='羽毛球')
 assert.ok(sport?.action.startsWith('outlineCourse:'))
 o.action(sport.action)
 assert.equal(o.stage(),'project')
 const result=rows().find(x=>x.title==='羽毛球')
 assert.match(result.sub,/2026 秋 · 授课计划/)
 o.action(result.action)
 const facts=rows().find(x=>x.type==='facts').choices
 assert.ok(facts.some(x=>x.title==='专业'&&x.value==='公共体育选项课'))
 assert.ok(facts.some(x=>x.title==='班级'&&/级/.test(x.value)))
 assert.ok(o.back());assert.equal(o.stage(),'project')
 assert.ok(o.back());assert.equal(o.stage(),'results')
 assert.deepEqual(requests,[])
 o.action(main.action)
 const read=rows().flatMap(r=>r.choices||[]).find(r=>r.action?.startsWith('outlineFile:'))
 assert.ok(read)
 o.action(read.action)
 assert.deepEqual(requests,[{cmd:'read',id:+main.action.split(':')[1]}])
 assert.equal(c.items[requests[0].id][0],'公共体育')
 assert.ok(o.back());assert.ok(o.back());assert.equal(env.opened,'sample')
})
test('适用专业和班级随原始文件绑定，对同名不同授课对象分别标注，未注明时不用院系代填',()=>{
 const {c,search,rows,o}=harness()
 assert.equal(c.scopeIds.length,c.items.length)
 for(const scope of c.scopes){
  assert.ok(Array.isArray(scope)&&scope.length&&scope.length<=30)
  for(const [major,cohort] of scope){
   assert.match(major,/^[\u3400-\u9fff]{0,25}$/)
   assert.doesNotMatch(major+cohort,/https?:|[<>{}@\\]|\d{5}|教师|老师|学号|姓名|电话|签名/)
  }
 }
 for(const n of c.scopeIds)assert.ok(Number.isInteger(n)&&n>=0&&n<c.scopes.length)
 const list=search('电视节目制作')
 const group=list.filter(x=>x.action?.startsWith('outlinePick:')&&x.sub.includes('2026 秋'))
 const regular=group.find(x=>x.sub.includes('1、2班')),special=group.find(x=>x.sub.includes('卓越新闻班'))
 assert.ok(regular&&special)
 assert.notEqual(regular.action,special.action)
 o.action(regular.action)
 const fields=rows().find(x=>x.type==='facts').choices
 assert.ok(fields.some(x=>x.title==='专业'&&x.value==='广播电视学'))
 assert.ok(fields.some(x=>x.title==='班级'&&x.value.endsWith('1、2班')))
 o.back()
 const common=search('广告创意').find(x=>x.action?.startsWith('outlinePick:')&&x.sub.includes('2026 秋')&&x.sub.includes('广播电视学'))
 o.action(common.action)
 const subjects=rows().find(x=>x.type==='facts').choices.filter(x=>x.title.startsWith('专业')).map(x=>x.value)
 assert.ok(subjects.includes('广播电视学')&&subjects.includes('广播电视编导'))
 o.back()
 const i=c.scopeIds.findIndex(x=>!c.scopes[x][0][0]&&!c.scopes[x][0][1])
 assert.ok(i>=0)
 search(c.items[i][0]);o.action('outlinePick:'+i)
 const empty=rows().find(x=>x.type==='facts').choices
 assert.ok(empty.some(x=>x.value==='专业未注明'))
 assert.ok(empty.some(x=>x.value==='班级未注明'))
})
