'use strict'
// Query results stay in this in-memory session. Only an exam explicitly
// added to the user's calendar is stored with their other local events.
window.GKStudyUI=(()=>{
 const titles={grade:'课程成绩',exam:'考试安排',attendance:'我的考勤',completion:'学业进度',classroom:'找教室'}
 const title=k=>titles[k]||'教务查询'
 const cache=new Map(),partCache=new Map()
 let selectedPart=null
 let kind='',query='',filter='',category='',order='',limit=30,roomDay=1,first=1,last=2,wanted=0
 let loading=false,requestError='',rows=[],hidden=new Set(),timer=0,refreshFrame=0
 const fmt=(x,dec=2)=>x==null?'—':Number(x).toFixed(dec).replace(/\.0+$/,'').replace(/(\.\d*[1-9])0+$/,'$1')
 const join=(...a)=>a.filter(x=>x!=null&&String(x).trim()).map(E).join(' · ')
 const strip=v=>String(v||'').slice(0,110)
 const num=GKStudy.num
 const choices=(items,selected,all)=> (all?opt('',all,selected):'')+items.map(x=>Array.isArray(x)?opt(x[0],x[1],selected):opt(x,x,selected)).join('')
 const select=(key,label,list,selected,all='')=>'<label>'+label+'<select data-study="'+key+'">'+choices(list,selected,all)+'</select></label>'
 const stat=(v,n)=>'<div><b>'+E(v)+'</b><small>'+E(n)+'</small></div>'
 const stats=(...a)=>'<div class="studyStats">'+a.join('')+'</div>'
 const div=(cls,body)=>'<div class="'+cls+'">'+body+'</div>'
 const when=d=>md(now(d.at).date)+' '+now(d.at).time
 const head=(top,body,side='')=>'<div class="studyTop"><div><b>'+E(top)+'</b><small>'+body+'</small></div>'+side+'</div>'
 const chip=(v,cls='')=>'<span class="tag '+cls+'">'+E(v)+'</span>'
 const unique=(data,key)=>[...new Set(data.map(x=>x[key]).filter(Boolean))]
 const countLabel=(a,unit='条')=>'<div class="studyCount">'+a.length+' '+unit+'</div>'
 function forget(inDetail=false){
  cache.clear();hidden.clear();rows=[];partCache.clear();selectedPart=null
  if(inDetail&&modal==='study')draw()
  clearTimeout(timer)
 }
 function dismiss(){
  selectedPart=null;GKLink.cancelStudy();kind='';loading=false;requestError='';query='';rows=[];hidden.clear()
  cancelAnimationFrame(refreshFrame)
 }
 function progress(n,total){
  const label=$('#studyLoading')
  if(label&&kind)label.textContent='已核对 '+n+(total?' / '+total:'')+' 条，正在翻页…'
 }
 function failed(k,msg,code){
  if(k!==kind||modal!=='study')return
  if(code==='login')forget()
  loading=false;requestError=msg;draw()
 }
 function loaded(k,s){
  if(k!==kind||modal!=='study')return
  loading=false
  hidden.clear()
  if(k==='classroom'&&wanted&&s.week!==wanted)return failed(k,'没有获取到所选周次，请重试。')
  if(k==='grade')partCache.clear()
  cache.set(k,s);requestError='';wanted=0
  clearTimeout(timer)
  timer=setTimeout(()=>{
   forget()
   if(modal==='study'&&!loading)failed(kind,'为保护个人信息，已清除本次查询。需要时可重新查询。')
  },15*60*1000)
  draw()
 }
 function open(k,week=0){
  if(!GKStudy.kinds.includes(k))return
  if(modal==='study')dismiss()
  kind=k;query='';filter='';category='';order='';hidden.clear();limit=30;wanted=week
  roomDay=day(today())
  first=Math.max(1,TIMES.findIndex(x=>x[1]>now().time)+1)
  last=Math.min(11,first+(first%2))
  loading=false;requestError=''
  const s=cache.get(kind)
  if(s&&(Date.now()-s.at>=15*60*1000))cache.delete(kind)
  if(!cache.has(kind)||week&&s?.week!==week||kind==='classroom'&&Date.now()-s.at>90000)return refresh()
  draw()
 }
 function refresh(){
  if(loading)return
  if(!GKLink.available){requestError='请在安装版莞课中使用学校查询。';return draw()}
  loading=true;requestError='';draw()
  if(!GKLink.queryStudy(kind,wanted))failed(kind,'请先完成正在进行的教务登录，再刷新。')
 }
 function intro(s){
  const note=s?(s.term+' · '+when(s)+' 查询'):'仅向学校发起本次查询'
  return '<div class="studyBar"><small>'+E(note)+'</small>'+btn(loading?'studyCancel':'studyRefresh',I(loading?'x':'refresh-cw',16)+(loading?'取消':'刷新'),'text')+'</div>'+
   (loading?'<div role="status" class="studyLoading"><i></i><span id="studyLoading">正在读取'+E(title(kind))+'…</span></div>':'')+
   (requestError?div('note warn',E(requestError)+(s?' 下方保留上次查询结果。':'')):'')
 }
 function controls(s){
  const a=s.rows
  const search='<div class="searchBox">'+I('search',18)+'<input type="search" id="studySearch" autocomplete="off" maxlength="80" placeholder="'+(kind==='classroom'?'教学楼、教室名或类型':kind==='completion'?'课程体系或课程名':'输入课程名或课程编号')+'" value="'+E(query)+'" aria-label="搜索当前查询结果"></div>'
  let top=''
  if(kind==='grade'){
   const terms=unique(a,'term').sort().reverse()
   if(!terms.includes(filter))filter=''
   if(!unique(a,'attribute').includes(category))category=''
   top=select('filter','开课学期',terms,filter,'全部学期')+select('category','课程属性',unique(a,'attribute'),category,'全部属性')+select('order','排序',[['','原始顺序'],['score','成绩从高到低'],['points','绩点从高到低'],['credit','学分从高到低']],order)
  }else if(kind==='attendance'){
   top=select('filter','考勤结果',unique(a,'status'),filter,'全部结果')+select('category','教学周',unique(a,'week').sort((x,y)=>x.localeCompare(y,'zh-CN',{numeric:true})),category,'全部周次')
  }else if(kind==='classroom'){
   const weeks=range(1,Math.max(20,s.week)).map(n=>[n,'第 '+n+' 周'])
   const pp=range(1,11).map(n=>[n,n+' 节'])
   top=select('roomWeek','教学周',weeks,s.week)+select('roomDay','星期',range(1,7).map(n=>[n,nameOf(n)]),roomDay)+select('first','从',pp,first)+select('last','至',pp,last)
  }
  return (top?div('studyFilter '+kind,top):'')+search
 }
 function draw(){
  if(!kind)return
  const s=cache.get(kind)
  const emptyState=(!s&&!loading)?empty('cloud-off','暂时没有可显示的结果','你可以重新查询，或在学校原页核对。',btn('studyRefresh','重新查询','secondary')):''
  const footer=div('studyFooter',btn('studyClear','清除查询记录','text')+btn('studySource',I('external-link',15)+'核对学校原页','text'))
  show(title(kind),'<section class="study">'+intro(s)+(s&&s.rows.length?controls(s):'')+'<div id="studyResults"></div>'+emptyState+
   '<p class="hint">查询结果仅在本次使用中暂存，退出学校登录时清除。单独加入日程的考试会保留。</p>'+footer+'</section>','study')
  results()
 }
 function grades(s){
  const a=GKStudy.search(s.rows,query).filter(x=>(!filter||x.term===filter)&&(!category||x.attribute===category))
  if(order)a.sort((a,b)=>(num(b[order])??-1)-(num(a[order])??-1))
  rows=a
  const included=a.filter(x=>!hidden.has(x)),g=GKStudy.metrics(included)
  let top=stats(stat(fmt(g.gpa),'加权绩点'),stat(fmt(g.weighted),'加权均分'),stat(fmt(g.pointCredits),'计入绩点的学分'))
  top+='<details class="studyExplain"><summary>已选 '+included.length+' 门 · '+g.pointRows+' 门有可计绩点</summary><p>按所选课程的校方绩点和学分加权，均分只计算有数字成绩的课程。课程缺少对应数值时不参与该项，重修与重复课程请自行取消勾选。仅供试算，校方认定以正式成绩单为准。</p></details>'
  if(!a.length)return top+noMatches()
  top+='<div class="studyTitle"><b>科目明细</b>'+btn('studyReset','全部计入','text')+'</div>'
  return top+div('studyList',a.slice(0,limit).map((x,i)=>'<article class="gradeRow">'+
    '<label class="studyCheck"><input type="checkbox" data-include="'+i+'" aria-label="计入 '+E(x.name)+'" '+(hidden.has(x)?'':'checked')+'></label>'+
    btn('parts:'+i,head(x.name,join(x.credit?x.credit+' 学分':'',x.points?'绩点 '+x.points:'',x.attribute),'<strong>'+E(x.score||'待公布')+'</strong>')+'<small>查看分项 '+I('chevron-right',14)+'</small>','gradeDetail')+'</article>').join(''))
 }
 function breakdown(){
  if(!selectedPart)return
  const {row,data,error,index}=selectedPart
  const extra=join(row.term,row.code,row.method,row.examType,row.flag)
  const nav=btn('partsBack',I('chevron-left',16)+'全部成绩','text')
  const title=head(row.name,extra,'<strong>'+E(row.score||'待公布')+'</strong>')
  const detail=data?'<div class="gradeParts">'+data.parts.map(p=>{
   const percent=p.weight.trim().match(/^(\d+(?:\.\d+)?)\s*[%％]$/)
   const frac=percent?Math.min(100,+percent[1]):null
   const tag=p.weight?'占比 '+p.weight:'占比未公布'
   return '<section class="component" data-fraction="'+(frac==null?'':frac)+'">'+head(p.name,E(tag),'<strong>'+E(p.score||'未公布')+'</strong>')+(frac==null?'':'<progress max="100" value="'+frac+'"></progress>')+'</section>'
  }).join('')+'</div><p class="hint">分数、占比与总评按学校明细分别展示。空白表示未公布，零分和 0% 保留原值。</p>':
  error?'<p class="note warn">'+E(error)+'</p>':div('studyLoading','<i></i>正在查询本门课的分项成绩…')
  show('成绩明细','<section class="study"><div class="studyBar">'+nav+(data||error?btn('partRefresh','重新查询','text'):btn('partsBack','取消','text'))+'</div><div id="studyResults">'+title+detail+'</div>'+btn('studySource','核对学校原页','text block')+'</section>','study')
 }
 function partFailed(message){
  if(kind!=='grade'||modal!=='study')return
  if(!selectedPart)return failed(kind,message)
  selectedPart.error=message;loading=false;breakdown()
 }
 function partLoaded(data){
  const pick=selectedPart
  if(!pick||!GKStudy.matchesGrade(data,pick.row,pick.index))return partFailed('成绩记录发生变化，请刷新成绩列表后再查看。')
  pick.data=data;partCache.set(pick.row,data);loading=false;breakdown()
 }
 function pickPart(i,force=false){
  if(loading||kind!=='grade'||!rows[i])return
  const row=rows[i],index=cache.get(kind)?.rows.indexOf(row)??-1
  if(index<0)return
  selectedPart={row,index,i,data:force?null:partCache.get(row)}
  breakdown()
  if(selectedPart.data)return
  loading=true
  if(!GKLink.queryStudy('grade',0,index+1))partFailed('请先结束正在进行的教务查询。')
 }
 function partBack(){
  if(!selectedPart)return false
  if(loading)GKLink.cancelStudy()
  selectedPart=null;loading=false;draw();return true
 }
 function exams(s){
  const a=GKStudy.search(s.rows,query)
  const key=r=>{const slot=GKStudy.examSlot(r.when);return slot?slot.date+slot.begin:'z'}
  a.sort((a,b)=>key(a).localeCompare(key(b)));rows=a
  if(!a.length)return noMatches()
  return countLabel(a,'场考试')+a.slice(0,limit).map((r,i)=>{
   const x=GKStudy.examInfo(r,t,demo?[]:items)
   const info=x.slot?pretty(x.slot.date)+'　'+x.slot.begin+' – '+x.slot.end:r.when||'另行通知'
   const place=join(r.campus,r.room,r.seat?'座位 '+r.seat:'')
   return '<article class="studyCard">'+head(r.name,join(r.code,r.session),chip(x.state||'时间待核'))+
    '<p class="studyTime">'+I('clock',16)+E(info)+'</p><p class="studyTime">'+I('map-pin',16)+(place||'地点待公布')+'</p>'+
    (r.remark?'<small>'+E(r.remark)+'</small>':'')+
    (x.conflicts?.length?'<p class="warn">与「'+E(x.conflicts[0].name)+'」等 '+x.conflicts.length+' 项安排重叠</p>':'')+
    (x.duplicate?btn('detail:'+x.duplicate.key,'已加入日程 · 查看','text'):x.slot&&x.within&&!demo?btn('studyExam:'+i,I('calendar-plus',17)+'加入我的日程','secondary block top'):div('hint',!x.slot?'时间格式待核对，未自动加入日程。':demo?'先同步课表，再把考试加入日程。':'不在当前学期的日期范围内。'))+'</article>'
  }).join('')
 }
 function attendance(s){
  const a=GKStudy.search(s.rows,query).filter(r=>(!filter||r.status===filter)&&(!category||r.week===category))
  rows=a
  if(!a.length)return noMatches()
  const groups=new Map()
  for(const r of a)groups.set(r.status,(groups.get(r.status)||0)+1)
  const counts=[...groups.entries()].map(([k,n])=>chip(k+' '+n)).join('')
  return '<div class="studyBadges">'+counts+'</div><p class="hint">共 '+a.length+' 条校方记录。未登记的课次不计作缺勤。</p>'+
   div('studyList',a.slice(0,limit).map(x=>'<article>'+head(x.name,join(x.week?/周/.test(x.week)?x.week:'第 '+x.week+' 周':'',x.day&&/^[1-7]$/.test(x.day)?nameOf(+x.day):x.day,x.periods),chip(x.status,/迟到|旷课|缺勤|早退/.test(x.status)?'bad':''))+'<small>'+join(x.time,x.units?'学时/次数 '+x.units:'')+'</small></article>').join(''))
 }
 function completion(s){
  const a=GKStudy.search(s.rows,query)
  rows=a
  if(!a.length)return noMatches()
  const unfinished=a.filter(x=>num(x.left)>0)
  return stats(stat(a.length,'课程体系'),stat(unfinished.length,'还需学分的体系'),stat(a.reduce((n,r)=>n+r.courses.length,0),'课程明细'))+
   '<p class="hint">学分要求按体系分别列出，可能交叉计算。毕业资格请以学校审核为准。</p>'+
   a.slice(0,limit).map(r=>{
    const got=num(r.got),need=num(r.need),left=num(r.left)
    const progress=need&&got!=null?'<progress aria-label="'+E(r.name)+'" value="'+Math.min(got,need)+'" max="'+need+'"></progress>':''
    const courses=query&&!r.name.toLowerCase().includes(query.toLowerCase())?GKStudy.search(r.courses,query):r.courses
    const text=join(got!=null?'已修 '+got:'',need!=null?'要求 '+need:'',left!=null?'还需 '+left:'')||'学校未列出学分要求'
    return '<details class="studyCard" '+(query?'open':'')+'><summary>'+head(r.name,text,r.status?chip(r.status,left>0?'bad':''):'')+progress+'<small>'+courses.length+' 门课 · 查看明细</small></summary>'+
     courses.map(c=>'<div class="moduleLine">'+head(c.name,join(c.term,c.credit?c.credit+' 学分':'',c.attr,c.degree==='是'?'学位课':''),chip(c.status||'待核对'))+'</div>').join('')+'</details>'
   }).join('')
 }
 function rooms(s){
  const a=GKStudy.search(GKStudy.roomSlots(s,roomDay,first,last),query)
  rows=a
  const rangeText='第 '+s.week+' 周 · '+nameOf(roomDay)+' · '+TIMES[first-1][0]+'–'+TIMES[last-1][1]
  const personal=!demo&&week(t,today())===s.week&&K.TERMS[s.term]===t.start&&items.some(x=>x.week===s.week&&x.day===roomDay&&x.begin<TIMES[last-1][1]&&x.end>TIMES[first-1][0])
  const note=div('studyNotice','<b>'+E(rangeText)+'</b><p>有 '+a.length+' 间未标占用。成组节次按整组核对，实际开放与临时借用请到场确认。</p>'+(personal?'<p class="warn">这段时间你已有安排。</p>':''))
  if(!a.length)return note+noMatches()
  return note+div('studyList',a.slice(0,limit).map((r,i)=>'<details class="roomRow"><summary>'+head(r.name,join(r.roomType,r.capacity?'座位 '+r.capacity:''),I('chevron-down',15))+'</summary><div class="periodGroups">'+s.groups.map((g,j)=>{
   const busy=r.marks[(roomDay-1)*s.groups.length+j]!=='0'
   return '<span class="'+(busy?'taken':'')+'">'+g.join('–')+' 节<small>'+(busy?'占用或锁定':'未标占用')+'</small></span>'
  }).join('')+'</div>'+(!demo&&K.TERMS[s.term]===t.start&&s.week<=t.count?btn('studySeat:'+i,'记入自习日程','text'):'')+'</details>').join(''))
 }
 const noMatches=()=>empty('search','没有符合条件的结果','换个关键词，或者调整筛选条件。')
 function results(){
  const s=cache.get(kind),node=$('#studyResults')
  if(!s||!node)return
  if(!s.rows.length){rows=[];node.innerHTML=empty('calendar-check','学校暂未查到记录',kind==='exam'?'当前学期没有已公布的考试安排，后续可刷新查看。':'已按学校默认范围查询。请留意学校公布时间。');return}
  node.innerHTML=({grade:grades,exam:exams,attendance,completion,classroom:rooms})[kind](s)+(rows.length>limit?btn('studyMore','再看 '+Math.min(30,rows.length-limit)+' 条','secondary block top'):'')
 }
 function addExam(i){
  if(kind!=='exam'||!rows[i]||demo)return
  const row=rows[i],x=GKStudy.examInfo(row,t,items)
  if(!x.slot||!x.within||x.duplicate)return toast('请核对日期，或检查日程里是否已有这场考试。')
  const record={id:uid(),name:row.name,...x.slot,kind:'考试',color:4,room:strip(row.room),note:[row.campus,row.seat?'座位 '+row.seat:'',row.remark].filter(Boolean).join(' · ')}
  if(modify(a=>a.events.push(record))){
   results();render();toast(x.conflicts.length?'已加入日程，请注意时间冲突。':'已加入日程，可在「日程 → 考试」查看。')
  }
 }
 function addSeat(i){
  const s=cache.get('classroom'),r=rows[i]
  if(!s||!r||kind!=='classroom'||demo||K.TERMS[s.term]!==t.start||s.week>t.count)return
  dismiss();eventForm('','活动')
  const f=$('#eventForm')
  if(!f)return
  const at=K.times({first,last,room:r.name})
  for(const [k,v] of Object.entries({name:'自习',date:dateOf(t,s.week,roomDay),begin:at.begin,end:at.end,room:r.name,note:'个人日程，不代表预约成功。请到场核对教室开放情况。'}))f.elements[k].value=v
 }
 function action(code){
  const [a,b]=code.split(':')
  if(a==='study'&&GKStudy.kinds.includes(b)){open(b);return true}
  if(!kind||modal!=='study')return false
  switch(a){
   case 'parts':pickPart(+b);break
   case 'partsBack':partBack();break
   case 'partRefresh':if(selectedPart)pickPart(selectedPart.i,true);break
   case 'studyRefresh':refresh();break
   case 'studyCancel':close();break
   case 'studyClear':forget();close();toast('本次查询数据已清除');break
   case 'studySource':{const prev=kind;close();live(prev);break}
   case 'studyMore':limit+=30;results();break
   case 'studyReset':hidden.clear();results();break
   case 'studyExam':addExam(+b);break
   case 'studySeat':addSeat(+b);break
   case 'close':return false
   default:if(a==='detail')dismiss();return false
  }
  return true
 }
 document.addEventListener('input',e=>{
  if(e.target.id!=='studySearch'||!kind)return
  query=e.target.value;limit=30
  cancelAnimationFrame(refreshFrame);refreshFrame=requestAnimationFrame(results)
 })
 document.addEventListener('change',e=>{
  if(!kind||modal!=='study')return
  const el=e.target,val=el.value
  if(el.hasAttribute('data-include')){
   const r=rows[+el.dataset.include]
   if(!r)return
   if(el.checked)hidden.delete(r);else hidden.add(r)
   const index=+el.dataset.include
   results()
   $('#studyResults [data-include="'+index+'"]')?.focus({preventScroll:true})
   return
  }
  switch(el.dataset.study){
   case 'filter':filter=val;break
   case 'category':category=val;break
   case 'order':order=val;break
   case 'roomWeek':
    if(loading){el.value=cache.get(kind)?.week;return}
    wanted=+val;refresh();return
   case 'roomDay':roomDay=+val;break
   case 'first':first=+val;last=Math.max(first,last);$('[data-study=last]').value=last;break
   case 'last':last=+val;first=Math.min(first,last);$('[data-study=first]').value=first;break
   default:return
  }
  limit=30;results()
 })
 return {title,open,loaded,failed,progress,dismiss,forget,action,partLoaded,partFailed,partBack}
})()
