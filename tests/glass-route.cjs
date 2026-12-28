'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
// Exercise the actual bridge, including coalesced publish(), with local fixtures only.
function bridge(ios){
 let page,title='',step='',pending
 const layout=raw=>{page=JSON.parse(raw)}
 const env={
  addEventListener(){},gkReady:true,queueMicrotask:fn=>{pending=fn},
  tab:'me',db:{},broken:false,demo:false,items:[],modal:'',SHADE:{hidden:true},
  SHEET:{children:[],querySelector:s=>s==='#subject'?{textContent:title}:null},
  document:{documentElement:{classList:{contains:()=>false}}},
  GKLink:{active:()=>false,canAttach:()=>false},GKPlanner:{reconcile(){}},
  GKSymbols:{screen:x=>x},GKCenters:{profile:()=>({rows:[]})},
  GKStudyUI:{homeSnapshot:()=>null,academicStage:()=>step,canCompareBack:()=>false},
  GKOutline:{rows:()=>[],stage:()=>step,canBack:()=>step!=='courses'},
  $:()=>({closest(){},getAttribute(){}}),
  GKStatus:{status:()=>0},GKNotices:{view:()=>env.notice},now:()=>({}),
  show(label,_,kind){env.modal=kind;title=label;env.SHADE.hidden=false},
  gkBack(){env.GKNative.gridBack()}
 }
 env.window=env
 if(ios)env.webkit={messageHandlers:{layout:{postMessage:layout}}}
 else env.GuankeDevice={layout}
 vm.createContext(env)
 for(const name of ['grid','native'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/'+name+'.js'),'utf8'),env)
 function flush(){
  env.GKNative.schedule()
  pending()
  assert.ok(!page.fault)
  return page.modal
 }
 return {
  route(kind,label,stage=''){
   step=stage
   env.show(label,'',kind)
   return flush()
  },
  tap(code){
   const message=['do',code,'']
   env.gkNativeEvent(ios?JSON.stringify(message):message)
   return flush()
  },
  notice(data){env.notice=data},
  refresh:flush,
  close(){env.SHADE.hidden=true;env.modal='';return flush()}
 }
}
for(const ios of [false,true])test((ios?'Apple':'Android')+' 面板方向仅随路由改变',()=>{
 const b=bridge(ios)
 const first=b.tap('tableMenu')
 assert.equal(first.direction,0)
 const grid=b.tap('grid:open')
 assert.equal(grid.direction,1)
 assert.notEqual(grid.key,first.key)
 const section=b.tap('grid:section:wall')
 assert.equal(section.key,grid.key)
 assert.equal(section.direction,1)
 assert.ok(section.rows.some(r=>r.type==='wallpaper'))
 const back=b.tap('nativeBack')
 assert.equal(back.direction,-1)
 assert.notEqual(back.key,first.key)
 assert.ok(back.key.startsWith('tableMenu|'))
 assert.equal(b.close(),null)
 assert.equal(b.tap('tableMenu').direction,0)
 b.route('study','课程成绩')
 assert.equal(b.route('study','成绩明细').direction,1)
 const grades=b.route('study','课程成绩')
 assert.equal(grades.direction,-1)
 assert.deepEqual(b.route('study','课程成绩'),grades)
 b.route('study','培养方案','plan0')
 assert.equal(b.route('study','培养方案','plan1').direction,1)
 b.route('study','培养方案','plan2')
 assert.equal(b.route('study','培养方案','plan0').direction,-1)
 b.route('arrangement','编辑排课')
 assert.equal(b.route('deleteConfirm','确认删除').direction,1)
 assert.equal(b.route('arrangement','编辑排课').direction,-1)
 b.route('outline','教学大纲','courses')
 assert.equal(b.route('outline','教学大纲','results').direction,1)
 assert.equal(b.route('outline','教学大纲','file').direction,1)
 assert.equal(b.route('outline','教学大纲','results').direction,-1)
 b.close()
 b.notice({items:[]})
 b.route('noticeList','校园通知')
 b.notice({article:{title:'示例',loading:true}})
 const article=b.route('noticeArticle','通知详情')
 b.notice({article:{title:'示例',lines:['正文']}})
 const loaded=b.refresh()
 assert.notDeepEqual(loaded.rows,article.rows)
 assert.equal(loaded.key,article.key)
 assert.equal(loaded.direction,1)
 b.notice({items:[]})
 assert.equal(b.route('noticeList','校园通知').direction,-1)
})
