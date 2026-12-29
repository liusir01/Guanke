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

const root=kt('CampusRoot'), editor=kt('ScheduleEditorPaper'), board=kt('SchedulePage')
const ui=java('NativeUI'), theme=java('GridTheme')
test('课表 · 主画面剪裁系统安全区，日程和周课表随同一个列表滚动，键盘只缩小前景面板',()=>{
  assert.match(ui,/scene.place\(landscapeTablet\(\),safeLeft,safeTop,safeRight,bottomSafe,Math.max\(keyboard,bottomSafe\)\)/)
  assert.match(root,/Placement\(wide, left, right, if \(wide\) top else bottom, top, ime, bottom\)/)
  assert.match(root,/PaddingValues\(spot.left.toDp\(\), spot.top.toDp\(\), spot.right.toDp\(\), spot.bottom.toDp\(\)\)[\s\S]*CampusPanels\(ui, [^,]+, insets,/)
  const main=part(root,'fun Dashboard(model:', 'fun BoxScope.Launch(')
  assert.match(main,/CampusBounds.nav\(spot.navigation.toDp\(\).value\)[\s\S]*bottom = nav\).clipToBounds\(\)/)
  assert.match(main,/SchedulePage\(ui, frame, mod, bottom, spot.wide\)/)
  assert.doesNotMatch(main,/spot\.bottom|postDelayed|createBitmap|AndroidView/)
  assert.match(board,/verticalScroll\(scroll\)[\s\S]*?SchedulePager\([\s\S]*?for \(row in model.scheduleItems\("rows"\)\)[\s\S]*?ServiceCell\(ui, row\)/)
  assert.doesNotMatch(board,/notesOpacity|postDelayed|setAlpha\(/)
  assert.match(root,/Alignment.TopCenter else Alignment.BottomCenter[\s\S]*bottom = if \(spot.wide\) 0.dp else gap/)
})

test('课表 · 预览和正式页面各用自己的底图，导航与浮层在来源区域外，预览不响应切页',()=>{
  const scene=part(root,'fun WindowContent()', 'fun Dashboard(model:')
  assert.match(scene,/mochiBackdropSource\(glass\)[\s\S]*?CampusBackground\(ui, style, paperRevision, false,[\s\S]*?mochiBackdropSource\(paper\)[\s\S]*?LocalMochiBackdrop provides paper[\s\S]*?Dashboard\(active\)/)
  assert.match(scene,/LocalMochiBackdrop provides glass\) \{\s*Dock\(\)[\s\S]*?CampusPanels\(/)
  assert.match(editor,/val paper = rememberMochiBarBackdrop\(Color\(ui.canvasBg\)\)/)
  const source=part(editor,'mochiBackdropSource(paper)','LocalMochiBackdrop provides paper')
  assert.match(source,/CampusBackground\(ui, live, revision, true,[\s\S]*?LocalScheduleFill provides fill[\s\S]*?SchedulePreview\(ui, snapshot,/)
  assert.doesNotMatch(source,/MochiTabBar|MochiGlassSurface|IwAction|ui\.send\(/)
  assert.match(editor,/LocalMochiBackdrop provides paper[\s\S]*?PaperDock\(ui,[\s\S]*?MochiGlassSurface\(modifier = Modifier.fillMaxWidth\(\), material = tray/)
  assert.match(editor,/MochiTabBar\(selectedIndex = 1, items = items, enabled = false, onSelect = \{\}/)
  const preview=part(kt('SchedulePreview'),'fun SchedulePreview(', 'val choices = item.scheduleItems(')
  assert.match(preview,/Modifier.verticalScroll\(rememberScrollState\(\)\)[\s\S]*?ScheduleBoard\(ui, grid, split = false, active = false/)
  assert.doesNotMatch(scene+editor+preview,/PixelCopy|createBitmap|drawToBitmap|postInvalidate|postDelayed/)
})

test('壁纸 · 预览实时更新遮罩和透明度，滑动停止才通知桥接，照片读取不跨页面',()=>{
  assert.match(root,/remember\(wall, style\?\.optInt\("veil"\), night, revision, editor\)[\s\S]*?if \(editor\) ui.wallpaper.preview\(\) else ui.wallpaper.current\(\)/)
  assert.match(root,/drawWithCache[\s\S]*?drawRect\(if \(night\) Color\([\s\S]*?if \(theme == null\) lights.forEach[\s\S]*?theme.background\(/)
  assert.match(ui,/void wallpaperChanged\(\)[\s\S]*?if\(!destroyed&&last!=null\)scene.refreshPaper\(\)/)
  assert.match(root,/fun refreshPaper\(\) \{ paperRevision\+\+ \}/)
  assert.match(editor,/val opaque by remember \{ derivedStateOf \{ fill.intValue == 100 \} \}[\s\S]*?remember\(sample, opaque\)/)
  assert.match(editor,/remember\(style, veil.intValue\) \{ style.paperStyle\(veil.intValue,/)
  assert.match(kt('ScheduleTile'),/LocalScheduleFill.current[\s\S]*drawWithCache[\s\S]*onDrawBehind[\s\S]*draftFill.value[\s\S]*fill.setColor\(NativeUI.alpha\(base, alpha\)\)/)
  const slider=part(editor,'fun PaperAdjustment(', 'fun PaperDock(')
  assert.match(slider,/onValueChange = \{ state.intValue = it.roundToInt\(\).coerceIn\(low, high\) \}/)
  assert.doesNotMatch(slider.slice(0,slider.indexOf('onValueChangeFinished')),/ui.send\(/)
  assert.match(slider,/onValueChangeFinished = \{[\s\S]*?if \(!ui.applyingPaper\(\)\) ui.send\(action \+ state.intValue\)/)
  assert.doesNotMatch(slider,/state.intValue != item.optInt\("value"\)/)
  assert.match(editor,/enabled = !saving && !missing && !confirm[\s\S]*?ui.send\("grid:paperApply"\)/)
  assert.match(editor,/if \(!saving && !ui.applyingPaper\(\)\) ui.send\("grid:paperCancel"\)/)
  assert.match(ui,/finishPaper\(key.startsWith\("gridStyle\|"\)&&panel!=null&&panel.optBoolean\("paperApplied"\)\)/)
})

test('JVM · 滑动遮罩往返，课表草稿提交、撤销、超时和切换页面均以真实窗口状态为准',t=>{
  // Only the Android host, storage and timer are doubles. Compile the app's
  // actual veil calculation, deadline and acknowledgement handlers together.
  checkJava(t,'Scene',`package app.guanke.campus;
public class Scene {
    static void check(boolean b){if(!b)throw new AssertionError();}
    static class NativeUI {
        ${part(ui,'static int alpha(', 'int dp(')}
    }
    int intensity,wall,paper=0xFF152238,cover;
    boolean dark;
    ${part(theme,'void setVeil(', 'boolean matches(')}
    Scene wallpaper=this, host=this;
    int confirm,cancel,reject,sent;
    boolean destroyed,ready,applying,paperCommit;
    int paperSelection=4,paperTarget=4,paperErrors;
    String panelKey="gridPaper|test|1";
    Runnable timer;
    boolean applying(){return applying;}
    void rejectDraft(){applying=false;reject++;}
    void confirmDraft(){applying=false;confirm++;}
    void cancelDraft(){applying=false;cancel++;}
    void notice(String text){}
    boolean wallpaperReady(){return ready;}
    void postDelayed(Runnable action,int delay){check(delay>0);timer=action;}
    void removeCallbacks(Runnable action){if(action==timer)timer=null;}
    void event(String kind,String action,String payload){
        check("do".equals(kind)&&"grid:paperApply".equals(action)&&payload.isEmpty());
        sent++;
    }
    ${part(ui,'boolean applyingPaper()', 'void send(')}
    ${part(ui,'private void finishPaper(', 'void dispose(')}
    void verify() {
        for(boolean night:new boolean[]{false,true})for(int w=0;w<6;w++){
            wall=w;dark=night;
            int[] alpha=new int[101];
            setVeil(-10);check(intensity==0);
            for(int n=0;n<=100;n++){
                setVeil(n);
                alpha[n]=cover>>>24;
                check(intensity==n && (cover&0xffffff)==(paper&0xffffff));
                if(n>0)check(alpha[n]>=alpha[n-1]);
            }
            check(alpha[0]==(w>=4?(night?61:36):0));
            setVeil(101);check(intensity==100&&(cover>>>24)==255);
            for(int n=100;n>=0;n--){setVeil(n);check((cover>>>24)==alpha[n]);}
        }
        commitPaper();check(reject==1&&sent==0&&timer==null);
        ready=true;commitPaper();check(sent==1&&timer!=null&&paperCommit);
        timer.run();check(!applyingPaper()&&reject==2&&timer==null);
        finishPaper(true);check(cancel==1&&confirm==0);
        commitPaper();finishPaper(false);check(cancel==2&&confirm==0&&timer==null);
        commitPaper();Runnable old=timer;finishPaper(true);old.run();
        check(confirm==1&&reject==2&&!paperCommit&&paperSelection==-1&&paperTarget==-1);
        panelKey="gridStyle|test|2";commitPaper();
        check(sent==3&&reject==3&&timer==null);
        panelKey="gridPaper|test|3";destroyed=true;commitPaper();
        check(sent==3&&reject==4&&timer==null);
        for(float d:new float[]{1,1.5f,2,2.625f,3,4})for(int px=-10;px<=180;px++){
            check(Math.round(CampusBounds.nav(px/d)*d)==Math.max(0,px));
        }
    }
    public static void main(String[] args){new Scene().verify();}
}`,['CampusBounds'])
})
