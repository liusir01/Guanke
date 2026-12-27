'use strict'
// Only course titles, published teaching groups, directories and public attachment locators.
// Course matching stays on the device. Network access requires a separate tap.
window.GKOutline=(()=>{
 const data=window.GKCatalog
 const normalize=name=>String(name||'').normalize('NFKC').toLowerCase()
  .replace(/^\s*\((?:面授公选|网络公选|线上公选|公共选修|混合公选|网课|公选)\)\s*/,'')
  .replace(/[\s·_（）()【】《》\[\]—–\-、:：.，,\/]+/g,'')
  .replace(/([\u3400-\u9fff])(iii|ii|iv|i|v)$/,(_,prefix,n)=>prefix+['','i','ii','iii','iv','v'].indexOf(n))
 function termOf(term){
  const [year,month]=String(term?.start||'').split('-').map(Number)
  return year>=2000&&month>=1&&month<=12?(month>=7?year*10+1:month===1?(year-1)*10+1:(year-1)*10+2):0
 }
 const season=code=>code?(Math.floor(code/10)+(code%10===2?1:0))+(code%10===2?' 春':' 秋'):'学期未注明'
 const category={s:'教学大纲',p:'授课计划',a:'大纲页附件'}
 let entries,byName
 const pe=[],activities=new Map()
 // The Education School's public PE program is separate from its sports major.
 // Match the umbrella syllabus before a student has chosen a particular activity.
 const peAlias={游泳:'游泳与体能',体能游泳:'游泳与体能',健身:'健身健美',健美:'健身健美',气功:'健身气功'}
 const marker=/^(?:第?[一二三四五六七八1-8上下](?:学期)?|viii|vii|vi|iv|iii|ii|v|i|选项课?|专项课?|通识必修课?|必修课?|选修课?|初级班?|中级班?|高级班?|提高班|基础班)+/
 const trailing=/(?:(?:[1-9]班|选项课?|专项课?|通识必修课?|必修课?|选修课?|初级班?|中级班?|高级班?|提高班|基础班|第?[一二三四五六七八1-8上下](?:学期)?|viii|vii|vi|iv|iii|ii|v|i))+$/
 function peTopic(name){
  const key=normalize(name).replace(/(?:课程)?(?:教学大纲|课程大纲|授课计划|教学计划表|教学进度表)$/,'')
  if(!pe.length||activities.has(key))return null
  const prefix=/^(?:大学体育课?|公共体育(?:课程|课)?|公体(?:课程|课)?|体育(?:课程|课)?)(.*)$/.exec(key)
  const suffix=/^(.+?)(?:公体课?|公共体育课?)$/.exec(key)
  if(!prefix&&!suffix)return null
  const sport=(prefix?prefix[1]:suffix[1]).replace(marker,'').replace(trailing,'')
  if(!sport)return {subject:''}
  const subject=activities.get(sport)||activities.get(peAlias[sport])
  if(subject)return {subject}
  // Never turn other courses (e.g. 体育心理学) into PE.
  return /^(?:公共体育选项课|公体课|(?:公共|大学)?体育课?[\s(（·-])/.test(String(name).trim())?{unknown:true}:null
 }
 function publicPE(topic,code){
  const files=pe.filter(x=>x.general||!topic.unknown&&(!topic.subject||topic.subject===x.name))
  const rank=x=>(code&&code===x.term?1e7:0)+(x.general?1e6:0)+x.term*5+(x.kind==='s'?2:0)
  return files.sort((a,b)=>rank(b)-rank(a)||b.cohort.localeCompare(a.cohort)||a.id-b.id)
 }
 function describeGroup(pair){
  const [major,room]=pair
  const label=!room?'班级未注明':room.endsWith('级')?room+' · 班级未注明':room
  return [major||'专业未注明',label]
 }
 function audience(x){
  const labels=x.groups.map(pair=>describeGroup(pair).join(' '))
  if(!x.groups[0][0]&&x.program)return x.program+' · '+labels[0]
  // Keep metadata visible even for shared modules taught to many majors.
  if(labels.length>2||labels.length===2&&labels.join('').length>29)return labels[0]+' 等 '+labels.length+' 组'
  return labels.join(' / ')
 }
 function fileTitle(x){
  return x.general?'公共体育课程教学大纲':x.name
 }

 function index(){
  if(entries)return
  byName=new Map()
  entries=data.items.map(([name,f,kind,cohort,inside],id)=>{
   const [page,,,ext]=data.files[f], [school,,term,program]=data.pages[page]
   const key=normalize(name)
   const groups=data.scopes?.[data.scopeIds?.[id]]||[['',cohort]]
   const row={name,id,key,page,school,term,program,cohort,kind,groups,ext:inside||ext}
   if(program==='公共体育课'&&data.departments[school][0]==='sf'){
    row.general=name==='公共体育'&&kind==='s'
    pe.push(row)
    if(!row.general)activities.set(key,name)
   }
   if(!byName.has(key))byName.set(key,[])
   byName.get(key).push(row)
   return row
  })
 }
 function lookup(name,term,exactOnly=false){
  index()
  const key=normalize(name)
  if(!key)return []
  const topic=peTopic(name)
  if(topic)return publicPE(topic,termOf(term))
  const same=byName.get(key)||[]
  const pool=same.length||exactOnly?same:entries.filter(x=>x.key.includes(key))
  const code=termOf(term)
  const scope=activities.has(key)
  const score=x=>(x.kind==='p'?0:1e6)+(x.term===code&&code?(scope?2e6:5e5):0)+x.term*5+(x.kind==='s'?2:0)
  const clear=x=>Number(!!x.groups[0][0])+Number(x.groups[0][1].includes('班'))
  return pool.slice().sort((a,b)=>score(b)-score(a)||a.name.length-b.name.length||clear(b)-clear(a)||a.id-b.id)
 }
 function hint(course,term){
  const rows=lookup(course.name,term,true)
  if(!rows.length)return '按课名搜索 · 查看学院目录'
  const topic=peTopic(course.name)
  if(topic){
   const current=rows.filter(x=>x.term===termOf(term))
   if(!current.length)return '公体课 · 其他学期资料'
   if(topic.unknown)return '公体课 · 仅有通用大纲'
   if(topic.subject&&current.some(x=>x.kind==='p'))return '公体课 · '+topic.subject+'授课计划'
   if(current.some(x=>x.kind==='s'))return '公体课 · 本学期教学大纲'
   return '公体课 · 本学期授课计划'
  }
  if(activities.has(normalize(course.name))&&rows[0].term===termOf(term)&&rows[0].kind==='p')return '本学期 · 公体课授课计划'
  const count=rows.filter(x=>x.kind!=='p').length
  if(!count)return '仅找到同名授课计划'
  const same=rows.filter(x=>x.kind!=='p'&&x.term&&x.term===termOf(term)).length
  return same?'本学期 · '+same+' 份同名资料':count+' 份同名资料 · 请核对学期'
 }
 const item=(title,sub,action,value='',tone=1)=>({type:'item',title,sub,action,value,tone})
 const tool=(title,action,tone=1)=>({title,action,tone})
 const group=choices=>({type:'tools',choices})
 const heading=title=>({type:'heading',title})
 const note=(title,sub='')=>({type:'note',title,sub})
 let query='',origin='',limit=12,schoolList=false,selected=-1,searchKeys=[],poolQuery=''
 const valid=(i,a)=>Number.isSafeInteger(i)&&i>=0&&i<a.length
 function page(){
  show('教学大纲','<input id="outlineQuery" type="search" aria-label="课程名称" placeholder="输入完整课名或关键词" maxlength="120">','outline')
  $('#outlineQuery').value=query
 }
 function open(name='',key=''){
  query=name;origin=key;limit=12;schoolList=false;selected=-1;poolQuery='';page()
 }
 function rows(field){
  index()
  if(valid(selected,entries)){
   const x=entries[selected]
   const audienceRows=[]
   for(const pair of x.groups){
    const [major,group]=describeGroup(pair)
    const num=x.groups.length>1?' '+(x.groups.indexOf(pair)+1):''
    audienceRows.push(['专业'+num,major],['班级'+num,group])
   }
   return [heading(fileTitle(x)),{type:'facts',choices:[
    ...audienceRows,['学期',season(x.term)],['学院',data.departments[x.school][1]],['开课方向',x.program],
    ['资料类型',category[x.kind]+' · '+x.ext.toUpperCase()]
   ].filter(([,v])=>v).map(([title,value])=>({title,value}))},
   group([tool('查看文件','outlineFile:'+x.id),tool('学院原页','outlinePage:'+x.page,3)]),
   note(x.kind==='p'?'这是授课计划，课程要求请以正式大纲为准。':x.kind==='a'?'学院大纲页的公开附件，请核对文件中的课程和班级。':'请核对适用的专业、学期和班级。','文件从学院官网下载。若已更换，请查看学院原页。')]
  }
  if(schoolList)return [note('按学院查看最新公布的教学大纲','部分学院使用校内网盘或整包发布。'),
   {type:'commands',choices:data.departments.map(([,name],i)=>tool(name,'outlineSchool:'+i,i%6))}]
  const out=[field,group([tool('搜索','outlineResults'),tool('我的课表','outline',0),tool('学院目录','outlineAll',3)])]
  if(!query){
   searchKeys=[...new Map(t.courses.filter(c=>c.name).map(c=>[normalize(c.name),c.name])).values()]
   if(searchKeys.length){
    out.push(heading(demo?'示例课表':'本学期课程'),{type:'commands',choices:searchKeys.map((name,i)=>({
     ...tool(name,'outlineCourse:'+i,i%6),sub:hint({name},t)
    }))})
   }
   out.push(note('在本机按课名匹配','索引更新于 '+data.asOf+'。可通过学院目录查找未收录的课程。'))
   return out
  }
  const hits=lookup(query,t)
  if(!hits.length){
   out.push(note('未找到“'+query+'”的公开资料','试试较短的关键词，或从学院目录查找。'))
   return out
  }
  const topic=peTopic(query)
  const code=termOf(t)
  if(topic&&!topic.subject){
   const books=hits.filter(x=>x.general)
   for(const book of books){
    const same=book.term===code
    out.push(heading(same?'本学期 · 公共体育':'其他学期 · 仅供参考'),
     item(fileTitle(book),audience(book)+'\n'+season(book.term)+' · 教育学院','outlinePick:'+book.id,book.ext.toUpperCase()))
   }
   if(topic.unknown){
    out.push(note('尚未收录这个运动项目','可搜索“公体课”查看其他项目。'))
    return out
   }
   const subjects=new Map()
   for(const row of hits){
    if(row.general)continue
    if(!subjects.has(row.name))subjects.set(row.name,[])
    subjects.get(row.name).push(row)
   }
   searchKeys=[]
   for(const current of [true,false]){
    const choices=[]
    for(const [name,files] of subjects){
     const latest=files[0]
     if((latest.term===code)!==current)continue
     const i=searchKeys.push('公体课 · '+name)-1
     choices.push({...tool(name,'outlineCourse:'+i,i%6),sub:season(latest.term)+' · '+category[latest.kind]})
    }
    if(choices.length)out.push(heading(current?'选运动项目':'其他学期的项目'),{type:'commands',choices})
   }
   return out
  }
  const exact=hits[0].key===normalize(query)
  out.push(heading((topic?'公共体育 · '+topic.subject:exact?'同名资料':'关键词结果')+' · '+hits.length+' 份'))
  const seen=new Map()
  let prior=false
  for(const x of hits.slice(0,limit)){
   if(topic&&x.term!==code&&!prior){out.push(heading('其他学期 · 仅供参考'));prior=true}
   const desc=audience(x)+'\n'+season(x.term)+' · '+category[x.kind]+' · '+data.departments[x.school][1]
   const key=x.name+desc+x.kind+x.ext
   const n=(seen.get(key)||0)+1;seen.set(key,n)
   out.push(item(fileTitle(x),desc+(n>1?' ('+n+')':''),'outlinePick:'+x.id,x.ext.toUpperCase(),x.kind==='p'?2:1))
  }
  if(hits.length>limit)out.push({type:'inline',title:'显示更多',action:'outlineMore',value:String(hits.length-limit)})
  return out
 }
 function send(cmd,id){
  const request={cmd,id}
  if(window.GuankeDevice?.outline)GuankeDevice.outline(JSON.stringify(request))
  else if(window.webkit?.messageHandlers?.outline)window.webkit.messageHandlers.outline.postMessage(request)
  else toast('请在新版莞课中查看学院资料')
 }
 function action(code){
  if(code.startsWith('syllabus:')){
   const course=items.find(x=>x.key===code.slice(9)&&!x.event)
   if(course)open(course.name,course.key)
   return true
  }
  if(code==='outline'){open();return true}
  if(modal!=='outline'||!code.startsWith('outline'))return false
  const [a,b]=code.split(':'),i=/^\d+$/.test(b)?Number(b):-1
  if(a==='outlineResults'){
   query=$('#outlineQuery').value.trim();limit=12;poolQuery=''
   if(!normalize(query)){query='';toast('请输入课程名称')}
   page()
  }else if(a==='outlineAll')schoolList=true
  else if(a==='outlineMore')limit+=12
  else if(a==='outlineCourse'&&valid(i,searchKeys)){
   poolQuery=query&&peTopic(query)?query:''
   query=searchKeys[i];limit=12;page()
  }
  else if(a==='outlinePick'&&valid(i,entries))selected=i
  else if(a==='outlineFile'&&i===selected&&valid(i,entries))send('read',i)
  else if(a==='outlinePage'&&valid(selected,entries)&&entries[selected].page===i)send('page',i)
  else if(a==='outlineSchool'&&schoolList&&valid(i,data.departments))send('department',i)
  return true
 }
 function back(){
  if(selected>=0||schoolList){selected=-1;schoolList=false;page();return true}
  if(poolQuery){query=poolQuery;poolQuery='';limit=12;page();return true}
  if(origin){detail(origin);return true}
  if(query){open();return true}
  return false
 }
 return {action,rows,hint,back,lookup,termOf,season,normalize,canBack:()=>!!origin||!!query||schoolList||selected>=0,
  stage:()=>schoolList?'schools':selected>=0?'file':poolQuery?'project':query?'results':'courses'}
})()
