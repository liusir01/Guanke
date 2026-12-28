/* 仅提取表上可见的课程信息，不保留学号、姓名、工作簿属性或文件名。 */
(function(g){
'use strict';
const K=g.K||require('./core.js')
const sheetTitle=v=>v.match(/(20\d{2})\s*[-—~至]\s*(20\d{2})\s*(?:[-—]|学年(?:度)?第?)\s*([12一二])/)
const normalize=s=>String(s??'').replace(/\r\n?/g,'\n').replace(/[\u00a0\u3000\u200b]/g,' ').trim()
function parsePeriod(v){
 const a=normalize(v).split('\n')[0].replace(/\s|第|小|节/g,'')
 const m=a.match(/^(0[1-9]|1[01])(0[1-9]|1[01])$/)||a.match(/^(\d{1,2})(?:[-—~至、，,](\d{1,2}))?$/)
 if(!m||+m[1]<1||+(m[2]||m[1])>11||+(m[2]||m[1])<+m[1])return null
 return [+m[1],+(m[2]||m[1])]
}
function table(rows,merges=[]){
 if(!Array.isArray(rows)||rows.length>300)throw Error('请选择教务系统导出的个人课表。')
 const t=K.blank(),colors=new Map(),warnings=[]
 let cols={},row=-1
 for(let r=0;r<Math.min(20,rows.length);r++){
  if(!Array.isArray(rows[r])||rows[r].length>60)continue
  const days={}
  rows[r].forEach((v,i)=>{
   let m=normalize(v).match(/(?:星期|周|礼拜)\s*([一二三四五六日天])/)
   if(m)days[i]=K.DAYS.indexOf(m[1].replace('天','日'))+1
  })
  if(Object.keys(days).length>=5){cols=days;row=r;break}
 }
 if(row===-1)throw Error('没有找到星期栏。请选择从教务系统导出的「学生个人课表」Excel 文件。')
 const md=sheetTitle(rows.slice(0,row+1).flat().join(' '))
 if(md){
  const key=md[1]+'-'+md[2]+'-'+('一1'.includes(md[3])?'1':'2')
  t.title=K.termTitle(key)
  t.start=K.TERMS[key]||K.monday(md[3]==='1'||md[3]==='一'?md[1]+'-09-03':md[2]+'-03-03')
  if(!K.TERMS[key])warnings.push('新学期需要核实第一周的周一。')
 }else warnings.push('未读到学期，请核对名称和第一周日期。')
 const col=+Object.keys(cols)[0]
 const periods=rows.map(line=>Array.isArray(line)?line.slice(0,col).reverse().map(parsePeriod).find(Boolean):null)
 for(let r=row+1;r<rows.length;r++){
  const arr=rows[r]
  if(!Array.isArray(arr))continue
  let notes=arr.map(normalize).join(' ').trim().match(/^备\s*注\s*[:：]?\s*(.*)$/s)
  if(notes){t.notes.push(...notes[1].split(/[;；\n]/).map(s=>s.trim()).filter(Boolean));continue}
  const p=periods[r]
  if(!p)continue
  for(const key in cols){
   const d=cols[key],c=+key
   const val=normalize(arr[c])
   if(!val||['无','-','/','—'].includes(val))continue
   const m=merges.find(o=>o.s.r===r&&o.s.c===c)
   const last=(m&&periods[m.e.r]||p)[1]
   const lines=val.split(/\n+/).map(normalize).filter(Boolean)
   let name='',prev='',miss=false
   for(const line of lines){
    const info=line.split(/[;；]/).map(normalize)
    if(info.length<2){name+=line;continue}
    const weeks=K.parseWeeks(info[1])
    const label=name||prev
    if(!weeks.length||!label){miss=true;name='';continue}
    const room=info.slice(2).join('；').replace(/；+$/,'').trim()
    if(!colors.has(label))colors.set(label,colors.size%8)
    t.courses.push({id:K.uid(),day:d,first:p[0],last,name:label,weeks,teacher:info[0],room,color:colors.get(label),note:'',bell:'auto'})
    prev=label;name=''
   }
   if(miss||name)warnings.push('周'+K.DAYS[d-1]+'第'+p[0]+'节有未识别内容，请对照课表补充。')
  }
 }
 if(!t.courses.length)throw Error('没读到有效课程。请使用教务系统导出的 Excel 课表，或手动添加。')
 t.count=Math.max(20,...t.courses.flatMap(c=>c.weeks))
 warnings.push('Excel 合并格只标大节，单节、三节连上可能与实际不符。展开明细，按「学期理论课表」校正起止节次。')
 return {term:K.cleanTerm(t),warnings}
}
function workbook(bytes,lib){
 if(!bytes.byteLength||bytes.byteLength>4*1024*1024)throw Error('请选择 4 MB 以内的个人课表文件。')
 const a=new Uint8Array(bytes)
 if(!(a[0]===0xd0&&a[1]===0xcf||a[0]===0x50&&a[1]===0x4b))throw Error('这不是 Excel 课表，请直接选 .xls 或 .xlsx。')
 let book
 try{book=lib.read(a,{type:'array',cellHTML:false,cellFormula:false,cellStyles:false,sheetRows:300,sheets:0})}
 catch(e){throw Error('无法读取此工作簿。请确认文件完整且未加密。')}
 const sh=book.Sheets[book.SheetNames[0]]
 if(!sh||!sh['!ref'])throw Error('这个文件的第一页是空表。')
 const bounds=lib.utils.decode_range(sh['!ref'])
 if(bounds.e.c>59||bounds.e.r>299)throw Error('表格超出个人课表范围，请检查文件。')
 const rows=lib.utils.sheet_to_json(sh,{header:1,raw:false,blankrows:true,defval:'',range:{s:{c:0,r:0},e:bounds.e}})
 return table(rows,sh['!merges']||[])
}
g.KImport={table,workbook,parsePeriod}
if(typeof module!=='undefined')module.exports=g.KImport
})(globalThis)
