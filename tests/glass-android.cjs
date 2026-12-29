'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const java=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const bar=java('GlassBar'),control=java('GlassSwitch')
const ink=java('GlassInk'),highlight=java('KyantHighlight')

test('Android Compose 主导航 · 四个原页面共用背景，弹层和学校登录期间停用导航',()=>{
 const root=fs.readFileSync(path.join(__dirname,'../android/app/src/main/kotlin/app/guanke/campus/CampusRoot.kt'),'utf8')
 const ui=java('NativeUI'),host=java('MainActivity')
 assert.match(host,/sceneRoot=ui\.scene\.create\(\);\s*frame\.addView\(sceneRoot,/)
 assert.match(host,/sceneRoot\.bringToFront\(\);ui\.requestFocus\(\)/)
 assert.match(ui,/scene\.present\(Arrays\.asList\(tabs\)\.indexOf\(tab\),modal==null\)/)
 assert.match(host,/ui\.scene\.cover\(shown\)/)
 assert.match(root,/LocalMochiReduceMotion provides !animate/)
 assert.match(root,/AndroidView\(factory = \{ ui \}[\s\S]*?\.mochiBackdropSource\(glass\)[\s\S]*?LocalMochiBackdrop provides glass/)
 assert.match(root,/MochiTabBar\(\s*selectedIndex = selected, items = entries, enabled = visible && !covered/)
 assert.match(root,/if \(index in ui\.tabs\.indices && visible && !covered\) ui\.send\("tab:" \+ ui\.tabs\[index\]\)/)
 assert.match(root,/if \(spot\.wide\) Alignment\.TopCenter else Alignment\.BottomCenter/)
 const pages=JSON.parse('['+ui.match(/String\[\] tabs=\{([^}]+)\}/)[1]+']')
 const tabs=Array.from(root.matchAll(/tab\("([^"]+)", R\.drawable\.(gk_[a-z_]+)\)/g),m=>m.slice(1))
 assert.deepEqual(tabs.map(([name],i)=>[pages[i],name]),[
  ['agenda','首页'],['table','课表'],['school','教务'],['me','我的']
 ])
 assert.equal(tabs.length,pages.length)
 // The build generates gk_* vectors from the shared source dictionary.
 const window={}
 require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../web/icons.js'),'utf8'),{window})
 for(const [,icon] of tabs)assert.ok(window.GKIcons[icon.slice(3).replaceAll('_','-')],icon)
})

test('Android 选中镜片 · 浅深色典型背景的蓝色覆层和文字对比度',()=>{
 // These four flat backgrounds exercise the palette alone, not the complete
 // screen or a claim about every frame of a moving backdrop.
 const colors=bar.split('water=new LinearGradient')[1].split('Shader.TileMode.CLAMP')[0]
 const stops=Array.from(colors.matchAll(/0x[\da-f]{8}/gi),x=>Number(x[0]))
 const accents=bar.match(/int accent=night\?(0x[\da-f]{8}):(0x[\da-f]{8})/i).slice(1).map(Number)
 const rgb=n=>[n>>16&255,n>>8&255,n&255]
 const light=c=>c.reduce((sum,n,i)=>sum+(n<10.315?n/3294.6:((n/255+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0)
 assert.equal(stops.length,6)
 for(const [i,color] of stops.entries()){
  const d=i<3?0:1,[r,g,b]=rgb(color),a=(color>>>24)/255
  assert.ok(b>g&&g>r&&a>.12&&a<.4,'蓝色透明镜片')
  for(const bg of d?[0xf3f7fb,0xbfd2e7]:[0x243450,0x42556f]){
   const f=light(rgb(accents[d])),s=light(rgb(bg).map((x,j)=>x*(1-a)+rgb(color)[j]*a))
   assert.ok((Math.max(f,s)+.05)/(Math.min(f,s)+.05)>=4.5)
  }
 }
})

test('Android 光学特效 · 两段定向反光，不做整周描边或空闲刷新',()=>{
 assert.match(highlight,/corner\(canvas,shader,radius,radius,arc,180/)
 assert.match(highlight,/corner\(canvas,shader,w-radius,h-radius,arc,0/)
 assert.match(highlight,/drawArc\(edge,start,90,false,paint\)/)
 assert.doesNotMatch(highlight,/drawRoundRect|postInvalidate|postDelayed/)
 assert.match(highlight,/if\(shader==null&&fallback==null\)/)
 assert.match(highlight,/placement\.setScale\(r,r\)/)
 assert.match(highlight,/setFloatUniform\("slope",slope\)/)
 assert.match(ink,/live\.drawChip\(canvas,cut,box,marks,lift,wash,tint,lens/)
 assert.match(ink,/clearance\/\(1\+dispersion\*shoulder\)/)
 assert.match(bar,/motion=animate\?Math\.min\(1f,Math\.abs\(flow\)\):0/)
 assert.match(bar,/ink\.glints\(canvas,lens,night,depth,motion,flow,tilt\)/)
 assert.doesNotMatch(bar.slice(bar.indexOf('protected void onDraw(Canvas c)')),/new LinearGradient|postDelayed|createBitmap/)
 assert.match(control,/onDetachedFromWindow\(\)\{\s*clearLens\(\)/)
 assert.match(control,/else if\(!held&&pressure==0\)combined=null;/)
})

test('Android 玻璃控件保留焦点、原生点击语义、关闭动效和实时折射',()=>{
 assert.match(bar,/slot\.setFocusable\(true\);slot\.setContentDescription\(titles\[i\]\);slot\.setOnClickListener/)
 assert.match(bar,/slots\[i\]\.setSelected\(on\)/)
 assert.match(bar,/slot\.isFocused\(\)/)
 assert.match(bar,/slots\[to\]\.performClick\(\)/)
 assert.match(bar,/getScaledTouchSlop\(\)/)
 assert.match(bar,/if\(!ui\.motion\(\)\)/)
 assert.match(bar,/ui\.pageHost\.drawTrack\(/)
 assert.match(control,/getAccessibilityClassName\(\)\{return "android.widget.Switch"/)
 assert.match(control,/width\*=fit;height\*=fit;/)
 assert.match(control,/if\(pressure>\.008f\)refract\(c,railColor\)/)
})

test('Android JVM · 底栏点击与拖动分流，纵向滑出、多点及取消不切页，开关弹性阴影不裁边',t=>{
 const bin=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const run=(name,args)=>spawnSync(bin(name),args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 function method(source,signature){
  const start=source.indexOf('    '+signature),end=source.indexOf('\n    }',start)
  assert.ok(start>=0&&end>start,signature)
  return source.slice(start,end+6).replace('@Override ','')
 }
 const fixture=`public class GlassFixture {
    static class MotionEvent {
        static final int ACTION_DOWN=0,ACTION_UP=1,ACTION_MOVE=2,ACTION_CANCEL=3,ACTION_POINTER_DOWN=5;
        int action;float x,y;
        MotionEvent(int a,float u,float v){action=a;x=u;y=v;}
        int getActionMasked(){return action;}
        float getX(){return x;} float getY(){return y;} long getEventTime(){return 0;}
        int getPointerCount(){return action==5?2:1;}
    }
    static class SystemClock {static long uptimeMillis(){return 0;}}
    class Slot {int clicks;void performClick(){clicks++;}}
    class Glide {void cancel(){}}
    Glide glide=new Glide();
    Slot[] slots={new Slot(),new Slot(),new Slot(),new Slot()};
    Object confirm,rest;
    boolean drag,cancelled,claimed,animate=true;
    int hover,chosen=0,touchSlop=8,lastSlide;
    float down,downY,tilt,pos;
    long lastDrag,pressedAt;
    GlassFixture ui=this;
    float at(float x){return Math.max(0,Math.min(3,(x-18)/80-.5f));}
    void follow(MotionEvent e){pos=at(e.x);hover=Math.round(pos);}
    int getWidth(){return 356;} int getHeight(){return 80;}
    boolean motion(){return animate;}
    void slide(int n){lastSlide=n;}
    void press(float value){} void liftFinger(){}
    void postDelayed(Object action,long timeout){} void removeCallbacks(Object action){}
    ${method(bar,'static int gesture(')}
    ${method(bar,'private boolean track(')}
    ${method(bar,'@Override public boolean onInterceptTouchEvent(')}
    ${method(bar,'@Override public boolean onTouchEvent(')}
    ${method(control,'static float fitThumb(')}
    ${method(ink,'static float opticalDepth(')}
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    void event(int a,int x,int y){
        MotionEvent e=new MotionEvent(a,x,y);
        if(a==0)claimed=false;
        if(claimed)onTouchEvent(e);
        else if(onInterceptTouchEvent(e))claimed=true;
        else if(a==0&&x<18){claimed=true;onTouchEvent(e);}
        else if(a==1)slots[hover].performClick();
    }
    int clicks(){int n=0;for(Slot s:slots)n+=s.clicks;return n;}
    void scenarios(){
        event(0,137,40);event(2,141,42);event(1,141,43);
        check(slots[1].clicks==1);
        event(0,59,40);event(2,134,40);event(2,210,45);event(1,220,46);
        check(slots[2].clicks==1&&lastSlide==2);
        event(0,58,40);event(2,72,65);event(1,140,40);
        event(0,58,40);event(2,150,42);event(2,157,-1);event(1,225,40);
        event(0,58,40);event(2,150,42);event(1,157,80);
        event(0,58,40);event(5,140,40);event(1,140,40);
        event(0,58,40);event(2,130,40);event(5,160,40);event(1,240,40);
        event(0,58,40);event(2,130,40);event(3,130,40);
        check(clicks()==2&&lastSlide==chosen);
        event(0,6,40);event(1,6,40);check(slots[0].clicks==1);
        event(0,6,40);event(2,80,36);event(1,138,43);check(slots[1].clicks==2);
        check(clicks()==4);
    }
    public static void main(String[] args){
        check(opticalDepth(0,0)==0&&opticalDepth(1,1)==1);
        check(opticalDepth(0,1)>0&&opticalDepth(0,1)<.5f);
        for(int i=0;i<=100;i++)for(int j=0;j<=100;j++){
            float pressure=i/100f,speed=j/100f,bend=opticalDepth(pressure,speed);
            check(bend>=pressure&&bend<=1);
        }
        for(boolean animate:new boolean[]{true,false}){
            GlassFixture test=new GlassFixture();test.animate=animate;test.scenarios();
        }
        for(float d:new float[]{1,1.5f,2.625f,4}){
            float w=300*d,drop=1.6f*d,spread=1.45f*d;
            check(fitThumb(w-36*d,27*d,20*d,12*d,w,54*d,d,drop)==1);
            check(fitThumb(w-36*d,27*d,37.5f*d,15*d,w,54*d,d,drop)<1);
            for(float x:new float[]{34.6f*d,w-34.6f*d})
            for(float h:new float[]{49*d,54*d})
            for(float y:new float[]{h/2-1.9f*d,h/2+1.9f*d})
            for(float rx:new float[]{20*d,37.5f*d,39*d})
            for(float ry:new float[]{12*d,21.6f*d,22.2f*d}){
                float s=fitThumb(x,y,rx,ry,w,h,d,drop);
                check(s>0&&s<=1);
                check(x-rx*s-spread>=0&&x+rx*s+spread<=w);
                check(y-ry*s-spread>=0&&y+ry*s+spread+drop<=h);
            }
        }
    }
}`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-glass-'))
 try{
  const file=path.join(dir,'GlassFixture.java')
  fs.writeFileSync(file,fixture)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',dir,file])
  assert.equal(compile.status,0,compile.error?.message||compile.stderr)
  const result=run('java',['-cp',dir,'GlassFixture'])
  assert.equal(result.status,0,result.error?.message||result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
