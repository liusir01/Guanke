'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const source = (lang, name, ext) => fs.readFileSync(path.join(__dirname, '../android/app/src/main', lang, 'app/guanke/campus', name + ext), 'utf8')
const java = name => source('java', name, '.java')
const kt = name => source('kotlin', name, '.kt')

test('安卓 · 各独立窗口分别使用实时材质，减少动效状态与触控反馈保留', () => {
  for (const page of [kt('CampusBrowser'),kt('OutlineSheet'),kt('CampusRoot')]) {
    assert.match(page,/MochiIosTheme\([\s\S]*?glass = true, blur = true/)
    assert.match(page,/LocalMochiReduceMotion provides !/)
    assert.match(page,/rememberMochiBarBackdrop\([\s\S]*?mochiBackdropSource\(/)
    assert.doesNotMatch(page,/PixelCopy|drawToBitmap|buttonImage|sheetImage|\.capture\(/)
  }
  const design = kt('CampusDesign')
  assert.match(design,/MutableInteractionSource\(\)[\s\S]*collectIsPressedAsState\(\)[\s\S]*tween\(if \(reduced\) 0/)
  assert.match(design,/if \(!reduced\)[\s\S]*?combinedClickable\(interactionSource = interaction/)
  assert.match(design,/MochiButtonDefaults.behavior\(yieldToScroll = true\)/)
  assert.match(design,/MochiIconButton\(onClick = onClick,[\s\S]*MochiButton\(onClick = onClick,/)
})

test('安卓 · 明暗模式的主要、普通和危险操作颜色对比度达标', () => {
  const src = kt('CampusDesign'), ui = java('NativeUI')
  const pair = (code,re) => code.match(re).slice(1).map(Number)
  const primary = pair(src,/primary -> if \(ui.night\(\)\) Color\((0xff\w+)\) else Color\((0xff\w+)\)/)
  const foreground = Number(src.match(/primary -> (0xff\w+)\.toInt/)[1])
  const danger = pair(src,/danger -> if \(ui.night\(\)\) (0xff\w+)\.toInt\(\) else (0xff\w+)\.toInt\(\)/)
  const blue = pair(ui,/blue=night\?(0xff\w+):(0xff\w+)/)
  const canvas = pair(ui,/canvasBg=night\?(0xff\w+):(0xff\w+)/)
  const [redAlpha,blueAlpha] = pair(src,/alpha = if \(danger\) (\.[0-9]+)f else (\.[0-9]+)f/)
  const luma=(bg,fg,a=0)=>[16,8,0].reduce((sum,shift,i)=>{
    const s=(((bg>>>shift)&255)*(1-a)+((fg>>>shift)&255)*a)/255
    return sum+[.2126,.7152,.0722][i]*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4)
  },.05)
  for (const i of [0,1]) {
    for (const [bg,fg,alpha] of [[primary[i],foreground,0],[canvas[i],blue[i],blueAlpha],[canvas[i],danger[i],redAlpha]]) {
      const ratio=luma(bg,fg,alpha)/luma(fg)
      assert.ok(Math.max(ratio,1/ratio)>=4.5,bg.toString(16)+' '+fg.toString(16))
    }
  }
})

test('安卓 · 教务窗口工具条与网页内容隔离，保留退出、重试和清除确认',()=>{
  const window=kt('CampusBrowser'),school=java('SchoolActivity'),sync=java('CampusSync'),host=java('MainActivity')
  assert.doesNotMatch(window,/WebView|Bitmap|\.capture\(|\.scene\(|evaluateJavascript|PixelCopy|drawBitmap|drawToBitmap/)
  assert.match(window,/MochiGlassSurface\([\s\S]*backdrop = source,[\s\S]*MochiTheme.materials.bar/)
  assert.equal(host.match(/putExtra\("reduceMotion",!allowMotion\(\)\)/g)?.length,2)
  assert.match(school,/new CampusBrowser\(night,!reduceMotion,false\)/)
  assert.match(school,/browser.confirmClear\(\(\)->\{[\s\S]*removeAllCookies/)
  assert.match(window,/listOf\("清除"\), "取消", 0\) \{ clear.run\(\) \}/)
  assert.match(window,/listOf\("重试", "系统浏览器"\), "关闭", -1\).*retry.run\(\) else external.run\(\)/)
  assert.match(school,/if\(web.canGoBack\(\)\)web.goBack\(\);else finish\(\)/)
  assert.match(sync,/new CampusBrowser\(dark,host.allowMotion\(\),true\)[\s\S]*browser.header\(host,[\s\S]*host.front\(\)/)
  for(const code of [school,sync])assert.doesNotMatch(code,/\.addJavascriptInterface\(|PixelCopy|drawToBitmap/)
})

test('安卓 · 大纲和分享预览保留文档、手势、原图和辅助功能',()=>{
  const reader=java('OutlineReader'),base=kt('OutlineSheet'),pdf=kt('OutlinePdf'),word=kt('OutlineText'),week=kt('SchedulePreview')
  assert.match(reader,/present\(OutlineSheet.loading\(host,\(\)->\{if\(alive\(seq\)\)stop\(\)/)
  assert.match(base,/BackHandler \{ stop\(\) \}[\s\S]*setOnCancelListener \{ cancel.run\(\) \}/)
  assert.match(base,/IwAction\(ui, "关闭阅读", "x", iconOnly = true, onClick = close\)/)
  assert.match(pdf,/direction != 0 && ui.motion\(\)/)
  assert.match(pdf,/CustomAccessibilityAction\(forward\).*turn\(1\)/)
  assert.match(word,/IwAction\(ui, "上一处"[\s\S]*IwAction\(ui, "下一处"/)
  assert.match(week,/CustomAccessibilityAction\("放大"\)[\s\S]*detectTransformGestures[\s\S]*detectTapGestures\(onDoubleTap/)
  assert.match(week,/IwAction\(ui, "完成", "check"/)
  assert.doesNotMatch(week,/PixelCopy|drawToBitmap|\.compress\(/)
  assert.match(java('WeekTools'),/FLAG_GRANT_READ_URI_PERMISSION/)
})
