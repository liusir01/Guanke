(function schoolSync(options){
 'use strict'
 const origin='https://jwx.dgut.edu.cn',home='/framework/xsMainV.htmlx',schedule='/xskb/xskb_list.do'
 const wait={type:'wait'}
 // The allowed query routes and labels are intentionally fixed. Never take a
 // URL, selector, or script from the local UI, the network, or an imported file.
 const pages={
  record:['学籍毕业','学籍管理','学籍卡片查看','/grxx/xsxx'],
  verify:['学籍毕业','学籍管理','学生信息核对','/xsxj/xjxxgl.do'],
  status:['学籍毕业','学籍管理','学籍异动信息','/xsxj/xsydxx.do'],
  comparison:['学籍毕业','学业达成情况','对比学业情况','/xxwcqk/xxwcqk_idxonlb.do'],
  graduation:['学籍毕业','毕业管理','毕业生信息核对','/bygl/bysxx'],
  conclusion:['学籍毕业','毕业管理','毕业结论查看','/bygl/bygl_ckxslist'],
  progress:['学籍毕业','毕业管理','毕业情况查询','/xxwcqk/byqkcx.do'],
  plan:['培养服务','培养方案','教学执行计划','/pyfa/pyfa_query'],
  result:['培养服务','选课管理','选课结果确认','/xsxkqr/xsxkqrlist'],
  inclass:['考试成绩','我的考试','随堂考试查询','/xsks/xsstk_query'],
  level:['考试成绩','我的成绩','等级考试成绩','/kscj/djkscj_list'],
  teach:['培养服务','日常管理','授课安排查询','/xkgl/skjhquery.do'],
  cal:['我的桌面','教学日历','教学日历查询','/jxzl/jxzl_query'],
  list:['培养服务','我的课表','课表列表查询','/kbcx/kbxxmain'],
  grade:['考试成绩','我的成绩','课程成绩查询','/kscj/cjcx_frm'],
  exam:['考试成绩','我的考试','考试安排查询','/xsks/xsksap_query'],
  attendance:['培养服务','日常管理','学生考勤查询','/kqgl/xskq_list.do'],
  completion:['学籍毕业','学业达成情况','学业完成情况','/xxwcqk/xxwcqk_idxontx.do'],
  classroom:['培养服务','日常管理','教室使用情况','/kbxx/jsjy_query']
 }
 const choice=options&&Object.prototype.hasOwnProperty.call(pages,options.phase)?pages[options.phase]:null
 if(location.origin!==origin||!options||!choice&&!['course','changes'].includes(options.phase))return wait
 // A timetable captured inside the portal and its follow-up report must
 // belong to one live portal document. No account details or cookies are read.
 if(options.phase==='changes'&&options.bound&&
   (location.pathname!==home||window.__gkCourseTicket!==options.ticket))return {type:'session'}
 const visible=n=>!!n&&!!n.getClientRects().length&&!n.closest('[hidden],[aria-hidden="true"]')&&n.ownerDocument.defaultView.getComputedStyle(n).visibility!=='hidden'
 const find=(doc,q)=>Array.from(doc.querySelectorAll(q)).filter(visible)
 const label=e=>(e?.innerText||'').trim().replace(/\s+/g,'')
 const clean=s=>s.replace(/[\r\n\t]+/g,' ').trim()
 const termRE=/20\d{2}\s*[-—~至]\s*20\d{2}(?:学年度?)?\s*[-_/第]?\s*[12一二春秋](?:季)?(?:学期)?/
 const allRE=/^[（(]?(?:全部|全部周次|所有周|所有周次|全学期|全部教学周|所有|全部周)[）)]?$/
 const readable=doc=>find(doc,'input[readonly][type=text],input[readonly]:not([type]),select:not([multiple]),input[placeholder*="周次"][type=text],input[placeholder*="学期"][type=text],.select2-selection__rendered,.el-select__selected-item,.ant-select-selection-item')
 const value=e=>(e.tagName==='SELECT'?e.selectedOptions[0]?.textContent||'':e.tagName==='INPUT'?(e.value||e.placeholder||''):label(e)).replace(/\s+/g,'')
 function getTerm(doc,fields){
  const s=fields.map(value).find(x=>termRE.test(x))
  if(s)return s.match(termRE)[0]
  const matches=[...new Set((doc.body?.innerText||'').match(new RegExp(termRE,'g'))||[])]
  return matches.length===1?matches[0]:''
 }
 function click(el){
  if(!visible(el)||el.disabled||el.getAttribute('aria-disabled')==='true'||el.closest('[disabled],.disabled,.layui-disabled,.is-disabled,[aria-disabled=true]'))return false
  if(el.tagName==='A'&&el.href&&/^https?:/.test(el.href)&&new URL(el.href).origin!==origin)return false
  el.click();return true
 }
 function query(doc){
  const q=find(doc,'button,a,[role=button],input[type=button],input[type=submit]').filter(x=>/^查\s*询$/.test(x.tagName==='INPUT'?x.value:label(x).replace(/[\uE000-\uF8FF]/g,'')))
  return q.length===1&&click(q[0])
 }
 function chooseWeek(doc,fields,mem){
  const all=fields.find(e=>allRE.test(value(e)))
  const control=fields.find(e=>/^(?:第)?\d{1,2}\s*周(?:次)?$/.test(value(e))||/周次|教学周/.test(e.placeholder||'')||
   (e.tagName==='SELECT'&&Array.from(e.options).some(x=>/^第?\d{1,2}周/.test(x.textContent.replace(/\s+/g,'')))))
  if((control&&allRE.test(value(control)))||(!control&&all))return true
  if(!control)return false
  if(mem.weekChosen)return false
  if(control.tagName==='SELECT'){
    const index=Array.from(control.options).findIndex(o=>allRE.test(o.textContent.trim()))
    if(index>=0){
     mem.weekChosen=true
     control.selectedIndex=index
     control.dispatchEvent(new doc.defaultView.Event('change',{bubbles:true}))
     query(doc)
    }
  }else{
   if(!mem.open){mem.open=true;control.focus();control.click()}
   const options=find(doc,'dd,li,[role=option],.select2-results__option,.el-select-dropdown__item').filter(x=>allRE.test(label(x))&&!x.querySelector('input,button,form'))
   if(options.length===1&&click(options[0])){mem.weekChosen=true;query(doc)}
  }
  return false
 }
 function timetable(doc,mem){
  const fields=readable(doc)
  const opening=mem.open,selected=mem.weekChosen
  const all=chooseWeek(doc,fields,mem)
  if(!all)return selected!==mem.weekChosen||opening!==mem.open?{type:'wait',after:85}:wait
  const table=find(doc,'table').reverse().find(e=>/星期一[\s\S]*星期五/.test(e.innerText)&&/时间\s*[:：]/.test(e.innerText))
  if(!table||table.rows.length>60)return wait
  const term=getTerm(doc,fields)
  if(!term)return wait
  const rows=Array.from(table.rows).filter(visible).map(r=>Array.from(r.cells).filter(visible).map(c=>{
   const lines=find(c,'li').map(i=>i.innerText.trim())
   return {text:c.innerText.trim().slice(0,4000),span:c.rowSpan,lines}
  }))
  const key=JSON.stringify([term,rows])
  if(key.length>420000)return {type:'invalid'}
  if(mem.course!==key){mem.course=key;mem.since=Date.now()}
  const remaining=(mem.weekChosen?1800:500)-(Date.now()-mem.since)
  if(remaining>0)return {type:'wait',after:remaining+5}
  return {type:'course',source:{rows,term,all}}
 }
 function expand(raw){
  const matrix=[]
  for(let i=0;i<raw.length;i++){
   const cells=Array.from(raw[i].cells).filter(visible)
   if(cells.length>70)return null
   const row=matrix[i]||(matrix[i]=[])
   let x=0
   for(const c of cells){
    while(row[x]!==undefined)x++
    if(c.rowSpan>500||c.colSpan>70||x>70)return null
    for(let j=0;j<Math.max(1,c.rowSpan);j++){
     const dst=matrix[i+j]||(matrix[i+j]=[])
     for(let z=0;z<c.colSpan;z++)dst[x+z]=clean(c.innerText)
    }
    x+=c.colSpan
   }
  }
  return matrix
 }
 function changes(doc,mem){
  const fmt=/调停课查询|调停课信息|调停课列表|调补课查询|调课信息查询/
  const emptyRE=/未查询到(?:相关)?(?:数据|记录|信息)|暂无(?:相关)?(?:数据|记录|信息)|没有(?:找到|查询到|符合条件的?)?(?:相关)?(?:记录|数据|信息)|无相关(?:记录|数据)|共\s*0\s*(?:条|项)|查无数据|没有匹配的记录/
  const title=[doc.title,...find(doc,'h1,h2,h3,legend,.title,.layui-tab-title,.panel-title,.layui-card-header').map(label)].join(' ')
  const tables=find(doc,'table').reverse()
  const tbl=tables.find(e=>{
   const s=label(e).slice(0,650)
   return /课程名|课程信息|课程代码|科目|课程调整/.test(s)&&
    (/原上课|原周次|调整前|调课前|调课后|调整后|变更前|调停课(?:类型|类别)|调课类型|原节次|原时间|调前周次|调后周次|补课(?:日期|时间|周次|节次)/.test(s)||fmt.test(title)&&/上课时间|节次|上课日期/.test(s))
  })
  if(!tbl)return null
  const fields=readable(doc),term=getTerm(doc,fields)
  // Never interpret a week-filtered result as a complete semester.
  const weekFilter=fields.find(e=>/^(?:第)?\d{1,2}周(?:次)?$/.test(value(e))||
   (e.tagName==='SELECT'&&Array.from(e.options).some(x=>/^第?\d{1,2}周$/.test(x.textContent.trim()))))
  if(weekFilter&&!allRE.test(value(weekFilter))){
   if(mem.weekChosen&&Date.now()-mem.selectingWeek>5000)return {type:'incomplete'}
   if(!mem.weekChosen){mem.selectingWeek=Date.now();chooseWeek(doc,[weekFilter],mem)}
   return mem.weekChosen||mem.open?wait:{type:'incomplete'}
  }
  if(mem.selectingWeek&&Date.now()-mem.selectingWeek<1800)return wait
  const raw=Array.from(tbl.rows).filter(visible)
  const top=raw.findIndex(r=>/课程名|课程信息|课程代码|科目|课程调整/.test(label(r)))
  if(top<0||raw.length>510)return wait
  let n=tbl.tHead?Array.from(tbl.tHead.rows).filter(visible).length-top:0
  if(n<=0)n=Array.from(raw[top].cells).some(e=>e.rowSpan===2)?2:1
  const h=expand(raw.slice(top,top+n))
  if(!h||!h[0])return wait
  const headers=h[0].map((_,i)=>[...new Set(h.map(row=>row[i]).filter(Boolean))].join(''))
  let body=raw.slice(top+n),root=tbl.closest('.layui-table-view,.el-table,.ant-table,.bootstrap-table,.datagrid-view')||doc
  if(!body.length&&root!==doc){
   const other=find(root,'.layui-table-main table,.layui-table-body table,.el-table__body,.ant-table-body table,.datagrid-body table').find(t=>t!==tbl&&!t.closest('.layui-table-fixed'))
   if(other)body=Array.from(other.rows).filter(visible)
  }
  const empty=emptyRE.test(root===doc?doc.body.innerText:root.innerText)
  body=body.filter(r=>!emptyRE.test(label(r))&&!(r.cells.length===1&&/共\d+条|上一页|下一页/.test(label(r))))
  const rows=expand(body)
  if(!rows||!rows.length&&!empty)return wait
  while(headers.length&&!headers[headers.length-1]&&(!rows.length||rows.every(r=>r.length<headers.length)))headers.pop()
  if(!headers.length)return wait
  if(!rows.length&&empty){
   if(!mem.emptySince){mem.emptySince=Date.now();return wait}
   if(Date.now()-mem.emptySince<2600)return wait
   if(options.confirmEmpty&&!mem.confirmed){
    mem.confirmed=true
    if(!query(doc))return {type:'incomplete'}
    mem.emptySince=Date.now();mem.previous='';return wait
   }
   if(mem.confirmed&&Date.now()-mem.emptySince<4100)return wait
  }else mem.emptySince=0
  const pagers=find(doc,'.pagination,.layui-laypage,.el-pagination,.pager,.pages,.datagrid-pager,.ant-pagination,.pagebar,.pageBar,.pagination-info')
  const paging=pagers.map(label).join(' ')+' '+(doc.body.innerText.match(/共\s*\d+\s*条/)?.[0]||'')
  const total=paging.match(/共\s*(\d+)\s*条/)?.[1]
  const next=find(doc,'.layui-laypage-next,.btn-next,.ant-pagination-next,.pagination-next,.next,a,button,[role=button]').find(el=>{
   const s=label(el)||el.title||el.getAttribute('aria-label')||''
   if(!/^(?:下页|下一页|下一頁|Next|›|»|下页[>›»]|下一页[>›»])$/i.test(s)&&!el.matches('.layui-laypage-next,.btn-next,.ant-pagination-next,.pagination-next'))return false
   return !el.disabled&&!el.closest('.disabled,.layui-disabled,.is-disabled,.ant-pagination-disabled,.l-btn-disabled,[aria-disabled=true],[disabled]')
  })
  const page=+options.page||0
  const active=pagers.map(p=>find(p,'.active,.layui-laypage-curr,.is-active,[aria-current=page]')[0]).filter(Boolean).map(label).join()
  const selected=active.match(/^\D*(\d+)\D*$/)
  if(selected&&Number(selected[1])!==page+1)return wait
  const hash=JSON.stringify([headers,rows,active,total])
  if(hash.length>410000)return {type:'invalid'}
  if(mem.used===hash)return wait
  if(mem.previous!==hash){mem.previous=hash;mem.stableAt=Date.now()}
  const remaining=175-(Date.now()-mem.stableAt)
  if(remaining>0)return {type:'wait',after:remaining+5}
  if(!next&&total!=null&&+total!==Number(options.seen||0)+rows.length)return {type:'incomplete'}
  if(!next&&total==null&&pagers.some(p=>/下一页/.test(label(p))&&!p.querySelector('.disabled,.layui-disabled,.is-disabled,[disabled],[aria-disabled=true]')))return {type:'incomplete'}
  if(next){
   if(page>=24||!rows.length||total!=null&&Number(options.seen||0)+rows.length>=Number(total)||!click(next))return {type:'incomplete'}
   mem.used=hash
  }
  return {type:'changes',data:{headers,rows,term,page,total:total==null?null:Number(total),more:!!next,empty:empty&&!rows.length}}
 }
// Only renderable fields from the requested module cross the WebView boundary.
// Column mapping is intentionally independent of fixed column clones, which
// the school's Layui tables duplicate on either side of the scrolling body.
function textOf(node,max=120){
 return clean(node?.textContent||'').replace(/\s+/g,' ').slice(0,max)
}
const fieldsByKind={
 plan:{term:'开课学期',code:'课程编号',name:'课程名称',unit:'开课单位',credit:'学分',hours:'总学时',method:'考核方式',category:'课程性质',attribute:'课程属性',exam:'考试'},
 result:{name:'课程名称',code:'课程编号',teacher:'上课教师',hours:'总学时',credit:'学分',attribute:'课程属性'},
 inclass:{term:'学年学期',code:'课程编号',name:'课程名称',week:'考试周次',day:'考试星期',periods:'考试节次',room:'考试教室',when:'考试时间',session:'考试类型',remark:'备注'},
 level:{name:'考级课程(等级)',written:['笔试','fslbscj'],computer:['机试','fslsjcj'],score:['总成绩','fslcj'],scale:'非百分制成绩',rankWritten:['笔试','djlbscj'],rankComputer:['机试','djlsjcj'],rank:['总成绩','djlzcj'],start:'考级开始时间',end:'考级结束时间'},
 teach:{code:'课程编号',name:'课程名称',hours:'总学时',unit:'开课单位',teacher:'上课教师',group:'分组名称'},
 list:{code:'课程编号',name:'课程名称',teacher:'授课教师',week:'上课周次',day:'星期',periods:'节次',room:'上课地点',unit:'开课院系',credit:'学分',hours:'总学时',category:'课程性质',attribute:'课程属性'},
 grade:{term:'开课学期',code:'课程编号',name:'课程名称',score:'成绩',flag:'成绩标识',credit:'学分',points:'绩点',hours:'总学时',method:'考核方式',examType:'考试性质',attribute:'课程属性',category:'课程性质',elective:'通选课类别',retake:'补重学期'},
 exam:{name:'课程名称',code:'课程编号',when:'考试时间',campus:'考试校区',room:'考场',seat:'座位号',session:'考试场次',remark:'备注'},
 attendance:{term:'学年学期',code:'课程编号',name:'课程名称',week:'周次',day:'星期',periods:'节次',status:'考勤结果',units:'学时/次数',time:'考勤时间'}
}
// A confirmation poll still checks the live route, visibility, inputs and pager.
// Reuse only the parsed cells of unchanged, approved tables for this ticket.
// takeRecords() catches edits even between two calls in the same JS turn.
// Old WebViews without observers simply do both reads. Never retain a watch
// after a result, a ticket change, or an abandoned observation window.
const watched=[]
function release(mem){
 if(mem?.scans)for(const item of mem.scans.values())item.stop()
}
function snapshot(mem,key,roots,parse,nodes=roots,tag=''){
 const old=mem.scans?.get(key)
 const same=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i])
 if(old){
  if(old.tag===tag&&same(old.roots,roots)&&same(old.nodes,nodes)&&!old.observer.takeRecords().length)return old.value
  old.stop()
 }
 const value=parse()
 if(!value||value.type||typeof MutationObserver!=='function')return value
 if(!mem.scans)mem.scans=new Map()
 const stop=()=>{
  observer.disconnect()
  clearTimeout(timeout)
  if(mem.scans.get(key)?.observer===observer)mem.scans.delete(key)
 }
 const observer=new MutationObserver(stop)
 const timeout=setTimeout(stop,1800)
 try{
  for(const root of roots)observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true})
  mem.scans.set(key,{roots,nodes,tag,value,observer,stop})
 }catch(_){stop()}
 return value
}
function settle(mem,sig,delay=210){
 if(mem.sig!==sig){mem.sig=sig;mem.since=Date.now()}
 const remaining=delay-(Date.now()-mem.since)
 if(remaining>0){wait.after=remaining+5;return false}
 return true
}
function sendStudy(term,rows,more=false,summary={}){
 const result={type:'study',data:{term,rows,more,...summary}}
 return JSON.stringify(result).length<=450000?result:{type:'incomplete'}
}
// A grade details request selects one visible row of the official result
// list. Follow the school's own score link. Do not construct a personal URL.
function readParts(doc,mem,index,row,node){
 if(!mem.part){
  const link=node.querySelector('td[data-field="zcjstr"] a')
  if(!link||!visible(link))return {type:'parts'}
  const target=(link.getAttribute('href')||'').trim()
  if(target&&target!=='#'&&!/^javascript:void\(0\);?$/.test(target))return {type:'parts'}
  mem.part={index,row,since:Date.now()}
  if(!click(link))return {type:'parts'}
  return {type:'wait',after:85}
 }
 if(mem.part.index!==index||JSON.stringify(row)!==JSON.stringify(mem.part.row))return {type:'mismatch'}
 if(Date.now()-mem.part.since>18000)return {type:'parts'}
 const root=doc.defaultView.top
 if(root.location.origin!==origin||root.location.pathname!==home)return wait
 const frames=find(root.document,'iframe').filter(f=>{
  const src=new URL(f.getAttribute('src')||'',root.location.href)
  return src.origin===origin&&src.pathname==='/kscj/pscj_list.do'
 })
 if(frames.length!==1)return wait
 let detail
 try{
  const win=frames[0].contentWindow
  if(win.location.origin!==origin||win.location.pathname!=='/kscj/pscj_list.do')return wait
  detail=win.document
 }catch(_){return wait}
 if(detail.readyState==='loading'||!detail.body||find(detail,'.layui-layer-loading,.layui-table-loading,[aria-busy=true]').length)return wait
 const header=find(detail,'.layui-table-header table').find(tbl=>tbl.querySelector('th[data-field="zcj"]'))
 const table=header?.closest('.layui-table-view,.layui-table-box')||detail
 const rows=find(table,'.layui-table-main tbody tr').filter(r=>r.querySelector('td[data-field="zcj"]'))
 if(!header||rows.length!==1){
  if(find(table,'.qz-table-empty,.layui-none').length&&Date.now()-mem.part.since>2200)return {type:'parts'}
  return wait
 }
 const fields=new Map(Array.from(rows[0].querySelectorAll('td[data-field]')).map(n=>[n.getAttribute('data-field'),n]))
 const parts=[],ids=new Set()
 for(const th of header.querySelectorAll('th[data-field]')){
  const key=th.getAttribute('data-field')
  if(!/^cjxm\d{1,2}$/.test(key)||ids.has(key))continue
  ids.add(key)
  const name=label(th).replace(/[\uE000-\uF8FF]/g,'').slice(0,30)
  if(!name||!fields.has(key))continue
  const score=textOf(fields.get(key),24),weight=textOf(fields.get(key+'bl'),20)
  parts.push({name,score,weight})
 }
 const total=textOf(fields.get('zcj'),24)
 if(!parts.length)return {type:'parts'}
 if(!settle(mem.part,JSON.stringify([parts,total]),170))return wait
 return {type:'gradeParts',data:{index:index+1,name:row.name,code:row.code||'',term:row.term,score:row.score,total,parts}}
}
// The portal starts the catalogue on a campus-wide table. Never page through it.
// Enter only the user's specific course name or code in the course-search tab.
function courseSearch(doc,mem,container){
 const needle=String(options.keyword||'').trim()
 if(needle.length<2||needle.length>48||/[<>\u0000-\u001f]/.test(needle))return {type:'keyword'}
 if(container){
  if(!mem.tab){
   const tab=find(doc,'li, [role=tab]').filter(t=>label(t)==='课程课表查询')
   if(tab.length===1&&click(tab[0])){mem.tab=true;return {type:'wait',after:70}}
  }
  return wait
 }
 if(mem.queried)return null
 const input=doc.querySelector('input#kcxx[name="kcxx"]')
 if(!visible(input)){
  if(!mem.open){
   const expand=find(doc,'button').filter(b=>label(b).replace(/[\uE000-\uF8FF]/g,'')==='展开')
   if(expand.length===1&&click(expand[0])){mem.open=true;return {type:'wait',after:70}}
  }
  return wait
 }
 if(input.disabled||input.readOnly||input.type!=='text')return {type:'invalid'}
 input.value=needle
 for(const event of ['input','change'])input.dispatchEvent(new doc.defaultView.Event(event,{bubbles:true}))
 // studyTable cannot accept a catalogue response in the first 600 ms.
 // Skip the otherwise guaranteed no-op poll, keeping the full check below.
 if(query(doc)){mem.queried=Date.now();return {type:'wait',after:605}}
 return {type:'invalid'}
}
function teachingCalendar(doc,mem){
 const table=find(doc,'table.qz-weeklyTable')[0]
 if(!table)return wait
 const headers=Array.from(table.querySelectorAll('th')).map(label)
 if(headers.length<9||headers[0]!=='周次'||headers[1]!=='星期一'||headers[7]!=='星期日'||headers[8]!=='备注')return {type:'invalid'}
 const rows=[]
 for(const tr of find(table,'tr')){
  const cells=Array.from(tr.cells||[])
  if(cells[0]?.tagName!=='TD')continue
  const name=label(cells[0]),match=name.match(/^第(\d{1,2})周$/)
  if(!match)continue
  if(cells.length!==9||+match[1]!==rows.length+1)return {type:'incomplete'}
  const dates=cells.slice(1,8).map(label)
  if(dates.some(d=>!/^(?:\d{1,2}月)?\d{1,2}日?$/.test(d)))return {type:'invalid'}
  // Infer the month only from the month's explicit Saturday/Sunday label.
  const datesFull=dates.map((d,i)=>{
   if(d.includes('月'))return d
   const anchor=dates.findIndex(x=>x.includes('月'))
   const day=parseInt(d,10)
   if(anchor===-1)return d
   let [m,b]=dates[anchor].split('月').map(x=>parseInt(x,10))
   if(i<anchor&&day>b)m=m===1?12:m-1
   if(i>anchor&&day<b)m=m===12?1:m+1
   return m+'月'+day+'日'
  })
  rows.push({name,week:match[1],start:datesFull[0],end:datesFull[6],remark:textOf(cells[8],180)})
 }
 if(!rows.length||rows.length>35||!settle(mem,JSON.stringify(rows)))return wait
 return sendStudy(getTerm(doc,readable(doc))||'校方当前教学日历',rows)
}
const mandatory={
 grade:['name','term','score','credit','points'],exam:['name','when','room'],attendance:['name','week','status','periods'],
 plan:['term','name','credit','code','hours'],result:['name','credit','teacher','code'],
 inclass:['name','week','day','periods','when','room'],level:['name','score','rank','start','end'],
 teach:['name','code','teacher','hours'],list:['name','code','day','week','periods','teacher','room']
}
const ranges={grade:'全部学期',level:'等级考试',plan:'教学执行计划',teach:'默认学期',result:'选课结果',inclass:'随堂考试',list:'学校课程'}
function studyTable(doc,mem,kind,observePage=null){
 const expected=fieldsByKind[kind]
 const needs=mandatory[kind]
 const page=observePage??Number(options.page||0),seen=Number(options.seen||0)
 const current=Number(label(doc.querySelector('.layui-laypage-curr')).match(/\d+/)?.[0]||0)
 if((current||observePage!=null)&&current!==page+1)return wait
 if(kind==='list'){
  const elapsed=Date.now()-mem.queried
  if(elapsed<600)return {type:'wait',after:605-elapsed}
 }
 const head=find(doc,'.layui-table-header table').find(t=>t.querySelectorAll('th').length>=needs.length)
 if(!head)return wait
 const grid=head.closest('.layui-table-view,.layui-table-box,.qz-table-content')||doc
 const body=find(grid,'.layui-table-main')[0]
 if(!body)return wait
 const cols=Array.from(head.querySelectorAll('th')).map(c=>({key:c.getAttribute('data-field')||'',name:label(c).replace(/[\uE000-\uF8FF]/g,'')}))
 const columns=Object.entries(expected).map(([key,title])=>[key,cols.findIndex(c=>Array.isArray(title)?c.name===title[0]&&c.key===title[1]:c.name===title)]).filter(x=>x[1]>=0)
 if(!needs.every(key=>columns.some(([k])=>k===key)))return {type:'invalid'}
 const term=kind==='grade'?ranges.grade:getTerm(doc,readable(doc))||ranges[kind]
 if(!term)return wait
 const visibleRows=find(body,'tbody tr')
 const {tr,rows}=snapshot(mem,'rows',[body],()=>{
  const tr=[],rows=[]
  for(const r of visibleRows){
   const cells=r.querySelectorAll('td')
   if(cells.length<needs.length)continue
   const map=new Map()
   for(const c of cells)map.set(c.getAttribute('data-field'),c)
   const item={}
   for(const [key,i] of columns){
    const node=cols[i].key?map.get(cols[i].key):cells[i]
    if(node)item[key]=textOf(node,key==='remark'?160:100)
   }
   tr.push(r);rows.push(item)
  }
  return {tr,rows}
 },visibleRows,JSON.stringify(cols))
 // Grades initially show an empty placeholder. Trigger only the visible
 // read-only "查询" button once, and require a second stable observation.
 if(!tr.length&&!page&&!mem.queried&&kind==='level')mem.queried=Date.now()
 if(observePage!=null&&!tr.length)return wait
 if(!tr.length&&!page&&mem.queried==null){
  if(query(doc)){
   mem.queried=Date.now()
   // A cached school table can paint synchronously. Start observing only
   // its visible rows now. It still needs the full stable confirmation.
   if(body.isConnected&&body.querySelector('tbody tr td')&&!busy(doc)&&!find(doc,'input[type=password]').length)return studyTable(doc,mem,kind)
   return {type:'wait',after:90}
  }
  return wait
 }
 // A real row can be checked immediately. Only ambiguous blank placeholders need extra time.
 if(!tr.length&&mem.queried&&Date.now()-mem.queried<850)return wait
 const totalText=doc.querySelector('.layui-laypage-count')?.textContent||''
 const total=totalText.match(/共\s*(\d+)\s*条/)?.[1]
 if(!tr.length){
  const empty=find(body,'.qz-table-empty,.layui-none,.layui-table-none').some(x=>/未查询到相关数据|暂无数据|无相关记录|没有数据/.test(label(x)))
  if(page||seen||Number(total)>0)return settle(mem,'transition:'+page,1300)?{type:'incomplete'}:wait
  if(!empty||!mem.queried||!settle(mem,'empty:'+term,1150))return wait
  return sendStudy(term,[],false,{empty:true})
 }
 if(rows.some(r=>!r.name||kind==='attendance'&&!r.status))return {type:'invalid'}
 if(kind==='list'){
  const norm=s=>String(s||'').toLowerCase().replace(/\s/g,'')
  const needle=norm(options.keyword)
  if(rows.some(r=>!norm(r.name).includes(needle)&&!norm(r.code).includes(needle)))return wait
  if(Number(total)>120||seen+rows.length>120)return {type:'keyword'}
 }
 const sig=JSON.stringify([term,rows])
 if(sig===mem.used||!settle(mem,sig,kind==='grade'?145:210)||observePage!=null)return wait
 const next=find(doc,'.layui-laypage-next').find(x=>!x.closest('.layui-disabled,[disabled],[aria-disabled=true]'))
 const n=seen+rows.length
 if(kind==='grade'&&options.part){
  const p=Number(options.part)-1
  if(!Number.isInteger(p)||p<seen||p>=1000||!next&&p>=n)return {type:'mismatch'}
  if(p<n)return readParts(doc,mem,p,rows[p-seen],tr[p-seen])
 }
 if(n>1000||page>=50||Number(total)>1000||total!=null&&(next?n>=Number(total):n!==Number(total)))return {type:'incomplete'}
 if(next){
  if(!current||!total||!click(next))return {type:'incomplete'}
  mem.used=sig
  // Only observe a synchronously repainted next page. No second click,
  // extra query or transfer of its rows until a separate confirming poll.
  try{
   if(doc.defaultView?.document===doc&&!busy(doc)&&!find(doc,'input[type=password]').length)studyTable(doc,mem,kind,page+1)
  }catch(_){/* A replacing document is checked by the next normal poll. */}
 }
 const result=sendStudy(term,rows,!!next,{total:total==null?n:Number(total)})
 if(next&&wait.after)result.after=wait.after
 return result
}
function studyProgress(doc,mem){
 const cards=find(doc,'.mod-curriculum-system .mod-item-detail')
 // Only the personal completion route reaches here. Some versions place
 // the explicit programme total in a separate block above the detail cards.
 const summaries=find(doc,'.mod-curriculum-system .total-list,.mod-total-area .total-list,.mod-total-area .study-info-label')
  .filter(el=>!el.closest('.mod-item-detail')&&(!el.matches('.study-info-label')||!el.closest('.total-list')))
 if(!cards.length&&!summaries.length||cards.length>90||summaries.length>12)return wait
 const rows=snapshot(mem,'progress',[...cards,...summaries],()=>{
  const detail=progressRows(cards)
  if(!Array.isArray(detail))return detail
  const totals=completionTotals(summaries)
  return totals.length>90?incomplete:[...totals,...detail]
 })
 if(!Array.isArray(rows))return rows
 if(!rows.length||!settle(mem,JSON.stringify(rows),450))return wait
 return sendStudy('培养方案',rows)
}
function creditNumber(raw){
 const text=String(raw??'').normalize('NFKC').replace(iconsRE,'')
 if(/\d\s+\d/.test(text))return ''
 return text.replace(/\s+/g,'').match(/^(?:(?:(?:人才)?培养方案)?(?:学分要求|要求学分|应修学分|总学分(?:要求)?)|毕业(?:要求(?:总?学分)?|总学分|学分要求|最低学分(?:要求)?)|最低毕业学分)?:?(\d{1,4}(?:\.\d{1,12})?)(?:学分)?$/)?.[1]||''
}
function completionTotals(summaries){
 const totals=[]
 const add=(name,need,got='',taking='',left='')=>totals.push({name,need,got,taking,left,status:'',courses:[]})
 for(const el of summaries){
  if(el.matches('.study-info-label')){
   const text=compactTitle(el.textContent.normalize('NFKC'))
   if(!/^(?:(?:人才)?培养方案|毕业|最低毕业|总学分)/.test(text))continue
   const need=creditNumber(el.textContent)
   if(need)add('合计',need)
   continue
  }
  const titles=Array.from(el.querySelectorAll(':scope > .list-header-tr > *'),cell=>compactTitle(cell.textContent.normalize('NFKC')))
  if(!titles.length)continue
  if(!titles[0])titles[0]='课程体系'
  const at=key=>titles.flatMap((title,i)=>creditFields[key].includes(title)||key==='need'&&['学分要求','毕业要求学分'].includes(title)?[i]:[])
  const nameAt=at('name')
  if(nameAt.length!==1)continue
  const columns=['need','got','taking','left'].map(at)
  for(const line of el.querySelectorAll(':scope > .list-tr')){
   if(!visible(line)||line.querySelector('input,button,select,textarea,form'))continue
   const cells=line.children
   const name=compactTitle((cells[nameAt[0]]?.textContent||'').normalize('NFKC'))
   // Keep duplicate totals separate so the client can reject ambiguity.
   const title=name.replace(/:$/,'').replace(/\(学分\)$/,'')
   if(!/^(?:(?:人才)?培养方案|毕业(?:要求)?)?(?:(?:学分)?(?:合计|总计)|总学分)$/.test(title)&&
      !/^(?:(?:人才)?培养方案(?:学分要求|要求学分)|毕业(?:要求|要求学分|学分要求|最低学分(?:要求)?)|最低毕业学分)$/.test(title))continue
   const values=columns.map(index=>cells.length===titles.length&&index.length===1?creditNumber(cells[index[0]].textContent):'')
   add(name,...values)
  }
 }
 return totals
}
function progressRows(cards){
 const plain=(el,size=200)=>textOf(el,size).replace(iconsRE,'').trim()
 const rows=[]
 for(const c of cards){
  // School icon fonts use private-use characters. They would render as
  // empty squares in a native label and break the course-state matcher.
  const title=plain(c.querySelector('.header-content-title,.header-title-text')).replace(/^课程体系\s*[:：]\s*/,'')
  const header=c.querySelector('.header-content')
  if(!header||!title)continue
  const nums=plain(header.querySelector('.study-numbers')).normalize('NFKC').replace(/\s+/g,'')
  const labels=Array.from(header.querySelectorAll('.study-info-label'),el=>creditNumber(plain(el))).filter(Boolean)
  const need=labels.length===1?labels[0]:''
  const got=nums.match(/已修读?(?:学分)?:?(\d+(?:\.\d+)?)/)?.[1]||''
  const taking=nums.match(/(?:正在修读|修读中|正修读?|在修读?)(?:学分)?:?(\d+(?:\.\d+)?)/)?.[1]||''
  const left=nums.match(/(?:还需|未修读?)(?:学分)?:?(\d+(?:\.\d+)?)/)?.[1]||''
  const status=plain(header.querySelector('.result-tag-text'),20)
  const titles=Array.from(c.querySelector('.sub-table-header-tr')?.children||[]).map(x=>plain(x).replace(/\s+/g,''))
  const courses=[]
  if(titles.includes('课程名称')&&titles.includes('修读情况')){
   const [nameAt,term,credit,statusAt,attr,degree]=['课程名称','修读学期','学分','修读情况','课程属性','是否学位课'].map(k=>titles.indexOf(k))
   for(const line of c.querySelectorAll('.sub-table .list-tr')){
    const cells=line.children,name=plain(cells[nameAt],85)
    if(!name)continue
    if(courses.length===350)return incomplete
    courses.push({name,term:plain(cells[term],85),credit:plain(cells[credit],85),status:plain(cells[statusAt],85),attr:plain(cells[attr],85),degree:plain(cells[degree],85)})
   }
  }
  if(need||got||taking||left||courses.length||status)rows.push({name:title,need,got,taking,left,status,courses})
 }
 return rows
}
function classroom(doc,mem){
 const term=getTerm(doc,readable(doc))
 const check=()=>find(doc,'.button-zc .layui-form-checked').map(e=>Number(label(e.parentElement)))
 const checked=check()
 if(!term||checked.length!==1||!Number.isInteger(checked[0])||checked[0]<1||checked[0]>30)return wait
 const week=checked[0],dest=Number(options.week)||0
 if(dest&&dest!==week){
  if(mem.pick)return wait
  const choices=find(doc,'.button-zc .layui-form-checkbox')
  const before=choices.find(e=>e.classList.contains('layui-form-checked'))
  const desired=choices.find(e=>Number(label(e.parentElement))===dest)
  if(!before||!desired)return {type:'invalid'}
  mem.oldGrid=doc.querySelector('.search-content-tableBody td')
  if(!click(desired))return {type:'invalid'}
  if(check().length>1&&before.classList.contains('layui-form-checked'))click(before)
  const now=check()
  if(now.length!==1||now[0]!==dest||!query(doc))return {type:'invalid'}
  mem.pick=Date.now();return {type:'wait',after:750}
 }
 // Overlap the 360 ms stable read with the 1300 ms week-change guard
 // only after seeing a new grid. Never inspect the previous week's rows.
 const remaining=mem.pick?1300-(Date.now()-mem.pick):0
 const beforeScan=remaining-(mem.oldGrid?360:0)
 if(beforeScan>0)return {type:'wait',after:beforeScan+5}
 const title=doc.querySelector('.search-content-tableHeader')
 const left=doc.querySelector('.search-content-tableLeft table')
 const body=doc.querySelector('.search-content-tableBody table')
 if(!title||!left||!body)return wait
 if(mem.pick&&mem.oldGrid&&body.contains(mem.oldGrid))return wait
 const header=Array.from(title.querySelectorAll('tr'))
 const days=Array.from(header[0]?.querySelectorAll('th')||[]).map(x=>textOf(x).replace(/星期|周|\s/g,''))
 const slots=Array.from(header[1]?.querySelectorAll('th')||[]).map(x=>(textOf(x).match(/\d\d/g)||[]).map(Number))
 if(days.join('')!=='一二三四五六日'||slots.length%7||slots.length<7)return {type:'invalid'}
 const groups=slots.slice(0,slots.length/7)
 if(groups.flat().join(',')!=='1,2,3,4,5,6,7,8,9,10,11'||slots.some((v,i)=>v.join()!==groups[i%groups.length].join()))return {type:'invalid'}
 const data=snapshot(mem,'rooms',[left,body,title],()=>roomRows(left,body,slots.length))
 if(!Array.isArray(data))return data
 if(!settle(mem,JSON.stringify(data),360)||remaining>0)return wait
 return sendStudy(term,data,false,{week,groups})
}
function roomRows(left,body,count){
 const rows=Array.from(left.querySelectorAll('tbody tr'))
 const grid=Array.from(body.querySelectorAll('tbody tr'))
 if(!rows.length||rows.length!==grid.length||rows.length>1100)return wait
 const data=[]
 for(let i=0;i<grid.length;i++){
  const labels=rows[i].querySelectorAll('td'),cells=grid[i].querySelectorAll('td')
  const name=textOf(labels[0],72)
  if(labels.length!==3||cells.length!==count||!name)return incomplete
  // Only an unmarked, structurally empty cell counts as "未标占用".
  // A lock, an icon with no text, or an unknown marker must never count as free.
  let marks=''
  for(const cell of cells){
   const div=cell.firstElementChild
   marks+=!div||cell.children.length!==1||div.tagName!=='DIV'||div.childElementCount||cell.className||div.className||textOf(cell)||cell.getAttribute('style')||div.getAttribute('style')?'1':'0'
  }
  data.push({name,roomType:textOf(labels[1],30),capacity:textOf(labels[2],30),marks})
 }
 return data
}

// Only read the requested module. Personal forms never go through query(),
// getTerm(), generic input enumeration or an automatic form submission.
const academic=['record','verify','status','comparison','graduation','conclusion','progress'].includes(options.phase)
const iconsRE=/[\uE000-\uF8FF]/g
const titleOf=el=>label(el).replace(iconsRE,'').replace(/^[*＊]+|[：:]+$/g,'')
const busy=doc=>find(doc,'.layui-layer-loading,.el-loading-mask,.loading-mask,.layui-table-loading,.ant-spin-spinning,[aria-busy=true]').length>0
const invalid={type:'invalid'},incomplete={type:'incomplete'}
function observed(mem,rows,summary={},delay=240){
 if(!settle(mem,JSON.stringify([rows,summary]),delay))return wait
 return sendStudy(choice[2],rows,false,rows.length?summary:{...summary,empty:true})
}
function notice(doc,kind){
 const text=[]
 // Only message surfaces and stand-alone page notices. Never return server
 // messages verbatim: they can contain account details or arbitrary markup.
 for(const n of find(doc,'.warmContex b,.danger-text,.layui-layer-content,.qz-table-empty,.layui-none,.layui-table-none,.notice,.tips,.message,[role=alert],body>p,body>div:only-child')){
  if(!n.querySelector('input,form,select,table,textarea,.layui-form-item')&&n.textContent.length<400)text.push(label(n))
 }
 for(const n of doc.body.childNodes)if(n.nodeType===3&&n.nodeValue.length<400)text.push(n.nodeValue.replace(/\s+/g,''))
 // A same-origin refusal is distinct from a native navigation rejection.
 // An explicit session expiry takes precedence over a generic denial.
 if(kind==='comparison'){
  const messages=text.filter(s=>!/(?:如果|若|如)(?:您|当前账号)?(?:未登录|没有|无权|无查询权限)/.test(s))
  if(messages.some(s=>/(?:登录(?:状态|信息)?|会话|身份认证)(?:已|已经)?(?:失效|过期|超时)|(?:请|需要|必须)(?:先|重新)?(?:登录|认证)|未登录/.test(s)))return 'login'
  if(messages.some(s=>/(?:没有|无)(?:操作|查询|访问|查看)?权限|无权(?:访问|查看|查询)/.test(s)))return 'denied'
 }else if(text.some(s=>/没有(?:访问|查看|查询)?权限|无(?:操作|查询|访问)?权限|无权(?:访问|查看|查询)/.test(s)))return 'blocked'
 if(kind==='graduation'&&text.some(s=>/(?:未到|尚未到|不在|未进入|未开始).{0,20}核对.{0,8}时间|核对时间.{0,6}(?:未到|未开始|已过|已结束)/.test(s)))return '当前不在毕业生信息核对时间内。'
 if(kind==='progress'&&text.some(s=>s.includes('不是当前毕业届别')&&s.includes('查询时间')))return '不属于当前毕业届别，或不在学校查询时间内。'
 if(kind==='progress'&&text.some(s=>/(?:不在|未到|尚未到|未进入).{0,20}查询.{0,8}时间|查询时间.{0,6}(?:未到|未开始|已过|已结束)/.test(s)))return '当前不在毕业情况查询时间内。'
 return ''
}
function academicCard(doc,mem){
 const keys=new Set(['学院','所属院系','所在院系','院系','专业','专业名称','班级','所在班级','层次','培养层次','学制','校区','年级','学籍状态','在校状态','入学日期'])
 // The read-only student card is the only source of display identity. Never
 // inspect login fields. The owner ID is passed only in the volatile record.
 if(options.phase==='record'){keys.add('姓名');keys.add('学号')}
 const aliases=new Map([['学生姓名','姓名'],['学生学号','学号'],['所在学院','学院'],['学院名称','学院'],['院系名称','院系'],
  ['所属专业','专业'],['所在专业','专业'],['行政班级','班级'],['班级名称','班级'],['当前年级','年级']])
 const found=new Map()
 let recognized=false
 const card=options.phase==='record'
 for(const labelCell of find(doc,card?'.layui-form-item .layui-form-label':'.layui-form-item label.layui-form-label')){
  const caption=titleOf(labelCell)
  const name=card&&aliases.get(caption)||caption
  if(!keys.has(name))continue
  const item=labelCell.closest('.layui-form-item')
  const block=labelCell.nextElementSibling
  if(!block?.matches(card?'.layui-input-block,.layui-input-inline,.layui-form-mid':'.layui-input-block')||
    !visible(block)||block.closest('.layui-form-item')!==item||block.querySelector('.layui-form-label,.layui-form-item'))continue
  const inputs=find(block,'input:not([type]),input[type=text],input[type=date]').filter(n=>n.closest('.layui-form-item')===item)
  // The same labelled field can be rendered as a disabled input, an
  // inline control or visible text. Never fall back to a hidden field,
  // placeholder, form-wide search, selected option id or login identifier.
  let raw
  if(inputs.length===1)raw=inputs[0].value
  else if(card&&!inputs.length&&!block.querySelector('input,select,button,textarea,form,a,[contenteditable]'))raw=block.innerText
  else continue
  let value=clean(raw).replace(/\s+/g,' ')
  const field=name==='学号'?'教务账号':name
  if(name==='学号'){
   value=value.replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
   if(!/^\d{8,13}$/.test(value)||/^1[3-9]\d{9}$/.test(value))continue
   // Preserve leading zeros. Never infer an ID from another field.
  }else if(name==='姓名'){
   if(!/^[A-Za-z\u3400-\u9fff· ]{1,20}$/.test(value)||
      !/[\u3400-\u9fff]|[A-Za-z] +[A-Za-z]/.test(value)||
      /姓名|学号|账号|身份证|密码|保密|未填|未知|暂无|请选择|未设置/.test(value))continue
  }
  recognized=true
  if(!value||/^请选择/.test(value)||value.length>100||/[<>@\u0000-\u001f]/.test(value)||name!=='学号'&&/\d{8,}/.test(value))continue
  if(found.has(field)&&found.get(field)!==value)return invalid
  found.set(field,value)
 }
 const rows=Array.from(found,([name,value])=>({name,value}))
 if(!recognized)return wait
 if(!rows.length)return observed(mem,[],{notice:emptyNotices[options.phase]},1000)
 // The school page can read its own window. Do not leave a full number in
 // the stability signature between polls, even on an authorized read.
 const account=rows.find(row=>row.name==='教务账号')
 if(account)account.value='•••• '+account.value.slice(-4)
 // Some cards populate the identity controls after the programme fields.
 // A stable partial card is still usable when the school omits a field.
 const delay=card&&(!account||!found.has('姓名'))?1000:420
 const result=observed(mem,rows,{},delay)
 if(account&&result.type==='study'&&options.phase==='record'&&options.includeStudentNumber===true){
  account.value=found.get('教务账号')
 }
 return result
}
const emptyNotices={
 record:'学校暂未提供可显示的学籍信息。',graduation:'学校暂未提供可核对的毕业生信息。',
 verify:'暂未查询到学籍信息修改记录。',status:'暂未查询到学籍异动记录。',
 progress:'暂未查询到毕业情况。',conclusion:'该分类下暂未查询到课程。',
 comparison:'暂未查询到该专业的学业对比结果。'
}
const historyFields=['班级','学籍','在校','院系','专业','状态']
const records={
 verify:{name:'修改字段',status:'审核状态',when:'修改时间'},
 status:{name:'异动类别',...Object.fromEntries(['原','新'].flatMap(prefix=>historyFields.map(k=>[prefix+k,prefix+k])))},
 progress:{name:'毕业结论',year:'毕业届别',category:'毕业类型',when:'毕业时间'},
 conclusion:{name:'课程名称',code:'课程编号',credit:'学分',term:'学年学期',group:'课程体系',score:'总成绩',attr:'课程属性',nature:'课程性质',hours:'总学时'}
}
function selectedTable(doc,kind){
 const mapping=records[kind],candidates=[]
 for(const head of find(doc,'.layui-table-box > .layui-table-header')){
  if(head.closest('.layui-table-fixed'))continue
  const cols=Array.from(head.querySelectorAll('th'),el=>({title:titleOf(el),id:el.getAttribute('data-field')}))
  const fields=[]
  for(const [key,title] of Object.entries(mapping)){
   const hits=cols.filter(c=>c.title===title)
   // The fourth graduation group is planned but unstarted: it has no score.
   if(!hits.length&&kind==='conclusion'&&key==='score'&&Number(options.week)===4){
    fields.push({key,id:null});continue
   }
   if(!hits.length)break
   const id=hits[0].id
   if(!id||hits.length!==1||cols.filter(c=>c.id===id).length!==1)return invalid
   fields.push({key,id})
  }
  if(fields.length!==Object.keys(mapping).length)continue
  const box=head.parentElement,scope=box.closest('.layui-table-view')||box
  const bodies=find(box,':scope > .layui-table-main')
  if(bodies.length!==1)return invalid
  candidates.push({fields,scope,body:bodies[0]})
 }
 return candidates.length===1?candidates[0]:candidates.length>1?invalid:null
}
function academicRow(tr,kind,table){
 const cells=Array.from(tr.cells)
 const row={}
 // Never fall back to ordinal cell positions: adjacent columns can contain
 // personal values and fixed panes may duplicate the same headings.
 for(const {key,id} of table.fields){
  if(!id){row[key]='';continue}
  const selected=cells.filter(c=>c.getAttribute('data-field')===id)
  if(selected.length!==1)return null
  const cell=selected[0]
  if(cell.querySelector('input,textarea,button,form,select'))return null
  row[key]=clean(cell.innerText||'').replace(/\s+/g,' ').replace(iconsRE,'').trim()
  if(row[key].length>100)return null
 }
 if(kind==='status'){
  const join=prefix=>historyFields.map(k=>row[prefix+k]).filter(Boolean).join(' · ')
  const before=join('原'),after=join('新')
  if(before.length>200||after.length>200)return null
  return {name:row.name,before,after}
 }
 return row
}
function academicTable(doc,mem,kind,summary={}){
 if(busy(doc))return wait
 const t=selectedTable(doc,kind)
 if(!t||t===invalid)return t||wait
 const {body,scope}=t
 const page=Number(options.page||0),seen=Number(options.seen||0)
 if(!Number.isSafeInteger(page)||!Number.isSafeInteger(seen)||page<0||page>=50||seen<0||seen>1100)return incomplete
 const pager=scope.querySelector('.layui-laypage')?scope:doc
 const counts=find(pager,'.layui-laypage-count'),currents=find(pager,'.layui-laypage-curr')
 if(counts.length>1||currents.length>1)return incomplete
 const total=label(counts[0]).match(/共(\d+)条/)?.[1]
 const current=Number(label(currents[0]).match(/\d+/)?.[0]||0)
 if(current&&current!==page+1)return wait
 const lines=find(body,'tbody tr').filter(r=>r.closest('table')===body.querySelector('table'))
 const empty=find(body,'.qz-table-empty,.layui-none,.layui-table-none,tbody tr>td[colspan]').some(n=>/未查询到|暂无数据|无相关记录|没有数据/.test(label(n)))
 if(!lines.length||empty&&lines.length===1&&lines[0].cells.length===1){
  if(page||seen||Number(total)>0)return incomplete
  return empty?observed(mem,[],{...summary,notice:emptyNotices[kind]},1000):wait
 }
 if(empty)return wait
 if(lines.length+seen>1100)return incomplete
 const rows=lines.map(line=>academicRow(line,kind,t))
 if(rows.some(r=>!r))return invalid
 if(rows.some(r=>!r.name)){
  if(kind==='progress'&&rows.every(r=>!r.name)&&!page&&!seen&&Number(total||rows.length)===rows.length)
   return observed(mem,[],{notice:'学校暂未公布毕业结论。'},900)
  return invalid
 }
 const sig=JSON.stringify([kind,summary,rows])
 if(sig===mem.used||!settle(mem,sig,240))return wait
 const next=find(pager,'.layui-laypage-next').filter(n=>!n.closest('.layui-disabled,.disabled,[aria-disabled=true],[disabled]'))
 const n=seen+rows.length
 if(next.length>1||Number(total)>1100||total!=null&&(next.length?n>=Number(total):n!==Number(total)))return incomplete
 if(next.length){
  const link=next[0]
  if(!current||!total||!link.matches('a,span,button[type=button]')||link.querySelector('button,input,form')||!click(link))return incomplete
  mem.used=sig
 }
 return sendStudy(choice[2],rows,!!next.length,{...summary,total:Number(total||n)})
}


function reportFrame(frame,path){
 try{
  const w=frame?.contentWindow
  if(!w||w.location.origin!==origin||w.location.pathname.toLowerCase()!==path)return null
  const doc=w.document
  if(doc.readyState!=='complete'||!doc.body||busy(doc)||find(doc,'input[type=password]').length)return null
  return doc
 }catch(_){return null}
}
const conclusionTabs=[
 ['应修所得学分课程','/bygl/bygl_ckxslist_yxsd'],
 ['应修未得学分课程','/bygl/bygl_ckxslist_yxwd'],
 ['已修未在计划中课程','/bygl/bygl_ckxslist_yxjhn'],
 ['在计划中未修课程','/bygl/bygl_ckxslist_yxjhw']
]
function conclusion(doc,mem){
 const group=Number(options.week||1)
 if(!Number.isInteger(group)||group<1||group>4)return invalid
 const [title,path]=conclusionTabs[group-1]
 const summary={group,verdict:'',degree:''},keys=new Set()
 for(const item of find(doc,'.rightcontentDetailtext .detiailtextItem')){
  const match=label(item).replace(iconsRE,'').match(/^(毕业结论|学位结论)[:：]([^:：<>]{0,60})$/)
  if(!match)continue
  const key=match[1]==='毕业结论'?'verdict':'degree'
  if(keys.has(key))return invalid
  keys.add(key)
  summary[key]=match[2]
 }
 if(keys.size!==2)return wait
 const tabs=find(doc,'.layui-tab-title li').filter(n=>label(n).replace(iconsRE,'')===title)
 if(!tabs.length)return wait
 if(tabs.length!==1||tabs[0].querySelector('input,form,select,a[href],button'))return invalid
 const tab=tabs[0]
 if(mem.courseGroup&&mem.courseGroup!==group)return invalid
 const frames=find(doc,'iframe').map(f=>reportFrame(f,path)).filter(Boolean)
 if(frames.length>1)return invalid
 if(!mem.courseGroup){
  mem.courseGroup=group
  if(!tab.matches('.layui-this,[aria-selected=true]')&&!frames.length){
   if(!click(tab))return invalid
   return wait
  }
 }
 if(!frames.length)return wait
 if(notice(frames[0],'conclusion')==='blocked')return {type:'blocked'}
 return academicTable(frames[0],mem,'conclusion',summary)
}

const choiceNames=['上课院系','年级','专业']
const choiceIds=['yx','nj','zy']
let comparisonStage='menu'
const choiceLabels=[
 ['上课院系','开课院系','所属院系','所在院系','院系','上课学院','开课学院','所属学院','所在学院','学院'],
 ['年级','入学年级','所在年级','学生年级'],
 ['专业','专业名称','所在专业','所属专业']
]
const choiceLabel=(n,step)=>choiceLabels[step].includes(titleOf(n).replace(/[*＊]+$/,''))
function revealComparisonField(doc,mem,step){
 // On small screens the toggle can keep its caption even while expanded.
 // Open only the school search form, once per mounted form.
 const forms=find(doc,'.layui-form.qz-search').filter(form=>
  form.querySelector('select#yx')||Array.from(form.querySelectorAll('label')).some(n=>choiceLabel(n,0)))
 if(!forms.length)return
 if(forms.length!==1)return invalid
 const form=forms[0],labels=find(form,'label,.layui-form-label')
 if(mem.expanded===form||choiceLabels.slice(0,step+1).every((_,i)=>
  labels.some(n=>choiceLabel(n,i))||find(form,'select#'+choiceIds[i]+' + .layui-form-select .layui-select-title input').length===1))return
 const toggles=find(form,'button[type=button]').filter(n=>/^(展开|展开更多|更多条件)$/.test(label(n).replace(iconsRE,'')))
 if(!toggles.length)return
 if(toggles.length!==1||toggles[0].querySelector('form,input,a[href],button'))return invalid
 if(!click(toggles[0]))return wait
 mem.expanded=form
 if(busy(doc))return wait
}
const safeOption=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=90&&!/[\u0000-\u001f\u007f-\u009f<>]/.test(s)
function comparisonControl(doc,mem,step){
 // Only on the fixed comparison route. The compact layout sometimes omits
 // labels, but keeps the same three controls and adjacent Layui widgets.
 const candidates=doc.querySelectorAll('select#'+choiceIds[step])
 if(candidates.length>1)return invalid
 const fixed=candidates[0],form=fixed?.closest('.layui-form.qz-search')
 const labels=find(form||doc,'label').filter(n=>choiceLabel(n,step))
 if(labels.length>1||fixed?.multiple)return invalid
 const caption=labels[0]
 if(!caption&&!form)return null
 const field=caption?.closest('.layui-form-item,.layui-inline,.form-group')
 const paired=fixed?.nextElementSibling
 if(caption?.control&&fixed&&caption.control!==fixed)return invalid
 if(fixed&&field&&!field.contains(fixed)&&caption.control!==fixed)return invalid
 const linked=fixed||(caption?.control?.matches('select:not([multiple])')?caption.control:null)
 const next=caption?.nextElementSibling
 const area=paired?.matches('.layui-form-select')?paired:next?.matches('.layui-input-inline,.layui-input-block')?next:field||linked||next
 if(!area)return null
 const selects=linked?[linked]:area.matches('select:not([multiple])')?[area]:Array.from(area.querySelectorAll('select:not([multiple])'))
 const inputs=find(area,'.layui-form-select .layui-select-title input')
 if(inputs.length>1||selects.length>1||inputs.length&&inputs[0].type!=='text')return invalid
 const source=selects[0],input=inputs[0]||(visible(source)?source:null)
 if(!input)return null
 const box=inputs[0]?.closest('.layui-form-select')
 if(box&&visible(source)){
  // The native control can flash while the styled control is mounting.
  // Never click either until the pair resolves to one visible control.
  const state=(mem.mounting??={})[step]??={}
  return settle(state,'double',1750)?invalid:wait
 }
 if(mem.mounting)delete mem.mounting[step]
 const disabled=!!source?.matches(':disabled')||input.matches(':disabled')||!!input.closest('.layui-disabled,.layui-select-disabled,[aria-disabled=true]')
 // Layui can create its input before mounting any dd nodes. The associated
 // select may supply labels, but only click the visible Layui list on replay.
 let items=box?snapshot(mem,'pick'+step,[box],()=>comparisonOptions(box,false)):null
 if(items?.type)return items
 if(source&&(!items?.size||fixed)){
  const native=snapshot(mem,'source'+step,[source],()=>comparisonOptions(source,true))
  if(native.type)return native
  // A same-year list may still belong to the previous department. Check
  // every label/value pair locally, including the lists shown before replay.
  if(fixed&&box&&(items.size!==native.size||Array.from(items).some(([name,dd])=>
    !native.has(name)||native.get(name).value!==dd.getAttribute('lay-value')))){
   return {items:new Map(),input,selected:'',disabled:disabled||items.size>0,unpaired:true,box,source}
  }
  if(!items?.size)items=native
 }
 if(!items)return null
 if(items.type)return items
 let selected=box?input.value.trim():source.selectedOptions[0]?.label.trim()
 if(box&&source){
  // The readonly title may lag the actual selection. Confirm the rendered
  // highlight against the paired select; IDs always stay in the school page.
  const option=source.selectedOptions[0],active=box.querySelectorAll('dl dd.layui-this[lay-value]')
  if(box.querySelector('dl dd[lay-value]')||source.hasAttribute('lay-filter')){
   // A readonly label often outlives the choice it describes. Only a
   // synchronized source may be used for a real school report.
   const name=option?.label?.trim(),dd=items.get(name)
   const paired=option?.value&&dd?.tagName==='DD'&&dd.getAttribute('lay-value')===option.value
   selected=paired&&(active.length===1?active[0]===dd:!active.length&&selected===name)?name:''
  }
 }
 return {items,input,selected,disabled,box,source}
}
function comparisonOptions(box,native){
 const items=new Map()
 for(const node of native?box.options:box.querySelectorAll('dl dd')){
  if(native?node.matches(':disabled,optgroup[hidden] option') : node.closest('.layui-form-select')!==box)continue
  if(node.matches('[hidden],[disabled],[aria-disabled=true],.layui-disabled,.layui-select-tips,.layui-select-none,.disabled'))continue
  const name=(native?node.label:node.textContent).trim()
  if(!name||/^(?:[-—]*请选择.*|全部|暂无(?:数据|选项)|没有选项|无可选项|加载中[.。…]*)$/.test(name))continue
  if(native?node.value==='':node.getAttribute('lay-value')==='')continue
  if(!safeOption(name)||items.has(name)||node.querySelector('form,input,select,a[href],button'))return invalid
  items.set(name,node)
 }
 if(items.size>1100)return incomplete
 return items
}
function openComparisonList(doc,mem,field){
 // Opening can instantly replace the whole picker. Never toggle the same
 // input repeatedly while waiting for deferred options.
 const {input,box}=field
 if(!box||field.disabled||visible(box.querySelector('dl')))return false
 if(mem.opened===input&&(!mem.openedEmpty||!field.items.size))return false
 if(!click(input))return false
 mem.opened=input;mem.openedEmpty=!field.items.size
 return !busy(doc)
}
function waitingForChoices(mem,index,field,showing){
 const previous=mem.pending
 if(!previous||previous.index!==index)return false
 // The selected parent's text can be updated well before Layui replaces
 // the dependent dd elements. Never accept that first, stale list.
 const elapsed=Date.now()-previous.at,old=previous.field
 // Repainting the old values into new nodes is not a fresh list either.
 const same=old&&(old.items===field.items||old.items.size===field.items.size&&
  Array.from(old.items.keys()).every(key=>field.items.has(key)))
 // Some cohorts share a static year list. Allow delayed refresh even
 // when the school first repaints old entries into a new list.
 // On the DGUT form the year picker is a preloaded, independent list.
 // Avoid re-waiting on every step when both widgets already agree and
 // the full set of years is present. Other layouts retain the settle gate.
 const years=index===1&&field.source?.id==='nj'&&old?.source===field.source&&
  field.items.size>=10&&Array.from(field.items.keys()).every(s=>/^20\d\d$/.test(s))
 if(same&&!years&&elapsed<3500){
  previous.sig=null
  if(showing)mem.sig=null
  if(elapsed>=600)wait.after=Math.min(600,3505-elapsed)
  return true
 }
 if(showing)return false
 if(!settle(previous,JSON.stringify(Array.from(field.items.keys())),250))return true
 delete mem.pending
 return false
}
const creditFields={name:['课程体系'],need:['要求学分','应修学分'],got:['已修学分','已修读学分'],taking:['正修读学分','正在修读学分','在修学分'],left:['还需学分','未修学分','还需修读学分']}
const courseFields={name:['课程名称'],code:['课程编号','课程代码'],credit:['学分'],status:['修读情况','修读状态'],attr:['课程属性'],degree:['是否学位课'],term:['修读学期','学年学期'],score:['课程成绩','总成绩'],nature:['课程性质']}
const compactTitle=s=>s.replace(iconsRE,'').replace(/\s+/g,'').replace(/^课程体系[:：]/,'')
function comparisonRows(table,mapping,group=0){
 const header=mapping===creditFields?'.list-header-tr':'.sub-table-header-tr'
 const titles=Array.from(table.querySelectorAll(':scope > '+header+' > .header-th'),n=>compactTitle(n.textContent))
 // Identify the unfinished part by position and shape only. A later poll
 // can see another partially built row, even within the same table node.
 const pending=(reason,count=0)=>({pending:['report',group,reason,titles.length,count].join(':')})
 if(!titles.length)return pending('header')
 if(mapping===creditFields&&!titles[0])titles[0]='课程体系'
 const fields=[]
 for(const [key,aliases] of Object.entries(mapping)){
  const indexes=titles.flatMap((s,i)=>aliases.includes(s)?[i]:[])
  if(indexes.length>1)return pending('duplicate-'+key,indexes.length)
  // A plan can omit a course's score or other optional columns. Never
  // substitute positional data from the adjacent remarks column.
  if(!indexes.length&&(mapping===creditFields||['name','status'].includes(key)))return pending('missing-'+key,titles.filter(Boolean).length)
  fields.push({key,index:indexes[0]})
 }
 const lines=table.querySelectorAll(':scope > .list-tr')
 if(lines.length>(mapping===creditFields?1100:350))return incomplete
 const rows=[]
 for(const line of lines){
  const cells=line.querySelectorAll(':scope > .list-td')
  if(cells.length!==titles.length)return pending('cells-'+rows.length,cells.length)
  const row={}
  for(const {key,index} of fields){
   if(index===undefined){row[key]='';continue}
   const cell=cells[index]
   if(cell.querySelector('form,select,input,button,textarea'))return invalid
   const value=clean(cell.textContent.replace(iconsRE,'')).replace(/\s+/g,' ')
   if(value.length>200)return invalid
   row[key]=value
  }
  if(!row.name)return pending('name',rows.length)
  rows.push(row)
 }
 return rows
}
function comparisonPlan(doc,choices){
 // A plain "人才培养方案" is a caption, not a programme identifier.
 // Accept a specific heading only for the requested major and cohort.
 const cohort=/^(?:\[|【)?(20\d\d)(?:级)?(?:\]|】)?/
 const major=compactTitle(choices[2]).replace(cohort,'')
 const titles=find(doc,'h1,h2,h3,h4,[role=heading],.header-item,[class*="title"],.mod-curriculum-system > div,body > div')
  .filter(n=>!n.closest('.mod-item-detail,.total-list')&&n.textContent.length<=125)
  .map(n=>compactTitle(n.textContent))
 const names=titles.filter(s=>/^.+人才培养方案$/.test(s))
 const title=compactTitle(doc.title||'')
 if(!names.length&&/^.+人才培养方案$/.test(title))names.push(title)
 for(const name of names){
  const text=name.replace(/人才培养方案$/,'')
  const year=cohort.exec(text)?.[1]
  if(year&&year!==choices[1].slice(0,4)||text.replace(cohort,'')!==major)return false
 }
 return names[0]||''
}
function comparisonDetails(doc,mem,summary){
 const message=notice(doc,'comparison')
 if(message==='denied'||message==='login')return {type:message}
 const plan=comparisonPlan(doc,summary.choices)
 if(plan===false){
  comparisonStage='identity'
  return settle(mem,'wrong-plan',3500)?{type:'invalid',reselect:2,stage:'identity'}:wait
 }
 if(plan)summary.plan=plan
 const tables=find(doc,'.total-list')
 if(tables.length>1)return invalid
 if(!tables.length){
  const empty=find(doc,'.layui-none,.qz-table-empty,.layui-table-none,.no-data,.empty').some(n=>/未查询到|暂无数据|无相关记录|没有数据/.test(label(n)))
  if(empty)return observed(mem,[],{...summary,notice:emptyNotices.comparison},1000)
  mem.sig=null
  return wait
 }
 const parts=Array.from(doc.querySelectorAll('.mod-item-detail .sub-table'))
 const rows=snapshot(mem,'report',[tables[0],...parts.map(t=>t.closest('.mod-item-detail'))],()=>comparisonReport(tables[0],parts),parts)
 // The result iframe may already be complete while the school is still
 // filling cells. Reject a persistent mismatch without emitting partial data.
 if(rows.pending)return settle(mem,rows.pending,2600)?invalid:wait
 if(!Array.isArray(rows))return rows
 // A skeleton or the totals can arrive ahead of the detail cards.
 if(!rows.length)return observed(mem,[],{...summary,notice:emptyNotices.comparison},8000)
 // Summary, detail blocks and individual rows can arrive in different turns.
 // Restart the quiet period on each material change, even after the first
 // detail has already arrived. A bare legacy summary can settle sooner.
 const modules=doc.querySelector('.mod-curriculum-system,.mod-item-detail')
 return observed(mem,rows,summary,modules||plan?rows.some(r=>r.courses.length)?2500:3500:620)
}
function comparisonReport(table,parts){
 const totals=comparisonRows(table,creditFields)
 if(!Array.isArray(totals))return totals
 const rows=totals.map(row=>({...row,status:'',courses:[]}))
 const details=[]
 for(const table of parts){
  const headings=table.closest('.mod-item-detail').querySelectorAll('.header-content-title')
  const title=headings.length===1?compactTitle(headings[0].textContent.trim()):''
  if(title.length>190)return invalid
  const courses=comparisonRows(table,courseFields,details.length+1)
  if(!Array.isArray(courses))return courses
  details.push({title,courses})
 }
 // Without a single summary row yet, every course would be misclassified
 // as an unmatched detail. A genuinely empty report has no courses either.
 if(!totals.length&&details.some(d=>d.courses.length||d.title))return {pending:'report:missingTotals'}
 // Some summary rows have identical labels and the detail count can differ.
 // Never infer membership by position, and never overwrite an existing card.
 for(const {title,courses} of details){
  if(!courses.length&&!title)continue
  const status=courses.length?'':'暂无课程明细'
  const matches=title&&title!=='合计'?totals.filter(r=>compactTitle(r.name)===title):[]
  if(matches.length===1&&details.filter(d=>d.title===title).length===1){
   Object.assign(rows[totals.indexOf(matches[0])],{courses,status})
  }else{
   const label=title.replace(/[:：]$/,'')
   rows.push({name:label?label+' · 课程明细':'课程明细',need:'',got:'',taking:'',left:'',status,courses})
  }
 }
 if(rows.length>1100)return incomplete
 return rows
}
function comparison(doc,mem){
 comparisonStage='form'
 const choices=options.choices,step=choices?.length
 if(!Array.isArray(choices)||step>3||!Array.from(choices).every(safeOption))return invalid
 const request=JSON.stringify(choices)
 if(mem.request&&mem.request!==request)return invalid
 mem.request=request
 const summary={step,choices}
 // The outer page survives a reload of its form iframe. Keep the submit
 // guard there as well, so a new document never repeats an uncertain click.
 const session=watched[0]||mem
 if(!mem.sent&&session.comparisonSent){comparisonStage='frame';return incomplete}
 // A fresh portal can return an empty 200 for the initial form iframe.
 // A query that has reached a picker or report must never be replayed.
 if(!mem.startedForm&&!doc.body.childElementCount&&!doc.body.textContent.trim()){
  if(doc.readyState!=='complete'||doc.querySelector('meta[http-equiv="refresh" i]'))return wait
  if(!mem.emptyFormAt)mem.emptyFormAt=Date.now()
  return Date.now()-mem.emptyFormAt>=5000?{type:'emptyComparison'}:wait
 }
 mem.startedForm=true
 if(mem.changed&&Date.now()-mem.changed<170)return wait
 if(!mem.sent){
  const opening=revealComparisonField(doc,mem,Math.min(2,step))
  if(opening)return opening
 }
 for(let i=0;!mem.sent&&i<=step&&i<choiceNames.length;i++){
  comparisonStage=choiceIds[i]
  const field=comparisonControl(doc,mem,i)
  if(!field||field.type)return field||wait
  const {input,items,box,disabled,selected}=field
  const requested=choices[i],item=items.get(requested)
  if(field.source?.id===choiceIds[i]&&i<step){
   const bound=mem.boundChoices??=[]
   if(bound[i]&&selected===requested&&bound[i]!==field.source.value)return {type:'invalid',reselect:i}
   if(selected===requested)bound[i]=field.source.value
  }
  if(i<step&&!disabled&&selected===requested&&mem.selected>=i)continue
  if(disabled||!items.size){
   // A placeholder is not an empty answer. Lazy lists may remain blank
   // until opened; a disabled picker can still contain the previous branch.
   if(!disabled&&!items.size&&openComparisonList(doc,mem,field)){mem.sig=null;return wait}
   if(i<step||disabled||field.unpaired){
    if(settle(mem,'unavailable:'+i,8000))return i<step?{type:'invalid',reselect:i}:i?{type:'invalid',reselect:i-1}:incomplete
   }
   if(i===step&&!disabled&&!field.unpaired){
    const reply=observed(mem,[],{...summary,notice:'暂无可选的'+choiceNames[i]+'。'},8000)
    if(reply!==wait)return reply
   }
   if(wait.after&&Date.now()-mem.since<1800)wait.after=Math.min(wait.after,250)
   return wait
  }
  // The school may briefly populate all cohorts, even *after* the year
  // selection has changed. Never present or submit the old mixed list.
  if(i===2&&/^20\d{2}(?:级)?$/.test(choices[1])){
   const expected=choices[1].slice(0,4)
   const stale=Array.from(items.keys()).some(s=>{
    const tag=/^[\[【](20\d{2})(?:级)?[\]】]/.exec(s)
    return tag&&tag[1]!==expected
   })
   if(stale){
    if(settle(mem,'cohort:'+expected,8500))return {type:'invalid',reselect:1}
    wait.after=300
    return wait
   }
  }
  if(waitingForChoices(mem,i,field,i===step))return wait
  if(i===step)return observed(mem,Array.from(items.keys(),name=>({name})),summary,450)
  if(!item){
   if(openComparisonList(doc,mem,field)){mem.sig=null;return wait}
   return settle(mem,'missing:'+i+':'+JSON.stringify(Array.from(items.keys())),4500)?{type:'invalid',reselect:i}:wait
  }
  const dependent=i<2?comparisonControl(doc,mem,i+1):null
  if(selected===requested){
   // Re-trigger a matching default once only when the next picker still
   // needs a parent selection. Do not disturb an already populated child.
   if(i===2||!dependent||dependent.type||!dependent.disabled&&dependent.items.size)continue
  }
  if(mem.selected>=i)return Date.now()-mem.changed<4500?wait:{type:'invalid',reselect:i}
  if(box&&(item.tagName!=='DD'||!visible(item))){
   if(!openComparisonList(doc,mem,field)||!visible(item)||item.tagName!=='DD')return wait
   const opened=comparisonControl(doc,mem,i)
   if(!opened||opened.type)return opened||wait
   if(opened.input!==input||opened.disabled||opened.items.get(requested)!==item)return wait
  }
  if(box){
   if(!click(item))return invalid
  }else{
   input.selectedIndex=item.index
   for(const name of ['input','change'])input.dispatchEvent(new doc.defaultView.Event(name,{bubbles:true}))
  }
  mem.selected=i;mem.changed=Date.now()
  if(i<2)mem.pending={index:i+1,field:dependent&&!dependent.type?dependent:null,at:mem.changed}
  return {type:'wait',after:175}
 }
 comparisonStage=mem.sent?'frame':'query'
 const frames=doc.querySelectorAll('iframe#tabIframe,iframe[name="tabIframe"]')
 if(frames.length>1)return invalid
 const frame=frames[0],path='/xxwcqk/xxwcqkonkctx.do'
 if(!mem.sent){
  const scope=doc.querySelector('select#yx')?.closest('.layui-form.qz-search')||doc
  const buttons=find(scope,'button[type=button],input[type=button]').filter(n=>(n.tagName==='INPUT'?value(n):label(n)).replace(iconsRE,'')==='查询')
  if(!buttons.length)return wait
  if(buttons.length!==1||buttons[0].querySelector('form,input,a[href],button'))return invalid
  mem.oldReport=frame?.contentDocument
  if(reportFrame(frame,path)){
   mem.oldTable=mem.oldReport.querySelector('.total-list')
   mem.oldRows=Array.from(mem.oldReport.querySelectorAll('.total-list > .list-tr,.mod-item-detail .sub-table > .list-tr'))
  }
  if(buttons[0].matches(':disabled,[aria-disabled=true],.layui-disabled'))return wait
  session.comparisonSent=true
  if(!click(buttons[0]))return invalid
  mem.sent=Date.now()
  comparisonStage='frame'
  return wait
 }
 if(visible(frame)&&frame.contentDocument&&find(frame.contentDocument,'input[type=password]').length)return {type:'login'}
 const report=reportFrame(frame,path)
 if(!report||!visible(frame))return wait
 // The school may refresh the frame in place. A persistent wrapper is not
 // stale if all old result rows have actually been replaced after our click.
 if(report===mem.oldReport){
  if(!mem.oldRows||mem.oldRows.some(row=>report.contains(row)))return wait
  if(!mem.oldRows.length&&mem.oldTable===report.querySelector('.total-list')&&!report.querySelector('.total-list > .list-tr'))return wait
 }
 if(mem.boundChoices){
  for(let i=0;i<choices.length;i++){
   if(!mem.boundChoices[i])continue
   const controls=doc.querySelectorAll('select#'+choiceIds[i])
   const source=controls[0]
   if(controls.length!==1||source.value!==mem.boundChoices[i]||source.selectedOptions[0]?.label.trim()!==choices[i]){
    comparisonStage=choiceIds[i]
    return settle(mem,'lost:'+i,2800)?{type:'invalid',reselect:i}:wait
   }
  }
 }
 comparisonStage='report'
 return comparisonDetails(report,mem,summary)
}
function readAcademic(doc,mem){
 const kind=options.phase
 if(busy(doc))return wait
 const message=notice(doc,kind)
 if(message==='blocked'||message==='denied'||message==='login')return {type:message}
 if(message)return observed(mem,[],{notice:message},650)
 if(kind==='record'||kind==='graduation')return academicCard(doc,mem)
 if(kind==='conclusion')return conclusion(doc,mem)
 if(kind==='comparison')return comparison(doc,mem)
 return academicTable(doc,mem,kind)
}

function menu(doc,mem){
 const course=options.phase==='course'
 const target=choice?choice[2]:course?'学期理论课表':'调停课查询',group=choice?choice[1]:course?'我的课表':'日常管理'
 mem.attempt=(mem.attempt||0)+1
 if(mem.opened&&(mem.attempt-mem.opened<19||Date.now()-mem.openAt<8700))return wait
 const compactMenu=options.phase==='comparison'||options.phase==='record'
 const pick=(q,s)=>find(doc,q).find(el=>(compactMenu?titleOf(el):label(el))===s&&!el.querySelector('input,form,button'))
 // Advance immediately after a known menu click. A slow or absent menu
 // still uses the coordinator's bounded backoff.
 const advance={type:'wait',after:70}
 // DGUT's portal has three levels. Prefer the visible side menu over free-text search.
 const leaf=()=>pick('.menu-three>span,li.menu-three,dd>span,[role=menuitem],a',target)
 const openLeaf=()=>{
  const item=leaf()
  if(!item||!click(item))return false
  mem.opened=mem.attempt;mem.openAt=Date.now()
  return true
 }
 if(openLeaf())return advance
 // Focusing the search box during the dropdown animation closes the
 // just-opened submenu on small/hidden WebViews. Look for the leaf first.
 if(compactMenu&&mem.expandAt&&Date.now()-mem.expandAt<1400)return wait
 // Synchronous menus can expose the next exact, visible label in this
 // same turn. Stop at any pending animation. Never re-click an ancestor.
 const section=()=>pick('.menu-two-label span,.menu-two-label',group)
 const openGroup=second=>{
  if(!second||!click(second))return wait
  mem.group=mem.attempt
  if(compactMenu)mem.expandAt=Date.now()
  if(!busy(doc)&&!find(doc,'input[type=password]').length)openLeaf()
  return advance
 }
 const second=section()
 if(second){
  if(!mem.group||mem.attempt-mem.group>12){
   return openGroup(second)
  }
 }else{
  const first=pick('.menu-one-label span,.menu-one-label',choice?choice[0]:'培养服务')
  if(first&&(!mem.root||mem.attempt-mem.root>14)){
   if(click(first)){
    mem.root=mem.attempt
    if(!busy(doc)&&!find(doc,'input[type=password]').length&&!openLeaf()){
     const ready=section()
     if(ready)return openGroup(ready)
    }
    return advance
   }
   return wait
  }
 }
 if(compactMenu&&mem.root&&!mem.group&&mem.attempt-mem.root<6)return wait
 const generic=pick('li:not(.tag),dd,[role=option]',target)
 if(generic&&!generic.closest('form')&&click(generic)){mem.opened=mem.attempt;mem.openAt=Date.now();return advance}
 const q=doc.getElementById('xsSearch')
 if(compactMenu&&mem.typed&&visible(q)&&q.matches('.right-search .qz-searchSelect .layui-select-title input[placeholder="请选择"]')){
  // Some compact search results are plain spans, with no dd or menu class.
  // Never search document-wide for a matching title or click a partial hit.
  const matches=find(q.closest('.right-search'),'span').filter(n=>label(n).replace(iconsRE,'')===target&&
   !n.closest('.layui-select-title,button,a[href]')&&!n.querySelector('form,input,button,a[href],select'))
  const leaves=matches.filter(n=>!matches.some(other=>other!==n&&n.contains(other)))
  if(leaves.length>1)return invalid
  if(leaves.length===1&&click(leaves[0])){mem.opened=mem.attempt;mem.openAt=Date.now();return advance}
 }
 if(q&&visible(q)&&['text','search'].includes(q.type)&&!mem.tried){
  mem.tried=true;q.focus();q.click();return wait
 }
 if(q&&visible(q)&&mem.tried&&!mem.typed&&['text','search'].includes(q.type)&&!q.readOnly){
  mem.typed=true;q.value=target
  q.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}))
  q.dispatchEvent(new doc.defaultView.KeyboardEvent('keyup',{bubbles:true,key:compactMenu?target.slice(-1):'询'}))
  return wait
 }
 return wait
}
function inspect(win,depth){
 if(depth>4)return null
 try{
  if(win.location.origin!==origin)return null
  const doc=win.document,path=win.location.pathname
  if(doc.readyState==='loading'||!doc.body)return null
  if(/login|authserver|logout|oauth|caslogin|sso/i.test(path))return {type:'login'}
  const wanted=choice?choice[3]:options.phase==='course'?schedule:'/xskb/xskb_ttkmx.do'
  const detail=options.phase==='completion'&&path.toLowerCase()==='/xxwcqk/xxwcqkonkctx.do'
  const root=path===home
  const emptyLanding=depth===0&&path==='/'&&win.location.href===origin+'/'&&
   doc.readyState==='complete'&&!doc.body.childElementCount&&!doc.body.textContent.trim()&&
   !doc.querySelector('meta[http-equiv="refresh" i]')
  const courseTab=options.phase==='list'&&path.toLowerCase()==='/kbcx/kbxx_kc'
  if(!root&&!emptyLanding&&!detail&&!courseTab&&path.toLowerCase()!==wanted)return null
  const stateKey='__gkReadOnlySync',key=options.ticket+'-'+options.phase
  if(find(doc,'input[type=password]').length){
   release(win[stateKey])
   return {type:'login'}
  }
  if(!win[stateKey]||win[stateKey].ticket!==key){
   release(win[stateKey])
   win[stateKey]={ticket:key}
  }
  const mem=win[stateKey]
  if(choice)watched.push(mem)
  // A successful SSO return can finish with an empty 200 response at the
  // student home. Never refresh form pages, redirects, or a loaded report.
  if(emptyLanding||root&&depth===0&&win.location.href===origin+home&&doc.readyState==='complete'&&
     !doc.body.childElementCount&&!doc.body.textContent.trim()&&
     !doc.querySelector('meta[http-equiv="refresh" i]')&&!mem.opened){
   if(!mem.blankAt)mem.blankAt=Date.now()
   return Date.now()-mem.blankAt>=3500?{type:'emptyHome'}:wait
  }
  mem.blankAt=0
  if(options.phase==='comparison'&&path.toLowerCase()===wanted)comparisonStage='form'
  if(options.phase==='comparison'&&depth===1&&path.toLowerCase()===wanted&&!mem.sized){
   // At a phone width of 390 px the campus navigation leaves a 158 px
   // iframe and a 4 px field. Resize only the verified read-only frame,
   // once, without navigating it or changing the login page.
   const frame=win.frameElement
   if(frame?.id==='NEW_XSD_XJCJ_XJGL_XXWCQKLB'&&frame.ownerDocument.location.pathname===home&&
      frame.clientWidth<1024&&!find(frame.ownerDocument,'input[type=password]').length){
    mem.sized=true
    frame.style.minWidth='1024px'
    return {type:'wait',after:120}
   }
  }
  if(!root&&academic)return readAcademic(doc,mem)
  let children=find(doc,'iframe,frame')
  if(root&&options.phase==='comparison'){
   const named=children.filter(el=>el.id==='NEW_XSD_XJCJ_XJGL_XXWCQKLB')
   if(named.length>1)return invalid
   if(named.length){
    comparisonStage=mem.comparisonSent?'frame':'form'
    children=named
   }
  }
  for(const el of children){
   const link=el.getAttribute('src')||''
   if(root&&!link.toLowerCase().includes(wanted)&&el.title!==(choice?choice[2]:options.phase==='course'?'学期理论课表':'调停课查询')){
    // A named target iframe can navigate without changing its src attribute.
    if(options.phase!=='comparison'&&options.phase!=='record')continue
    try{
     const target=el.contentWindow.location
     if(target.origin!==origin||target.pathname.toLowerCase()!==wanted)continue
    }catch(_){continue}
   }
   const result=inspect(el.contentWindow,depth+1)
   if(root&&options.phase==='comparison'&&el.id==='NEW_XSD_XJCJ_XJGL_XXWCQKLB'){
    // A failed first subframe load may leave an unreadable document.
    // Re-enter only the fixed HTTPS portal, never follow a supplied URL.
    if(result)mem.sawForm=true
    else if(!mem.sawForm&&link){
     const endpoint=new URL(link,doc.baseURI)
     if(endpoint.origin!==origin||endpoint.pathname.toLowerCase()!==wanted)return wait
     if(!mem.loadingFormAt)mem.loadingFormAt=Date.now()
     if(Date.now()-mem.loadingFormAt>=10000)return {type:'emptyComparison'}
    }
   }
   if(result)return result
   if(link.toLowerCase().includes(wanted))return wait
  }
  if(root&&options.phase==='comparison'&&mem.comparisonSent){comparisonStage='frame';return incomplete}
  if(root&&options.phase==='comparison'&&comparisonStage==='form')return wait
  if(root)return menu(doc,mem)
  if(find(doc,'.layui-layer-loading,.el-loading-mask,.loading-mask,.layui-table-loading,.ant-spin-spinning,[aria-busy=true]').length)return wait
  if(choice){
   if(options.phase==='cal')return teachingCalendar(doc,mem)
   if(options.phase==='list'){
    const stage=courseSearch(doc,mem,!courseTab)
    if(stage)return stage
   }
   if(options.phase==='completion')return detail?studyProgress(doc,mem):wait
   if(options.phase==='classroom')return classroom(doc,mem)
   return studyTable(doc,mem,options.phase)
  }
  if(options.phase==='course')return timetable(doc,mem)
  const entry=changes(doc,mem)
  if(entry)return entry
  if(!mem.queried&&getTerm(doc,readable(doc))){mem.queried=true;query(doc)}
  return wait
 }catch(_){}
 return null
}
const reply=inspect(window,0)||wait
if(reply.type!=='wait')watched.forEach(release)
if(options.phase==='comparison'&&(['wait','incomplete','emptyComparison'].includes(reply.type)||
   reply.type==='invalid'&&reply.reselect==null))reply.stage=comparisonStage
if(reply.type==='course'&&location.pathname===home){
 window.__gkCourseTicket=options.ticket
 reply.source.bound=true
}
return reply
})
