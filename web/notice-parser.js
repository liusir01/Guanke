'use strict'
// Parse the two public DGUT templates as inert text. No browser document,
// element creation, network access or HTML fragments cross this boundary.
;(function(root){
 const origin=source=>source==='学校'?'https://www.dgut.edu.cn':source==='教务'?'https://jwb.dgut.edu.cn':''
 const schoolList=origin('学校')+'/index/tzgg.htm'
 // These rows link out from the official school list. Never return that link
 // to a caller. The only navigable target is the school's public list.
 const shared=/^https:\/\/mp\.weixin\.qq\.com\/s(?:\/[a-zA-Z0-9_-]{1,128}|\?[a-zA-Z0-9_]{1,32}=[a-zA-Z0-9_%&=.;+-]{1,1536})$/
 const path=/^\/info\/[0-9]{1,8}\/[0-9]{1,12}\.htm$/
 function validDate(date){
  if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date))return false
  const d=new Date(date+'T00:00:00Z')
  return Number.isFinite(+d)&&d.toISOString().slice(0,10)===date
 }
 function validURL(url,source){
  const base=origin(source)
  return !!base&&typeof url==='string'&&url.startsWith(base)&&path.test(url.slice(base.length))
 }
 function resolve(href,source){
  // Accept only the exact relative spellings used by the listing pages.
  if(href.startsWith('../'))href=href.slice(2)
  return path.test(href)?origin(source)+href:href
 }
 const unsafe=/[<>\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufffd]|(?:https?|javascript|data|file):|www\.|@|\d{7}|&[#A-Za-z0-9]{1,12};/i
 const personal=/处分|退学|学号|工号|姓名|名单|违纪|送达|处理决定|学籍异动|开除|取消学籍|个人|身份证|证件号|遗失|挂失|失效声明|拟推荐|拟聘|拟录|拟获|拟授|转学|候选人|[*]|等(?:\d{1,4}|[一二三四五六七八九十百]{1,5})[人名]|同学|先生|女士|老师|联系人|电话|邮箱/
 function validate(item){
  if(!item||typeof item!=='object'||Array.isArray(item))return false
  const {title,date,url,source,indirect}=item
  if(indirect===true){
   if(source!=='学校'||url!==schoolList)return false
  }else if(indirect!==undefined||!validURL(url,source))return false
  if(!validDate(date)||typeof title!=='string'||title.length<2||title.length>180||title.trim()!==title)return false
  const t=title.normalize('NFKC').replace(/ /g,'')
  return /[\u3400-\u9fffA-Za-z]/.test(t)&&!unsafe.test(t)&&!personal.test(t)
 }
 const entities={nbsp:' ',ensp:' ',emsp:' ',thinsp:' ',amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",ldquo:'“',rdquo:'”',lsquo:'‘',rsquo:'’',middot:'·',hellip:'…',mdash:'—',ndash:'–'}
 function clean(text){
  return text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,12});/gi,(s,k)=>{
   if(k[0]!=='#')return Object.prototype.hasOwnProperty.call(entities,k)?entities[k]:s
   const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1))
   return n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'\ufffd'
  }).replace(/\s+/g,' ').trim()
 }

 // Bounded, forward-only scanner. Match the exact list or article container
 // and forget the whole region if it is truncated or its tags are unbalanced.
 const voidTag=/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/
 const raw=/^(?:script|style|textarea|title|iframe|noscript|template|svg|object|xmp)$/
 const skip=/^(?:nav|header|footer|aside|table|button|select|audio|video|canvas)$/
 function region(html,tag,cls,read){
  if(typeof html!=='string'||!html.length||html.length>2000000)return false
  const stack=[],attr=/\s+([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/y
  let i=0,count=0
  while(i<html.length&&++count<100000){
   const current=stack[stack.length-1]
   if(html[i]!=='<'){
    const next=html.indexOf('<',i)
    if(next<0)return false
    if(current&&!current.skip)read('text',current,html.slice(i,next))
    i=next
    continue
   }
   if(html.startsWith('<!--',i)){
    const end=html.indexOf('-->',i+4)
    if(end<0)return false
    i=end+3
    continue
   }
   const head=/^<(\/?)([A-Za-z][\w:-]{0,62})(?=[\s/>])/.exec(html.slice(i,i+66))
   if(!head){i++;continue}
   const name=head[2].toLowerCase()
   const start=i+head[0].length
   let quote=''
   for(i=start;i<html.length;i++){
    const ch=html[i]
    if(quote){if(ch===quote)quote=''}
    else if(ch==='"'||ch==="'")quote=ch
    else if(ch==='>')break
   }
   if(i>=html.length)return false
   const tail=html.slice(start,i++)
   if(head[1]){
    if(!current||voidTag.test(name))continue
    if(current.name!==name)return false
    if(!current.skip)read('close',current)
    stack.pop()
    if(!stack.length)return true
    continue
   }
   if(raw.test(name)||/^(?:nav|header|footer|aside)$/.test(name)){
    const end=new RegExp('</'+name+'\\s*>','ig')
    end.lastIndex=i
    if(!end.test(html))return false
    i=end.lastIndex
    continue
   }
   if(!current&&name!==tag)continue
   const node={name,classes:[],href:'',skip:current?.skip||skip.test(name)}
   attr.lastIndex=0
   let m
   while((m=attr.exec(tail))){
    const key=m[1].toLowerCase(),value=m[2]??m[3]??m[4]??''
    if(key==='class')node.classes=value.split(/\s+/)
    if(key==='href'){
     if(node.hasHref)return false
     node.hasHref=true
     node.href=value
    }
    if(key==='hidden'||key==='aria-hidden'&&value==='true'||key==='style'&&/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(value))node.skip=true
   }
   if(node.classes.includes('desc'))node.skip=true
   if(!current&&(node.skip||!node.classes.includes(cls)))continue
   if(!node.skip)read('open',node)
   if(voidTag.test(name))continue
   if(stack.length>=80)return false
   stack.push(node)
  }
  return false
 }

 function list(html,source,today){
  if(!origin(source)||!validDate(today))return []
  const school=source==='学校',items=[]
  let row,link,field
  const ok=region(html,'ul',school?'list_box_24':'ul-new4',(event,node,text)=>{
   const {name,classes}=node
   if(event==='open'){
    if(name==='li'){
     if(row)row.invalid=true
     else row={title:'',year:'',day:'',date:''}
    }
    if(!row)return
    if(name==='a'&&(school||classes.includes('con'))){
     if(row.url!==undefined)row.invalid=true
     link=node
     row.indirect=school&&shared.test(node.href)
     row.url=row.indirect?schoolList:resolve(node.href,source)
    }
    if(link&&!field){
     const key=school?(name==='h5'?'title':classes.includes('ll')?'date':''):
      classes.includes('tit')?'title':classes.includes('day')?'day':classes.includes('year')?'year':''
     if(key)field={key,node}
    }
   }else if(event==='text'){
    if(field&&row)row[field.key]+=text
   }else{
    if(node===field?.node)field=null
    if(node===link)link=null
    if(name!=='li'||!row)return
    const date=school?clean(row.date).replace(/\./g,'-'):clean(row.year)+'-'+clean(row.day)
    const item={title:clean(row.title),date,source,url:row.url}
    if(row.indirect)item.indirect=true
    if(!row.invalid&&validate(item)&&date<=today)items.push(item)
    row=null
   }
  })
  if(!ok)return []
  const seen=new Set()
  return items.sort((a,b)=>a.date>b.date?-1:a.date<b.date?1:0).filter(item=>{
   const key=item.indirect?item.date+' '+item.title:item.url
   if(seen.has(key))return false
   seen.add(key)
   return true
  })
 }

 const sensitive=/学号|身份[证證]|工号|姓名|名单|处分|退学|联系|电话|传真|邮箱|手机|老师|负责人|成员|指导教师|通讯地址|微信群|QQ群|办公地址|主编|作者|候选人|主持人|团队|申报人|参加人|完成人|获奖人|申请人|参赛人|代表人|经办人|[*]/i
 function readable(line){
  const t=line.normalize('NFKC').replace(/ /g,'')
  return t.length>1&&t.length<=4096&&/[\u3400-\u9fff]/.test(t)&&!unsafe.test(t)&&!sensitive.test(t)&&
   !/(?:^|[:,、])[\u3400-\u9fff]{2,4}(?:$|[,、][\u3400-\u9fff]{2,4}(?:$|[,、]))/.test(t)&&
   !/^(?:[\u3400-\u9fff]{2,10}:)?[\u3400-\u9fff]{2,4}。?$/.test(t)&&
   !/^(?:附件|相关链接|下载|上一[条篇]|下一[条篇]|返回首页)|\.(?:docx?|xlsx?|pdf|zip|rar|com|cn)\b/i.test(t)
 }
 function article(html){
  const lines=[]
  let p,parts=[],size=0,anchor,linked=false,plain=false,linkCount=0
  function flush(){
   const text=clean(parts.join(''))
   parts=[]
   const onlyLink=linked&&(!plain||!/[。！？；]/.test(text))
   linked=plain=false
   if(!text||text.length>4096||onlyLink)return
   // A single paragraph may contain both the announcement and a contact
   // sentence. Keep complete readable sentences and omit the contact.
   const line=readable(text)?text:(text.match(/[^。！？]+[。！？]?/g)||[]).filter(s=>/[。！？]$/.test(s)&&readable(s)).join('')
   if(line&&size+line.length<=60000&&lines.length<500){
    lines.push(line)
    size+=line.length
   }
  }
  const ok=region(html,'div','v_news_content',(event,node,text)=>{
   if(event==='open'&&node.name==='p')p=node
   if(!p)return
   if(event==='open'&&node.name==='a'){anchor=node;linkCount++}
   if(event==='close'&&node===anchor)anchor=null
   if(event==='text'){
    if(anchor)linked=true
    else if(/[\u3400-\u9fff]/.test(text))plain=true
    parts.push(text)
   }
   else if(event==='open'&&node.name==='br')flush()
   else if(event==='close'&&node===p){flush();p=null}
  })
  // Link directories can leave a long series of department labels after
  // contact and attachment removal. They need the original site to be useful.
  if(!ok||linkCount>=3&&!lines.some(line=>/[。；]/.test(line)))return []
  return lines.some(line=>line.length>=20||/[。，；！？]/.test(line))?lines:[]
 }
 const api={list,article,validate}
 if(typeof module!=='undefined')module.exports=api
 else root.GKNoticeParser=api
})(globalThis)
