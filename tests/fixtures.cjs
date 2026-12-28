'use strict'
// All course names and teachers are invented. Only the in-memory test router
// sees these paths. The production bundle contains neither fixtures nor a login.
const base='https://jwx.dgut.edu.cn'
const course=base+'/xskb/xskb_list.do'
const home=base+'/framework/xsMainV.htmlx'
const term='2026-2027-1'
const doc=(body,title='教务页面')=>`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`
const list=(name,w,part,room,teacher='甲老师')=>`<li>${name}<br>老师：${teacher}；时间：${w}周[${part}节]；地点：${room}</li>`
const timetable=(partial=false)=>doc(`
 <input readonly type="text" placeholder="请选择" value="${term}">
 <input id="weeks" class="layui-input layui-unselect" type="text" readonly placeholder="(全部)" value="">
 <button onclick="window.queried=true">查询</button>
 <table><thead><tr>${['节次','星期一','星期二','星期三','星期四','星期五','星期六','星期日'].map(n=>`<th>${n}</th>`).join('')}</tr></thead>
 <tbody>
 <tr><td>第1节</td><td rowspan="2"><ul>${list('声音基础','1-20','1-2','7号楼(7B-207)')}</ul></td><td></td><td></td><td><ul>${list('传播心理学','1-20','1-2','6A-305','乙老师')}</ul></td><td></td><td></td><td></td></tr>
 <tr><td>第2节</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
 <tr><td>第3节</td><td></td><td>${list('新闻写作','1-20','3-4','6D-406','丁老师')}</td><td>${list('色彩构成','1-20','3-4','6A-311','乙老师')}</td><td></td><td>${list('大学英语','1-20','3-4','6C-201','丙老师')}</td><td></td><td></td></tr>
 <tr><td>第5节</td><td>${list('数字影像','1-20','5-8','摄影棚','郑老师')}</td><td></td><td>${list('摄影实践','1-20','5-7','实验室','陈老师')}</td><td>${list('文学赏析','1-20','5-6','6A-105','张老师')}</td><td>${list('短片策划','1-20','5-8','6A-105','陈老师')}</td><td></td><td></td></tr>
 <tr><td>第9节</td><td></td><td>${list('形体训练','1-20','9-10','体育馆','周老师')}</td><td></td><td>${partial?'无法辨认':list('纪录片创作','1-20','9-11','7A-302','郑老师')}</td><td></td><td></td><td></td></tr>
 </tbody></table>`, '学期理论课表')
const detail=base+'/xskb/xskb_ttkmx.do'
const portal=doc(`
 <input type="text" id="xsSearch" placeholder="请选择">
 <div class="menu-one-label" onclick="document.querySelector('#groups').hidden=false"><span>培养服务</span></div>
 <div id="groups" hidden>
 <div class="menu-two-label" onclick="document.getElementById('theory').hidden=false"><span>我的课表</span></div>
 <ul id="theory" hidden><li class="menu-three" onclick="openPane('/xskb/xskb_list.do','学期理论课表')"><span>学期理论课表</span></li></ul>
 <div class="menu-two-label" onclick="document.getElementById('daily').hidden=false"><span>日常管理</span></div>
 <ul id="daily" hidden><li class="menu-three" onclick="openPane('/xskb/xskb_ttkmx.do','调停课查询')"><span>调停课查询</span></li></ul>
 </div>
 <iframe id="detail" hidden></iframe>
 <script>function openPane(route,label){const pane=document.getElementById('detail');pane.src=route;pane.title=label;pane.hidden=false}</script>
`,'莞工教务')
const wrapper=doc(`<iframe id="Iframe1" src="/xskb/xskb_list.do?fixture=inner"></iframe>`,'学期理论课表')
const titles=['序号','课程编号','课程名称','上课教师','上课班级','课程开课单位','调课类型','上课周次','调前时间','调前地点','调整周次','调后周次','调后时间','调后地点','调课方式','状态']
function coded(id,name,teacher,kind,all,time,room,from,to,next,newRoom,status='通过'){
 return [String(id),'X'+id,name,teacher,'示例班','示例学院',kind,all,time,room,from,to,next,newRoom,'个人调课',status]
}
const changeA=coded(1,'声音基础','甲老师','部分调课','1-20','10102','7B-207','4','4','50506','6C-302')
const changeB=coded(2,'色彩构成','乙老师','部分停课','1-20','30304','6A-311','4','','','')
const tr=row=>`<tr>${row.map(s=>`<td><div>${s}</div></td>`).join('')}</tr>`
const changes=(mode='two')=>doc(`
 <input readonly type="text" placeholder="请选择" value="${term}">
 <button>查询</button>
 <div class="layui-table-view layui-table-view-1 layui-form layui-border-box">
 <div class="layui-table-box"><div class="layui-table-header"><table class="layui-table"><thead>
 <tr>${[...titles,''].map(s=>`<th><div>${s}</div></th>`).join('')}</tr></thead></table></div>
 <div class="layui-table-body layui-table-main">
 ${mode==='empty'?'<div class="qz-table-empty"><div>未查询到相关数据</div></div>':
 `<table class="layui-table"><tbody id="rows">${tr(changeA)}</tbody></table>`}
 </div>
 <div class="layui-table-fixed layui-table-fixed-l"><div class="layui-table-header"><table><thead><tr><th>序号</th></tr></thead></table></div><div class="layui-table-body"><table><tr><td>1</td></tr></table></div></div>
 </div>
 ${mode==='two'?`<div class="layui-laypage">共 2 条<button class="layui-laypage-next" onclick="document.getElementById('rows').innerHTML='${tr(changeB)}';this.disabled=true;this.className='layui-laypage-next layui-disabled'">下一页</button></div>`:mode==='partial'?'<div class="layui-laypage">共 2 条</div>':''}
 </div>`, '调停课查询')
// Cold starts and reloads open the dashboard. Exercise the same native
// command as the dock before running the existing timetable contracts.
async function enterTable(page,key,demo=true){
 const assert=require('node:assert/strict')
 await page.waitForFunction(key=>!!window[key]?.tab,key,{polling:50,timeout:9000})
 const initial=await page.evaluate(key=>window[key],key)
 assert.ok(!initial.fault)
 assert.equal(initial.tab,'agenda')
 const h=initial.home
 assert.ok(h&&h.greeting&&typeof h.term==='string'&&typeof h.weekLabel==='string')
 assert.equal(h.demo,demo)
 assert.equal(h.expanded,false)
 assert.ok(h.hero?.state&&h.hero.action)
 assert.deepEqual(h.metrics.map(m=>m.id),['today','exam','credits','gpa'])
 assert.ok(h.metrics.every(m=>m.action&&m.glyph&&m.symbol))
 assert.ok(Array.isArray(h.timeline))
 assert.ok(!initial.rows.some(r=>r.type==='agendaSlot'||r.choices?.some(c=>c.action==='filter:courses')))
 if(demo){
  assert.equal(h.hero.state,'login')
  assert.deepEqual(h.timeline,[])
  assert.deepEqual(h.metrics.map(m=>m.value),['—','—','—','—'],'no invented courses, exams or grades')
 }
 await page.evaluate(()=>window.gkNativeEvent(['do','tab:table','']))
 await page.waitForFunction(key=>window[key]?.tab==='table'&&!!window[key]?.week,key,{polling:50,timeout:9000})
 assert.equal(await page.evaluate(key=>window[key].week.demo,key),demo)
}
// The WebKit wrapper forwards dock actions to gkNativeTab when the DOM
// navigation is hidden. Ordinary web installs click the visible tab.
async function enterDomTable(page,demo=true){
 const assert=require('node:assert/strict')
 const active=()=>page.locator('#tabs [aria-current="page"]').getAttribute('data-a')
 assert.equal(await active(),'tab:agenda')
 assert.equal(await page.locator('#main.tableScreen').count(),0)
 assert.ok(await page.locator('#main [data-a="homePlans"]').isVisible())
 if(demo)assert.ok(await page.locator('#main [data-a="syncNow"]').first().isVisible())
 const table=page.locator('#tabs [data-a="tab:table"]')
 if(await table.isVisible())await table.click()
 else await page.evaluate(()=>window.gkNativeTab('table'))
 assert.equal(await active(),'tab:table')
 assert.ok(await page.locator('#main.tableScreen').isVisible())
}
module.exports={base,course,home,term,doc,timetable,portal,changes,wrapper,detail,titles,coded,changeA,changeB,enterTable,enterDomTable}
