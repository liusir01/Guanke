'use strict'
// These are fabricated test documents. No calls to the university are made.
const {doc,term}=require('./fixtures.cjs')
const routes={
 grade:['考试成绩','我的成绩','课程成绩查询','/kscj/cjcx_frm'],
 exam:['考试成绩','我的考试','考试安排查询','/xsks/xsksap_query'],
 attendance:['培养服务','日常管理','学生考勤查询','/kqgl/xskq_list.do'],
 completion:['学籍毕业','学业达成情况','学业完成情况','/xxwcqk/xxwcqk_idxOntx.do'],
 classroom:['培养服务','日常管理','教室使用情况','/kbxx/jsjy_query']
}
function portal(k){
 const [root,section,topic,path]=routes[k]
 return doc('<div class="menu-one-label" onclick="sub.hidden=false"><span>'+root+'</span></div>'+
 '<div id="sub" hidden><div class="menu-two-label" onclick="items.hidden=false"><span>'+section+'</span></div>'+
 '<ul id="items" hidden><li class="menu-three" onclick="viewPane.hidden=false;viewPane.src=\''+path+'\'"><span>'+topic+'</span></li></ul></div>'+
 '<iframe id="viewPane" hidden></iframe>')
}
const heads={
 grade:['序号','开课学期','课程编号','课程名称','成绩','成绩标识','学分','绩点','课程属性','课程性质','开课单位'],
 exam:['考试校区','考试时间','考场','课程编号','课程名称','座位号','准考证号','考试场次','备注','操作'],
 attendance:['课程名称','课程编号','学年学期','周次','星期','节次','考勤结果','学时/次数','考勤人','考勤时间']
}
const entries={
 grade:[[1,term,'G101','光影原理','89','','3','3.6','必修','通识','FORBIDDEN'],[2,'2025-2026-2','G102','建筑与摄影','优','','1','','选修','通识','FORBIDDEN'],[3,term,'G103','海洋文化','79','','1','2.6','选修','通识','FORBIDDEN']],
 exam:[['松山湖','2026-12-30 08:30 - 10:30','模拟考场','G101','光影原理','17','FORBIDDEN','第一场','请提前到场','FORBIDDEN']],
 attendance:Array.from({length:24},(_,i)=>[i%2?'光影原理':'海洋文化','G'+i,term,''+(1+(i%12)),i%2?'三':'五','1-2',i===1?'请假':'出勤','2','FORBIDDEN','2026-09-10 09:00'])
}
const termInput='<input readonly type="text" value="'+term+'">'
const scoreRoute='/kscj/pscj_list.do'
function components(mode='normal'){
 const keys=['cjxm4','cjxm4bl','cjxm3','cjxm3bl','cjxm2','cjxm2bl','cjxm1','cjxm1bl','zcj']
 const labels=['技能成绩','技能成绩比例','平时成绩','平时成绩比例','期中成绩','期中成绩比例','期末成绩','期末成绩比例','总成绩']
 const values=['','0%','93','50%','0','0%','85','50%',mode==='mismatch'?'70':'89']
 return doc('<div class="layui-table-view"><div class="layui-table-box"><div class="layui-table-header"><table><tr>'+keys.map((k,i)=>'<th data-field="'+k+'">'+labels[i]+'</th>').join('')+'</tr></table></div><div class="layui-table-main"><table><tbody><tr>'+keys.map((k,i)=>'<td data-field="'+k+'">'+values[i]+'</td>').join('')+'</tr></tbody></table></div></div></div>')
}
function list(k,mode){
 const key=i=>k==='grade'&&i===4?'zcjstr':'col'+i
 const header=heads[k].map((t,i)=>'<th data-field="'+key(i)+'">'+t+'</th>').join('')+'<th></th>'
 const long=k==='grade'&&['long','mismatch','nodetail'].includes(mode)
 const per=k==='grade'&&!long?2:20,records=mode==='empty'?[]:long?Array.from({length:29},(_,i)=>[i+1,term,'G'+(700+i),'模拟课程'+(i+1),'89','','2','3.5','必修','学科基础','FORBIDDEN']):entries[k]
 const total=records.length+(mode==='partial'?1:0)
 const data=records.map(row=>'<tr>'+row.map((c,i)=>'<td data-field="'+key(i)+'">'+(long&&i===4&&mode!=='nodetail'?'<a onclick="openParts()">'+c+'</a>':c)+'</td>').join('')+'</tr>')
 const body='<table><tbody id="tbody"></tbody></table><div class="qz-table-empty" id="empty">未查询到相关数据</div>'
 return doc((k==='grade'?'<input readonly placeholder="全部学期">':termInput)+'<button onclick="ask()">查询</button>'+
 '<div class="layui-table-view"><div class="layui-table-box"><div class="layui-table-header"><table><tr>'+header+'</tr></table></div>'+
 '<div class="layui-table-body layui-table-main">'+body+'</div>'+
 '<div class="layui-table-fixed"><div class="layui-table-header"><table><tr><th>序号</th></tr></table></div><table><tr><td>FORBIDDEN</td></tr></table></div></div>'+
 '<div class="layui-laypage"><span class="layui-laypage-count">共 '+total+' 条</span><span class="layui-laypage-curr" id="curr">1</span>'+
 '<button class="layui-laypage-next" id="advance" onclick="draw(+curr.innerText+1)">下一页</button></div></div>'+
 '<script>function openParts(){let f=top.document.createElement("iframe");f.src="/kscj/pscj_list.do";top.document.body.append(f)}let rows='+JSON.stringify(data)+';let per='+per+'; function draw(n){tbody.innerHTML=rows.slice((n-1)*per,n*per).join("");curr.innerText=n;advance.disabled=n*per>=rows.length;empty.hidden=!!rows.length}function ask(){setTimeout(()=>draw(1),80)}'+(k==='grade'?'':'draw(1)')+'</script>')
}
const moduleDetail='/xxwcqk/xxwcqkOnkctx.do'
const modules=doc('<div class="mod-curriculum-system">'+['通识基础','学科拓展'].map((v,i)=>'<div class="mod-item-detail"><div class="header-content"><div class="header-content-title"><span class="header-title-text">课程体系 :</span>'+v+'</div>'+
 '<div class="study-info"><label class="study-info-label">学分要求 : 12.0</label></div><div class="study-numbers">已修<span class="study-number">'+(i?6:12)+'</span>还需<span class="study-number">'+(i?6:0)+'</span></div>'+
 '<span class="result-tag-text">'+(i?'未通过':'通过')+'</span></div>'+
 '<div class="sub-table"><div class="sub-table-header-tr"><div>课程名称</div><div>修读学期</div><div>修读情况</div><div>课程成绩</div></div>'+
 '<div class="list-tr"><div>'+(i?'素描基础':'光影原理')+'</div><div>'+term+'</div><div>已修</div><div>FORBIDDEN</div></div></div></div>').join('')+'</div>')
function rooms(){
 const left=['南楼 A','北楼 B','东楼 C','西楼 D'].map(name=>'<tr><td>'+name+'</td><td>普通教室</td><td>(90/45)</td></tr>').join('')
 const hd=[...'一二三四五六日'].map(x=>'<th>星期'+x+'</th>').join('')
 const slots=['01<br>02','03<br>04','05<br>06','07<br>08','09<br>10','11'].map(x=>'<th>'+x+'</th>').join('').repeat(7)
 const checks=Array.from({length:20},(_,i)=>'<label><input type="checkbox" hidden><span style="display:inline-block;width:10px;height:10px" onclick="this.classList.toggle(\'layui-form-checked\')" class="layui-form-checkbox '+(i===16?'layui-form-checked':'')+'"></span><i>'+(i+1)+'</i></label>').join('')
 const rows=['','<iconpark-icon name="shangke"></iconpark-icon>','<span class="y-icon"></span>','<i></i>'].map((mark,i)=>'<tr>'+('<td><div>'+mark+'</div></td>').repeat(42)+'</tr>')
 return doc(termInput+'<div class="button-zc">'+checks+'</div><button onclick="refresh()">查询</button>'+
 '<div class="search-content-tableHeader"><table><tr>'+hd+'</tr><tr>'+slots+'</tr></table></div>'+
 '<div class="search-content-tableLeft"><table>'+left+'</table></div><div class="search-content-tableBody"><table><tbody id="grid">'+rows.join('')+'</tbody></table></div>'+
 '<script>function refresh(){grid.innerHTML='+JSON.stringify(rows.reverse().join(''))+'}</script>')
}
function page(k,mode='normal'){
 if(k==='classroom')return rooms()
 if(k==='completion')return doc('<iframe src="'+moduleDetail+'"></iframe>')
 return list(k,mode)
}
module.exports={routes,portal,moduleDetail,modules,page,scoreRoute,components}
