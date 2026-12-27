'use strict'
// Academic dates: https://yjs.dgut.edu.cn/info/1027/22486.htm
// Annual public holiday records: https://github.com/NateScarlet/holiday-cn
/* MIT License

Copyright (c) 2019 NateScarlet

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
;(function(root){
 const annual={
  2024:["https://www.gov.cn/zhengce/zhengceku/202310/content_6911528.htm",{"元旦":["0101"],"春节班":["0204","0218"],"春节":["0210","0211","0212","0213","0214","0215","0216","0217"],"清明节":["0404","0405","0406"],"清明节班":["0407"],"劳动节班":["0428","0511"],"劳动节":["0501","0502","0503","0504","0505"],"端午节":["0610"],"中秋节班":["0914"],"中秋节":["0915","0916","0917"],"国庆节班":["0929","1012"],"国庆节":["1001","1002","1003","1004","1005","1006","1007"]}],
  2025:["https://www.gov.cn/zhengce/zhengceku/202411/content_6986383.htm",{"元旦":["0101"],"春节班":["0126","0208"],"春节":["0128","0129","0130","0131","0201","0202","0203","0204"],"清明节":["0404","0405","0406"],"劳动节班":["0427"],"劳动节":["0501","0502","0503","0504","0505"],"端午节":["0531","0601","0602"],"国庆节、中秋节班":["0928","1011"],"国庆节、中秋节":["1001","1002","1003","1004","1005","1006","1007","1008"]}],
  2026:["https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm",{"元旦":["0101","0102","0103"],"元旦班":["0104"],"春节班":["0214","0228"],"春节":["0215","0216","0217","0218","0219","0220","0221","0222","0223"],"清明节":["0404","0405","0406"],"劳动节":["0501","0502","0503","0504","0505"],"劳动节班":["0509"],"端午节":["0619","0620","0621"],"国庆节班":["0920","1010"],"中秋节":["0925","0926","0927"],"国庆节":["1001","1002","1003","1004","1005","1006","1007"]}],
  2027:["https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm",{"元旦":["0101","0102","0103"],"春节班":["0131","0214"],"春节":["0205","0206","0207","0208","0209","0210","0211","0212","0213"],"清明节":["0403","0404","0405"],"劳动节":["0501","0502","0503","0504","0505"],"劳动节班":["0508"],"端午节":["0609"],"中秋节":["0915"],"国庆节班":["0926","1009"],"国庆节":["1001","1002","1003","1004","1005","1006","1007"]}]
 }
 // 按学校学年组织。每个学期连同随后的假期一起展示，跨年不拆开。
 const schoolYears=[2025,2026]
 const periods=[
  {year:2025,half:0,start:'2025-09-08',end:'2026-01-23',vacation:'2026-01-24',until:'2026-03-08',games:['2025-11-05','2025-11-06']},
  {year:2025,half:1,start:'2026-03-09',end:'2026-07-24',vacation:'2026-07-25',until:'2026-08-30'},
  {year:2026,half:0,start:'2026-08-31',end:'2027-01-15',vacation:'2027-01-16',until:'2027-02-21',games:['2026-11-04','2026-11-05']},
  {year:2026,half:1,start:'2027-02-22',end:'2027-07-09',vacation:'2027-07-10',until:'2027-08-29'}
 ]
 const termDates=periods.map(p=>[p.start,p.end,p.start.slice(0,4)+(p.half?' 年春季学期':' 年秋季学期')])
 const breaks=periods.map(p=>[p.vacation,p.until,p.half?'暑假':'寒假'])
 const sport=periods.flatMap(p=>p.games||[])
 function schoolPeriod(date){
  return periods.find(p=>date>=p.start&&date<=p.until)||null
 }
 function semester(year,half){
  return periods.find(p=>p.year===year&&p.half===half)||null
 }
 function yearsIn(p){return [...new Set([+p.start.slice(0,4),+p.until.slice(0,4)])]}
 function holidaysIn(p){
  const items=new Map()
  for(const y of yearsIn(p))for(const d of read(y)?.days||[])
   if(d.date>=p.start&&d.date<=p.until)items.set(d.date,d)
  return groupDays(Array.from(items.values()).sort((a,b)=>a.date.localeCompare(b.date)))
 }
 function local(year){
  const entry=annual[year]
  if(!entry)return null
  const [paper,groups]=entry,days=[]
  for(const [key,dates] of Object.entries(groups))for(const md of dates)
   days.push({date:year+'-'+md.slice(0,2)+'-'+md.slice(2),name:key.replace(/班$/,''),isOffDay:!key.endsWith('班')})
  return {year,papers:[paper],days}
 }
 function validated(value,year){
  if(!Number.isInteger(year)||year<2010||year>2099||value?.year!==year||!Array.isArray(value.days)||value.days.length<18||value.days.length>70)return null
  if(!Array.isArray(value.papers)||!value.papers.length||value.papers.length>6||
    !value.papers.every(p=>typeof p==='string'&&/^https?:\/\/www\.gov\.cn\/(?:zhengce|gongbao|zwgk)\/[a-zA-Z0-9_\/-]{1,128}\.htm[l]?$/.test(p)))return null
  const byDate=new Map()
  for(const e of value.days){
   if(!e||typeof e.date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(e.date)||
    e.date<(year-1)+'-12-01'||e.date>year+'-12-31'||!Number.isFinite(Date.parse(e.date))||new Date(e.date).toISOString().slice(0,10)!==e.date||
    typeof e.name!=='string'||!/^[\u4e00-\u9fff、]{1,16}$/.test(e.name)||typeof e.isOffDay!=='boolean'||byDate.has(e.date))return null
   byDate.set(e.date,{name:e.name,date:e.date,isOffDay:e.isOffDay})
  }
  const days=Array.from(byDate.values()).sort((a,b)=>a.date.localeCompare(b.date))
  if(!['元旦','春节','清明','劳动','端午','中秋','国庆'].every(n=>days.some(e=>e.isOffDay&&e.name.includes(n))))return null
  return {year,papers:value.papers,days}
 }
 const cache=new Map(),loading=new Map(),status=new Map()
 const key=y=>'guanke-public-holidays-v1-'+y
 function read(y){
  if(!cache.has(y)){
   let value=null
   try{value=validated(JSON.parse(root.localStorage.getItem(key(y))),y)}catch(_){}
   cache.set(y,value||validated(local(y),y))
  }
  return cache.get(y)
 }
 function lookup(date){
  const year=Number(date.slice(0,4))
  const entry=(date.slice(5,7)==='12'&&read(year+1)?.days.find(x=>x.date===date))||read(year)?.days.find(x=>x.date===date)
  const recess=breaks.find(([a,b])=>date>=a&&date<=b)
  const event=sport.includes(date)?'校运会':recess?.[2]||''
  return {holiday:entry?.name||'',off:entry?.isOffDay===true,work:entry?.isOffDay===false,campus:event}
 }
 function academic(date){
  const term=termDates.find(([a,b])=>a<=date&&date<=b)
  if(!term)return ''
  const n=1+Math.floor((Date.parse(date)-Date.parse(term[0]))/604800000)
  return '校历第 '+n+' 周'+(n>=19?' · 复习考试':n===10?' · 期中考试以课程安排为准':'')
 }
 function period(term){
  const end=new Date(Date.parse(term.start)+(term.count*7-1)*86400000).toISOString().slice(0,10)
  const first=+term.start.slice(0,4),last=+end.slice(0,4)
  // A January notice may include a December makeup day.
  return first===last&&end.slice(5,7)!=='12'?[first]:[first,first+1].filter(y=>y<=2099)
 }
 function groups(year){return groupDays(read(year)?.days||[])}
 function groupDays(days){
  const rows=[]
  for(const d of days){
   const last=rows[rows.length-1]
   if(last&&last.name===d.name&&last.isOffDay===d.isOffDay&&Date.parse(d.date)-Date.parse(last.end)===86400000)last.end=d.date
   else rows.push({...d,end:d.date})
  }
  return rows
 }
 let sequence=1
 const publish=()=>root.GKNative?.schedule()
 function update(year){
  if(loading.has(year)||!root.GKPlanner?.available)return
  const ticket=sequence++
  const task={ticket,timer:setTimeout(()=>result({year,ticket}),28000)}
  loading.set(year,task)
  if(!root.GKPlanner.send({op:'holidays',year,ticket}))result({year,ticket})
 }
 function result({year,ticket,data}){
  const task=loading.get(year)
  if(!task||task.ticket!==ticket)return
  clearTimeout(task.timer);loading.delete(year)
  const good=validated(data,year)
  let message=read(year)?'更新失败，仍用本地数据':'暂未获取到本年安排'
  if(good){
   cache.set(year,good)
   try{root.localStorage.setItem(key(year),JSON.stringify(good));message='已更新'}
   catch(_){message='已更新，未能保存到本机'}
  }
  status.set(year,message);publish()
 }
 function summary(y){return loading.has(y)?'更新中…':status.get(y)||(read(y)?'已备好本地日历':'暂无数据')}
 function refresh(term){for(const y of period(term))update(y);publish()}
 const api={schoolYears,schoolPeriod,semester,yearsIn,holidaysIn,lookup,period,local,validated,groups,academic,summary,result,update,refresh,termDates,breaks}
 if(typeof module!=='undefined')module.exports=api
 else root.GKCalendar=api
})(typeof window!=='undefined'?window:globalThis)
