'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const source=(name,lang='java')=>fs.readFileSync(path.resolve(__dirname,'../android/app/src/main',lang,
 'app/guanke/campus',name+(lang==='java'?'.java':'.kt')),'utf8')
const root=source('CampusRoot','kotlin'),header=source('CampusNavigation','kotlin')
const group=source('CampusActions','kotlin'),controls=source('CampusControls','kotlin')
const ui=source('NativeUI'),material=source('GlassMaterial')

test('顶栏 · 只让可滚动内容进入底图，标题与手势保护层独立，按实际高度让出滚动空间',()=>{
 for(const file of [root,header,group])assert.match(file,/rememberMochiBarBackdrop\(Color\(ui\.canvasBg\)\)/)
 for(const file of [header,group]) {
  assert.match(file,/mochiBackdropSource\([\s\S]*?MochiGlassSurface\([\s\S]*?material = MochiTheme\.materials\.bar/)
  assert.doesNotMatch(file,/takeScreenshot|WebView|PixelCopy|Bitmap\.create|postDelayed|postInvalidateOnAnimation/)
 }
 assert.match(header,/AndroidView\(factory = \{ scroll \}[\s\S]*?\.mochiBackdropSource\(glass\)/)
 assert.match(header,/shield\.addView\(heading,[\s\S]*?addView\(shield,/)
 assert.match(header,/override fun onTouchEvent\(event: MotionEvent\): Boolean = true/)
 assert.match(header,/val height = heading.measuredHeight[\s\S]*?scroll.setPadding\(0, height, 0, 0\)/)
 assert.match(ui,/new CampusNavigation\(this,head,sheetScroll,true,false\)/)
 assert.match(ui,/new CampusNavigation\(this,top,mainScroll,false,wk!=null\)/)
 assert.match(ui,/timeline\.getHeight\(\)-timeline\.getPaddingTop\(\)/)
 assert.match(group,/if \(lens.isAttachedToWindow\) sizeLens\(w, h\)/)
 assert.match(group,/if \(lens.isAttachedToWindow && \(lens.measuredWidth != width \|\| lens.measuredHeight != height\)\)\s*sizeLens\(width, height\)/)
 assert.match(source('HomePane'),/CampusActions\.trailing/)
 assert.match(source('TabletOverview'),/CampusActions\.trailing/)
})

test('操作栏 · 系统返回与面板切换不残留旧底栏，实时模糊时不重复抓取主页面',()=>{
 assert.match(root,/if \(visible && !covered\) drawContent\(\)/)
 assert.match(root,/exit = ExitTransition.None/)
 assert.match(root,/enter = fadeIn\(tween\(ms\)\)/)
 assert.match(ui,/if\(!livePanelBlur\(\)&&[\s\S]*?sheetImage=GlassMaterial.capture\(this\)/)
 assert.match(ui,/livePanelBlur\(\)\{return Build.VERSION.SDK_INT>=31&&pageHost.isHardwareAccelerated\(\)/)
 assert.match(ui,/if\(livePanelBlur\(\)\)SheetBlur.set\(pageHost,/)
 assert.match(ui,/SheetBlur.set\(pageHost,0\)/)
 assert.match(material,/if \(!top && owner.livePanelBlur\(\)\) return;/)
 assert.match(material,/if \(embedded \|\| !c.isHardwareAccelerated\(\)/)
})

test('控件 · 主要与次要操作采用 Mochi 原生玻璃，列表复用背景，图标保留无障碍操作',()=>{
 assert.match(controls,/if \(primary\) MochiButtonStyle.ProminentGlass else MochiButtonStyle.Glass/)
 assert.match(controls,/fun Choice\([\s\S]*?MochiButtonStyle.Glass[\s\S]*?yieldToScroll = true/)
 assert.match(controls,/Choice\(Color\(ui.fieldBg\), Modifier.fillMaxWidth\(\), 48.dp/)
 assert.match(controls,/Choice\(if \(active\)[\s\S]*?ui.scene.choose\(anchor, field\)/)
 assert.match(controls,/Choice\(Color\(ui.card\)[\s\S]*?ui.send\(action\)/)
 assert.doesNotMatch(controls,/MochiButtonStyle\.(Filled|Tonal)/)
 const picker=source('CampusPicker','kotlin')
 assert.equal((picker.match(/MochiIconButton\(onClick = dismiss, size = 44.dp, style = MochiButtonStyle.Glass\)/g)||[]).length,2)
 assert.match(ui,/void touchFeedback\(View v\)[\s\S]*?GlassMaterial.Shell.response\(this,v\)/)
 assert.match(material,/if\s*\(target.getBackground\(\) instanceof Shell \|\| target.getForeground\(\)!=null\)return/)
 assert.match(material,/feedback && flash <= .001f/)
 assert.match(source('ProfilePane'),/GlassMaterial.Shell.embedded\(ui,22\)/)
})

test('学业对比 · 选择行直接改院系年级专业，不重复展示一排改选按钮',()=>{
 const study=source('StudyRows')
 assert.match(study,/fields.length\(\)!=edits.length\(\)[\s\S]*?!"?[^;]*"compareEdit:"\+i\).equals\(edit.optString\("action"\)\)/)
 assert.match(study,/model\+="\\n"\+edits;\s*i\+\+;/)
 assert.match(study,/else if\(edits!=null\)v=ui.facts\(item,edits\)/)
 assert.match(ui,/value.setTextIsSelectable\(edits==null\)/)
 assert.match(ui,/line.setMinimumHeight\(dp\(48\)\)[\s\S]*?chevron-down[\s\S]*?line.setContentDescription\(edit.optString\("title"\)[\s\S]*?tap\(line,edit.optString\("action"\)\)/)
})
