'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const script=fs.readFileSync(require.resolve('../web/notices.js'),'utf8')
const parser=require('../web/notice-parser.js')
const cache='guanke-public-notices-v1',hour=3600000
const turn=()=>new Promise(resolve=>setImmediate(resolve))
const school='https://www.dgut.edu.cn',office='https://jwb.dgut.edu.cn',date='2026-12-28'
const schoolList=school+'/index/tzgg.htm'
const wrap=(source,rows)=>'<ul class="'+(source==='学校'?'list_box_24 clearfix':'ul-new4')+'">'+rows.join('')+'</ul>'
const srow=(href,title,day='2026.11.10')=>'<li><a href="'+href+'" target="_blank" title="非标题字段">'+
 '<div class="box"><div class="time"><div class="ll"><img src="/example.png">'+day+'</div><div class="rr"></div></div>'+
 '<h5 class="overfloat-dot-2">'+title+'</h5></div></a></li>'
const jrow=(href,title,day='28',month='2026-12')=>'<li id="line_u8_0"><a class="con" href="'+href+'">'+
 '<div class="date"><div class="day">'+day+'</div><div class="year">'+month+'</div></div>'+
 '<div class="info"><div class="tit">'+title+'</div><div class="desc">摘要不能出现在结果里<div class="tit">伪标题</div></div></div></a></li>'
const detail=content=>'<div id="vsb_content"><div class="v_news_content">'+content+'</div></div>'
const academic=wrap('教务',[jrow('../info/100/200.htm','课程安排调整通知')])
const campus=wrap('学校',[srow('/info/123/456.htm','学校校历公布通知','2026.12.27')])

function launch(ios=false,saved=null,prefetch=undefined){
 let time=Date.parse(date+'T02:00:00Z'),visible=true,modal='',next=1,paints=0
 const timers=new Map(),requests=[],presentations=[],storage=new Map([['courses','private']])
 if(saved)storage.set(cache,saved)
 const post=v=>requests.push(JSON.parse(v))
 const localStorage={getItem(key){assert.equal(key,cache);return storage.get(key)},setItem(key,value){assert.equal(key,cache);storage.set(key,value)}}
 const ctx={
  ...ios?{webkit:{messageHandlers:{notices:{postMessage:post}}}}:{GuankeDevice:{notices:post}},
  GKNoticeParser:parser,Date:{now:()=>time},navigator:{onLine:true},localStorage,
  setTimeout(fn,ms){const id=next++;timers.set(id,{ms,fn});return id},clearTimeout:id=>timers.delete(id)
 }
 vm.runInNewContext(script,ctx)
 const api=ctx.GKNotices
 api.init({
  now(t=time){const iso=new Date(t).toISOString();return {date:iso.slice(0,10),time:iso.slice(11,16)}},
  md:d=>d.slice(5),visible:()=>visible,modal:()=>modal,prefetch,
  present(title,kind){modal=kind;presentations.push(kind);api.view()},
  error:assert.fail,repaint(){paints++}
 })
 const trigger=ms=>{for(const [id,t] of [...timers])if(t.ms===ms){timers.delete(id);t.fn()}}
 const received=(i,html)=>{const reply={id:requests[i].id,html};ctx.gkNotices(ios?JSON.stringify(reply):reply)}
 return {api,requests,presentations,received,storage,trigger,ctx,action:api.action,
  advance:ms=>time+=ms,hide:()=>visible=false,close:()=>modal='',paints:()=>paints}
}

for(const ios of [false,true])test((ios?'苹果':'安卓')+' 通知延后并发，限制刷新频率，缓存不保存正文，重复查看复用内存',async()=>{
 const a=launch(ios)
 assert.equal(a.api.headline().action,'noticeList')
 a.api.headline();assert.equal(a.requests.length,0);a.trigger(850)
 assert.deepEqual(a.requests.map(x=>x.url),[office+'/tzgg/jwtz.htm',schoolList])
 a.received(1,campus);a.received(0,academic);await turn()
 assert.equal(a.api.headline().source,'教务')
 assert.equal(a.api.view().items.length,2);assert.equal(a.paints(),1)
 a.action('noticeList');const old=a.api.view().revision
 a.action('noticeFilter:学校');assert.equal(a.api.view().items.length,1)
 a.action('noticeRead:'+old+':0');assert.equal(a.requests.length,2)
 a.action('noticeRead:'+a.api.view().revision+':0')
 assert.equal(a.requests[2].url,school+'/info/123/456.htm')
 a.received(2,detail('<p>请各部门及时查收校历通知，相关安排以学校正式通知为准。</p>'));await turn()
 assert.match(a.api.view().article.lines[0],/各部门/)
 assert.doesNotMatch(a.storage.get(cache),/各部门|<p>|private/)
 a.action('noticeList');a.action('noticeRead:'+a.api.view().revision+':0')
 assert.equal(a.requests.length,3)
 assert.equal(a.api.view().article.loading,false)
 const b=launch(ios,a.storage.get(cache))
 b.api.headline();b.trigger(850);assert.equal(b.requests.length,0)
 b.advance(2*hour);b.api.headline();b.trigger(850);assert.equal(b.requests.length,2)
 b.received(0,'');b.received(1,campus);await turn()
 assert.equal(b.api.view().items.length,2);assert.match(b.api.view().status,/教务通知暂未更新/)
 b.advance(14*60000);b.api.headline();b.trigger(850);assert.equal(b.requests.length,2)
 b.advance(60000);b.api.headline();b.trigger(850);assert.equal(b.requests.length,3)
 b.trigger(18000);await turn()
 assert.equal(b.api.view().loading,false)
 assert.equal(b.storage.get('courses'),'private')
})

for(const ios of [false,true])test((ios?'苹果':'安卓')+' 非首页启动预载通知，先到达的一组不等另一站超时',async()=>{
 let permit=true
 const a=launch(ios,null,()=>permit)
 a.hide();a.api.warm();a.api.warm();a.trigger(850)
 assert.equal(a.requests.length,2)
 a.received(0,academic);await turn()
 assert.equal(a.api.headline().source,'教务')
 assert.equal(a.api.view().loading,true)
 assert.equal(a.paints(),0)
 a.trigger(18000);await turn()
 assert.equal(a.api.view().loading,false)
 assert.equal(a.api.headline().source,'教务')
 assert.equal(a.paints(),0)
 const b=launch(ios,a.storage.get(cache),()=>permit)
 b.hide();b.api.warm();permit=false;b.trigger(850)
 assert.equal(b.api.headline().source,'教务')
 assert.equal(b.requests.length,0)
})

test('关闭后的旧回调不能弹出详情，外链只可主动打开学校列表',async()=>{
 const a=launch()
 a.action('noticeList')
 a.received(0,academic);a.received(1,wrap('学校',[srow('https://mp.weixin.qq.com/s/abc123','公开活动安排通知')]))
 await turn()
 a.action('noticeRead:'+a.api.view().revision+':0');a.close()
 const shown=a.presentations.length;a.received(2,detail('<p>已关闭的内容，不应覆盖新的页面。</p>'));await turn()
 assert.equal(a.presentations.length,shown)
 a.action('noticeList');a.action('noticeFilter:学校')
 a.action('noticeRead:'+a.api.view().revision+':0')
 assert.equal(a.api.view().article.indirect,true);assert.equal(a.requests.length,3)
 a.action('noticeSource');assert.equal(a.requests[3].open,true);assert.equal(a.requests[3].url,schoolList)
 assert.doesNotMatch(a.storage.get(cache),/weixin/)
})

test('无网、离开首页、过期和不可信缓存不触发请求或展示无效通知',async()=>{
 const at=Date.parse(date+'T02:00:00Z')
 const saved=JSON.stringify({'教务':{at,items:[{date,source:'教务',title:'不安全链接',url:'https://invalid.example/info/1/2.htm'}]},
 '学校':{at:at-15*24*hour,items:parser.list(campus,'学校',date)}})
 const a=launch(false,saved);assert.equal(a.api.view().items.length,0)
 a.ctx.navigator.onLine=false;a.api.headline();a.trigger(850);assert.equal(a.requests.length,0)
 a.ctx.navigator.onLine=true;a.api.headline();a.hide();a.trigger(850);assert.equal(a.requests.length,0)
 assert.equal(a.action('sync'),false)
})
