'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const dir=path.join(__dirname,'../android/app/src/main/java/app/guanke/campus')
const tray=fs.readFileSync(path.join(dir,'PaperTray.java'),'utf8')

test('壁纸调节区 · 保持内容测量、局部采样、原生模糊及分级折射',()=>{
 assert.match(tray,/class PaperTray extends FrameLayout/)
 assert.doesNotMatch(tray,/onMeasure\(|Bitmap|sheetImage|postDelayed|postOnAnimation|postInvalidate|getRootView/)
 assert.match(tray,/setClipToOutline\(true\)/)
 assert.match(tray,/createBlurEffect\([\s\S]*SDK_INT>=33&&lens!=null[\s\S]*KyantLens.Filter.project\([\s\S]*createChainEffect\(rim,effect\)/)
 assert.match(tray,/dirty\|\|!field.hasDisplayList\(\)[\s\S]*beginRecording\(columns,rows\)[\s\S]*source.draw\(sample\)[\s\S]*finally\{field.endRecording\(\);\}/)
 assert.match(tray,/sample.translate\(pad\+source.getX\(\)-tray.getX\(\),pad\+source.getY\(\)-tray.getY\(\)\)/)
 assert.match(tray,/onDetachedFromWindow\(\)[\s\S]*live.clear\(\)/)
})

test('壁纸调节区 · 浅深色玻璃和旧版渐变在最不利的纯色背景上仍可读',()=>{
 const color=n=>[n>>16&255,n>>8&255,n&255]
 const luminance=c=>c.reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=10.314?v/3294.6:((v/255+.055)/1.055)**2.4),0)
 const ui=fs.readFileSync(path.join(dir,'NativeUI.java'),'utf8')
 const foreground=ui.match(/ink=night\?(0x[\da-f]{8}):(0x[\da-f]{8})/i).slice(1).map(Number)
 const palette=Array.from(tray.matchAll(/0x[\da-f]{8}/gi),m=>Number(m[0]))
 assert.equal(palette.length,8)
 for(const [i,n] of palette.entries()){
  const dark=i%4<2,a=(n>>>24)/255
  assert.ok(a<1 && (i%2===1 || a<.8))
  const paper=luminance(color(n).map(v=>v*a+(dark?255:0)*(1-a)))
  const ink=luminance(color(foreground[dark?0:1]))
  assert.ok((Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05)>=4.5)
 }
})

test('壁纸调节区 JVM · 合并刷新、阻止重入和跨窗采样、渲染失败后停止重试',t=>{
 const run=(cmd,args)=>spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',cmd+(process.platform==='win32'?'.exe':'')):cmd,args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-tray-'))
 try{
  const file=path.join(temp,'TrayCheck.java')
  fs.writeFileSync(file,`class View {
    Object parent;
    Object getParent(){return parent;}
    int getVisibility(){return 0;} int getWidth(){return 320;} int getHeight(){return 180;}
  }
  public class TrayCheck extends View {
    static class Build{static class VERSION{static int SDK_INT=31;}}
    static class Canvas{boolean accelerated=true;boolean isHardwareAccelerated(){return accelerated;}}
    static final int VISIBLE=0;
    boolean pending,recording,disabled,dark,broken,night;
    int invalidations,samples;
    TrayCheck ui=this;View source=new View();
    boolean night(){return night;}
    void invalidate(){invalidations++;}
    Live live;
    class Live{
      void draw(Canvas canvas,TrayCheck tray,boolean dirty){
        check(recording);
        if(dirty)samples++;
        tray.refresh();
        if(broken)throw new IllegalStateException();
      }
    }
    ${tray.slice(tray.indexOf('void refresh('),tray.indexOf('@Override protected void onSizeChanged'))}
    ${tray.slice(tray.indexOf('private boolean backdrop('),tray.indexOf('@Override protected void onDraw')).replace(/android\.util\.Log\.w\([^;]*;/,'')}
    void check(boolean test){if(!test)throw new AssertionError();}
    void verify(){
      Canvas canvas=new Canvas();
      parent=new Object();check(!backdrop(canvas));
      source=this;check(!backdrop(canvas));
      source=new View();source.parent=parent;
      Build.VERSION.SDK_INT=29;refresh();check(!backdrop(canvas)&&invalidations==0);
      Build.VERSION.SDK_INT=33;canvas.accelerated=false;check(!backdrop(canvas));
      canvas.accelerated=true;
      for(int frame=1;frame<=100;frame++){
        for(int i=0;i<25;i++)refresh();
        check(invalidations==frame&&backdrop(canvas));
        pending=false;
        check(backdrop(canvas)&&samples==frame&&!pending&&!recording);
      }
      broken=true;refresh();check(!backdrop(canvas)&&disabled&&!recording&&live==null);
      pending=false;refresh();check(!pending&&!backdrop(canvas));
      night=true;refresh();check(pending);
    }
    public static void main(String[] args){new TrayCheck().verify();}
  }`)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',temp,file])
  assert.equal(compile.status,0,compile.stderr)
  const result=run('java',['-cp',temp,'TrayCheck'])
  assert.equal(result.status,0,result.stderr)
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
})
