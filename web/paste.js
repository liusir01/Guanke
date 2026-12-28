(function(g){
'use strict'
const K=g.K||require('./core.js')
function readText(input){
 let text=String(input).replace(/\r\n?/g,'\n').replace(/[\t\u3000]/g,'\n').replace(/[\u200b]/g,'').trim()
 if(!text||text.length>90000)throw Error('只需粘贴课程区域的文字。')
 text=text.split(/我的信息|学\s*号\s*[：:]|生源地|通知公告/)[0]
 const a=K.blank(),warnings=[],colors=new Map(),seen=new Set()
 const term=text.match(/(20\d\d-\d{4}-[12])\b/)
 if(term&&K.TERMS[term[1]]){a.title=K.termTitle(term[1]);a.start=K.TERMS[term[1]]}
 else warnings.push('请核对学期及第一周的日期。')
 const note=text.match(/备\s*注\s*[：:\n]\s*(.*)$/)
 if(note)a.notes=note[1].split(/[;；]/).map(x=>x.trim()).filter(Boolean)
 text=text.split(/备\s*注/)[0].replace(/\(\d{1,2}(?:、\d{1,2})?小节\)/g,'\n')
 const re=/([^\n]{1,120}?)\s*教师\s*[：:]\s*([^\n]*?)\s*(\d{1,2})(?:\s*[~～\-至—]\s*(\d{1,2}))?\s*节\s*[\[【]([^\]】]+)[\]】]\s*(?:星期|周)([一二三四五六日天])/g
 const matches=Array.from(text.matchAll(re))
 const n=(text.match(/教师\s*[：:]/g)||[]).length
 for(const [i,m] of matches.entries()){
  const first=+m[3],last=+(m[4]||m[3]),day=K.DAYS.indexOf(m[6].replace('天','日'))+1,weeks=K.parseWeeks(m[5])
  if(first<1||last>11||first>last||!weeks.length)continue
  const name=m[1].trim().replace(/^(必修|选修|其他)\s*/,'')||m[1].trim()
  const teacher=m[2].trim()
  const tail=text.slice(m.index+m[0].length,matches[i+1]?.index??text.length)
  let room=(tail.trim().split('\n')[0]||'').trim()
  if(/节|小节|^(?:第?\d+周|星期|周[一二三四五六日]|必修|选修|教师|网课|群号|http)|\d{8,}/.test(room)||room.length>65)room=''
  room=room.replace(/^(.*(?:楼.[座区]|号楼))(\d{1,2}[A-Za-z]-?\d{3})$/,'$1($2)')
  const key=JSON.stringify([name,teacher,day,first,last,weeks])
  if(seen.has(key))continue
  seen.add(key)
  if(!colors.has(name))colors.set(name,colors.size%8)
  a.courses.push({id:K.uid(),day,first,last,teacher,room,weeks,name,color:colors.get(name),note:'',bell:'auto'})
 }
 if(!a.courses.length)throw Error('未发现完整的课表文字。请从个人中心复制含教师、节次、周次和星期的课表，或改用 Excel 课表。')
 if(n!==matches.length||a.courses.length!==matches.length)warnings.push('有课程格式不完整或重复，请按原课表核对补充。')
 warnings.push('文字模式只能识别复制到的课程，请确认已选「全部」周次，逐项检查地点。')
 a.count=Math.max(20,...a.courses.flatMap(c=>c.weeks))
 return {term:K.cleanTerm(a),warnings}
}
g.readText=readText
if(typeof module!=='undefined')module.exports=readText
})(globalThis)
