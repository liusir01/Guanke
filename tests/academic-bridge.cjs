'use strict'
// Fabricated field values and intercept-only routing. No credentials or live
// queries are needed to exercise either browser engine.
const assert=require('node:assert/strict')
const test=require('node:test')
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright-core')
const S=require('../web/study.js')
const script=fs.readFileSync(path.join(__dirname,'../bridge/school-sync.js'),'utf8')
const origin='https://jwx.dgut.edu.cn'
const routes={
 record:'/grxx/xsxx',graduation:'/bygl/bysxx',verify:'/xsxj/xjxxgl.do',
 status:'/xsxj/xsydxx.do',progress:'/xxwcqk/byqkcx.do',conclusion:'/bygl/bygl_ckxsList',
 comparison:'/xxwcqk/xxwcqk_idxOnlb.do'
}
const resultPath='/xxwcqk/xxwcqkOnkctx.do'
const tabs=['应修所得学分课程','应修未得学分课程','已修未在计划中课程','在计划中未修课程']
const tabPaths=['_yxsd','_yxwd','_yxjhn','_yxjhw'].map(v=>routes.conclusion+v)
const heads={
 verify:'序号 学号 姓名 修改字段 修改信息 审核状态 修改时间 操作',
 status:'序号 原班级 原学籍 原在校 原院系 原专业 原状态 新班级 新学籍 新在校 新院系 新专业 新状态 异动类别 审核记录 操作',
 progress:'毕业届别 毕业类型 毕业结论 毕业时间 毕业证书编号',
 conclusion:'学年学期 课程编号 课程名称 学分 总学时 课程性质 课程属性 课程体系 总成绩 '
}
const field=(name,value,extra='')=>'<div class="layui-form-item"><label class="layui-form-label">'+name+'</label><div class="layui-input-block"><input readonly value="'+value+'">'+extra+'</div></div>'
const values={
 verify:['1','FORBIDDEN','FORBIDDEN','入学日期','FORBIDDEN','审核中','2026-10-01','FORBIDDEN'],
 status:['1','甲班','正常','是','甲院','专业甲','','乙班','在籍','是','乙院','专业乙','注册','转专业','FORBIDDEN','FORBIDDEN'],
 progress:['2027','全日制','待审','2027-06','FORBIDDEN'],
 conclusion:['2026-2027-1','CS104','测试课程','2','32','必修','选考','专业基础','合格','FORBIDDEN']
}
function table(phase,rows,header=heads[phase],pager=''){
 const cols=header.split(' ')
 const head='<table class="layui-table"><thead><tr>'+cols.map((v,i)=>'<th data-field="f'+i+'"><div>'+v+'</div></th>').join('')+'</tr></thead></table>'
 // Reverse body cell positions to check exact data-field matching.
 const body='<table class="layui-table"><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-field="f'+i+'">'+v+'</td>').reverse().join('')+'</tr>').join('')+'</tbody></table>'
 return '<div class="layui-table-view"><div class="layui-table-box">'+
  '<div class="layui-table-header">'+head+'</div><div class="layui-table-main">'+body+
  (rows.length?'':'<div class="qz-table-empty">未查询到相关数据</div>')+'</div>'+
  '<div class="layui-table-fixed"><div class="layui-table-header">'+head+'</div></div></div>'+pager+'</div>'
}
const pager='<div class="layui-laypage"><span class="layui-laypage-count">共 2 条</span>'+
 '<span class="layui-laypage-curr">1</span><a class="layui-laypage-next" onclick="this.classList.add(\'layui-disabled\');this.previousElementSibling.textContent=2;document.querySelector(\'td[data-field=f2]\').textContent=\'第二门课程\';top.taps.push(\'next\')">下一页</a></div>'
function conclusions(first='',second=''){
 return '<div class="rightcontentDetailtext">'+
  ['姓名：FORBIDDEN','历史毕业结论：FORBIDDEN','毕业结论： '+first,'学位结论: '+second].map(x=>'<p class="detiailtextItem">'+x+'</p>').join('')+'</div>'+
  '<ul class="layui-tab-title"><li onclick="top.taps.push(\'forbidden\')">应修所得学分课程说明</li>'+
  tabs.map((v,i)=>'<li '+(i?'':'class="layui-this"')+' onclick="top.taps.push('+i+');document.querySelector(\'iframe\').src=\''+tabPaths[i]+'\'">'+v+'</li>').join('')+
  '</ul><iframe src="'+tabPaths[0]+'"></iframe>'
}
const choices=['模拟院系','2027','课程试点 [甲]']
const dropdown=(name,i)=>'<div class="layui-form-item"><label>'+name+'：</label>'+
 '<div class="layui-form-select"><div class="layui-select-title"><input readonly placeholder="请选择" onclick="this.parentNode.nextElementSibling.style.display=\'block\'"></div>'+
 '<dl style="display:none"><dd class="layui-select-tips">请选择</dd><dd class="layui-disabled">FORBIDDEN</dd>'+
 '<dd onclick="top.taps.push('+i+');this.parentNode.previousElementSibling.firstChild.value=this.textContent;this.parentNode.style.display=\'none\'">'+choices[i]+'</dd></dl></div></div>'
function controls(target=resultPath){
 return ['上课院系','年级','专业'].map(dropdown).join('')+
  '<button type="button" data-forbidden>重置</button><button type="button" data-forbidden>展开</button>'+
  '<button type="submit" data-forbidden>查询</button><button type="button" data-forbidden>查询明细</button>'+
  '<button type="button" onclick="top.taps.push(\'query\');'+(target?'document.getElementById(\'tabIframe\').src=\''+target+'\'':'')+'"><i>\ue615</i> 查 询</button>'+
  '<iframe id="tabIframe" src="'+resultPath+'?stale"></iframe>'
}
function divRows(header,rows,sub=false){
 const line=(cells,row,cell)=>'<div class="'+row+'">'+cells.map(t=>'<div class="'+cell+'">'+t+'</div>').join('')+'</div>'
 return '<div class="'+(sub?'sub-table':'total-list')+'">'+line(header.split(' '),sub?'sub-table-header-tr':'list-header-tr','header-th')+
  rows.map(r=>line(r,'list-tr'+(r[0]==='合计'?' total-tr':''),'list-td')).join('')+'</div>'
}
const creditHeader='课程体系 要求学分 已修学分 正修读学分 还需学分'
const courseHeader='修读学期 课程编号 课程名称 学分 课程属性 课程性质 修读情况 课程成绩 备注 是否学位课'
function courseList(title,course){
 return '<div class="mod-item-detail"><div class="header-content-title">\ue615<span class="header-title-text">课程体系 ：</span>'+title+'</div>'+
  divRows(courseHeader,[['2026-2027-1','T002',course,'2','必修','理论','在读','','FORBIDDEN','否']],true).replace('class="sub-table"','class="sub-table" style="display:none"')+'</div>'
}
const report=divRows(creditHeader,[['通识','4','0','2','2'],['专业基础','2','0','2','0'],['通识','2','0','0','2'],['合计','8','0','4','4']])+
 '<div class="mod-curriculum-system">'+courseList('通识','课程甲')+courseList('专业 基础','课程乙')+courseList('拓展','课程丙')+'</div>'
// The compact portal starts with two required controls. Its expand button
// keeps the same caption even after the third control becomes visible.
const compactPicks=['模拟院系','2026','[2026]模拟专业']
const compactResult=resultPath+'?compact'
function compactForm(){
 const fields=['上课院系','年级','专业'].map((name,i)=>`
   <div class="layui-form-item qz-required" ${i===2?'hidden':''}>
     <label class="layui-form-label">${name}</label>
     <div class="layui-input-block"><div class="layui-unselect layui-form-select">
       <div class="layui-select-title"><input type="text" readonly placeholder="请选择"></div>
       <dl><dd class="layui-select-tips layui-this" data-forbidden>请选择</dd><dd>${compactPicks[i]}</dd></dl>
     </div></div>
   </div>`).join('')
 return `<style>.layui-form-select dl{display:none}.layui-form-selected dl{display:block}</style>
   <div class="layui-form qz-search">${fields}
     <button id="run" type="button">查询</button><button data-forbidden type="reset">重置</button>
     <button id="expand" type="button">展开</button>
   </div>
   <iframe id="tabIframe" name="tabIframe" src=""></iframe>
   <script>
     const frame=document.querySelector('#tabIframe'), fields=document.querySelectorAll('.qz-required')
     document.querySelector('#expand').onclick=()=>{
       top.taps.push('expand')
       fields[2].hidden=!fields[2].hidden
     }
     fields.forEach((field,i)=>{
       const box=field.querySelector('.layui-form-select'),input=box.querySelector('input')
       input.onclick=()=>box.classList.add('layui-form-selected')
       box.querySelector('dd:last-child').onclick=e=>{
         if(!box.classList.contains('layui-form-selected'))top.taps.push('forbidden')
         top.taps.push(i)
         input.value=e.target.textContent
         box.classList.remove('layui-form-selected')
       }
     })
     document.querySelector('#run').onclick=()=>{
       if(frame!==document.querySelector('#tabIframe')||frame.getAttribute('src')||fields[2].hidden)top.taps.push('forbidden')
       top.taps.push('query');frame.src='${compactResult}'
     }
   </script>`
}
const compactHome=`<span data-forbidden>对比学业情况</span>
 <div class="right-search"><div class="qz-searchSelect">
   <div class="layui-select-title"><input type="text" id="xsSearch" placeholder="请选择"></div>
   <div id="matches" hidden><span data-forbidden>对比学业情况说明</span>
    <span id="exact">对比学业情况</span></div>
 </div></div>
 <script>
   document.querySelector('#xsSearch').oninput=e=>{
     if(e.target.value!=='对比学业情况')return
     top.taps.push('search');document.querySelector('#matches').hidden=false
   }
   document.querySelector('#exact').onclick=()=>{
     top.taps.push('open')
     const frame=document.createElement('iframe')
     frame.id='NEW_XSD_XJCJ_XJGL_XXWCQKLB';frame.src='${routes.comparison}'
     document.body.appendChild(frame)
   }
 </script>`
const compactCells=html=>html.replace(/<div class="list-td">([^<]*)<\/div>/g,
 '<div class="list-td is-pass"><div class="list-td-cell">$1</div></div>')
const compactReport='<div class="mod-curriculum-system">'+
 '<div class="mod-total-area"><div class="header-item"></div>'+
 compactCells(divRows(creditHeader,[['基础','3','3','0','0'],['合计','3','3','0','0']]))+'</div>'+
 '<div class="mod-item-detail box-shadow"><div class="header-content"><div class="header-content-title">课程体系：基础</div></div>'+
 compactCells(divRows(courseHeader,[['2026-2027-1','MOCK01','示例课','3','必修','理论','已修','88','FORBIDDEN','否']],true))+
 '</div></div>'
for(const engine of process.env.GK_ENGINE?[process.env.GK_ENGINE]:['chromium','webkit']){
 test(engine+' · 学籍毕业只读桥',async t=>{
  const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
  t.after(()=>browser.close())
  // WebKit on Windows can reject navigation before the mock handler runs
  // in offline mode. Stub all traffic and abort anything outside the fixture.
  const ctx=await browser.newContext({serviceWorkers:'block',offline:engine!=='webkit',locale:'zh-CN'})
  await ctx.route('**/*',route=>route.abort())
  const site=await ctx.newPage()
  const pages=new Map(),errors=[]
  await site.addInitScript(()=>{
   // One poll advances the synthetic school clock without real-time delays.
   Date.now=()=>top.tick
   window.tick=1000;window.taps=[]
   document.addEventListener('click',e=>{if(e.target.closest('[data-forbidden]'))top.taps.push('forbidden')},true)
  })
  site.on('pageerror',e=>errors.push(e.message))
  await site.route('**/*',r=>{
   const url=new URL(r.request().url())
   const key=url.pathname+url.search
   const body=pages.get(key)
   if(body==null||r.request().method()!=='GET')errors.push(key)
   return r.fulfill({body:'<!doctype html><meta charset="utf-8"><body>'+(body||'')+'</body>',contentType:'text/html;charset=utf-8'})
  })
  let ticket=0,phase
  async function open(kind,body,p=routes[kind],host=origin){
   ticket++;phase=kind
   pages.set(p,body+'<button type="button" data-forbidden>提交</button><button data-forbidden>确认</button>')
   await site.goto(host+p)
  }
  const taps=()=>site.evaluate(()=>window.taps)
  async function poll(opts={},max=20,advance=1400){
   let result
   for(let i=0;i<max;i++){
    result=await site.evaluate('window.tick+='+advance+';window.advance?.();'+script+'('+JSON.stringify({ticket,phase,...opts})+')')
    assert.doesNotMatch(JSON.stringify(result),/FORBIDDEN/)
    assert.ok(!(await taps()).includes('forbidden'))
    if(result.type!=='wait')break
    await site.waitForTimeout(15)
   }
   if(result.type==='study')assert.ok(S.valid(phase,result.data),JSON.stringify(result))
   return result
  }
  async function study(opts){
   const r=await poll(opts)
   assert.equal(r.type,'study',phase+' '+JSON.stringify(opts||{})+' '+JSON.stringify(await taps()))
   return r.data
  }
  const card=field('★姓名','FORBIDDEN')+field('学号','FORBIDDEN')+field('班级联系人','FORBIDDEN')+
   field('所属院系：','模拟院系')+field('* 专业名称：','基础学科','<input type="hidden" value="FORBIDDEN">')+
   field('班级','甲班')+field('在校状态','正常')+field('校区','请选择')+field('年级','2027')+
   '<div hidden>'+field('学院','FORBIDDEN')+'</div>'
  await t.test('学籍卡默认只返回末四位，显式授权才返回完整号码，毕业页和其他字段不带回账号',async()=>{
   for(const invalidName of ['身份证','密码','请填写姓名','手机号 13800000000']){
    await open('record',field('姓名',invalidName)+field('班级','合成班'))
    assert.deepEqual((await study()).rows,[{name:'班级',value:'合成班'}])
   }
   const profile=field('姓名','模拟同学')+field('学号','209912345678')+field('班级','合成班')+
    field('家长姓名','FORBIDDEN')+field('手机号','13800000000')+
    '<div hidden>'+field('学号','202699999999')+'</div>'
   await open('record',profile)
   const masked=await study()
   assert.deepEqual(masked.rows,[{name:'姓名',value:'模拟同学'},{name:'教务账号',value:'•••• 5678'},{name:'班级',value:'合成班'}])
   await open('record',profile)
   const result=await study({includeStudentNumber:true})
   assert.deepEqual(result.rows,[{name:'姓名',value:'模拟同学'},{name:'教务账号',value:'209912345678'},{name:'班级',value:'合成班'}])
   assert.doesNotMatch(JSON.stringify(result),/138000|20269999|家长/)
   assert.doesNotMatch(await site.evaluate(()=>window.__gkReadOnlySync.sig),/209912345678/)
   await open('graduation',profile)
   assert.deepEqual((await study({includeStudentNumber:true})).rows,[{name:'班级',value:'合成班'}])
   await open('record',field('姓名','张同学1234')+field('学号','13800000000')+field('专业','合成专业'))
   assert.deepEqual((await study()).rows,[{name:'专业',value:'合成专业'}])
   await open('record',profile+field('学号','209988887654'))
   assert.equal((await poll()).type,'invalid')
  })
  await t.test('只读取批准字段，不把相似名称、隐藏值、登录或错误来源当作学籍',async()=>{
   for(const kind of ['graduation','record']){
    await open(kind,card)
    assert.deepEqual((await study()).rows,[
     {name:'所属院系',value:'模拟院系'},{name:'专业名称',value:'基础学科'},{name:'班级',value:'甲班'},
     {name:'在校状态',value:'正常'},{name:'年级',value:'2027'}])
    assert.deepEqual(await taps(),[])
   }
   await open('record',card,routes.record+'Extra')
   assert.equal((await poll({},2)).type,'wait')
   await open('record',card,routes.record,'https://other.invalid')
   assert.equal((await poll({},2)).type,'wait')
   await open('record',card+'<input type=password>')
   assert.equal((await poll()).type,'login')
   await open('record',card+'<p>无访问权限 FORBIDDEN</p>')
   assert.equal((await poll()).type,'blocked')
   await open('record',field('入学日期',''))
   assert.ok((await study()).notice)
   await open('record',field('班级','甲班')+field('班级','乙班'))
   assert.equal((await poll()).type,'invalid')
   await open('graduation',card+'<span class="danger-text">毕业生信息核对时间未到 FORBIDDEN</span>')
   const closed=await study()
   assert.ok(closed.empty);assert.match(closed.notice,/核对时间/)
  })
  await t.test('Layui 分离表头只返回指定列，识别明确空表和查询时间',async()=>{
   const expected={
    verify:{name:'入学日期',status:'审核中',when:'2026-10-01'},
    status:{name:'转专业',before:'甲班 · 正常 · 是 · 甲院 · 专业甲',after:'乙班 · 在籍 · 是 · 乙院 · 专业乙 · 注册'},
    progress:{name:'待审',year:'2027',category:'全日制',when:'2027-06'}
   }
   for(const kind of Object.keys(expected)){
    await open(kind,table(kind,[values[kind]]))
    assert.deepEqual((await study()).rows,[expected[kind]])
    await open(kind,table(kind,[]))
    const none=await study();assert.ok(none.empty);assert.ok(none.notice)
   }
   await open('progress',table('progress',[])+'<div class="warmContex"><b>不是当前毕业届别或不在查询时间范围内 FORBIDDEN</b></div>')
   assert.equal((await study()).notice,'不属于当前毕业届别，或不在学校查询时间内。')
   await open('progress',table('progress',[['2029','全日制','','','FORBIDDEN']]))
   assert.match((await study()).notice,/暂未公布/)
   await open('verify',table('verify',[values.verify],heads.verify.replace('修改字段','修改字段说明')))
   assert.equal((await poll({},3)).type,'wait')
   await open('verify',table('verify',[values.verify]).replace('th data-field="f3"','th'))
   assert.equal((await poll()).type,'invalid')
   await open('verify',table('verify',[values.verify]).replace('td data-field="f3"','td data-field="f4"'))
   assert.equal((await poll()).type,'invalid')
  })
  await t.test('毕业结论四个固定分类、空结论、分页、末组无成绩列',async()=>{
   pages.set(tabPaths[0],table('conclusion',[values.conclusion],heads.conclusion,pager))
   pages.set(tabPaths[1],table('conclusion',[]))
   pages.set(tabPaths[2],table('conclusion',[values.conclusion]))
   pages.set(tabPaths[3],table('conclusion',[values.conclusion.slice(0,-2)],heads.conclusion.replace(' 总成绩 ','')))
   await open('conclusion',conclusions())
   const first=await study()
   assert.equal(first.verdict,'');assert.equal(first.degree,'');assert.equal(first.group,1)
   assert.equal(first.more,true);assert.equal(first.total,2);assert.equal(first.rows[0].name,'测试课程')
   const last=await study({page:1,seen:1,week:1})
   assert.equal(last.rows[0].name,'第二门课程');assert.equal(last.more,false)
   assert.deepEqual(await taps(),['next'])
   for(let week=2;week<=4;week++){
    await open('conclusion',conclusions('待审核','未审核'))
    const result=await study({week})
    assert.equal(result.group,week);assert.equal(result.verdict,'待审核');assert.equal(result.degree,'未审核')
    assert.deepEqual(await taps(),[week-1])
    if(week===2){assert.ok(result.empty);assert.ok(result.notice)}
    else assert.deepEqual(result.rows,[{name:'测试课程',code:'CS104',credit:'2',term:'2026-2027-1',group:'专业基础',score:week===3?'合格':'',attr:'选考',nature:'必修',hours:'32'}])
   }
   await open('conclusion',conclusions())
   assert.equal((await poll({week:5})).type,'invalid');assert.deepEqual(await taps(),[])
   await open('conclusion',conclusions().replace('应修未得学分课程','应修未得学分课程确认'))
   assert.equal((await poll({week:2},3)).type,'wait');assert.deepEqual(await taps(),[])
  })
  pages.set(resultPath+'?stale',divRows(creditHeader,[['FORBIDDEN','1','2','3','4']]))
  pages.set(resultPath,report)
  await t.test('联动筛选只重放准确标签，查询一次，不将重复体系归错组',async()=>{
   for(let step=0;step<4;step++){
    await open('comparison',controls())
    const picked=choices.slice(0,step)
    const r=await study({choices:picked})
    assert.equal(r.step,step);assert.deepEqual(r.choices,picked)
    if(step!==3){
     assert.deepEqual(r.rows,[{name:choices[step]}])
     assert.deepEqual(await taps(),[0,1,2].slice(0,step))
    }else{
     assert.deepEqual(await taps(),[0,1,2,'query'])
     assert.deepEqual(r.rows.map(r=>r.name),['通识','专业基础','通识','合计','通识 · 课程明细','拓展 · 课程明细'])
     assert.deepEqual(r.rows[1].courses,[{name:'课程乙',term:'2026-2027-1',code:'T002',credit:'2',attr:'必修',nature:'理论',status:'在读',score:'',degree:'否'}])
     assert.deepEqual(r.rows[3],{name:'合计',need:'8',got:'0',taking:'4',left:'4',status:'',courses:[]})
     assert.deepEqual(r.rows[0].courses,[]);assert.deepEqual(r.rows[2].courses,[])
     assert.equal(r.rows[4].courses[0].name,'课程甲');assert.equal(r.rows[4].got,'')
     assert.equal(r.rows[5].courses[0].name,'课程丙')
    }
   }
   const duplicate=resultPath+'?duplicate'
   pages.set(duplicate,report+
    '<div class="mod-curriculum-system">'+courseList('专业基础','课程丁')+courseList('','课程戊')+'</div>')
   await open('comparison',controls(duplicate))
   const dup=(await study({choices})).rows
   assert.deepEqual(dup[1].courses,[])
   assert.deepEqual(dup.filter(row=>row.name==='专业基础 · 课程明细').map(row=>row.courses[0].name),['课程乙','课程丁'])
   assert.equal(dup.at(-1).name,'课程明细')
   assert.deepEqual(dup.flatMap(row=>row.courses.map(c=>c.name)),['课程甲','课程乙','课程丙','课程丁','课程戊'])
   await open('comparison',controls().replace(choices[0],''))
   const none=await study({choices:[]});assert.ok(none.notice);assert.equal(none.empty,true)
  })
  await t.test('非法输入、过时选项、旧结果、不匹配路径和重复查询按钮均不能误报',async()=>{
   for(const list of [['<模拟院系>'],['a'.repeat(91)],['\n'],['第一个','第二个','第三个','第四个'],['模拟'],['未知院系'],[1],null]){
    await open('comparison',controls())
    assert.equal((await poll({choices:list})).type,'invalid')
    assert.deepEqual(await taps(),[])
   }
   await open('comparison',controls()+'<button type="button" data-forbidden>查询</button>')
   assert.equal((await poll({choices})).type,'invalid')
   assert.deepEqual(await taps(),[0,1,2])
   pages.set(resultPath+'Extra',report)
   for(const target of ['',resultPath+'Extra']){
    await open('comparison',controls(target))
    assert.equal((await poll({choices},12)).type,'wait')
    assert.deepEqual(await taps(),[0,1,2,'query'])
   }
  })
  await t.test('仅通过学籍业务菜单进入对应学校子页',async()=>{
   pages.set(routes.record,card)
   await open('record','<li class="menu-three" onclick="document.querySelector(\'iframe\').src=\''+routes.record+'\'"><span>学籍卡片查看</span></li><iframe></iframe>','/framework/xsMainV.htmlx')
   assert.equal((await study()).rows[0].value,'模拟院系')
  })
  // These pages deliberately change between polls. Never fetch the school
  // network, and never reuse a result associated with an earlier selection.
  await t.test('上级菜单展开时不点搜索框，iframe 后导航也按实际同源地址识别',async()=>{
   const path=routes.comparison
   pages.set(path,controls())
   const menu='<span class="menu-one-label" onclick="top.taps.push(1);group.hidden=false">学籍毕业</span>'+
    '<div hidden id="group"><div class="menu-two-label" onclick="top.taps.push(2);window.due=tick+510"><span>学业达成情况</span></div>'+
    '<li id="leaf" class="menu-three" style="display:none" onclick="top.taps.push(3);document.querySelector(\'iframe\').contentWindow.location.replace(\''+path+'\')"><span>对比学业情况</span></li></div>'+
    '<input id="xsSearch" onclick="top.taps.push(\'search\');window.due=0">'+
    '<iframe></iframe><script>window.advance=()=>{if(window.due&&tick>=due)leaf.style.display="block"}</script>'
   await open('comparison',menu,'/framework/xsMainV.htmlx')
   const r=await poll({choices:[]},32,200)
   assert.deepEqual(await taps(),[1,2,3])
   assert.equal(r.type,'study');assert.deepEqual(r.data.rows,[{name:choices[0]}])
  })
  await t.test('窄屏专业默认折叠，展开按钮不改名，空结果框按原节点导航',async()=>{
   pages.set(compactResult,compactReport)
   for(let step=0;step<=3;step++){
    await open('comparison',compactForm())
    const picked=compactPicks.slice(0,step)
    const r=await study({choices:picked})
    assert.deepEqual(r.choices,picked)
    assert.deepEqual((await taps()).filter(x=>x!=='expand'),[0,1,2,'query'].slice(0,step===3?4:step))
    assert.equal((await taps()).filter(x=>x==='expand').length,step>=2?1:0)
    if(step<3)assert.deepEqual(r.rows,[{name:compactPicks[step]}])
    else{
     assert.deepEqual(r.rows.map(x=>x.name),['基础','合计'])
     assert.deepEqual(r.rows[0].courses,[{name:'示例课',code:'MOCK01',credit:'3',attr:'必修',degree:'否',status:'已修',score:'88',nature:'理论',term:'2026-2027-1'}])
    }
   }
  })
  await t.test('861×547 首页搜索仅点准确结果，进入同源对比页再查询一次',async()=>{
   const original=site.viewportSize()
   try{
    await site.setViewportSize({width:861,height:547})
    pages.set(routes.comparison,compactForm());pages.set(compactResult,compactReport)
    await open('comparison',compactHome,'/framework/xsMainV.htmlx')
    const result=await poll({choices:compactPicks},55,450)
    assert.equal(result.type,'study',JSON.stringify(await taps()))
    assert.equal(result.data.rows[0].courses[0].score,'88')
    assert.deepEqual(await taps(),['search','open','expand',0,1,2,'query'])
   }finally{await site.setViewportSize(original)}
  })
  await t.test('不重复收起、不猜测同名展开按钮或同名搜索结果',async()=>{
   const form=compactForm()
   await open('comparison',form.replace(' hidden>','>'))
   assert.deepEqual((await study({choices:compactPicks.slice(0,2)})).rows,[{name:compactPicks[2]}])
   assert.deepEqual(await taps(),[0,1])
   await open('comparison',form.replace('fields[2].hidden=!fields[2].hidden',''))
   assert.equal((await poll({choices:compactPicks},15)).type,'wait')
   assert.equal((await taps()).filter(a=>a==='expand').length,1)
   assert.ok(!(await taps()).includes('query'))
   await open('comparison',form.replace('<button id="expand"','<button data-forbidden type="button">展开</button><button id="expand"'))
   assert.equal((await poll({choices:compactPicks})).type,'invalid')
   assert.deepEqual(await taps(),[])
   await open('comparison',compactHome.replace('情况说明','情况'),'/framework/xsMainV.htmlx')
   assert.equal((await poll({choices:[]})).type,'invalid')
   assert.deepEqual(await taps(),['search'])
  })
  await t.test('联动控件同一行排列，重绘下拉框，只读取对应字段并保留原选项',async()=>{
   const fields=['上课院系','年级','专业'].map((name,i)=>dropdown(name,i).replace('class="layui-form-item"','class="layui-inline"'))
   await open('comparison','<div class="layui-form-item">'+fields.join('')+'</div>')
   assert.deepEqual((await study({choices:[]})).rows,[{name:choices[0]}])
   await open('comparison',controls()+'<script>const input=document.querySelector(".layui-select-title input");input.addEventListener("click",function(){const box=this.closest(".layui-form-select"),copy=box.cloneNode(true);copy.querySelector("dl").style.display="none";box.replaceWith(copy)},{once:true})</script>')
   const r=await poll({choices:choices.slice(0,1)},30,270)
   assert.equal(r.type,'study');assert.deepEqual(r.data.rows,[{name:choices[1]}])
   assert.deepEqual(await taps(),[0])
  })
  await t.test('父项变化期间不能把旧列表当作新选项，也不在联动仍未完成时触发查询',async()=>{
   const replay='<script>const fields=document.querySelectorAll(".layui-form-select"),pending=[];'+
    'for(let i=0;i<2;i++){const parent=fields[i],child=fields[i+1],entry=child.querySelector("dd:last-child");'+
    'const fresh=entry.cloneNode(true);entry.textContent=i?"旧专业":"2024";'+
    'parent.addEventListener("click",e=>{if(e.target.tagName!=="DD")return;const at=tick+1680;pending.push(()=>{if(tick<at)return true;entry.replaceWith(fresh);return false})})}'+
    'window.advance=()=>{for(let i=pending.length-1;i>=0;i--)if(!pending[i]())pending.splice(i,1)};</script>'
   for(let i=1;i<=3;i++){
    await open('comparison',controls()+replay)
    const r=await poll({choices:choices.slice(0,i)},65,230)
    assert.equal(r.type,'study','step '+i)
    if(i<3)assert.deepEqual(r.data.rows,[{name:choices[i]}])
    else assert.equal(r.data.rows.find(x=>x.name==='合计').need,'8')
    assert.deepEqual(await taps(),[0,1,2,'query'].slice(0,i===3?4:i))
   }
  })
  await t.test('原生下拉框按标签联动，禁用的旧项与延迟挂载期间不误报，不选默认项',async()=>{
   const form='<select data-forbidden><option>FORBIDDEN</option></select>'+
    ['学院','入学年级','专业名称'].map((name,i)=>'<label for="field'+i+'">＊'+name+'：</label>'+
     '<select id="field'+i+'" '+(i?'disabled':'')+'><option>请选择'+name+'</option>'+
     '<optgroup disabled><option>FORBIDDEN</option></optgroup>'+(i?'<option>旧项</option>':'')+'</select>').join('')+
    '<input type="button" value="查 询" id="run"><iframe name="tabIframe"></iframe>'+
    '<script>const labels='+JSON.stringify(choices)+',fields=labels.map((_,i)=>document.getElementById("field"+i)),'+
    'jobs=[];function load(i){jobs.push({i,at:tick+3000})}load(0);'+
    'window.advance=()=>{while(jobs.length&&tick>=jobs[0].at){const {i}=jobs.shift(),field=fields[i];'+
    'field.length=1;field.add(new Option(labels[i],"school-"+i));field.disabled=false}};'+
    'for(const [i,field] of fields.entries())field.onchange=()=>{top.taps.push(field.value);if(i<2)load(i+1)};'+
    'run.onclick=()=>{top.taps.push("query");document.querySelector("iframe").src="'+resultPath+'";fields.forEach(n=>n.remove())}</script>'
   for(let i=0;i<=3;i++){
    await open('comparison',form)
    const r=await poll({choices:choices.slice(0,i)},48,480)
    assert.equal(r.type,'study',JSON.stringify(await taps()))
    if(i<3)assert.deepEqual(r.data.rows,[{name:choices[i]}])
    else assert.equal(r.data.rows.find(n=>n.name==='合计').need,'8')
    assert.deepEqual(await taps(),['school-0','school-1','school-2','query'].slice(0,i===3?4:i))
   }
   await open('comparison',form)
   assert.deepEqual(await poll({choices:[choices[0],'已失效']},42,480),{type:'invalid',reselect:1})
   assert.deepEqual(await taps(),['school-0'])
  })
  await t.test('展开后才加载选项，隐藏 select 有标签时也只点击真实可见的 dd',async()=>{
   const form=controls().replace('上课院系','院系')+'<script>'+
    'const field=document.querySelector(".layui-form-select"),list=field.querySelector("dl"),dd=list.lastElementChild;dd.remove();'+
    'field.querySelector("input").addEventListener("click",()=>{top.taps.push("show");window.due=tick+3700});'+
    'window.advance=()=>{if(window.due&&tick>=due){list.append(dd);due=0}}</script>'
   await open('comparison',form)
   assert.deepEqual((await poll({choices:[]},24,300)).data.rows,[{name:choices[0]}])
   assert.deepEqual(await taps(),['show'])
   const paired=form.replace('</label>','</label><select hidden data-forbidden><option>请选择</option><option>'+choices[0]+'</option></select>')
   await open('comparison',paired)
   assert.deepEqual((await study({choices:[]})).rows,[{name:choices[0]}]);assert.deepEqual(await taps(),[])
   await open('comparison',paired)
   assert.deepEqual((await poll({choices:choices.slice(0,1)},40,300)).data.rows,[{name:choices[1]}])
   assert.deepEqual(await taps(),['show',0])
   await open('comparison',form+dropdown('学院',0))
   assert.equal((await poll({choices:[]})).type,'invalid');assert.deepEqual(await taps(),[])
  })
  await t.test('报表仅有表头时继续等候，选项缺失、登录中断和无数据分别返回',async()=>{
   const partial=resultPath+'?partial',login=resultPath+'?login',empty=resultPath+'?empty'
   const detail=divRows('课程名称 修读状态 课程代码 学分 备注',[['模拟课程','已修','SIM01','3','FORBIDDEN']],true)
   const ready=divRows('课程体系 应修学分 已修读学分 在修学分 未修学分',[['模拟体系','3','3','0','0']])+
    '<div class="mod-curriculum-system"><div class="mod-item-detail"><div class="header-content-title">模拟体系</div><section>'+detail+'</section></div></div>'
   pages.set(partial,divRows(creditHeader,[])+'<script>const due=top.tick+3400;top.advance=()=>{if(top.tick>=due){document.body.innerHTML='+JSON.stringify(ready)+';top.advance=null}}</script>')
   pages.set(login,'<input type="password">')
   pages.set(empty,'<div class="layui-none">未查询到相关记录</div>')
   await open('comparison',controls(partial))
   const result=await poll({choices},60,490)
   assert.equal(result.type,'study')
   assert.deepEqual(result.data.rows[0].courses,[{name:'模拟课程',code:'SIM01',credit:'3',status:'已修',attr:'',degree:'',term:'',score:'',nature:''}])
   await open('comparison',controls(login))
   assert.equal((await poll({choices})).type,'login')
   await open('comparison',controls(empty))
   const none=await study({choices});assert.equal(none.empty,true);assert.equal(none.step,3)
   assert.deepEqual(await taps(),[0,1,2,'query'])
  })
  await t.test('汇总和明细分批填充，保留同名汇总、无匹配明细，跳过只有表头的空组',async()=>{
   const target=resultPath+'?staged'
   const totals=[['重名课','1','1','0','0'],['重名课','2','1','0','1'],['基础课','3','2','0','1'],
    ['核心课','4','3','0','1'],['限定课','5','4','0','1'],['合计','15','11','0','4']]
   const groups=['重名课','选读课','基础课','核心课','限定课','','模拟计划外']
   const cards=groups.map((name,i)=>{
    const title=i===6?name+':':'课程体系：'+name
    const rows=name?[['2026-2027-1','DEMO'+i,'模拟课程'+i,'1','必修','理论','已修','86','FORBIDDEN','否']]:[]
    return '<div class="mod-item-detail box-shadow"><div class="header-content"><div class="header-content-title">'+
     title+'</div>'+(i===6?'':'<div class="header-content-area"></div>')+'</div>'+compactCells(divRows(courseHeader,rows,true))+'</div>'
   }).join('')
   // Keep the same frame, cards and rows. Each stage lasts less than the
   // grace period, while the total render takes substantially longer.
   pages.set(target,'<div class="mod-curriculum-system"><div class="mod-total-area">'+
    compactCells(divRows(creditHeader,totals))+'</div>'+cards+'</div>'+`<script>
     const detach=(selector,n)=>{
       const parent=document.querySelector(selector),cells=Array.from(parent.children).slice(n)
       cells.forEach(cell=>cell.remove())
       return ()=>parent.append(...cells)
     }
     const blank=selector=>{
       const node=document.querySelector(selector),text=node.textContent
       node.textContent=''
       return ()=>{node.textContent=text}
     }
     const fill=[detach('.list-header-tr',2),detach('.total-list .list-tr',2),
       blank('.total-list .list-tr .list-td-cell'),detach('.sub-table-header-tr',5),
       detach('.sub-table .list-tr',7),blank('.sub-table .list-tr .list-td:nth-child(3) .list-td-cell')]
     let due=top.tick+1350
     top.advance=()=>{
       if(top.tick<due)return
       fill.shift()()
       due+=1350
       if(!fill.length)top.advance=null
     }
   </script>`)
   await open('comparison',controls(target))
   const result=await poll({choices},80,450)
   assert.equal(result.type,'study')
   const rows=result.data.rows
   assert.deepEqual(rows.slice(0,6).map(r=>[r.name,r.need,r.got,r.taking,r.left]),totals)
   assert.deepEqual(rows.slice(6).map(r=>[r.name,r.need,r.got,r.taking,r.left]),
    ['重名课','选读课','模拟计划外'].map(title=>[title+' · 课程明细','','','','']))
   assert.deepEqual(rows.map(r=>r.courses.map(c=>c.name)),[[],[],['模拟课程2'],['模拟课程3'],['模拟课程4'],[],
    ['模拟课程0'],['模拟课程1'],['模拟课程6']])
   assert.deepEqual(rows[6].courses[0],{name:'模拟课程0',code:'DEMO0',credit:'1',status:'已修',attr:'必修',
    degree:'否',term:'2026-2027-1',score:'86',nature:'理论'})
   assert.deepEqual(await taps(),[0,1,2,'query'])
  })
  await t.test('明细先于汇总行到达时，等候汇总后再按名称匹配',async()=>{
   const target=resultPath+'?detailsFirst'
   pages.set(target,compactReport+`<script>
     const list=document.querySelector('.total-list'),lines=Array.from(list.querySelectorAll('.list-tr'))
     lines.forEach(line=>line.remove())
     const due=top.tick+1800
     top.advance=()=>{if(top.tick>=due){list.append(...lines);top.advance=null}}
   </script>`)
   await open('comparison',controls(target))
   const result=await poll({choices},50,450)
   assert.equal(result.type,'study')
   assert.deepEqual(result.data.rows.map(r=>[r.name,r.need,r.courses.map(c=>c.name)]),[['基础','3',['示例课']],['合计','3',[]]])
   assert.deepEqual(await taps(),[0,1,2,'query'])
  })
  await t.test('报表持续缺列、表头重复或课程名称空白时，短暂等候后拒绝整个结果',async()=>{
   const target=resultPath+'?malformed'
   for(const body of [compactReport.replace('正修读学分','已修学分'),compactReport.replace('修读情况','备注'),
    compactReport.replace('示例课',''),divRows(creditHeader,[['模拟体系','3']])]){
    pages.set(target,body+'<script>top.reportAt=top.tick</script>')
    await open('comparison',controls(target))
    assert.equal((await poll({choices},50,450)).type,'invalid')
    const elapsed=await site.evaluate(()=>tick-reportAt)
    assert.ok(elapsed>=2600&&elapsed<5000,'报告稳定判断耗时 '+elapsed)
    assert.deepEqual(await taps(),[0,1,2,'query'])
   }
  })
  await t.test('报表保留同一 iframe 与外层节点时，仅接收查询后替换的新行',async()=>{
   const replace='<script>const query=document.querySelector("button[type=button]:not([data-forbidden])");query.addEventListener("click",()=>{const root=document.querySelector("iframe").contentDocument,box=root.querySelector(".total-list");box.innerHTML='+JSON.stringify(divRows(creditHeader,[['合计','9','1','2','6']]))+'.replace(/^<div class="total-list">|<\\/div>$/g,"")})</script>'
   await open('comparison',controls('')+replace)
   const r=await study({choices})
   assert.deepEqual(r.rows.map(x=>x.need),['9']);assert.deepEqual(await taps(),[0,1,2,'query'])
  })
  assert.deepEqual(errors,[])
 })
}
