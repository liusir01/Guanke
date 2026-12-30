'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const source = (lang, name, ext) => fs.readFileSync(path.join(__dirname, '../android/app/src/main', lang, 'app/guanke/campus', name + ext), 'utf8')
const java = name => source('java', name, '.java')
const kt = name => source('kotlin', name, '.kt')
const { spawnSync } = require('node:child_process')
const os = require('node:os')
const src = path.join(__dirname,'../android/app/src/main/java/app/guanke/campus')
function checkJava(t, name, code, classes) {
  const run = (command,args) => spawnSync(process.env.JAVA_HOME
    ? path.join(process.env.JAVA_HOME,'bin',command+(process.platform==='win32'?'.exe':''))
    : command,args,{encoding:'utf8',timeout:30000})
  if (run('javac',['-version']).error?.code === 'ENOENT') return t.skip('需要 JDK 或 JAVA_HOME')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'gk-'+name+'-'))
  try {
    const file = path.join(dir,name+'.java')
    fs.writeFileSync(file,code)
    const compile = run('javac',['--release','8','-encoding','UTF-8','-d',dir,file,
      ...classes.map(c=>path.join(src,c+'.java'))])
    assert.equal(compile.status,0,compile.error?.message || compile.stderr)
    const result = run('java',['-cp',dir,'app.guanke.campus.'+name])
    assert.equal(result.status,0,result.error?.message || result.stderr)
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
}
function part(code,start,end) {
  const i=code.indexOf(start), j=code.indexOf(end,i+start.length)
  assert.ok(i>=0 && j>i,start)
  return code.slice(i,j)
}

const vm = require('node:vm')
const web = name=>fs.readFileSync(path.join(__dirname,'../web',name+'.js'),'utf8')
const panel=kt('CampusPanels'), rows=kt('CampusRows'), cells=kt('ServiceRows')
const sheet=part(panel,'fun CampusSheet(', 'fun CampusPrompt(')
const activity=java('MainActivity'), root=kt('CampusRoot')
test('二级面板 · 短页按内容收起，键盘上方保留可滚动正文，空间不够时底部操作跟随内容',()=>{
  assert.match(root,/PaddingValues\(spot.left.toDp\(\), spot.top.toDp\(\), spot.right.toDp\(\), spot.bottom.toDp\(\)\)/)
  assert.match(sheet,/BoxWithConstraints\(Modifier.fillMaxSize\(\).padding\(insets\)\)/)
  assert.match(sheet,/val width = \(maxWidth \* \.78f\).coerceIn\(590.dp, 732.dp\)/)
  assert.doesNotMatch(sheet,/panel\.optBoolean\("query"\) && maxWidth/)
  assert.match(sheet,/val background = panelTint\(ui\.night\(\), panel\.optString\("key"\)\.substringBefore\('\|'\)\)[\s\S]*?PanelControlLayer\(background, radius\)/)
  assert.doesNotMatch(sheet,/Brush\.verticalGradient/)
  const credit=part(cells,'fun ServiceCredit(', 'fun ServiceEntry(')
  assert.match(credit,/DashPair\(title, amount[\s\S]*?ServiceMeter\(ui, item, 1, 4\)\s*CreditBalance\(ui, taking, left, 13\)/)
  assert.doesNotMatch(credit,/ServiceButton\(|MochiGlassSurface\(/)
  assert.match(sheet,/heightIn\(max = CampusBounds.listLimit\(maxHeight.value, inset.value\).dp\)/)
  assert.match(sheet,/MochiGlassSurface\(modifier = surface,[\s\S]*LazyColumn\(Modifier.fillMaxWidth\(\).weight\(1f, fill = false\)/)
  assert.match(sheet,/canPin = maxHeight > 264.dp[\s\S]*?"grid:reset"[\s\S]*?"close" && canPin/)
  assert.match(sheet,/val cards = remember\([^)]*\binset\b[^)]*\)\s*\{/)
  assert.match(sheet,/campusRows\(rows, CampusBounds.bodyWidth\(windowWidth.value, inset.value, width.value, pad.value\),\s*scale, widget, footer != null, settings\)/)
  assert.match(rows,/dropLast\(if \(fixedFooter\) 1 else 0\)/)
  assert.match(sheet,/items\(cards, key = \{ it.id \}, contentType = \{ it.kind \}\)[\s\S]*?if \(footer != null\)[\s\S]*?CampusControls.Actions\(ui, footer.records\(\)\)/)
  assert.match(rows,/next.optString\("pair"\) == fieldPair[\s\S]*?CampusBounds.pair\(width, fieldWidth\(r, scale, paint\), fieldWidth\(next, scale, paint\)\)/)
  assert.match(kt('CampusControls'),/CampusBounds.limit\(raw, limit\)/)
  assert.doesNotMatch(sheet,/postDelayed|requestLayout|fillMaxHeight\(\)/)
})

test('安卓校历 · 只加深校历面板底色，保留普通面板、旧系统回退和折射控件',()=>{
  const tint=part(panel,'fun panelTint(', 'fun shadeColor(')
  assert.match(tint,/Build\.VERSION\.SDK_INT < 31 -> \.97f\s+page == "holidays"/)
  assert.match(tint,/else -> if \(night\) \.63f else \.49f\s+}\s+return base\.copy\(alpha = opacity\)/)
  assert.match(sheet,/MochiGlassSurface\(modifier = surface,[\s\S]*?PanelControlLayer\(background, radius\)[\s\S]*?rememberMochiBarBackdrop\(background\)/)
  assert.match(kt('ServiceRowsChoices'),/MochiTabBar\(selectedIndex = target,[\s\S]*?gel = \.72f/)
  // Bound secondary text contrast even with solid white or black beneath the tint.
  const opacity=tint.match(/page == "holidays" -> if \(night\) (\.\d+)f else (\.\d+)f/).slice(1).map(Number)
  const base=tint.match(/val base = if \(night\) Color\((0x\w+)\) else Color\((0x\w+)\)/).slice(1).map(Number)
  const ink=java('NativeUI').match(/muted=night\?(0x\w+):(0x\w+)/).slice(1).map(Number)
  const luma=(color,alpha=1,under=0)=>[16,8,0].reduce((sum,shift,i)=>{
    const c=((color>>>shift&255)*alpha+under*(1-alpha))/255
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  },.05)
  opacity.forEach((alpha,i)=>{
    assert.ok(alpha>[.63,.49][i]&&alpha<.9)
    const ratio=luma(ink[i])/luma(base[i],alpha,i?0:255)
    assert.ok(Math.max(ratio,1/ratio)>=4.5)
  })
})

test('二级分段 · 暗色玻璃与选中蓝字同步，浅色、底栏与滑动行为保持原样',()=>{
  const tabs=part(kt('ServiceRowsChoices'),'if (useDock) {','        return\n    }')
  assert.match(tabs,/val bar = MochiTheme\.materials\.bar/)
  assert.match(tabs,/if \(dark\) bar\?\.copy\(adaptive = false, tint = Color\(0x\w+\)\) else bar/)
  assert.match(tabs,/material = material, colors = colors,[\s\S]*?gel = \.72f/)
  assert.match(tabs,/else MochiTabBarDefaults\.colors\(selectedContent = Color\(ui.blue\)\)/)
  assert.match(root,/MochiTabBarDefaults\.colors\(selectedContent = Color\(ui.blue\)\)/)
  const tint=Number(tabs.match(/tint = Color\((0x\w+)\)/)[1])
  const indicator=Number(tabs.match(/indicator = Color\((0x\w+)\)/)[1])
  const content=Number(tabs.match(/content = Color\((0x\w+)\), selectedContent = Color\(ui.blue\)/)[1])
  const selected=Number(java('NativeUI').match(/blue=night\?(0x\w+):/)[1])
  const rgb=n=>[16,8,0].map(shift=>n>>>shift&255)
  const over=(n,back)=>rgb(n).map((c,i)=>back[i]+(c-back[i])*(n>>>24)/255)
  const luma=rgb=>rgb.reduce((sum,v,i)=>{
    const c=v/255
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  },.05)
  // Estimate the contrast against the pale track observed before the fix.
  const track=over(tint,[136,151,172])
  assert.ok((tint>>>24)>0&&(tint>>>24)<255)
  assert.ok(luma(rgb(content))/luma(track)>=4.5)
  assert.ok(luma(rgb(selected))/luma(over(indicator,track))>=4.5)
})

test('二级面板 · 分段、筛选和按钮只采样面板自身的底色，不重采首页正文或控件',()=>{
  const layer=part(panel,'fun PanelControlLayer(', 'fun pickerShade(')
  assert.match(layer,/val controls = rememberMochiBarBackdrop\(background\.copy\(alpha = 1f\)\)/)
  assert.match(layer,/Box\(Modifier\.matchParentSize\(\)\.mochiBackdropSource\(controls\)\.background\(background\)\)\s+CompositionLocalProvider\(LocalMochiBackdrop provides controls\) \{ content\(\) \}/)
  assert.equal(layer.match(/mochiBackdropSource\(/g).length,1)
  assert.match(sheet,/PanelControlLayer\(background, radius\) \{\s+AnimatedContent\([\s\S]*?CampusSheetPage\(ui, page/)
  assert.match(sheet,/LocalMochiBackdrop provides live[\s\S]*?LazyColumn\([^\n]*mochiBackdropSource\(live\)[\s\S]*?CampusRow\(ui, cell\)/)
  assert.doesNotMatch(sheet,/LocalMochiBackdrop provides glass|mochiBackdropSource\(controls\)/)
  assert.match(panel,/PanelControlLayer\(panelTint\(ui\.night\(\)\), 27\.dp\) \{\s+Column\(/)
  assert.match(kt('CampusPicker'),/PanelControlLayer\(base, 27\.dp\) \{\s+Column\([\s\S]*?MochiTextField\(/)
})

test('专业、学期与成绩 · 奇数项空位无虚假按钮，同组数字字号字重统一，换行后标签共享基线',()=>{
  const options=kt('ServiceRowsChoices')
  assert.match(options,/val equal = \(type == "commands" \|\| type == "tiles" \|\| type == "tools"\) && columns > 1/)
  assert.match(options,/if \(equal\) Modifier.height\(IntrinsicSize.Max\)[\s\S]*?if \(equal\) Modifier.fillMaxHeight\(\)/)
  assert.match(options,/ServiceRowRules.columns\(count, capacity, width\)[\s\S]*?entries.chunked\(columns\)[\s\S]*?Modifier.weight\(1f\)[\s\S]*?ServiceOption\(ui, option, type, weeks, modifier\)[\s\S]*?repeat\(columns - row.size\) \{ Spacer\(Modifier.weight\(1f\)\) \}/)
  assert.match(cells,/MochiButton\([\s\S]*?minHeight = 48.dp/)
  assert.doesNotMatch(options.slice(options.indexOf('fun ServiceOption(')),/maxLines|TextOverflow|\.take\(/)
  assert.match(kt('DashboardCenters'),/choices.chunked\(columns\).forEach \{ group ->\s*ServiceStatsBand\(ui, group, columns, false, false\)/)
  assert.match(kt('DashboardCharts'),/fun DashboardSummary\([\s\S]*?ServiceStats\(ui, item\)/)
  const stats=part(cells,'fun ServiceStats(', 'fun ServiceCredit(')
  assert.match(stats,/entries.size == 3\) ServiceStatsTriple\([\s\S]*?ServiceRowRules.statWidths\([\s\S]*?ServiceStatsBand\(ui, fields, fields.size, lead, true, widths\)/)
  assert.match(stats,/IwText\(value, accent, statSize\(lead\), true, Modifier.width\(valueWidth\).alignByBaseline\(\)/)
  assert.match(stats,/val size = statSize\(lead\)[\s\S]*?IwText\(value, accent, size, true, visual, align = TextAlign.Center, numeric = true\)/)
  assert.match(stats,/bands\[0\].place\(inset, 0\)[\s\S]*?bands\[1\].place\(valuesEnd,[\s\S]*?bands\[band\].baseline - baselines\[i\]\[band\]/)
})

test('嵌套面板 · 返回与关闭互斥，表单不被遮罩或下拉误关，退出中的面板不再响应操作',()=>{
  assert.match(sheet,/val nested = panel.optBoolean\("back"\)/)
  assert.match(sheet,/if \(nested\) IwAction\(ui, "返回".*ui.send\("nativeBack"\)/)
  assert.match(sheet,/if \(!nested\) IwAction\(ui, "关闭".*ui.send\("close"\)/)
  assert.match(sheet,/if \(!ui.applyingPaper\(\)\) ui.host.event\("back", "", ""\)/)
  assert.match(sheet,/Shade\(ui, if \(form\) null else \{ \{ leave\(\) \} \}\)/)
  assert.match(sheet,/val drag = if \(form\) Modifier else Modifier.pointerInput[\s\S]*?if \(distance >= threshold\) leave\(\)[\s\S]*?onDragCancel = \{ scope.launch \{ pull.animateTo\(0f\)/)
  assert.match(panel,/fun panelGuard\(active: Boolean\)[\s\S]*?if \(active\) Modifier else Modifier.clearAndSetSemantics[\s\S]*?PointerEventPass.Initial\).changes.forEach \{ it.consume\(\) \}/)
  assert.match(panel,/Column\(panelGuard\(pageKey == activeKey\)/)
  assert.match(activity,/getOnBackPressedDispatcher\(\).addCallback[\s\S]*?handleOnBackPressed\(\)\{ back\(\); \}/)
  assert.match(activity,/ui.scene.dismiss\(\)\)return;[\s\S]*?ui.applyingPaper\(\)\)return;[\s\S]*?sync.cancel\(\)\)return;[\s\S]*?window.gkBack && window.gkBack\(\)/)
  assert.match(web('native'),/cmd==='back'\|\|cmd==='do'&&code==='nativeBack'\)\{window.gkBack\(\)/)
})

test('纯文字 · 长段落占整栏，标题保留层次，正文可选取，警告可读屏',()=>{
  const note=part(cells,'fun ServiceNote(', 'fun ServiceLoading(')
  assert.match(note,/val long = body.length >= \d+ \|\| '\\n' in body/)
  assert.match(note,/if \(warning\) liveRegion = LiveRegionMode.Polite/)
  assert.match(note,/if \(!long \|\| warning\) IwIcon\([\s\S]*Column\(Modifier.weight\(1f\)/)
  assert.match(note,/Modifier.semantics \{ heading\(\) \}[\s\S]*SelectionContainer \{\s*IwText\(body,/)
  assert.doesNotMatch(note,/maxLines|TextOverflow|MochiButton|iwTap|clipToBounds/)
  assert.match(rows,/"aboutBrand" -> AboutBrand\(ui, item\)/)
})

test('三级返回 · 实际路由保留父页面与滚动位置，同页更新不入栈，学期变化或登录后清空',()=>{
  assert.match(panel,/contentKey = \{ it\.optString\("key"\) \}, label = "panel-page"/)
  assert.match(panel,/val route = pageKey.substringBeforeLast\('\|', pageKey\)[\s\S]*?remember\(pageKey\)[\s\S]*?if \(previous\) positions\[route\] else null[\s\S]*?positions\[route\] = it/)
  assert.match(panel,/if \(key == null\) positions.clear\(\)/)
  const original=web('app')
  const sheet={scrollTop:181,childNodes:['settings'],replaceChildren(...args){this.childNodes=args},focus(){}}
  const env={modal:'globalSettings',tab:'me',t:{id:'a'},SHEET:sheet,SHADE:{hidden:false},
    releaseWeekCanvas(){},close(){env.modal='';env.SHADE.hidden=true}}
  env.window=env
  vm.createContext(env)
  vm.runInContext(part(original,'const panelParents=', 'let deleteDraft=null')+'\nlet deleteDraft=null,pending=null;',env)
  vm.runInContext(part(original,'window.gkBack=()=>{', "document.addEventListener('keydown'"),env)
  function push(key,nodes,offset) {
    env.recordPanel(key)
    env.modal=key
    sheet.scrollTop=offset
    sheet.childNodes=nodes
  }
  push('about',['about'],327)
  push('version',['version'],28)
  push('version',['updated'],42)
  assert.equal(env.GKPanelTrail.from('about'),true)
  for(const [key,text,y] of [['about','about',327],['globalSettings','settings',181]]){
    assert.equal(env.gkBack(),true)
    assert.equal(env.modal,key)
    assert.equal(sheet.scrollTop,y)
    assert.deepEqual(sheet.childNodes,[text])
    assert.equal(env.GKPanelTrail.direction(),true)
    assert.equal(env.GKPanelTrail.direction(),false)
  }
  assert.equal(env.GKPanelTrail.has(),false)
  push('about',[],0)
  push('syncIdentity',[],0)
  assert.equal(env.GKPanelTrail.has(),false)
  env.modal='globalSettings'
  push('about',[],0)
  env.t={id:'b'}
  assert.equal(env.gkBack(),true)
  assert.equal(env.modal,'')
  assert.equal(env.GKPanelTrail.has(),false)
})

test('JVM · 安全区、键盘、宽窄布局、输入长度边界与同排数字自动分配',t=>{
  checkJava(t,'Panel',`package app.guanke.campus;
import static app.guanke.campus.CampusBounds.*;
import static app.guanke.campus.ServiceRowRules.*;
import java.util.Arrays;
public class Panel {
    static void check(boolean b){if(!b)throw new AssertionError();}
    public static void main(String[] args) {
        for(float window:new float[]{0,90,225,264,285,360,780,1100,2400})
        for(float margin:new float[]{2,8,14}) {
            float previous=Float.MAX_VALUE;
            for(int keyboard=0;keyboard<=window+1;keyboard++){
                float height=listLimit(window-keyboard,margin);
                check(height>=0 && height<=previous);
                if(height>0)check(height+2*margin+keyboard==window);
                previous=height;
            }
        }
        for(int width:new int[]{0,100,240,319,360,391,768,860,1080,1500})
        for(int margin:new int[]{2,8,14})
        for(int cap:new int[]{590,664,766}){
            int pad=width<360?12:16;
            float body=bodyWidth(width,margin,cap,pad);
            check(body>=0&&body<=Math.min(width,cap));
            if(body>0)check(body+2*(pad+margin)<=width&&body+2*pad<=cap);
            for(float font:new float[]{1,1.25f,1.4f,1.8f,2.2f}) {
                float a=108*font,b=147*font;
                check(pair(body,a,b)==pair(body,b,a));
                if(pair(body,a,b))check((body-10)/2>=b);
                else check((body-10)/2<b);
            }
        }
        check(pair(226,108,108)&&!pair(225,108,108)&&!pair(200,0,1));
        check(limit("大学生",0).isEmpty());
        check(limit("甲📅乙",2).equals("甲"));
        check(limit("甲📅乙",3).equals("甲📅"));
        check(limit("甲📅乙",64).equals("甲📅乙"));
        check(FilterRow.end(new int[]{64,64,64,64},0,210,7)==2);
        check(FilterRow.end(new int[]{400,64,64},0,320,7)==1);
        check(FilterRow.end(new int[]{400,64,64},1,320,7)==3);
        for(int count=1;count<=19;count++)for(int space=48;space<=800;space++){
            int cols=columns(count,5,space);
            check(cols>=1&&cols<=count&&cols*48+(cols-1)*6<=space);
            if(count==1)check(cols==1);
            if(count==4)check(cols!=3);
            check(paired(space,6,9,77)==(space>=196));
            check(fits(count,0,space,71,1)==(count>=2&&count<=8&&space>=count*71));
            check(!fits(count,0,space,71,1.3f));
            check(!fits(count,-1,space,71,1));
        }
        for(int unit:new int[]{1,2,3,4}){
            int[] required={48*unit,59*unit,92*unit};
            int[] ideal={132*unit,59*unit,115*unit};
            for(int pixels=0;pixels<=700*unit;pixels++){
                int[] dimensions=statWidths(pixels,required,ideal);
                if(pixels<199*unit){check(dimensions.length==0);continue;}
                check(dimensions.length==3&&Arrays.stream(dimensions).sum()==pixels);
                for(int i=0;i<3;i++)check(dimensions[i]>=(pixels>=306*unit?ideal[i]:required[i]));
            }
            // The taller block and the highest baseline need not belong to the same column.
            Band values=new Band(),labels=new Band();
            values.include(24*unit,19*unit);values.include(28*unit,16*unit);
            labels.include(18*unit,14*unit);labels.include(35*unit,13*unit);
            int low=values.place(6*unit,0);
            int total=labels.place(low,3*unit);
            check(values.baseline==25*unit&&low==37*unit);
            check(labels.baseline==54*unit&&total==76*unit);
        }
    }
}`,['CampusBounds','ServiceRowRules','FilterRow'])
})
