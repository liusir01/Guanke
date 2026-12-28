'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const K=require('../web/core.js'),R=require('../web/semester.js')
const stamp=(date,time='12:00')=>({date,time})
function fixture(){
 return K.cleanTerm({id:'active',title:'课表',start:'2026-08-31',count:4,
  courses:[
   {name:'甲课',id:'a',day:1,first:1,last:2,weeks:[1,3],school:true,room:'松山湖校区 6A102',teacher:'',color:0},
   {name:'乙课',id:'b',day:2,first:4,last:5,weeks:[2,4],room:'图书馆',teacher:'',color:1},
   {name:'甲课',id:'c',day:5,first:9,last:10,weeks:[3],room:'莞城校区',teacher:'',color:2}],
  makeups:[{from:'2026-08-31',to:'2026-09-05'}],
  overrides:[{id:'a',w:3,skip:true},{id:'b',w:2,date:'2026-09-09',first:1,last:3,room:'松山湖校区 6A105'}],
  events:[{id:'z',kind:'考试',name:'非授课',color:2,date:'2026-09-11',begin:'08:00',end:'09:00',room:''}]})
}
test('访客不统计示例，未开学和结课后边界，以及无课学期',()=>{
 const term=fixture()
 a.equal(R.build({term,demo:true}),null)
 let p=R.build({term,stamp:stamp('2026-08-26')})
 a.deepEqual([p.week,p.state,p.progress,p.past,p.end,p.remainingDays],[0,'before',0,0,'2026-09-27',32])
 p=R.build({term,stamp:stamp('2026-09-28')})
 a.deepEqual([p.week,p.state,p.progress,p.remaining,p.remainingDays],[5,'after',1,0,0])
 const empty={...term,id:'other',courses:[],overrides:[],events:[],makeups:[]}
 p=R.build({term:empty,terms:[empty,term]})
 a.equal(p.planned,0);a.equal(p.busyDay,'');a.equal(p.free[0][0],4);a.equal(p.history.length,2)
})
test('计划统计按最终日期和实际铃声计算，期中临时改动、整日补课和冲突分开处理',()=>{
 const term=fixture(),items=K.slots(term)
 const r=R.build({term,items,stamp:stamp('2026-09-05','10:09')})
 a.deepEqual([r.planned,r.lessons,r.courses,r.past,r.remaining,r.early],[4,9,2,0,4,2])
 a.equal(r.days[0].count,0);a.equal(r.days[5].count,1)
 a.equal(r.weeks[1].lessons,3);a.equal(r.heat[0][2],1)
 a.equal(r.building,'6 号楼');a.equal(r.campus,'松山湖校区')
 a.deepEqual(r.free[1],[3,3,4]);a.equal(r.free[4][2],3)
 a.equal(R.build({term,items,stamp:stamp('2026-09-05','10:10')}).past,1)
 a.equal(R.build({term,items,stamp:stamp('2026-09-14','00:00')}).progress,.5)
 a.equal(r.distribution.reduce((n,x)=>n+x.lessons,0),9)
 a.equal(r.heat.flat().reduce((a,b)=>a+b,0),r.lessons)
 a.equal(r.weeks.reduce((n,x)=>n+x.count,0),r.planned)
 a.equal(r.days.reduce((n,x)=>n+x.early,0),r.early)
 a.equal(r.distribution.reduce((n,x)=>n+x.share,0),1)
 a.ok(!JSON.stringify(r).includes('非授课'))
})
test('长图只绘制白名单字段，不带课名、任课教师、校区、教学楼、用户自定义学期名',()=>{
 const term=fixture(),seen=[]
 const r=R.build({term,stamp:stamp('2026-09-10')})
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),fillText:(s)=>seen.push(String(s))},{get:(o,k)=>o[k]||(()=>{})})
 const canvas={getContext:()=>ctx}
 R.poster(canvas,{...r,name:'不应显示姓名',title:'私人标题'})
 a.equal(canvas.width,960);a.ok(canvas.height>canvas.width)
 a.match(seen.join('/'),/计划课次/);a.doesNotMatch(seen.join('/'),/不应显示|私人标题|甲课|乙课|松山湖|6 号楼/)
})
