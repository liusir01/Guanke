'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const dir=path.join(__dirname,'../android/app/src/main/java/app/guanke/campus')
const tray=fs.readFileSync(path.resolve(dir,'../../../../kotlin/app/guanke/campus/ScheduleEditorPaper.kt'),'utf8')
const theme=fs.readFileSync(path.join(dir,'GridTheme.java'),'utf8')
test('壁纸调节区 · 采样范围只含预览页，折叠后释放控制面板，手势不穿透',()=>{
 const source=tray.slice(tray.indexOf('.mochiBackdropSource(paper)'),tray.indexOf('CompositionLocalProvider(LocalMochiBackdrop'))
 assert.match(source,/CampusBackground\(ui, live, revision, true/)
 assert.match(source,/SchedulePreview\(ui, snapshot/)
 assert.match(source,/matchParentSize\(\)\.pointerInput\(Unit\) \{ detectTapGestures/)
 assert.doesNotMatch(source,/MochiGlassSurface|PaperDock|ui\.scene|ui\.host|ui\.send/)
 assert.doesNotMatch(tray,/Bitmap|PixelCopy|sheetImage|postDelayed|postOnAnimation|postInvalidate|getRootView|capture\(/)
 assert.match(tray,/LocalMochiBackdrop provides paper[\s\S]*?AnimatedVisibility\(visible = opened/)
 assert.match(tray,/MochiGlassSurface\(modifier = Modifier\.fillMaxWidth\(\), material = tray/)
 assert.match(tray,/if \(ui\.motion\(\)\) 185 else 0/)
 assert.match(tray,/heightIn\(max = toolsHeight\)/)
 assert.match(tray,/\.verticalScroll\(rememberScrollState\(\)\)/)
 assert.match(tray,/item\.optString\("rowKey"\) == "paper-actions"\) continue/)
})
test('壁纸调节区 · 实际主题文字与调节区着色和回退颜色按最不利纯色背景验算',()=>{
 const color=n=>[n>>16&255,n>>8&255,n&255]
 const luminance=c=>c.reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=10.314?v/3294.6:((v/255+.055)/1.055)**2.4),0)
 const ui=fs.readFileSync(path.join(dir,'NativeUI.java'),'utf8')
 const foreground=ui.match(/ink=night\?(0x[\da-f]{8}):(0x[\da-f]{8})/i).slice(1).map(Number)
 const background=ui.match(/canvasBg=night\?(0x[\da-f]{8}):(0x[\da-f]{8})/i).slice(1).map(Number)
 const alpha=tray.match(/tint = coat\.copy\(alpha = if \(ui\.night\(\)\) ([.0-9]+)f else ([.0-9]+)f/).slice(1).map(Number)
 const fallback=Number(tray.match(/fallback = coat\.copy\(alpha = ([.0-9]+)f/)[1])
 assert.match(tray,/val coat = Color\(ui\.canvasBg\)/)
 assert.match(tray,/IwText\(title, ui\.ink/)
 assert.match(tray,/state\.intValue\.toString\(\) \+ "%", ui\.ink/)
 for(const i of [0,1])for(const amount of [alpha[i],fallback]){
  assert.ok(amount>0 && amount<1)
  const paper=luminance(color(background[i]).map(v=>v*amount+(i===0?255:0)*(1-amount)))
  const ink=luminance(color(foreground[i]))
  assert.ok((Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05)>=4.5)
 }
})

test('壁纸调节区 JVM · 真实遮罩透明度边界、暗色照片与内置壁纸遮罩、重复调节不换图',t=>{
 const run=(cmd,args)=>spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',cmd+(process.platform==='win32'?'.exe':'')):cmd,args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-tray-'))
 try{
  const file=path.join(temp,'TrayCheck.java')
  const veil=theme.slice(theme.indexOf('void setVeil('),theme.indexOf('// Use the same fixed crop'))
  fs.writeFileSync(file,`public class TrayCheck {
    static class NativeUI {static int alpha(int color,int a){return (color&0xffffff)|(a<<24);}}
    static class Bitmap {}
    final Bitmap photo=new Bitmap();
    boolean dark;
    int wall,paper=0xff102030,intensity,cover;
    ${veil}
    static void check(boolean test){if(!test)throw new AssertionError();}
    void verify(){
      for(int kind=0;kind<=5;kind++)for(int night=0;night<=1;night++){
        wall=kind;dark=night==1;
        int last=0;
        for(int value=-25;value<=125;value++){
          setVeil(value);
          int percent=Math.max(0,Math.min(100,value)),alpha=cover>>>24;
          check(intensity==percent && alpha>=last && (cover&0xffffff)==0x102030);
          check(matches(kind,percent,photo)&&!matches(kind,percent,new Bitmap()));
          check(!matches(kind-1,percent,photo)&&!matches(kind,percent+1,photo));
          if(percent==100)check(alpha==255);
          if(percent==0)check(alpha==(kind<4?0:night==1?61:36));
          setVeil(value);check(alpha==(cover>>>24));last=alpha;
        }
      }
    }
    public static void main(String[] args){new TrayCheck().verify();}
  }`)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',temp,file])
  assert.equal(compile.status,0,compile.stderr)
  const result=run('java',['-cp',temp,'TrayCheck'])
  assert.equal(result.status,0,result.stderr)
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})
