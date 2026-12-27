/* 解析学校「学期理论课表」中明示的节次。跳过合并单元格占用的星期。 */
(function(g){
'use strict'
const K=g.K||require('./core.js')
function fromSchool(source){
 const t=K.blank(), colors=new Map(), warnings=[]
 if(!source||!Array.isArray(source.rows)||source.rows.length>60)throw Error('请打开学期理论课表，再选择「全部」周次。')
 if(source.term&&/^\d{4}-\d{4}-[12]$/.test(source.term)){
  t.title=K.termTitle(source.term)
  if(K.TERMS[source.term])t.start=K.TERMS[source.term]
  else warnings.push('请按校历校准第一周周一和学期周数。')
 }else warnings.push('请核对学期和第一周周一。')
 if(!source.all)warnings.push('请确认学校页面为「全部」周次，避免只导入当前周。')
 const carries=[]
 let header=false
 for(const row of source.rows){
  if(!Array.isArray(row)||row.length>20||!row.length)continue
  const value=x=>(typeof x==='string'?x:String(x?.text||'')).trim().replace(/\r/g,'')
  const first=value(row[0])
  if(row.map(value).join('').replace(/\s/g,'').match(/星期一.*星期二.*星期三.*星期四.*星期五/)){header=true;continue}
  if(!header)continue
  if(/^(?:备\s*注|调课安排|补课安排)/.test(first)){
   t.notes.push(...row.map(value).join(' ').replace(/^(?:备\s*注|调课安排|补课安排)\s*[:：]?/,'').split(/[;；\n]/).map(a=>a.trim()).filter(Boolean))
   continue
  }
  if(!/节/.test(first))continue
  let day=1
  const skip=()=>{while(carries[day]>0){carries[day]--;day++}}
  for(const cell of row.slice(1)){
   skip()
   if(day>7)throw Error('星期列没有对齐。请保留表格的空单元格并重试。')
   const text=value(cell)
   if(cell.span>1)carries[day]=Math.min(10,cell.span-1)
   const lines=Array.isArray(cell.lines)&&cell.lines.length?cell.lines:[text]
   for(let line of lines){
    line=String(line).trim()
    if(!line)continue
    const m=line.match(/^([\s\S]*?)\s*(?:老师|教师)\s*[:：]\s*([^;；]*?)\s*[;；]\s*时间\s*[:：]\s*([^\[【]+?)\s*[\[【]\s*(\d{1,2})(?:\s*[-~～至—]\s*(\d{1,2}))?\s*节\s*[\]】]\s*[;；]\s*地点\s*[:：]\s*([\s\S]*?)$/)
    if(!m||/时间\s*[:：]/.test(m[6])){warnings.push('周'+K.DAYS[day-1]+'有未识别内容，请核对。');continue}
    const name=m[1].replace(/\s*\n\s*/g,' ').trim(),weeks=K.parseWeeks(m[3]),room=m[6].replace(/^[（(]\s*[）)]$/,'').trim()
    if(!weeks.length||!name)throw Error('该课表含无法识别的课程或周次，请改用 Excel。')
    if(!colors.has(name))colors.set(name,colors.size%8)
    t.courses.push({id:K.uid(),day,name,weeks,first:+m[4],last:+(m[5]||m[4]),teacher:m[2].trim(),room,color:colors.get(name),note:'',bell:'auto'})
   }
   day++
  }
  skip()
  if(day!==8)throw Error('部分星期列缺失。请重新复制整个课表，或导入 Excel。')
 }
 if(!t.courses.length)throw Error('没有读到课程，请确认已登录并打开含有课程的「学期理论课表」。')
 t.count=Math.max(t.count,...t.courses.flatMap(x=>x.weeks))
 return {term:K.cleanTerm(t),warnings:[...new Set(warnings)]}
}
function readClipboardTable(html){
 if(html.length>2000000)throw Error('复制内容太大，请只复制课表区域。')
 // HTML 仅在惰性模板内解析，从不插入实际文档。
 const tpl=document.createElement('template')
 tpl.innerHTML=html
 const table=Array.from(tpl.content.querySelectorAll('table')).reverse().find(el=>/星期一[\s\S]*星期五/.test(el.textContent)&&/时间[:：]/.test(el.textContent))
 if(!table)return null
 const rows=Array.from(table.rows,r=>Array.from(r.cells,c=>({text:c.textContent,span:c.rowSpan,lines:Array.from(c.querySelectorAll('li'),e=>e.textContent)})))
 return fromSchool({rows,term:tpl.content.textContent.match(/20\d\d-\d{4}-[12]/)?.[0]})
}
g.fromSchool=fromSchool;g.readClipboardTable=readClipboardTable
if(typeof module!=='undefined')module.exports=fromSchool
})(globalThis)
