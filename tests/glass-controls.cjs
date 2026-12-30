'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const source = (lang, name, ext) => fs.readFileSync(path.join(__dirname, '../android/app/src/main', lang, 'app/guanke/campus', name + ext), 'utf8')
const java = name => source('java', name, '.java')
const kt = name => source('kotlin', name, '.kt')
const colors = (code, re) => code.match(re).slice(1).map(Number)
const luma = n => [16,8,0].reduce((sum,shift,i) => {
  const c = (n >>> shift & 255)/255
  return sum + [.2126,.7152,.0722][i]*(c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
}, .05)
function readable(ink, fill) {
  const ratio = luma(ink)/luma(fill)
  assert.ok(Math.max(ratio,1/ratio) >= 4.5, ink.toString(16)+' vs '+fill.toString(16))
}
const controls=kt('CampusControls'), design=kt('CampusDesign'), rows=kt('CampusRows')
const root=kt('CampusRoot'), choices=kt('ServiceRowsChoices'), native=java('NativeUI')
const track=colors(choices,/track = if \(dark\) Color\((0x[\da-f]{8})\) else Color\((0x[\da-f]{8})\)/).map((value,i)=>{
  const base=i?0xfff1f6ff:0xff132339,alpha=(value>>>24)/255
  return [16,8,0].reduce((n,s)=>n|(Math.round((value>>>s&255)*alpha+(base>>>s&255)*(1-alpha))<<s),0)
})
const thumb=colors(choices,/thumb = if \(dark\) Color\((0xff\w+)\) else Color\((0xff\w+)\)/)
const active=colors(choices,/val active = if \(dark\) (0xff\w+).toInt\(\) else (0xff\w+).toInt\(\)/)
const normal=colors(native,/muted=night\?(0xff\w+):(0xff\w+)/)

test('Compose 按钮 · 共享动作保留标题、原命令和禁用状态，双按钮等高且大字不截断',()=>{
  assert.match(rows,/"actions" -> CampusControls.Actions\(ui, choices\?\.records\(\).orEmpty\(\)\)/)
  const actions=controls.slice(controls.indexOf('fun Actions('),controls.indexOf('fun Choice('))
  assert.match(actions,/items.chunked\(2\)[\s\S]*height\(IntrinsicSize.Max\)/)
  assert.match(actions,/val code = item.optString\("action"\)[\s\S]*?val label = item.optString\("title"\)/)
  assert.match(actions,/IwAction\(ui, label, glyph,[\s\S]*Modifier.weight\(1f\).fillMaxHeight\(\)[\s\S]*enabled = code.isNotBlank\(\) && !item.optBoolean\("disabled"\)\) \{ ui.send\(code\)/)
  assert.match(design,/IwIcon\(glyph, ink, if \(iconOnly\) 20 else 18\)[\s\S]*IwText\(label, ink, 14, true, Modifier.weight\(1f, fill = false\)/)
  assert.doesNotMatch(actions,/maxLines|TextOverflow|\.take\(/)
  assert.match(design,/if \(enabled\) mod.iwTap\(label,[\s\S]*semantics \{ disabled\(\) \}/)
})

test('Compose 开关 · 整行可点、原生拖动和读屏共用一次变更，系统与业务值分别回传',()=>{
  const toggle=controls.slice(controls.indexOf('fun Toggle('),controls.indexOf('fun current('))
  assert.match(toggle,/if \(row.optString\("rowKey"\) == "device-immersive"\)[\s\S]*?ui.displayMode.previewImmersive\(\)[\s\S]*?else null/)
  assert.match(toggle,/val checked = device\?\.value \?: row.optBoolean\("on"\)/)
  assert.match(toggle,/if \(checked != value\) \{\s*device\?\.value = value\s*change\(value\)/)
  assert.equal(toggle.match(/change\(value\)/g)?.length,1)
  assert.match(toggle,/\.toggleable\(checked, role = Role.Switch, onValueChange = update/)
  assert.match(toggle,/heightIn\(min = if \(grouped\) 58.dp else 52.dp\)/)
  assert.match(toggle,/Box\(Modifier.clearAndSetSemantics \{\}\) \{\s*MochiSwitch\(checked, update, colors = MochiSwitchDefaults.colors\(/)
  assert.match(controls,/Toggle\(ui, row, false\) \{ ui.field\(id, if \(it\) "1" else "0"\)/)
  assert.match(kt('CampusSettings'),/CampusControls.Toggle\(ui, option, true, tone\).*ui.displayMode.setImmersive\(it\)[\s\S]*CampusControls.Toggle\(ui, option, true, tone\).*ui.send\(option.optString\("action"\)\)/)
  assert.doesNotMatch(toggle,/AndroidView|pointerInput|detectTapGestures|setOnClickListener/)
})

test('Compose 提醒 · 拒绝系统通知权限后回到关闭，允许后才启用',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../web/planner.js'),'utf8')
  for (const key of ['enabled','examEnabled']) {
    const requests=[]
    const window={GuankeDevice:{planner:raw=>requests.push(JSON.parse(raw).op)},localStorage:{getItem:()=>null,setItem:()=>{}}}
    require('node:vm').runInNewContext(source,{window})
    const {control,state,receive}=window.GKPlanner
    control(key,'1')
    assert.ok(state.pending)
    assert.equal(state[key],false)
    receive({type:'permission',request:true,enabled:false,denied:true})
    assert.equal(state.pending,false)
    assert.equal(state[key],false)
    control(key,'1')
    receive({type:'permission',request:true,enabled:true})
    assert.equal(state[key],true)
    assert.deepEqual(requests,['request','request'])
  }
  assert.match(rows,/"styleSwitch" -> CampusControls.Toggle\(ui, item, true\) \{ ui.send\(item.optString\("action"\)\)/)
})

test('Compose 表单 · 选择器收起底层输入焦点，滑条连续拖动保留本次手势',()=>{
  assert.match(root,/val overlay = request != null \|\| help[\s\S]*?LaunchedEffect\(overlay\)[\s\S]*?if \(overlay\) focus.clearFocus\(\)/)
  const slider=controls.slice(controls.indexOf('fun Slider('))
  assert.match(slider,/val live = drag \?: pending \?: original/)
  assert.match(slider,/if \(pending != original\) delay\(\d+\)[\s\S]*?pending = null/)
  assert.doesNotMatch(slider.slice(0,slider.indexOf('onValueChangeFinished')),/ui.send\(|remember\(action, original\)/)
  assert.match(slider,/drag\?\.let \{ value ->\s*pending = value\s*drag = null\s*ui.send\(action \+ value\)/)
})

test('Compose 筛选项 · 实测完整文字后分行，保留原字段、读屏内容和相对位置',()=>{
  assert.match(rows,/CampusControls.Filters\(ui, choices\)/)
  const filters=controls.slice(controls.indexOf('fun Filters('),controls.indexOf('item.placeRelative(')+64)
  assert.match(filters,/60.dp, \{ ui.scene.choose\(field\) \}[\s\S]*?contentDescription = "\$label，\$value"; selected = active/)
  assert.match(filters,/BasicText\(display,[\s\S]*?maxIntrinsicWidth\(Constraints.Infinity\).coerceAtLeast\(minCell\)/)
  assert.match(filters,/FilterRow.end\(widths, first, room, gap\)[\s\S]*?Constraints.fixedWidth\(width.coerceAtLeast\(0\)\)[\s\S]*?height = maxOf\(height, place.height\)/)
  assert.match(filters,/item.placeRelative\(left\[index\], top\[index\]\)/)
  assert.doesNotMatch(filters,/maxLines|TextOverflow|\.take\(/)
  assert.match(root,/current === picker && current.panelKey == modal\?\.optString\("key"\)[\s\S]*?if \(!item.optBoolean\("on"\)\)[\s\S]*?if \(action.isNotEmpty\(\)\) ui.send\(action\)[\s\S]*?else ui.field\(current.field.optInt\("id"\), item.optString\("value"\)\)/)
})

test('Compose 分段 · 仅互斥且恰有一个选中值的短标签使用滑块，长字大字退为换行选项',()=>{
  assert.match(choices,/entries.any \{ it.optBoolean\("disabled"\)[\s\S]*ServiceRowRules.group\([\s\S]*singleOrNull \{ entries\[it\].optBoolean\("on"\)/)
  assert.match(choices,/if \(type == "strip"\) segmentIndex\(entries\) else -1/)
  assert.match(choices,/entries.maxOf \{ measurer.measure\([\s\S]*softWrap = false[\s\S]*?ServiceRowRules.fits\(count, checked, width, longest \+ 18f, scale\)[\s\S]*?ServiceSegments\(ui, entries, checked\)/)
  assert.match(choices,/ServiceRowRules.paired\(constraints.maxWidth,[\s\S]*?ServiceRowRules.columns\(count, capacity, width\)[\s\S]*?ServiceOption\(ui, option, type, weeks, modifier\)/)
  assert.match(choices,/MochiSegmentedDefaults.behavior\(height = if \(icons\) 62.dp else 48.dp/)
  assert.match(choices,/if \(decorated\) Row\([^\n]*clearAndSetSemantics \{\}/)
})

test('Compose 分段 · 轨道、选中块和中间位置的默认及课程分类文字对比度',()=>{
  assert.match(choices,/selectedContent = if \(decorated\) Color.Transparent else Color\(active\)/)
  assert.match(choices,/content = if \(decorated\) Color.Transparent else Color\(ui.muted\)/)
  assert.match(choices,/ui.statusInk\(entry, if \(index == target\) active else ui.muted\)/)
  const signals=[...native.matchAll(/case \d+:return dark\?(0xff\w+):(0xff\w+)/g)].map(m=>m.slice(1).map(Number))
  assert.ok(signals.length>=5)
  // Interpolate the app's two colour tokens. This tests palette contrast,
  // not screenshots or the platform's animated blur implementation.
  for (const i of [0,1]) for (let step=0;step<=32;step++) {
    const fill=[16,8,0].reduce((rgb,n)=>{
      const a=(track[i]>>>n)&255, b=(thumb[i]>>>n)&255
      return rgb | (Math.round(a+(b-a)*step/32)<<n)
    },0)
    for (const pair of [active,normal,...signals]) readable(pair[i],fill)
  }
})

test('玻璃主按钮 · 明暗都把有色底与白字一并交给 Mochi；工具组不叠第二层玻璃',()=>{
  const white=Number(design.match(/primary -> (0xff\w+).toInt\(\)/)[1])
  const base=colors(design,/primary -> if \(ui.night\(\)\) Color\((0xff\w+)\) else Color\((0xff\w+)\)/)
  for (const bg of base) readable(white,bg)
  assert.match(design,/if \(primary\) MochiButtonStyle.ProminentGlass else MochiButtonStyle.Glass/)
  assert.match(design,/if \(LocalInBar.current && !primary\)[\s\S]*?mod.iwTap[\s\S]*?MochiButtonDefaults.colors\(style\).copy\(container = base, content = Color\(ink\)\)/)
  assert.match(design,/MochiButtonDefaults.behavior\(yieldToScroll = true\)[\s\S]*?MochiButton\(onClick = onClick,[\s\S]*behavior = behavior, colors = colors/)
  assert.match(root,/LocalMochiReduceMotion provides !animate/)
  assert.doesNotMatch(controls+choices,/PixelCopy|drawToBitmap|Bitmap.createBitmap|postInvalidateOnAnimation/)
})
