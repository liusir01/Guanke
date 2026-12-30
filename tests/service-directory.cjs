'use strict'
// Exercise the actual search field, sheet stack and device routes. The only
// transport is an in-memory recorder; no school site, user account or files.
const assert=require('node:assert/strict')
const test=require('node:test')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const pw=require('playwright-core')
const base=pathToFileURL(path.resolve(__dirname,'../web')+path.sep).href
const schoolRead='grade exam attendance completion classroom plan result inclass level teach cal list record verify status comparison graduation conclusion progress'.split(' ')
const handoff='home profile password docs enroll delay exempt identify repeat eval evalNow survey project members update contract minor minorPlan micro microScore'.split(' ')
const expected=Object.fromEntries([
 ...schoolRead.map(id=>[id,'study:'+id]),...handoff.map(id=>[id,'service:'+id]),
 ['schedule','tab:table'],['reschedule','changes']
])
for(const engine of (process.env.GK_SERVICE_BOTH?['chromium','webkit']:['chromium'])){
 test(engine+' · 全部教务入口、搜索词、只读空结果与本人办理边界',async()=>{
  const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
  try{
   // WebKit's offline flag also disables file: navigation. Restrict both
   // engines at context level so popups cannot bypass the local fixture.
   const p=await browser.newPage({viewport:{width:390,height:810},serviceWorkers:'block',acceptDownloads:false,locale:'zh-CN'})
   p.setDefaultTimeout(60000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.context().route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
   await p.addInitScript(ios=>{
    window.requests=[];window.handoffs=[]
    const layout=s=>window.screenModel=JSON.parse(s),sync=s=>requests.push(JSON.parse(s))
    const school=m=>handoffs.push(typeof m==='string'?m:m.id)
    const noop=()=>{}
    if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
     layout:{postMessage:layout},school:{postMessage:school},sync:{postMessage:sync},dock:{postMessage:noop}
    }}})
    else window.GuankeDevice={layout,sync,school,theme:noop,preview:noop}
   },engine==='webkit')
   await p.goto(base+'index.html')
   await p.waitForFunction(()=>window.screenModel?.tab)
   const result=await p.evaluate(async({expected,ios})=>{
    function check(ok,why){if(!ok)throw Error(why)}
    const flat=rows=>(rows||[]).flatMap(r=>[r,...flat(r.choices)])
    const all=()=>flat((screenModel.modal||screenModel).rows)
    const actions=()=>all().filter(x=>x.action).map(x=>x.action)
    const once=(action,context,within=all())=>{
     const hits=within.filter(x=>x.action===action)
     check(hits.length===1,context+' / '+action+' × '+hits.length+' in '+actions().join(','))
     return hits[0]
    }
    const send=async(...args)=>{
     window.gkNativeEvent(ios?JSON.stringify(args):args)
     await Promise.resolve()
     check(!screenModel.fault,'界面异常 '+args[1])
    }
    const tap=key=>send('do',key,'')
    const root=async tab=>{
     await tap('tab:'+tab)
     check(!screenModel.modal&&screenModel.tab===tab,'导航 '+tab)
    }
    const search=async(text,target)=>{
     const field=all().find(r=>r.input==='search')
     check(field,'搜索框 '+text)
     await send('field',String(field.id),text)
     const keys=actions()
     check(new Set(keys).size===keys.length,'重复搜索结果 '+text)
     if(target)return once(target,text).title
     return keys
    }
    const goDirectory=async()=>{
     await root('school')
     const directory=once('allServices','更多服务')
     check(directory.title==='更多服务'&&screenModel.action===directory.action&&screenModel.actionLabel==='搜索教务服务','标题搜索与更多服务')
     await tap(directory.action)
     check(screenModel.modal.title==='全部服务','目录')
    }
    const term=K.blank()
    term.title='离线合成学期'
    db.terms=[term];db.current=term.id;selectData();render()
    const before=JSON.stringify(db.terms)
    await root('school')
    const main=key=>screenModel.rows.find(x=>x.rowKey===key).choices
    const major=main('school-major'),services=main('school-services')
    check(major.length===4&&services.length===7,'两组入口数量')
    check(new Set([...major,...services].map(x=>x.action)).size===11,'教务宫格内重复目标')
    check(main('school-overview').map(x=>x.action).join(',')==='study:grade,study:grade,study:completion','概览复用现有查询')
    const entries=major.map(x=>({...x,path:'教务 → 学业管理 → '+x.title}))
    await goDirectory()
    const groups=all().filter(x=>x.action?.startsWith('schoolGroup:'))
    for(const group of groups){
     await tap(group.action)
     for(const row of all().filter(r=>r.action)){
      entries.push({...row,group:group.action,path:'教务 → 全部服务 → '+group.title+' → '+row.title})
     }
     await tap('close')
     once(group.action,'返回目录')
    }
    check(new Set(entries.map(e=>e.action)).size===entries.length,'分类中出现重复目标')
    for(const quick of services.filter(x=>x.action!=='allServices')){
     const sources=quick.action.startsWith('schoolGroup:')?groups:entries
     once(quick.action,quick.title,sources)
    }
    check((await search('不存在的合成服务甲乙丙')).length===0,'无结果搜索')
    const rows=[]
    for(const [id,section,sub,title] of GKServices){
     const target=expected[id]
     check(target,'未登记 '+id)
     await goDirectory()
     const short=await search(title,target)
     await search(short,target)
     const aliases=(GKServiceAliases[id]||'').split(' ').filter(Boolean)
     for(const alias of aliases)await search(alias,target)
     const entry=entries.find(e=>e.action===target)
     const merged=target==='tab:table'||target==='changes'
     check(merged?!entry:!!entry,'主入口或分类未正确归并 '+id)
     if(entry){
      await root('school')
      if(entry.group){await tap('allServices');await tap(once(entry.group,id).action)}
     }
     const start=requests.length,handoff=handoffs.length
     const scope=entry&&!entry.group?main('school-major'):all()
     await tap(once(target,id,scope).action)
     let page=screenModel.modal?.title||screenModel.tab
     check(handoffs.length===handoff,'未经本人点击即跳转 '+id)
     if(target.startsWith('study:')){
      if(id==='list'){
       check(!requests.slice(start).some(c=>c.cmd==='start'),'课表列表等待关键词')
       const field=once('studyLookup',id)
       await send('field',String(field.id),'合成课程')
       await tap('studyLookup')
      }
      const reads=requests.slice(start).filter(c=>c.cmd==='start')
      check(reads.length===1&&reads[0].phase===id&&reads[0].interactive,'查询通道 '+id)
      const data={term:'合成学期',rows:[],total:0,empty:true,more:false}
      if(['record','graduation','comparison'].includes(id))data.notice='暂无校方记录'
      if(id==='comparison')Object.assign(data,{choices:[],step:0})
      if(id==='conclusion')Object.assign(data,{group:1,verdict:'',degree:''})
      const reply={phase:id,type:'study',data}
      window.gkSyncReport(reads[0].ticket,ios?reply:JSON.stringify(reply))
      for(let i=0;i<100&&all().some(x=>x.type==='loading');i++)await new Promise(resolve=>setTimeout(resolve,10))
      await Promise.resolve()
      check(!screenModel.fault&&!all().some(x=>x.type==='loading'),'空结果未退出加载 '+id+' '+JSON.stringify(all()).slice(0,420))
      once('studySource',id+' 空结果')
      check(!actions().some(a=>/^(nativeSubmit|live:|remove:|syncDisconnect)/.test(a)),'只读边界 '+id)
     }else{
      check(requests.slice(start).every(c=>c.cmd!=='start'),'非查询页发起读取 '+id)
      if(!merged){
       check(page===title,'办理页名称 '+id)
       once('copy:'+id,id)
       const tip=document.getElementById('sheet').textContent
       check(tip.includes('在学校学生端办理')&&tip.includes(title)&&tip.includes('提交前'),'校方操作提示 '+id)
       check(!document.querySelector('#sheet form'),'禁止代填 '+id)
       await tap(once('live:'+id,id).action)
       check(handoffs.length===handoff+1&&handoffs.at(-1)===id,'本人确认定位 '+id)
      }else check(page===(id==='schedule'?'table':'调停课记录'),'归并位置 '+id)
     }
     rows.push({id,section,sub,title,target,page,short,path:entry?.path,aliases})
    }
    await goDirectory()
    const local={outline:'教学大纲',find:'查课',bells:'作息时间',free:'查空闲',terms:'学期管理',
     addExam:'添加考试',dataTools:'备份',syncPanel:'教务同步',summaryPanel:'本周概览',calendarInfo:'校历与假期',
     semesterReport:'学期报告','academic:plans':'学业规划','academic:analysis':'成绩分析',
     'academic:forecast':'绩点试算','academic:history':'学期趋势','academic:review':'毕业预检',
     'academic:risk':'补考与重修','academic:assessment':'课程考核','academic:notices':'教务公告','academic:remind':'时间提醒'}
    for(const [key,word] of Object.entries(local))await search(word,key)
    for(const group of groups)await search(group.title,group.action)
    for(const [word,key] of [['平均学分绩点','study:grade'],['加权平均分','study:grade'],
     ['已修学分','study:completion'],['绩点趋势','academic:history']])await search(word,key)
    for(const entry of entries)await search(entry.title,entry.action)
    await root('agenda')
    check(screenModel.home.metrics.map(r=>r.id).join(',')==='today,exam','首页日程与最近考试')
    await root('table')
    await tap('tableMenu')
    for(const key of ['add','free','changes','weekImage','grid:open'])once(key,'课表选项')
    await root('me')
    for(const key of ['terms','syncPanel','widget','alerts','campusLinks','semesterReport','settings','dataTools','centerPrivacy','about'])once(key,'我的')
    await tap('campusLinks')
    const sites=GKCampusGroups.flatMap(([group,ids])=>ids.map(id=>({group,id,title:once('official:'+id,group).title,domain:new URL(GKLinks[id][1]).hostname})))
    check(sites.every(s=>s.domain.endsWith('.dgut.edu.cn')),'校园链接范围')
    check(JSON.stringify(db.terms)===before,'查询改变本地课程或日程')
    check(requests.every(r=>['start','finish','poll'].includes(r.cmd)),'存在非只读请求')
    return {rows,sites,localCount:Object.keys(local).length,starts:requests.filter(r=>r.cmd==='start').length,handoffs}
   },{expected,ios:engine==='webkit'})
   assert.deepEqual(errors,[])
   assert.deepEqual(result.rows.map(r=>r.id).sort(),Object.keys(expected).sort())
   assert.equal(result.starts,schoolRead.length)
   assert.deepEqual(result.handoffs.sort(),[...handoff].sort())
   assert.equal(new Set(result.rows.map(r=>r.target)).size,result.rows.length)
   if(process.env.GK_SERVICE_TRACE)console.log('GK_CATALOG '+JSON.stringify(result))
  }finally{await browser.close()}
 })
}
