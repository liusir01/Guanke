'use strict'
// Standalone, synthetic WebView fixtures. Intercept the three paths below
// locally, and reject everything else. No credentials, real courses or IDs.
const {doc}=require('./fixtures.cjs')
const home='/framework/xsMainV.htmlx',form='/xxwcqk/xxwcqk_idxOnlb.do',report='/xxwcqk/xxwcqkOnkctx.do'
const choices=['文学与传媒学院','2025','[2025]广播电视学']
const portal=doc(`
 <div class="menu-one-label" onclick="area.hidden=false"><span>学籍毕业</span></div>
 <div id="area" hidden><div class="menu-two-label" onclick="group.hidden=false"><span>学业达成情况</span></div>
 <ul id="group" hidden><li class="menu-three" onclick="launch()"><span>对比学业情况</span></li></ul></div>
 <script>
 window.actions=[]
 window.later=(ms,fn)=>setTimeout(fn,ms)
 function launch(){
  actions.push('open')
  const frame=document.createElement('iframe')
  frame.id='NEW_XSD_XJCJ_XJGL_XXWCQKLB'
  frame.name='contentWindow';frame.src='${form}';document.body.append(frame)
 }
 </script>`)
const filters=doc(`
 <style>select,dl{display:none}.layui-form-selected dl{display:block}</style>
 <div class="layui-form qz-search">
 ${['yx','nj','zy'].map((id,i)=>`
 <div class="layui-form-item qz-required"><label class="layui-form-label">${['上课院系','年级','专业'][i]}</label>
 <div class="layui-input-block"><select name="${id}" id="${id}" lay-filter="${id}"></select>
 <div class="layui-form-select"><div class="layui-select-title"><input readonly placeholder="请选择"></div><dl></dl></div></div></div>`).join('')}
 <button type="button" id="search">查询</button><button type="reset" onclick="top.actions.push('reset')">重置</button>
 </div><iframe id="tabIframe" name="tabIframe"></iframe>
 <script>
 const choices=${JSON.stringify(choices)},fields=Array.from(document.querySelectorAll('select'))
 function fill(i,values){
  const field=fields[i],box=field.nextElementSibling,dl=box.querySelector('dl')
  field.length=0;dl.replaceChildren()
  for(const [j,label] of ['请选择',...values].entries()){
   const value=j?'school-only-'+i+'-'+j:''
   field.add(new Option(label,value))
   const dd=document.createElement('dd')
   dd.textContent=label;dd.setAttribute('lay-value',value);dl.append(dd)
   if(!j)dd.className='layui-this layui-select-tips'
  }
 }
 fill(0,['示例学院',choices[0]])
 fill(1,Array.from({length:26},(_,i)=>String(2000+i)))
 fill(2,[])
 fields.forEach((field,i)=>{
  const box=field.nextElementSibling
  box.firstElementChild.onclick=()=>box.classList.toggle('layui-form-selected')
  box.querySelector('dl').onclick=e=>{
   const dd=e.target
   if(!dd.getAttribute('lay-value')||!box.classList.contains('layui-form-selected'))throw Error('bad pick')
   field.value=dd.getAttribute('lay-value')
   box.querySelector('.layui-this').classList.remove('layui-this')
   dd.classList.add('layui-this');box.querySelector('input').value=dd.textContent
   box.classList.remove('layui-form-selected')
   top.actions.push(dd.textContent)
   if(i===1)top.later(650,()=>fill(2,['[2025]示例专业',choices[2]]))
  }
 })
 document.querySelector('#search').onclick=()=>{
  if(fields.some((field,i)=>field.selectedOptions[0]?.label!==choices[i]))throw Error('bad query')
  top.actions.push('query')
  document.querySelector('#tabIframe').src='${report}'
 }
 </script>`)
function table(labels,rows,sub=false){
 const line=(cls,cell,values)=>'<div class="'+cls+'">'+values.map(v=>'<div class="'+cell+'"><span class="'+cell+'-cell">'+v+'</span></div>').join('')+'</div>'
 return '<div class="'+(sub?'sub-table':'total-list')+'">'+line(sub?'sub-table-header-tr':'list-header-tr','header-th',labels.split(' '))+
  rows.map(row=>line('list-tr','list-td',row)).join('')+'</div>'
}
const totals=table('课程体系 要求学分 已修学分 正修读学分 还需学分',[
 ['通识','2','1','0','1'],['通识','3','0','2','1'],['专业基础','3','3','0','0'],['合计','8','4','2','2']
])
const details=['通识','专业基础','选修','计划外'].map((name,i)=>
 '<div class="mod-item-detail"><div class="header-content-title">课程体系：'+name+'</div>'+
 table('修读学期 课程编号 课程名称 学分 课程属性 课程性质 修读情况 课程成绩 备注 是否学位课',i===2?[]:
 [['2025-2026-1','DEMO'+i,'示例课'+i,'1','必修','理论','已修','88','PRIVATE','否']],true)+'</div>').join('')
const result=doc(`<div class="mod-curriculum-system"><h2>广播电视学人才培养方案</h2>
 <div class="mod-total-area">${totals}</div>${details}</div>`,'广播电视学人才培养方案')
const pages={[home]:portal,[form]:filters,[report]:result}
if(require.main===module)process.stdout.write(JSON.stringify(pages))
module.exports={pages,home,form,report,choices}
