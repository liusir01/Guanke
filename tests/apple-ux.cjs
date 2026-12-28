'use strict'
// Exercise the exact JSON command format used by Campus.dispatch. This has
// no remote login, cookies, real timetable or dependency on a school server.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const {webkit}=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href

test('SwiftUI exposes one view selector, separate edit targets and a WidgetKit guide',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const reader=readFileSync(path.resolve(__dirname,'../ios/OutlineReader.h'),'utf8')
  assert.equal(swift.match(/Picker\("课表视图"/g)?.length,1)
  const options=swift.split('手动同步课表和调停课')[1].split('Label("更多课表操作"')[0]
  assert.deepEqual([...options.matchAll(/\bitem\(([^\n]+?)\)/g)].map(x=>x[1].split(',')[0]),['添加安排','查空闲','调停课','分享课表','课表样式'].map(s=>JSON.stringify(s)))
  assert.match(options,/if !split \{ item\("添加安排"/)
  assert.match(swift,/accessibilityLabel\("添加安排"\)/)
  assert.match(swift,/EditEventButton\(item:row\)/)
  assert.match(swift,/EditEventButton\(item:item\)/)
  assert.match(swift,/if cancel \{ Text\("取消"\) \}/)
  assert.match(swift,/ActionRow\(entries:panel.actions\)/)
  assert.match(swift,/case "stats" where row.flag\("emphasis"\):GradeOverview/)
  assert.match(swift,/case "part":GradePart/)
  assert.match(swift,/WidgetGuide\(\)/)
  assert.doesNotMatch(swift,/课表图片|学校原站|prefs:|App-Prefs:/i)
  assert.match(reader,/QLPreviewController canPreviewItem:/)
  assert.doesNotMatch(reader,/原页|goToNextPage|goToPreviousPage/)
})

test('WebKit follows displayed controls from saved agenda → edit → confirm or cancel',async()=>{
  const browser=await webkit.launch({headless:true})
  try {
    const page=await browser.newPage({viewport:{width:320,height:690},hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
    await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(()=>{
      const noop=()=>{},layout=s=>{window.model=JSON.parse(s)}
      Object.defineProperty(window,'webkit',{value:{messageHandlers:{
        layout:{postMessage:layout},sync:{postMessage:noop},school:{postMessage:noop},dock:{postMessage:noop}
      }}})
    })
    await page.goto(home)
    await require('./fixtures.cjs').enterTable(page,'model')
    await page.evaluate(()=>{
      const term=K.blank()
      term.start='2026-08-31';term.count=18
      db.terms=[term];db.current=term.id;save();selectData();w=3;d=2;render()
    })
    let state
    async function send(cmd,key,value=''){
      assert.ok(key!==undefined,'Control missing from the published screen')
      state=await page.evaluate(async args=>{
        window.gkNativeEvent(JSON.stringify(args))
        await Promise.resolve()
        return window.model
      },[cmd,key,value])
      assert.ok(!state.fault)
      return state.modal||state
    }
    const tap=key=>send('do',key)
    const field=name=>state.modal.rows.find(x=>x.type==='field'&&x.name===name)
    const set=(name,value)=>send('field',String(field(name).id),value)
    const buttons=panel=>panel.rows.flatMap(x=>x.choices||[x]).filter(x=>x.action)
    const submit=()=>tap(buttons(state.modal).find(x=>x.action==='nativeSubmit')?.action)
    const slot=()=>state.rows.find(x=>x.type==='agendaSlot')
    const data=()=>page.evaluate(()=>t.events)
    // Deleting the last past item must reveal the remaining upcoming items.
    const afterRemoval=await page.evaluate(()=>{
      const saved=[items,agendaFilter,agendaPast]
      try {
        agendaFilter='plans';agendaPast=true
        items=['2026-09-08','2026-09-12'].map(date=>({event:true,kind:'活动',date,end:'11:00'}))
        const at={date:'2026-09-10',time:'12:00'}
        const before=agendaItems(at)
        items=items.slice(1)
        const after=agendaItems(at)
        return [before.history,before.canSwitch,after.history,after.canSwitch,after.rows[0]?.date]
      } finally {
        [items,agendaFilter,agendaPast]=saved
      }
    })
    assert.deepEqual(afterRemoval,[true,true,false,false,'2026-09-12'])
    const dashboard=await tap('tab:agenda')
    assert.equal(dashboard.home.expanded,false)
    const screen=await tap('homePlans')
    assert.equal(screen.home.expanded,true)
    const filters=screen.rows.find(r=>r.choices?.some(x=>x.action==='filter:courses'))
    assert.deepEqual(filters.choices.map(x=>x.action),['filter:courses','filter:exams','filter:tasks','filter:plans'])
    assert.equal(screen.filter,'courses')
    await tap(filters.choices[3].action)
    assert.equal(state.actionLabel,'添加活动')
    assert.equal(buttons(state).some(x=>x.action===state.action),false)
    await tap(state.action)
    assert.equal(field('kind').value,'活动')
    // In earlier builds a user-created name could select a reserved panel.
    await set('name','freeTime')
    await set('room','示例教室')
    await submit()
    assert.equal(state.tab,'agenda')
    assert.equal(state.filter,'plans')
    const original=(await data())[0]
    assert.equal(slot().editAction,'editEvent:'+original.id)
    const detail=await tap(slot().action)
    assert.equal(detail.rows[0].type,'classHero')
    const edit=buttons(detail).find(x=>x.action==='editEvent:'+original.id)
    assert.ok(edit)
    assert.equal(buttons(detail).some(x=>x.action.startsWith('delEvent:')),false)
    await tap(edit.action)
    assert.equal(field('name').value,'freeTime')
    assert.equal(field('room').value,'示例教室')
    await set('name','写作练习')
    await set('kind','作业')
    await set('begin','09:15')
    await submit()
    const events=await data()
    assert.equal(events.length,1)
    assert.equal(events[0].id,original.id)
    assert.equal(events[0].begin,'09:15')
    assert.equal(state.filter,'tasks')
    assert.equal(slot().title,'写作练习')
    const editor=await tap(slot().editAction)
    assert.equal(field('name').value,'写作练习')
    const pair=editor.rows.find(x=>x.type==='actions')?.choices
    assert.deepEqual(pair?.map(x=>x.action),['nativeSubmit','delEvent:'+original.id])
    await set('name','还没保存的写作练习')
    const confirm=await tap(pair[1].action)
    const choices=confirm.rows.find(x=>x.type==='actions')?.choices
    assert.deepEqual(choices?.map(x=>x.action),['cancelDelete','remove:delEvent:'+original.id])
    await tap(choices[0].action)
    assert.deepEqual(await data(),events)
    assert.ok(state.modal)
    assert.equal(field('name').value,'还没保存的写作练习')
    await tap('close')
    await tap('tab:table')
    const day=await tap('view:day')
    const saved=day.rows.find(x=>x.title==='写作练习')
    assert.equal(saved?.editAction,'editEvent:'+original.id)
    await tap(saved.editAction)
    assert.equal(field('begin').value,'09:15')
    await tap(pair[1].action)
    await tap(choices[1].action)
    assert.deepEqual(await data(),[])
    const school=await tap('tab:school')
    assert.deepEqual(school.rows[0].choices.map(x=>x.action),['study:grade','study:level','outline','study:completion'])
    assert.equal(school.action,'allServices')
    const outline=await tap('outline')
    assert.equal(buttons(outline).some(x=>x.action==='outline'),false)
    assert.equal(buttons(outline).filter(x=>x.action==='outlineResults').length,1)
    await tap('close')
    const profile=await tap('tab:me')
    assert.equal(buttons(profile).filter(x=>x.action==='widget').length,1)
    assert.equal(buttons(profile).some(x=>x.action==='grid:open'),false)
    const settings=await tap(profile.action)
    assert.equal(buttons(settings).filter(x=>x.action==='grid:open').length,1)
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})
