'use strict'
// Only course titles, department directories and public attachment locators.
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
 function index(){
  if(entries)return
  byName=new Map()
  entries=data.items.map(([name,f,kind,cohort,inside],id)=>{
   const [page,,,ext]=data.files[f], [school,,term,program]=data.pages[page]
   const key=normalize(name)
   const row={name,id,key,page,school,term,program,cohort,kind,ext:inside||ext}
   if(!byName.has(key))byName.set(key,[])
   byName.get(key).push(row)
   return row
  })
 }
 function lookup(name,term,exactOnly=false){
  index()
  const key=normalize(name)
  if(!key)return []
  const same=byName.get(key)||[]
  const pool=same.length||exactOnly?same:entries.filter(x=>x.key.includes(key))
  const code=termOf(term)
  const score=x=>(x.kind==='p'?0:1e6)+(x.term===code&&code?5e5:0)+x.term*5+(x.kind==='s'?2:0)
  return pool.slice().sort((a,b)=>score(b)-score(a)||a.name.length-b.name.length||a.id-b.id)
 }
 function hint(course,term){
  const rows=lookup(course.name,term,true)
  if(!rows.length)return '按课名搜索 · 查看学院目录'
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
 let query='',origin='',limit=12,schoolList=false,selected=-1,searchKeys=[]
 const valid=(i,a)=>Number.isSafeInteger(i)&&i>=0&&i<a.length
 function page(){
  show('教学大纲','<input id="outlineQuery" type="search" aria-label="课程名称" placeholder="输入完整课名或关键词" maxlength="120">','outline')
  $('#outlineQuery').value=query
 }
 function open(name='',key=''){
  query=name;origin=key;limit=12;schoolList=false;selected=-1;page()
 }
 function source(x){return [data.departments[x.school][1],x.program,x.cohort].filter(Boolean).join(' · ')}
 function rows(field){
  index()
  if(valid(selected,entries)){
   const x=entries[selected]
   return [heading(x.name),{type:'facts',choices:[
    ['学院',data.departments[x.school][1]],['开课方向',x.program],['学期',season(x.term)],['年级与班级',x.cohort],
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
  const exact=hits[0].key===normalize(query)
  out.push(heading((exact?'同名资料':'关键词结果')+' · '+hits.length+' 份'))
  const seen=new Map()
  for(const x of hits.slice(0,limit)){
   const desc=[season(x.term),source(x)].join(' · ')
   const key=x.name+desc+x.kind+x.ext
   const n=(seen.get(key)||0)+1;seen.set(key,n)
   out.push(item(x.name,desc+' · '+category[x.kind]+(n>1?' ('+n+')':''),'outlinePick:'+x.id,x.ext.toUpperCase(),x.kind==='p'?2:1))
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
   query=$('#outlineQuery').value.trim();limit=12
   if(!normalize(query)){query='';toast('请输入课程名称')}
   page()
  }else if(a==='outlineAll')schoolList=true
  else if(a==='outlineMore')limit+=12
  else if(a==='outlineCourse'&&valid(i,searchKeys)){query=searchKeys[i];limit=12;page()}
  else if(a==='outlinePick'&&valid(i,entries))selected=i
  else if(a==='outlineFile'&&i===selected&&valid(i,entries))send('read',i)
  else if(a==='outlinePage'&&valid(selected,entries)&&entries[selected].page===i)send('page',i)
  else if(a==='outlineSchool'&&schoolList&&valid(i,data.departments))send('department',i)
  return true
 }
 function back(){
  if(selected>=0||schoolList){selected=-1;schoolList=false;page();return true}
  if(origin){detail(origin);return true}
  if(query){open();return true}
  return false
 }
 return {action,rows,hint,back,lookup,termOf,season,normalize,canBack:()=>!!origin||!!query||schoolList||selected>=0,
  stage:()=>schoolList?'schools':selected>=0?'file':query?'results':'courses'}
})()
