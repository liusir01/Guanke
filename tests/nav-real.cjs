'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const read=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const bar=read('GlassBar'),page=read('GlassPage')

test('面板开合时 CPU 与 GPU 使用相同的移动位置，平移复用光学效果',()=>{
 assert.match(bar,/if\(previewPage==null\)animate\(\).setUpdateListener\(a->followDock\(\)\)/)
 assert.match(bar,/origin\[1\]\+=sampleTop\(\)/)
 assert.match(page,/dockTop=bar.sampleTop\(\)[\s\S]*dockTop==top[\s\S]*top=dockTop/)
 assert.match(page,/sample.translate\(pad-left,pad-top\)[\s\S]*field.endRecording\(\)[\s\S]*if\(reusable\)return;[\s\S]*createBlurEffect/)
 assert.match(page,/boolean reusable=width==w && height==h && ui.density==density &&\s*field.hasDisplayList\(\) && carrier.hasDisplayList\(\)/)
})

test('底栏 JVM · 正反方向平移、连续滚动、焦点被对话框打断和释放后不再刷新',t=>{
 const run=(cmd,args)=>spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',cmd+(process.platform==='win32'?'.exe':'')):cmd,args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gk-nav-'))
 try{
  const file=path.join(tmp,'Nav.java')
  fs.writeFileSync(file,`class Root {public void onWindowFocusChanged(boolean focused){}}
public class Nav extends Root {
    Nav ui=this,pageHost=this;
    Nav scene(){return pageHost;}
    boolean liveTrack=true;
    Object previewPage,rest=new Object(),confirm=new Object(),relax=new Object();
    boolean linked,pending,capturing,released,drag,cancelled;
    boolean linked(){return linked;}
    int dockOffset,draws,chosen=2,removed;
    float translation,pos,pulse,scaleX,scaleY,tilt,flow;
    float getTranslationY(){return translation;}
    int getTop(){return 440;}
    void invalidate(){draws++;}
    void removeCallbacks(Object action){removed|=action==rest?1:action==confirm?2:4;}
    static class Spring{boolean running=true;void cancel(){running=false;}}
    Spring glide=new Spring(),pressure=new Spring();
    ${bar.slice(bar.indexOf('private void followDock('),bar.indexOf('private void warmInk('))}
    ${bar.slice(bar.indexOf('void requestSample('),bar.indexOf('private void resample('))}
    void check(boolean value){if(!value)throw new AssertionError();}
    void verify(boolean gpu){
        linked=gpu;
        for(int sign:new int[]{1,-1})for(int i=0;i<=198;i++){
            translation=sign*Math.min(i,198-i);
            int before=draws;
            followDock();
            check(sampleTop()==440+(int)translation && draws==before+(i==0?0:1));
            for(int j=0;j<20;j++){followDock();requestSample();}
            check(draws==before+(gpu&&i==0?0:1));
            pending=false;
        }
        int old=draws;capturing=true;requestSample();capturing=false;check(draws==old);
        drag=true;pos=1.35f;pulse=scaleX=scaleY=tilt=flow=1;
        onWindowFocusChanged(false);
        check(!drag&&cancelled&&pos==chosen&&pulse==0&&scaleX==0&&scaleY==0&&tilt==0&&flow==0);
        check(removed==7&&!glide.running&&!pressure.running);
        old=draws;onWindowFocusChanged(true);released=true;translation=50;followDock();requestSample();
        check(draws==old);
    }
    public static void main(String[] args){new Nav().verify(true);new Nav().verify(false);}
}`)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',tmp,file])
  assert.equal(compile.status,0,compile.stderr)
  const result=run('java',['-cp',tmp,'Nav'])
  assert.equal(result.status,0,result.stderr)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
