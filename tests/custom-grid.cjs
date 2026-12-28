'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const test=require('node:test')
const env={window:{}}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web/grid.js'),'utf8'),env)
const g=env.window.GKGrid
const initial=g.normalize(null)
const defaults={wall:0,veil:50,fill:100,stretch:0,meta:0,axis:0,past:0,name:0,location:0}
test('旧课表保留原有选择，新字段按默认值补齐',()=>{
 const old={vertical:8,inset:2,align:0,anchor:1,bold:0,time:1,radius:8,gap:3,frame:0,lines:1,font:2,teacher:2,room:0,palette:'coast',depth:2}
 const migrated=g.normalize(old)
 for(const [key,value] of Object.entries({...old,...defaults}))assert.equal(migrated[key],value,key)
 assert.deepEqual(g.change(migrated,'reset'),initial)
 assert.deepEqual(Array.from(initial.colors),['367BF5','079D83','ED793A','8763E9','E35580','008CB1','599124','AE7511'])
})
test('新选项接受整数边界，拒绝异常值，切换间距和预设不覆盖细节',()=>{
 let style=initial
 for(const [key,min,max] of [['wall',0,5],['veil',0,100],['fill',60,100],['stretch',-1,2],['meta',-1,1],['axis',0,2],['past',0,1],['time',0,2],['name',0,1],['location',0,2]]){
  for(const v of [min,max]){
   style=g.change(style,key,String(v))
   assert.equal(style[key],v,key)
  }
  for(const v of [min-1,max+1,min+0.5]){
   assert.equal(g.change(style,key,String(v)),null)
   assert.equal(g.normalize({[key]:v})[key],initial[key])
  }
 }
 const next=g.change(g.change(style,'spacing','compact'),'preset','coast')
 for(const key of [...Object.keys(defaults),'time'])assert.equal(next[key],style[key])
})
test('每个色位独立保存，严格检查颜色与索引，自定义不重映色位',()=>{
 let style=g.change(initial,'palette','coast')
 for(let i=0;i<8;i++){
  style=g.change(style,'color',String(i),'ab0c0'+i)
  assert.equal(style.palette,'custom')
  assert.equal(g.tone(style,i),i)
  assert.equal(style.colors[i],'AB0C0'+i)
 }
 assert.deepEqual(initial,g.normalize(null))
 const other=g.change(style,'preset','paper')
 assert.deepEqual(g.change(other,'palette','custom').colors,style.colors)
 assert.equal(g.change(other,'color',0,'ff0000').colors[0],'FF0000')
 for(const index of [-1,8,'00','',false,null,[],1.2])assert.equal(g.change(style,'color',index,'123456'),null)
 for(const rgb of ['123','#123456','12345678','ffffff ','ff00gx',123456,null])assert.equal(g.change(style,'color',0,rgb),null)
 const restored=g.normalize({colors:['ff00aa','broken']})
 assert.deepEqual(Array.from(restored.colors),['FF00AA',...initial.colors.slice(1)])
})
test('菜单分组、照片入口与实际课表预览',()=>{
 const rows=(tab,s=initial)=>g.rows(s,true,tab)
 const actions=data=>data.flatMap(r=>r.choices?actions(r.choices):[r.action])
 const wall=rows('wall')
 assert.equal(wall.find(r=>r.type==='wallpaper').rowKey,'grid-photo')
 assert.deepEqual(Array.from(actions(wall).filter(a=>a?.startsWith('grid:wall:'))),['grid:wall:0','grid:wall:1','grid:wall:2','grid:wall:3','grid:wall:5'])
 assert.equal(rows('paint').find(r=>r.type==='courseColors').rowKey,'grid-colors')
 assert.ok(!actions(rows('paint',{frame:0})).includes('grid:axis:1'))
 assert.ok(actions(rows('paint')).includes('grid:axis:1'))
 assert.ok(actions(rows('layout')).includes('grid:stretch:-1'))
 assert.ok(actions(rows('text')).includes('grid:time:2'))
 const lesson={title:'采访写作',sub:'6B201',teacher:'老师',time:'08:30 – 10:05',past:true,tone:1}
 const preview=courses=>g.rows({palette:'coast'},false,'layout',courses)[0].choices
 assert.equal(preview([lesson]).length,1)
 assert.deepEqual({...preview([lesson])[0]},{...lesson,tone:5})
 assert.equal(lesson.tone,1)
 assert.equal(preview(Array(6).fill(lesson)).length,4)
 assert.equal(preview([]).length,4)
})
