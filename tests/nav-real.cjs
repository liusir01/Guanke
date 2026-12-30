'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const source = (lang, name, ext) => fs.readFileSync(path.join(__dirname, '../android/app/src/main', lang, 'app/guanke/campus', name + ext), 'utf8')
const java = name => source('java', name, '.java')
const kt = name => source('kotlin', name, '.kt')
const {spawnSync} = require('node:child_process'), os = require('node:os')
const root = kt('CampusRoot'), page = java('NativeUI')

test('导航 · 横屏顶部与手机底部原位淡变，按可见性拦截失焦及越界点击，认证时停止绘制', () => {
  assert.match(root,/Placement\(wide, left, right, if \(wide\) top else bottom, top, ime, bottom\)/)
  const dock = root.slice(root.indexOf('fun BoxScope.Dock()'))
  assert.match(dock,/if \(animate\) 140 else 0/)
  assert.match(root,/align\(if \(spot.wide\) Alignment.TopCenter else Alignment.BottomCenter\)/)
  assert.match(dock,/if \(!covered\) drawContent\(\)[\s\S]*?enter = fadeIn\([\s\S]*?exit = fadeOut\(/)
  assert.doesNotMatch(dock,/slide(In|Out)Vertically|ExitTransition.None/)
  assert.match(root,/MochiTabBar\([\s\S]*enabled = visible && !covered[\s\S]*if \(index in ui.tabs.indices && visible && !covered\) ui.send\("tab:" \+ ui.tabs\[index\]\)/)
  assert.match(root,/if \(value\) \{ picker = null; help = false \}/)
  assert.match(root,/fun dispose\(\)[\s\S]*page = null; modal = null; picker = null[\s\S]*disposeComposition\(\)/)
  assert.match(page,/if\(!destroyed&&last!=null\)scene.refreshPaper\(\)/)
  assert.match(java('MainActivity'),/ui.scene.cover\(shown\)/)
  const scene = root.slice(0,root.indexOf('fun BrandImage('))
  assert.ok(scene.includes('MochiTabBar('))
  assert.doesNotMatch(scene,/PixelCopy|drawToBitmap|createBitmap\(|AndroidView\(/)
})
test('底栏 JVM · 手机平板旋转与连续键盘变化，扣除四边安全区且不重复抬高底栏',t=>{
 const run=(cmd,args)=>spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',cmd+(process.platform==='win32'?'.exe':'')):cmd,args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gk-nav-'))
 try{
  const file=path.join(tmp,'Nav.java')
  fs.writeFileSync(file,`class Root { protected void onSizeChanged(int w,int h,int oldW,int oldH){} }
public class Nav extends Root {
    int width, height, safeLeft, safeTop, safeRight, bottomSafe, keyboard;
    int left, top, right, bottom, ime;
    float density;
    boolean wide;
    Nav scene=this;
    int getWidth(){return width;}
    int getHeight(){return height;}
    void place(boolean w,int l,int t,int r,int b,int k){
        wide=w;left=l;top=t;right=r;bottom=b;ime=k;
    }
    ${page.match(/int dp\(float v\)\{[^}]*\}/)[0]}
    ${page.slice(page.indexOf('private int safeHeight()'),page.indexOf('void colors(boolean night)'))}
    static void check(boolean ok){ if(!ok)throw new AssertionError(); }
    void screen(int x, int y) {
        width=dp(x)+24;height=dp(y)+80;
        onSizeChanged(width,height,0,0);
    }
    void verify() {
        for(float d:new float[]{1,1.5f,2,2.625f,3,4}) {
            density=d;
            systemSpace(11,32,13,48,0);
            screen(390,820);check(!wide);
            screen(820,390);check(!wide);
            screen(975,515);check(wide);
            screen(974,515);check(!wide);
            screen(1024,514);check(!wide);
            screen(1024,1024);check(!wide);
            screen(1194,834);check(wide);
            for(int i=0;i<=800;i++){
                int k=Math.min(i,800-i);
                systemSpace(11,32,13,48,k);
                check(wide&&left==11&&top==32&&right==13&&bottom==48&&ime==Math.max(48,k));
            }
        }
    }
    public static void main(String[] args){new Nav().verify();}
}`)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',tmp,file])
  assert.equal(compile.status,0,compile.stderr)
  const result=run('java',['-cp',tmp,'Nav'])
  assert.equal(result.status,0,result.stderr)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
