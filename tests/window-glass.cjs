'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const java=name=>fs.readFileSync(path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
test('安卓 · 独立窗口共用一个折射层，按钮热点、键盘焦点和减少动效保留',()=>{
 const glass=java('WindowGlass'),button=java('WindowActionGlass'),route=java('GlassRoute')
 assert.match(button,/extends WindowGlass/)
 assert.doesNotMatch(button+glass,/PixelCopy|Bitmap|\.capture\(|\.scene\(|sheetImage|buttonImage|\.drawToBitmap|WebView/)
 assert.doesNotMatch(button,/new KyantHighlight|KyantLens\.create|setOnClickListener|setOnTouchListener/)
 assert.match(glass,/setHotspot\(float x,float y\)/)
 assert.match(glass,/drift\.setTranslate\(hotX,hotY\)/)
 assert.match(glass,/Math\.max\(depth,pressure\)/)
 assert.match(button,/state_pressed[\s\S]*state_focused/)
 assert.match(button,/!motion\|\|!ValueAnimator\.areAnimatorsEnabled\(\)/)
 assert.match(button,/!.*isAttachedToWindow\(\)/)
 assert.match(route,/background instanceof WindowGlass[\s\S]*\.pulse\(box\)/)
 assert.match(route,/WindowGlass\.present\(dialog,ui\.night\(\),ui\.motion\(\),false\)/)
 assert.match(glass,/dialog\.show\(\);\s*WindowActionGlass\.dialogButtons/)
 for(const action of ['BUTTON_POSITIVE','BUTTON_NEGATIVE','BUTTON_NEUTRAL'])assert.ok(button.includes(action))
 for(const file of ['CampusSync','SchoolActivity','OutlineSheet','OutlinePdf','OutlineText']){
  const page=java(file)
  assert.match(page,/WindowGlass\.bar\(/,file)
  assert.doesNotMatch(page,/GlassMaterial\.Shell|\.capture\(|buttonImage|sheetImage/,file)
  if(file!=='OutlinePdf')assert.match(page,/new WindowActionGlass\(/,file)
 }
 assert.match(java('WeekTools'),/new WindowActionGlass\(done,true,true,ui\.motion\(\)\)/)
 const editor=java('GridEditor')
 assert.match(editor,/if\(destructive\)WindowGlass\.present\(sheet,ui\.night\(\),ui\.motion\(\),true\)/)
 assert.match(editor,/GlassMaterial\.Shell\.action\(ui,23,false\)/)
})
test('安卓 · 浅色、深色、确认与移除按钮的高光峰值仍能读清文字',()=>{
 const button=java('WindowActionGlass')
 const colors=[...button.matchAll(/new int\[\]\{(0xff[0-9a-f]{6}(?:,0xff[0-9a-f]{6})+)\}/g)].map(m=>m[1].split(',').map(Number))
 assert.equal(colors.length,5)
 const glow=[...button.match(/int light\(\)\{[^\n]+/)[0].matchAll(/0x[0-9a-f]{8}/g)].map(m=>Number(m[0]))
 const luma=(bg,spot=0)=>{
  const a=(spot>>>24)/255
  return [16,8,0].reduce((sum,shift,i)=>{
   const s=(((bg>>>shift)&255)*(1-a)+((spot>>>shift)&255)*a)/255
   return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4)
  },.05)
 }
 colors.forEach((palette,i)=>{
  const fg=i<3?0xffffff:i===3?0xa5ccff:0x1559d5
  for(const bg of palette)for(const spot of [0,glow[i<3?0:i-2]]){
   const ratio=luma(bg,spot)/luma(fg)
   assert.ok(Math.max(ratio,1/ratio)>=4.5,bg.toString(16))
  }
 })
})
test('安卓 · 独立教务弹窗和登录工具条只折射纯色材质，保留退出、重试和确认',()=>{
 const window=java('WindowGlass'),school=java('SchoolActivity'),sync=java('CampusSync'),host=java('MainActivity')
 assert.doesNotMatch(window,/WebView|Bitmap|.capture\(|\.scene\(|evaluateJavascript|PixelCopy|drawBitmap|drawToBitmap|sheetImage|buttonImage/)
 assert.match(window,/field=new LinearGradient/)
 assert.match(window,/lens\.refract\(field,/)
 assert.match(window,/!motion\|\|!ValueAnimator\.areAnimatorsEnabled\(\)/)
 assert.match(window,/if\(!surface\.isAttachedToWindow\(\)\)/)
 assert.equal((host.match(/putExtra\("reduceMotion",!allowMotion\(\)\)/g)||[]).length,2)
 assert.match(school,/WindowGlass\.present\(dialog,night,!reduceMotion\)/)
 assert.equal((school.match(/present\(alert\(\)/g)||[]).length,3)
 assert.match(school,/setNegativeButton\("取消",null\)\.setPositiveButton\("清除"/)
 assert.match(school,/setNegativeButton\("重试"/)
 assert.match(school,/if\(web\.canGoBack\(\)\)web\.goBack\(\);else finish\(\)/)
 assert.match(sync,/WindowGlass\.enter\(toolbar,host\.allowMotion\(\)\)/)
 assert.match(sync,/host\.front\(\)/)
 for(const code of [school,sync])assert.doesNotMatch(code,/GlassMaterial\.(capture|scene)\(|WindowGlass\.enter\((web|page|layer|body),|\.addJavascriptInterface\(/)
})
test('安卓 · 大纲和分享预览保留文档、手势、原图和辅助功能',()=>{
 const reader=java('OutlineReader'),base=java('OutlineSheet'),pdf=java('OutlinePdf'),word=java('OutlineText'),week=java('WeekTools')
 assert.match(reader,/GlassRoute\.present\(host\.windowUI\(\),sheet\)/)
 assert.match(reader,/setNegativeButton\("取消",\(d,i\)->stop\(\)\)\.setOnCancelListener\(d->stop\(\)\)/)
 assert.match(base,/WindowGlass\.enter\(bar,host\.allowMotion\(\)\)/)
 assert.match(base,/action\(bar,"x","关闭阅读",v->dismiss\(\)\)/)
 assert.match(pdf,/if\(direction!=0&&host\.allowMotion\(\)\)\{\s*GlassRoute\.move\(footer,direction\)/)
 assert.match(pdf,/ACTION_SCROLL_FORWARD/)
 assert.match(word,/WindowGlass\.enter\(finder,host\.allowMotion\(\)\)/)
 assert.match(week,/WindowGlass\.enter\(done,ui\.motion\(\)\)/)
 assert.match(week,/done\.setOnClickListener\(v->dialog\.dismiss\(\)\)/)
 assert.match(week,/scale\.onTouchEvent\(e\);drag\.onTouchEvent\(e\)/)
 assert.doesNotMatch(week,/GridWallpaper|GridTheme|GlassMaterial\.capture|\.compress\(/)
})
