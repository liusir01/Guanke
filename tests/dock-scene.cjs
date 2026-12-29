'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const read=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const [ui,bar,page,material,tray,preview]=['NativeUI','GlassBar','GlassPage','GlassMaterial','PaperTray','PaperPreview'].map(read)
const root=fs.readFileSync(path.join(__dirname,'../android/app/src/main/kotlin/app/guanke/campus/CampusRoot.kt'),'utf8')
function part(text,from,to){
 const start=text.indexOf(from),end=text.indexOf(to,start+from.length)
 assert.ok(start>=0&&end>start,from)
 return text.slice(start,end)
}

test('课表附加日程只在页面源层控制可见性，系统边缘保护限于实际底部安全区',()=>{
 const notes=part(ui,'LinearLayout notes=column()','}else if(tab.equals("me")')
 assert.match(notes,/page\.addView\(notes,[\s\S]*notes\.setAlpha\(opacity\)[\s\S]*opacity==0\?INVISIBLE:VISIBLE/)
 for(const view of ['notes','timeline'])assert.ok(notes.includes(view+'.addOnLayoutChangeListener('))
 assert.match(notes,/timeline\.setOnScrollChangeListener\([^\n]*reveal\.run\(\)/)
 assert.doesNotMatch(notes,/postDelayed|\.animate\(|(?:page|timeline|bar)\.setAlpha/)
 const fade=part(material,'static final class EdgeFade','static final class Shell')
 assert.match(fade,/int height=Math\.max\(0,inset\);[\s\S]*lp\.height=height/)
 assert.match(fade,/if\(end<=0\|\|/)
 assert.doesNotMatch(fade,/pageHost|sheetImage|\.dp\(|postInvalidate/)
 assert.match(ui,/fade\.insets\(bottomSafe,landscapeTablet\(\)\);\s+scene\.place\(bottomSafe\)/)
 assert.match(root,/AndroidView\(factory = \{ ui \}[\s\S]*?\.mochiBackdropSource\(glass\)[\s\S]*?LocalMochiBackdrop provides glass[\s\S]*?Dock\(\)/)
 assert.match(root,/Alignment\.TopCenter else Alignment\.BottomCenter[\s\S]*?bottom = if \(spot\.wide\) 0\.dp else gap/)
 assert.doesNotMatch(root,/postDelayed|Bitmap\.createBitmap|Thread\.sleep/)
})

test('编辑器屏幕、底栏和浮层同源，背景变色与课程滚动同步刷新',()=>{
 assert.match(preview,/page=new GlassPage\(ui\)[\s\S]*page\.addView\(boardLayer,[\s\S]*boardLayer\.addView\(scroll,[\s\S]*screen\.addView\(page,[\s\S]*new GlassBar\(ui,page\)[\s\S]*page\.bindDock\(dock\)[\s\S]*new PaperTray\(ui,page\)/)
 assert.match(preview,/scroll\.setOnScrollChangeListener\([^\n]*dock\.requestSample\(\);tray\.refresh\(\)/)
 assert.match(preview,/setUpdateListener\(a->tray\.refresh\(\)\)/)
 const adjust=part(preview,'static void adjust(','private static JSONObject copy(')
 assert.match(adjust,/setVeil\(amount\)[\s\S]*boardLayer\.invalidate\(\);sample\.dock\.requestSample\(\);sample\.tray\.refresh\(\)/)
 assert.match(adjust,/paint\.setColor\([\s\S]*sample\.dock\.requestSample\(\);sample\.tray\.refresh\(\)/)
 assert.match(page,/host==ui\.pageHost\?ui\.getBackground\(\):null/)
 assert.match(page,/sample\.translate\(pageLeft,pageTop\);\s*sample\.drawRenderNode\(page\)/)
 assert.match(bar,/previewPage!=null&&previewPage\.drawTrack\(/)
 assert.match(bar,/liveTrack\?scene\(\):null/)
 assert.match(tray,/!\(\(GlassPage\)source\)\.replayFrame\(sample\)\)source\.draw\(sample\)/)
 assert.doesNotMatch(tray+preview,/sheetImage|Bitmap\.createBitmap|ui\.pageHost\.draw/)
})

test('底栏与浮层分级降级，原生折射失败仍保留模糊，软件采样仅使用所属页面',()=>{
 assert.match(page,/Build\.VERSION\.SDK_INT>=33[\s\S]*noTrack=true;refract=false;[\s\S]*replay\(c,refract\?carrier:field\)/)
 const failure=part(page,'private void disable()','void release()')
 assert.match(failure,/GlassBar dock=localDock;[\s\S]*if\(dock!=null\)dock\.requestSample\(\)/)
 assert.match(page,/if\(localDock==null \|\| disabled [\s\S]*?super\.dispatchDraw\(canvas\);\s*return;/)
 assert.doesNotMatch(page,/ui\.bar\b/)
 assert.match(tray,/SDK_INT<31\|\|!canvas\.isHardwareAccelerated\(\)/)
 assert.match(tray,/createBlurEffect\([\s\S]*SDK_INT>=33[\s\S]*lens=null;[\s\S]*field\.setRenderEffect\(effect\)/)
 const sample=part(bar,'private void resample()','private void sky(')
 assert.match(sample,/if\(previewPage!=null\)\{[\s\S]*previewPage\.draw\(c\);\s*\}else\{[\s\S]*ui\.pageHost\.draw\(c\)/)
 assert.doesNotMatch(sample,/edgeFade\.draw|ui\.draw\(|sheetImage/)
 assert.match(bar,/if\(pending\|\|sample==null\)[\s\S]*resample\(\)[\s\S]*drawBitmapMesh\(sample/)
})

test('JVM · 日程逐像素往返与停稳，页面每帧仅遍历一次，预览和主页面互不串帧',t=>{
 const run=(cmd,args)=>spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',cmd+(process.platform==='win32'?'.exe':'')):cmd,args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gk-scene-'))
 try{
  const file=path.join(dir,'Scene.java')
  // Simulate a monotonic frame ID at child traversal. Replaying a recorded
  // frame must copy that ID without incrementing the traversal count.
  const code=`public class Scene {
    ${part(ui,'static float notesOpacity(','private View mainPage(')}
    static class Build {static class VERSION {static int SDK_INT;}}
    static class Canvas {int frame; boolean gpu=true; boolean isHardwareAccelerated(){return gpu;}}
    static class Parent {
        int draws;
        int getWidth(){return 360;}
        int getHeight(){return 800;}
        boolean isHardwareAccelerated(){return true;}
        protected void dispatchDraw(Canvas c){c.frame=++draws;}
    }
    static class GlassPage extends Parent {
        boolean disabled,recording,fail;
        Object localDock;
        Live live;
        void disable(){disabled=true;live=null;}
        class Live {
            Canvas frame=new Canvas();
            Canvas begin(int w,int h){if(fail)throw new LinkageError();return frame;}
            void end(){}
            void publish(Canvas c){check(!recording);c.frame=frame.frame;}
        }
        ${part(page,'boolean replayFrame(','@Override public void onDescendantInvalidated')}
    }
    Scene ui=this;
    GlassPage pageHost=new GlassPage(),previewPage;
    int updates;
    boolean liveTrack,pending,capturing,released;
    void invalidate(){updates++;}
    ${part(bar,'private GlassPage scene()','private void resample(')}
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    static void notes(){
        for(float d:new float[]{1,1.5f,2,2.625f,3,4}){
            for(int gap=-100;gap<=Math.floor(94*d);gap++)check(notesOpacity(gap,0,d)==0);
            check(notesOpacity((int)Math.ceil(150*d),0,d)==1);
            for(int start=-32;start<=94;start++){
                float last=0;
                int gap=(int)(start*d);
                for(int y=0;y<=Math.ceil(48*d);y++){
                    float alpha=notesOpacity(gap+y,y,d);
                    check(alpha>=last&&alpha<=1&&alpha-last<=.043f/d);
                    if(y>0)check(alpha>0);
                    if(y>=36*d)check(alpha==1);
                    last=alpha;
                }
                for(int y=(int)(48*d);y>=0;y--){
                    float alpha=notesOpacity(gap+y,y,d);
                    check(alpha<=last);
                    last=alpha;
                }
                check(last==0);
            }
        }
    }
    void frames(int sdk,boolean gpu,boolean fail){
        Build.VERSION.SDK_INT=sdk;
        previewPage=new GlassPage();
        previewPage.fail=fail;
        Canvas screen=new Canvas(),tray=new Canvas();
        screen.gpu=gpu;
        pageHost.dispatchDraw(screen);
        check(pageHost.draws==1 && pageHost.live==null && !pageHost.replayFrame(tray));
        previewPage.localDock=new Object();
        boolean streaming=sdk>=31&&gpu&&!fail;
        for(int i=1;i<=120;i++){
            previewPage.dispatchDraw(screen);
            check(screen.frame==i&&previewPage.draws==i);
            check(previewPage.replayFrame(tray)==streaming);
            if(streaming)check(tray.frame==screen.frame);
            check(pageHost.draws==1);
            liveTrack=streaming;
            pending=false;
            for(int k=0;k<30;k++)requestSample();
            check(updates==(streaming?0:i));
        }
        previewPage.recording=true;
        check(!previewPage.replayFrame(tray));
        previewPage.recording=false;
        if(streaming){
            tray.gpu=false;
            check(!previewPage.replayFrame(tray));
            liveTrack=false;
            requestSample();
            check(updates==1);
        }
        previewPage=null;
        check(scene()==pageHost);
    }
    public static void main(String[] args){
        notes();
        for(int sdk:new int[]{26,30,31,32,33,36}){
            new Scene().frames(sdk,true,false);
            new Scene().frames(sdk,false,false);
            new Scene().frames(sdk,true,true);
        }
    }
  }`
  fs.writeFileSync(file,code)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',dir,file])
  assert.equal(compile.status,0,compile.stderr)
  const result=run('java',['-cp',dir,'Scene'])
  assert.equal(result.status,0,result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
