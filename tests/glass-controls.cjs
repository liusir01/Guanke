'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const java=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const segments=java('GlassSegments'),toggle=java('GlassSwitch')
const kotlin=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/kotlin/app/guanke/campus',name+'.kt'),'utf8')

test('Compose 控件 · 操作按钮保留命令和禁用状态，开关整行点击与拖动共用一次变更',()=>{
 const controls=kotlin('CampusControls'),panels=java('Panels')
 assert.match(controls,/LocalMochiReduceMotion provides !ui\.motion\(\)/)
 assert.match(panels,/CampusControls\.actions\(ui,items\)/)
 assert.match(controls,/records\(rows\)\.chunked\(2\)/)
 assert.match(controls,/val code = item\.optString\("action"\)[\s\S]*?MochiButton\(onClick = \{ ui\.send\(code\) \}/)
 assert.match(controls,/enabled = code\.isNotBlank\(\) && !item\.optBoolean\("disabled"\)/)
 assert.match(controls,/Symbol\(glyph, tint, 18\.dp\)/)
 assert.match(controls,/\.toggleable\(checked, role = Role\.Switch, onValueChange = update/)
 assert.match(controls,/if \(checked != value\) \{\s*checked = value\s*change\.apply\(value\)/)
 assert.match(controls,/Box\(Modifier\.clearAndSetSemantics \{\}\) \{\s*MochiSwitch\(checked, update,/)
 assert.match(panels,/!ui\.isHardwareAccelerated\(\)[\s\S]*?new GlassSwitch\([\s\S]*?return CampusControls\.toggle\(/)
})

test('Compose 筛选项 · 宽度取完整文字，换行后按原字段打开，左右布局均使用相对位置',()=>{
 const controls=kotlin('CampusControls')
 assert.match(java('Panels'),/CampusControls\.filters\(ui,fields\)/)
 assert.match(controls,/ui\.scene\.choose\(anchor, field\)/)
 assert.match(controls,/maxIntrinsicWidth\(Constraints\.Infinity\)\.coerceAtLeast\(minCell\)/)
 assert.match(controls,/FilterRow\.end\(widths, first, room, gap\)/)
 assert.match(controls,/item\.placeRelative\(left\[index\], top\[index\]\)/)
})

test('Compose 分段控件 · 默认字色在亮暗主题各自的轨道和选中块上可读',()=>{
 const row=kotlin('CampusSegments'),native=java('NativeUI')
 const colors=source=>Array.from(source.matchAll(/0x[0-9a-f]{8}/ig),m=>Number(m[0]))
 const pair=field=>colors(row.split(field+' = if (dark)')[1].split('\n')[0])
 const thumb=pair('thumb'),track=pair('track'),selected=pair('selectedInk')
 const normal=colors(native.split('muted=night?')[1].split(';')[0])
 const lum=c=>[c>>16&255,c>>8&255,c&255].reduce((v,n,i)=>
  v+[.2126,.7152,.0722][i]*(n<10.315?n/3294.6:((n/255+.055)/1.055)**2.4),0)
 for(const pair of [thumb,track,selected,normal])assert.equal(pair.length,2)
 for(const [i,fill] of thumb.entries()){
  for(const [foreground,background] of [[selected[i],fill],[normal[i],track[i]]]){
   const a=lum(foreground),b=lum(background)
   assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5)
  }
 }
})

test('玻璃主按钮 · 正常和按住均使用带色折射，白字在最亮底色下保持可读',()=>{
 const shell=java('GlassMaterial'),ui=java('NativeUI'),panels=java('Panels')
 assert.match(ui,/b\.setBackground\(GlassMaterial\.Shell\.action\(this,23,primary\)\)/)
 assert.match(panels,/control\.setBackground\(GlassMaterial\.Shell\.action\(ui,24,primary\)\)/)
 assert.match(shell,/prominent \? \.9f : top/)
 const paints=shell.slice(shell.indexOf('} else if (prominent)'),shell.indexOf('rim = compact ?'))
 const colors=Array.from(paints.matchAll(/0x[\da-f]{8}/gi),x=>Number(x[0]))
 // Two foreground tints per stop, next to each other in the source.
 const pick=colors.slice(0,4).concat(colors.slice(-2))
 assert.equal(pick.length,6)
 const lift=Number(shell.match(/prominent \? 1f-(\.\d+)f\*flash/)[1])
 const glint=Number(shell.match(/prominent \? (\.\d+)f : compact/)[1])
 for(const color of pick){
  const alpha=(color>>>24)/255*(1-lift)*(1-glint*0.4)
  const rgb=[color>>16&255,color>>8&255,color&255]
  const y=rgb.reduce((sum,v,j)=>{
   const c=1-alpha*(1-v/255)
   return sum+[.2126,.7152,.0722][j]*(c<.04045?c/12.92:((c+.055)/1.055)**2.4)
  },0)
  assert.ok(alpha<1&&1.05/(y+.05)>=4.5,color.toString(16))
 }
})

test('开关与分段镜片 · 静止也采样，移动时更新坐标，离开时释放背景',()=>{
 for(const code of [segments,toggle]){
  assert.match(code,/sample\.changed\(ui,this\)/)
  assert.match(code,/sample\.needsSource\(\).*GlassMaterial\.scene\(ui,this\)/)
  assert.match(code,/sample\.clear\(\)/)
  assert.doesNotMatch(code,/GlassMaterial\.capture/)
 }
 assert.match(segments,/transform\.postTranslate\(x,y\);source\.setLocalMatrix/)
 assert.match(segments,/optics\(c,radius,\.43f\+\.57f\*depth\)/)
 assert.match(toggle,/pressure<=\.008f&&sample\.source!=null/)
 assert.match(toggle,/magnify\(c,cx,cy,.*\n.*magnify\(c,cx,cy,/)
 assert.match(toggle,/texture\.update\(.*sample\.source,moved\)/)
})

test('分段镜片 · 明暗背景下默认选中文字在静止和拖动期间保持对比',()=>{
 const stops=segments.split('coat=new LinearGradient')[1].split('Shader.TileMode')[0].match(/0x[\da-f]{8}/gi).map(Number)
 const inks=segments.split('accent=ui.statusInk')[1].split(';')[0].match(/0x[\da-f]{8}/gi).map(Number)
 const rgb=n=>[n>>16&255,n>>8&255,n&255]
 const lum=a=>a.reduce((s,n,i)=>s+(n<10.315?n/3294.6:((n/255+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0)
 assert.equal(stops.length,4)
 for(const [i,stop] of stops.entries()){
  // Source pairs dark and light at each stop of the gradient.
  const dark=i%2===0
  for(const bg of dark?[0x243450,0x42556f]:[0xf3f7fb,0xbfd2e7]){
   for(const lift of [0,1]){
    const a=(stop>>>24)/255*(1-.22*lift)
    assert.ok(a>.3&&a<.75)
    const f=lum(rgb(inks[dark?0:1])),s=lum(rgb(bg).map((n,j)=>n*(1-a)+rgb(stop)[j]*a))
    assert.ok((Math.max(f,s)+.05)/(Math.min(f,s)+.05)>=4.5)
   }
  }
 }
})
