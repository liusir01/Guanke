'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {pathToFileURL}=require('node:url')
const K=require('../web/core.js'),env={window:{}}
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../web/grid.js'),'utf8'),env)
const grid=env.window.GKGrid
const exam=(day,begin,end,key)=>({name:'考试'+key,key,id:key,kind:'考试',event:true,day,begin,end,room:'试室'+key,color:3,note:''})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const sample=[
 exam(1,'08:33','08:48','one'),exam(1,'08:48','08:49','tiny'),exam(1,'08:49','09:10','two'),
 exam(2,'08:55','09:40','cross'),exam(3,'09:15','09:20','gap'),exam(3,'09:20','09:25','gap2'),
 exam(4,'09:25','10:10','A'),exam(4,'09:30','10:25','B'),exam(4,'09:35','09:45','C'),
 exam(4,'11:16','11:32','shortA'),exam(4,'11:20','11:44','shortB'),exam(4,'11:44','11:55','solo'),
 exam(5,'11:50','14:40','lunch'),exam(6,'07:51','08:30','early'),exam(7,'22:00','22:31','late')
]
test('考试 · 精确时刻、同节相邻、跨课间与午休、跨日列且原数据不变',()=>{
 const source=JSON.stringify(sample)
 const layout=grid.placements(sample,K.TIMES)
 const rows=[...layout.cells,...layout.gaps]
 const row=key=>rows.find(g=>g.main.key===key)
 assert.equal(rows.length,sample.length-3)
 assert.ok(rows.every(g=>g.minute&&g.minute.lanes===1))
 close(row('one').minute.from,1+3/45)
 close(row('one').minute.to,row('tiny').minute.from)
 close(row('tiny').minute.to,row('two').minute.from)
 assert.equal(row('tiny').minute.duration,1)
 assert.equal(row('tiny').minute.summary,true)
 assert.equal(row('two').clash,false)
 close(row('cross').minute.from,1+25/45)
 close(row('cross').minute.to,3+15/45)
 close(row('gap').minute.from,2)
 close(row('gap').minute.to,2.5)
 close(row('gap2').minute.to,3)
 const primary=row('A')
 assert.equal(grid.slotFlag(primary),'3 项冲突')
 assert.equal(grid.slotTitle(primary,x=>x.name),'考试A')
 assert.equal(primary.end,'10:10')
 assert.equal(primary.minute.summary,false)
 assert.deepEqual(Array.from(primary.items,x=>x.key),['A','B','C'])
 assert.ok(!row('B')&&!row('C'))
 assert.ok(!layout.breaks.includes(2),'隐藏场次不应拉长课间')
 for(const [after,duration] of [[0,39],[1,10],[4,150],[11,31]])
  close(layout.minuteBands.find(b=>b.after===after).scale,duration/45)
 assert.equal(JSON.stringify(sample),source)
})
test('考试 · 错峰课临界点、单双周、真实重叠与 ICS 导出',()=>{
 const term={...K.blank(),start:'2026-08-31',count:3}
 term.courses=[{id:'course',day:1,first:3,last:4,room:'7B-301',bell:'late',weeks:[1,3],name:'实验',color:2}]
 term.events=[exam(1,'10:25','10:30','edge'),exam(1,'12:04','12:05','over')].map(x=>({...x,date:term.start}))
 const slots=K.slots(term)
 assert.deepEqual(slots.filter(x=>!x.event).map(x=>x.week),[1,3])
 const monday=slots.filter(x=>x.week===1),layout=grid.placements(monday,K.TIMES)
 const all=[...layout.cells,...layout.gaps]
 assert.equal(all.find(g=>g.main.key==='edge').clash,false)
 const main=all.find(g=>!g.main.event)
 assert.equal(main.count,2)
 assert.equal(main.items[1].key,'over')
 assert.equal(main.minute.lanes,1)
 assert.equal(main.hasEvent,false)
 const edge=grid.placements(monday.filter(x=>x.key!=='over'),K.TIMES)
 const lunch=edge.minuteBands.find(b=>b.after===4)
 close(lunch.scale,10/45)
 close((edge.cells.find(g=>!g.main.event).minute.to-8)*lunch.scale*45,5)
 const exported=K.toICS(monday,15)
 assert.match(exported,/DTSTART:20260831T040400Z\r\nDTEND:20260831T040500Z/)
 assert.equal((exported.match(/BEGIN:VALARM/g)||[]).length,3)
})

test('链式冲突只显示主项，首尾相接和同一时间的其他日期独立',()=>{
 const a=exam(1,'09:10','09:16','a'),b=exam(1,'09:15','09:24','b'),c=exam(1,'09:23','10:00','c')
 const d=exam(1,'10:00','10:30','d'),e=exam(2,'09:15','09:24','e')
 const plan=grid.placements([c,d,b,a,e],K.TIMES)
 const visible=[...plan.cells,...plan.gaps]
 assert.equal(visible.length,3)
 const primary=visible.find(g=>g.main===a)
 assert.deepEqual(Array.from(primary.items,x=>x.key),['a','b','c'])
 assert.equal(primary.end,a.end)
 assert.equal(primary.minute.duration,6)
 assert.equal(primary.minute.summary,true)
 assert.ok(visible.some(g=>g.main===d&&g.count===1)&&visible.some(g=>g.main===e&&g.count===1))
})
test('考试 · 只有长休息中全周无人使用的空段折叠，考试与相邻日课程仍按分钟对齐',()=>{
 const cut=exam(2,'11:55','12:05','cut'),late=exam(3,'14:25','14:40','late')
 const middle=exam(5,'13:00','13:20','middle'),shared=exam(1,'13:15','13:25','shared')
 const normal={day:4,begin:'14:30',end:'15:15',first:5,last:5,key:'normal'}
 const plan=grid.placements([middle,late,normal,shared,cut],K.TIMES)
 const minute=key=>[...plan.cells,...plan.gaps].find(g=>g.main.key===key).minute
 const span=plan.minuteBands.find(b=>b.after===4).scale*45
 // 5 occupied + 5 idle + 25 occupied + 5 idle + 5 occupied.
 close(span,45)
 close((minute('cut').to-8)*span,5)
 close((minute('middle').from-8)*span,10)
 close((minute('middle').to-minute('middle').from)*span,20)
 close((minute('shared').to-minute('shared').from)*span,10)
 close((minute('middle').to-minute('shared').from)*span,5)
 close((9-minute('late').from)*span,5)
 close((minute('late').to-9)*45,10)
 assert.equal(minute('normal'),undefined)
 const short=grid.placements([exam(3,'12:35','12:36','one')],K.TIMES)
 close(short.minuteBands[0].scale,11/45)
 close((short.gaps[0].minute.to-short.gaps[0].minute.from)*11,1)
 const evening=grid.placements([exam(1,'18:00','18:10','edge')],K.TIMES)
 close(evening.minuteBands.find(b=>b.after===8).scale,10/45)
 const mixed=grid.placements([exam(1,'08:55','09:40','cross'),
  {...exam(2,'09:16','09:18','task'),kind:'作业'}],K.TIMES)
 assert.equal(mixed.minuteBands[0].occupied,false)
 close(mixed.minuteBands[0].scale,10/45)
 assert.equal(mixed.gaps[0].minute.duration,2)
 assert.equal(mixed.gaps[0].minute.summary,true)
 assert.equal(mixed.cells[0].minute.duration,45)
})
test('考试 · 全日每个一分钟区间都在同一条连续时间轴上',()=>{
 const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
 const events=Array.from({length:1439},(_,m)=>exam(1,clock(m),clock(m+1),String(m)))
 const plan=grid.placements(events,K.TIMES)
 const tracks=Array.from({length:23},(_,i)=>i%2?45:45*plan.minuteBands.find(b=>b.after===i/2).scale)
 const at=p=>tracks.slice(0,Math.floor(p)).reduce((sum,x)=>sum+x,0)+(p%1)*(tracks[Math.floor(p)]||0)
 for(const row of [...plan.cells,...plan.gaps]){
  assert.equal(row.minute.lanes,1)
  close(at(row.minute.from),Number(row.main.key))
  close(at(row.minute.to),Number(row.main.key)+1)
 }
})
test('JVM · 分钟刻度、共用边界、跨节课间与空格长按',t=>{
 const {spawnSync}=require('node:child_process')
 const exe=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT')return t.skip('需要 JDK')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'minute-rail-'))
 try{
  const src=path.join(dir,'RailCheck.java')
  fs.writeFileSync(src,`package app.guanke.campus;
public class RailCheck {
 public static void main(String[] args){
  TimetableBands b=new TimetableBands(7,60,90,96);
  b.reserve(11,62); b.reserve(1,20); b.reserve(4,300); b.reserve(0,78);
  if(b.position(0)!=60||b.position(23)!=b.bottom())throw new AssertionError();
  if(b.position(2.5)!=238||b.position(3)!=248||b.periodAt(238)!=0)throw new AssertionError();
  if(b.position(3+15/45.)-b.position(1+25/45.)!=90)throw new AssertionError();
  if(b.position(8+5/150.)-b.position(8)!=10)throw new AssertionError();
  if(b.segmentEnd(2,1,2)!=2||b.periodAt(b.position(3))!=2)throw new AssertionError();
  b.insert(3,1);
  if(b.gapSize(1)!=96||b.segmentEnd(2,1,2)!=2||b.segmentEnd(3,1,2)!=1)throw new AssertionError();
 }
}`)
  const run=(exeName,args)=>{
   const result=spawnSync(exe(exeName),args,{encoding:'utf8',timeout:30000})
   assert.equal(result.status,0,result.stderr)
  }
  run('javac',['--release','8','-d',dir,path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/TimetableBands.java'),src])
  run('java',['-cp',dir,'app.guanke.campus.RailCheck'])
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

// Run browser checks explicitly when the two engines are installed.
if(process.env.GK_MINUTE_UI)for(const engine of ['chromium','webkit'])test(engine+' · 周表像素、点击、原生桥接与导出',async()=>{
 const pw=require('playwright-core')
 const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href
 const browser=await pw[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.GK_CHROME:undefined})
 try{
  for(const native of [false,true]){
   const page=await browser.newPage({viewport:{width:340,height:720},hasTouch:true,locale:'zh-CN',serviceWorkers:'block'})
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
   if(native)await page.addInitScript(ios=>{
    const layout=s=>{window.model=JSON.parse(s)},noop=()=>{}
    if(ios)Object.defineProperty(window,'webkit',{value:{messageHandlers:{
     layout:{postMessage:layout},sync:{postMessage:noop},school:{postMessage:noop},dock:{postMessage:noop}
    }}})
    else window.GuankeDevice={layout,sync:noop,school:noop,theme:noop,preview:noop}
   },engine==='webkit')
   await page.goto(home)
   if(native){
    await page.waitForFunction(()=>window.model?.tab)
    await page.evaluate(()=>window.gkNativeEvent(['do','tab:table','']))
    await page.waitForFunction(()=>window.model?.week)
   }else await page.locator('#tabs [data-a="tab:table"]').click()
   await page.evaluate(sample=>{
    const term=K.blank()
    term.start='2026-08-31';term.count=3
    term.events=sample.map(x=>({...x,date:K.dateOf(term,1,x.day)}))
    db.terms=[term];db.current=term.id;save();selectData();w=1;d=1;render()
   },sample)
   const dayActions=['overlaps:A','overlaps:shortA','detail:solo']
   assert.equal(await page.evaluate(()=>tableFocus({date:K.dateOf(t,1,4),time:'10:19'}).tableAction),'overlaps:A')
   if(native){
    const board=await page.evaluate(()=>model.week.boards[1])
    const cards=[...board.courses,...board.gaps]
    assert.equal(cards.length,sample.length-3)
    assert.ok(board.minuteBands.length>=4)
    assert.doesNotMatch(JSON.stringify(cards),/考试B|考试C|试室B|试室C|shortB/)
    for(const x of sample.filter(x=>!['B','C','shortB'].includes(x.key))){
     const card=cards.find(c=>c.action===(['A','shortA'].includes(x.key)?'overlaps:':'detail:')+x.key)
     assert.equal(card.time,x.begin+' – '+x.end)
     assert.ok(card.minute.from<card.minute.to)
    }
    const tap=key=>page.evaluate(async key=>{
     window.gkNativeEvent(['do',key,'']);await Promise.resolve();return model.modal
    },key)
    const list=await tap('overlaps:A')
    assert.match(list.title,/3 项冲突/)
    for(const x of sample.filter(x=>['A','B','C'].includes(x.key))){
     const target=list.rows.find(r=>r.action==='detail:'+x.key)
     assert.equal(target.type,'conflictSlot')
     assert.deepEqual([target.begin,target.end],[x.begin,x.end])
     assert.ok(target.sub.includes(x.begin+' – '+x.end))
     assert.equal((await tap(target.action)).title,x.name)
     assert.equal((await tap('close')).title,list.title)
    }
    await tap('close')
    await tap('day:4')
    assert.deepEqual(await page.evaluate(()=>model.rows.filter(x=>/^(overlaps|detail):/.test(x.action)).map(x=>x.action)),dayActions)
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(model.rows)),/考试B|考试C|shortB/)
    const pair=await tap('overlaps:shortA')
    assert.deepEqual(pair.rows.filter(x=>x.action?.startsWith('detail:')).map(x=>x.action),['detail:shortA','detail:shortB'])
    await tap('close')
    await tap('view:week')
    const result=await page.evaluate(()=>{
     window.gkNativeEvent(['do','detail:tiny',''])
     return Promise.resolve().then(()=>model.modal)
    })
    assert.equal(result.title,'考试tiny')
    assert.match(JSON.stringify(result),/08:48.*08:49/)
   }else{
    const geometry=await page.evaluate(()=>{
     const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return {x,y,width,height}}
     return {rail:[...document.querySelectorAll('.tick:not(.planTick)')].map(rect),
      cards:Object.fromEntries([...document.querySelectorAll('.minuteTile')].map(e=>[e.dataset.a.split(':')[1],rect(e)]))}
    })
    const {cards:c,rail:[first,second]}=geometry
    const near=(a,b)=>assert.ok(Math.abs(a-b)<.12,a+' vs '+b)
    // Percentages on an absolutely positioned grid child must resolve
    // against just its day, not against every column to the right.
    const bounds=async()=>{
     const layout=await page.evaluate(()=>{
      const rect=e=>{const {left,right}=e.getBoundingClientRect();return {left,right}}
      return {days:[...document.querySelectorAll('#board .days [data-a^="day:"]')].map(rect),
       bars:[...document.querySelectorAll('.minuteTile')].map(e=>({id:e.dataset.a.split(':')[1],...rect(e)}))}
     })
     for(const bar of layout.bars){
      const x=sample.find(r=>r.key===bar.id)
      const day=layout.days[x.day-1]
      assert.ok(bar.left>=day.left-.1&&bar.right<=day.right+.1,JSON.stringify({bar,day}))
      near(bar.right-bar.left,day.right-day.left)
     }
     return layout.days.length
    }
    assert.equal(await bounds(),7)
    near(c.one.y,first.y+first.height*3/45)
    near(c.one.y+c.one.height,c.tiny.y)
    near(c.tiny.y+c.tiny.height,c.two.y)
    near(c.cross.height,first.height)
    near(c.gap.y,first.y+first.height)
    near(c.gap2.y+c.gap2.height,second.y)
    assert.ok(c.A&&!c.B&&!c.C)
    near(c.A.height,first.height)
    const visible=await page.locator('#board').textContent()
    assert.match(visible,/3项冲突/)
    assert.doesNotMatch(visible,/考试B|考试C|试室B|试室C|shortB/)
    await page.locator('.minuteTile[data-a="overlaps:A"]').tap()
    for(const x of sample.filter(x=>['A','B','C'].includes(x.key))){
     const row=page.locator('#sheet [data-a="detail:'+x.key+'"]')
     assert.ok((await row.textContent()).includes(x.begin+' – '+x.end))
     assert.equal(await row.locator('.slotInk').count(),1)
     assert.equal(await row.locator('svg,.tiny,.tag').count(),0)
     assert.equal(await row.evaluate(el=>getComputedStyle(el).boxShadow),'none')
     await row.tap()
     assert.equal(await page.locator('#subject').textContent(),x.name)
     await page.locator('#sheet .sheethead [data-a="close"]').tap()
     assert.match(await page.locator('#subject').textContent(),/3 项冲突/)
    }
    await page.locator('#sheet .sheethead [data-a="close"]').tap()
    await page.locator('#shade').waitFor({state:'hidden'})
    await page.locator('.minuteDetail[data-a="overlaps:shortA"]').tap()
    assert.equal(await page.locator('#sheet [data-a="detail:shortB"]').count(),1)
    await page.locator('#sheet .sheethead [data-a="close"]').tap()
    await page.locator('#shade').waitFor({state:'hidden'})
    await page.locator('#board .days [data-a="day:4"]').tap()
    assert.deepEqual(await page.locator('#board .agendaItem').evaluateAll(els=>els.map(x=>x.dataset.a)),dayActions)
    assert.doesNotMatch(await page.locator('#board').textContent(),/考试B|考试C|shortB/)
    await page.locator('[data-a="view:week"]').tap()
    for(const [id,selector] of [['tiny','.minuteDetail'],['one','.minuteTile'],['gap','.minuteDetail']]){
     await page.locator(selector+'[data-a="detail:'+id+'"]').tap({timeout:15000})
     assert.equal(await page.locator('#subject').textContent(),'考试'+id)
     assert.ok(await page.locator('[data-course-key="'+id+'"]').isVisible())
     await page.evaluate(()=>close())
     await page.locator('#shade').waitFor({state:'hidden'})
    }
    const clocks=await page.evaluate(()=>{
     const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
     const times=[]
     ctx.fillText=str=>times.push(String(str))
     drawWeek(canvas,{days:7,week:1,dates:range(1,7).map(i=>dateOf(t,1,i)),courses:[],events:items.map(x=>({...x,title:x.name}))})
     return times
    })
    for(const x of sample)assert.ok(clocks.some(t=>t.includes(x.begin+'–'+x.end)))
    const lines=await page.evaluate(()=>{
     const canvas=document.createElement('canvas')
     const course={first:1,last:2,day:1,title:'连续课',room:'',color:1}
     const opt={days:7,week:1,frame:1,dates:range(1,7).map(i=>dateOf(t,1,i)),courses:[course]}
     const capture=events=>{
      drawWeek(canvas,{...opt,events})
      const c=canvas.getContext('2d')
      const px=(x,y)=>Array.from(c.getImageData(x,y,1,1).data).join('/')
      return {blank:px(55,320),header:px(345,324),axis:px(55,492),line:px(345,492),
       tile:px(275,492),interior:px(275,491)}
     }
     return [capture([]),capture(items.map(x=>({...x,title:x.name})))]
    })
    const [baseline,withExams]=lines
    assert.deepEqual(withExams,baseline)
    assert.equal(baseline.header,baseline.blank)
    assert.equal(baseline.axis,baseline.blank)
    assert.notEqual(baseline.line,baseline.blank)
    assert.equal(baseline.tile,baseline.interior)
    assert.notEqual(baseline.tile,baseline.line)
    await page.setViewportSize({width:390,height:844})
    await page.evaluate(()=>{
     t.events=t.events.filter(x=>x.day<=5)
     t.courses=[{id:'next',day:3,weeks:[1],first:1,last:1,name:'相邻列',room:'',color:1,teacher:'',note:''}]
     db.days='auto';items=K.slots(t);render()
    })
    assert.equal(await bounds(),5)
    await page.locator('.minuteTile[data-a="detail:cross"]').tap({timeout:15000})
    assert.equal(await page.locator('#subject').textContent(),'考试cross')
   }
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})
