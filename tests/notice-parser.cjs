'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const {list,article,validate}=require('../web/notice-parser.js')

// Independent synthetic notices in the two public HTML layouts.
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

test('教务列表隔离摘要，置顶与重复按发布日期处理，同日维持原顺序',()=>{
 const html=wrap('教务',[
  jrow('../info/1/2.htm','置顶的旧通知','01'),
  jrow('../info/1/2.htm','更新后的通知','27'),
  jrow('/info/1/3.htm','课程<span>安排</span>&nbsp;&amp;&nbsp;调整'),
  jrow(office+'/info/1/4.htm','期末&#x8003;&#35797;安排'),
  jrow('../info/1/5.htm','超前日期','29'),
  jrow('../info/1/6.htm','日期有误','30','2026-02'),
  jrow('../info/1/7.htm','关于学&#x53f7;的通知'),
  jrow('../info/1/8.htm','<span>退</span> 学处理决定')
 ])
 assert.deepEqual(list(html,'教务',date),[
  {title:'课程安排 & 调整',date,source:'教务',url:office+'/info/1/3.htm'},
  {title:'期末考试安排',date,source:'教务',url:office+'/info/1/4.htm'},
  {title:'更新后的通知',date:'2026-12-27',source:'教务',url:office+'/info/1/2.htm'}
 ])
 assert.deepEqual(list(html,'学校',date),[])
 assert.deepEqual(list(html,'教务','2026-02-29'),[])
})

test('校级列表容纳两种分享文章格式，只保存校级栏目，其他外链不进入结果',()=>{
 const shared='https://mp.weixin.qq.com/s'
 const html=wrap('学校',[
  srow('../info/23/42.htm','校内开放日','2026.08.02'),
  srow(shared+'/example_article-A','秋季学术交流会'),
  srow(shared+'/another','秋季学术交流会'),
  srow(shared+'?__biz=example&amp;mid=42','教学楼开放通知','2026.11.09'),
  ...[shared+'/',shared+'/../abc',shared+'?url=//example.invalid',shared.replace('https','http')+'/id',
   shared.replace('.com','.com.invalid')+'/id',schoolList,'https://example.invalid/info/1/1.htm'].map(href=>srow(href,'不支持的外链'))
 ])
 assert.deepEqual(list(html,'学校',date),[
  {title:'秋季学术交流会',date:'2026-11-10',source:'学校',url:schoolList,indirect:true},
  {title:'教学楼开放通知',date:'2026-11-09',source:'学校',url:schoolList,indirect:true},
  {title:'校内开放日',date:'2026-08-02',source:'学校',url:school+'/info/23/42.htm'}
 ])
 assert.deepEqual(list(wrap('教务',[jrow(shared+'/example','外部链接')]),'教务',date),[])
})

test('缓存严格检查来源、标志、日历日、标题与完整 URL',()=>{
 const item={title:'教学楼开放通知',date:'2024-02-29',source:'学校',url:school+'/info/1/2.htm'}
 const indirect={...item,url:schoolList,indirect:true}
 assert.equal(validate(item),true)
 assert.equal(validate(indirect),true)
 for(const bad of [null,{},[],{...item,indirect:true},{...item,indirect:1},{...indirect,source:'教务'},
  {...indirect,url:schoolList+'#'},{...item,source:'教务'},{...item,source:'__proto__'},{...item,date:'2025-02-29'}])assert.equal(validate(bad),false)
 for(const title of ['','<script>','学生处分通知','违纪处理','退 学公告','学号公示','优秀名单','个人公示','送达公告',
  '关于某同学的通知','含\u202e控制符','测试\n标题','正文链接https://example.invalid','数字１'.repeat(200)])
  assert.equal(validate({...item,title}),false,title)
 for(const url of [schoolList,item.url+'?',item.url+'#',item.url+'\n',item.url+'/a',item.url.replace('https','http'),
  item.url.replace('.cn','.cn:443'),item.url.replace('www','user@www'),item.url.replace('www','WWW'),
  item.url.replace('.cn','.cn.invalid'),item.url.replace('/1/','/1/../'),item.url.replace('/1/','/%31/'),
  item.url.replace('/1/','/'+'1'.repeat(9)+'/'),item.url.replace('/2.','/'+'2'.repeat(13)+'.'),
  '//www.dgut.edu.cn/info/1/2.htm','javascript:void(0)'])assert.equal(validate({...item,url}),false,url)
})

test('详情只取正文段落，合并行内标签，剔除联系方式、名单表格、链接与导航',()=>{
 const html='<header><p>全站导航</p></header><script>var fake="'+detail('<p>伪造正文。</p>')+'"</script>'+
  detail('<p><span style="color:red">请于</span>周五<span>完成选课</span>。<br>具体时间另行通知。</p>'+
   '<p>考试安排已经发布。联系方式见原文。</p><p>联系人：略</p><p>团队成员：略</p>'+
   '<table><tr><td><p>表格中的名单。</p></td></tr></table><nav><p>站点菜单。</p></nav>'+
   '<p><a href="/index">查询其他公告</a></p><p>https://example.invalid</p>'+
   '<p hidden>隐藏信息。</p><p style="display:none">隐藏菜单。</p><p>附件：演示.pdf</p>'+
   '<p><script>alert(1)</script><img src="/example.png" onerror="alert(1)"><style>p {}</style></p>'+
   '<p>&lt;img src=x onerror=alert(1)&gt;</p>')+'<footer><p>网站页脚</p></footer>'
 assert.deepEqual(article(html),['请于周五完成选课。','具体时间另行通知。','考试安排已经发布。'])
 for(const unsupported of [null,{},'<p>普通网页。</p>',detail('<p><img src="x"></p>'),detail('<p>附件：略。</p>'),
  '<div class="v_news_content"><p>截断的正文。</p>','<div class="v_news_content"><p>未闭合。</div>',
  '<'.repeat(2000001),'<div data-x="'+'x'.repeat(100000)])assert.deepEqual(article(unsupported),[])
})

test('入口汇总、截断列表和歧义链接保守返回空结果',()=>{
 const directory='<p>各单位考试安排见下方入口！</p>'+
  '<p>示例教学中心</p><p><a href="/example">查看安排。</a></p>'.repeat(4)
 assert.deepEqual(article(detail(directory)),[])
 assert.deepEqual(article('<nav>'+detail('<p>站点菜单与导航。</p>')+'</nav>'),[])
 const row=srow('../info/1/3.htm','校级通知')
 const ambiguous=row.replace('target=', 'href="../info/1/4.htm" target=')
 assert.deepEqual(list(wrap('学校',[ambiguous]),'学校',date),[])
 assert.deepEqual(list(wrap('学校',[row]).slice(0,-5),'学校',date),[])
 assert.deepEqual(list('<script>'+wrap('学校',[row])+'</script>','学校',date),[])
})

test('不依赖 DOM、网络、CommonJS 或系统时钟',()=>{
 const sandbox={}
 vm.runInNewContext(fs.readFileSync(require.resolve('../web/notice-parser.js'),'utf8'),sandbox)
 const api=sandbox.GKNoticeParser
 const html=wrap('学校',[srow('../info/1/2.htm','校园参观安排')])
 assert.equal(api.list(html,'学校',date).length,1)
 assert.equal(api.article(detail('<p>校园开放日面向全校师生。</p>')).length,1)
 assert.equal(api.validate(null),false)
})
