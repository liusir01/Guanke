'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const dir=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus')
const code=fs.readFileSync(path.join(dir,'GlassSegments.java'),'utf8')

test('二级选项 · 原生语义、单次派发、切换续接和玻璃降级路径',()=>{
 assert.match(code,/if\(!"strip"\.equals\(data\.optString\("type"\)\)\)return null/)
 assert.match(code,/!group\.equals\(family\(action\)\)/)
 assert.match(code,/setCheckable\(true\);info\.setChecked\(v\.isSelected\(\)\)/)
 assert.match(code,/getChildAt\(hover\)\.performClick\(\)/)
 assert.equal(code.match(/ui\.send\(/g).length,1)
 assert.match(code,/state\.take\(key,checked\)/)
 assert.match(code,/target==index&&SystemClock\.uptimeMillis\(\)<=deadline/)
 assert.match(code,/if\(!ui\.motion\(\)\)\{snap\(index\);return;/)
 assert.match(code,/GlassBar\.gesture\(/)
 assert.match(code,/getParent\(\)\.requestDisallowInterceptTouchEvent\(true\)/)
 assert.match(code,/GlassMaterial\.scene\(ui,this\)/)
 assert.match(code,/lens\.refract\(/)
 assert.match(code,/GlassField\.warp\(/)
 assert.match(code,/drawBitmapMesh\(/)
 assert.match(code,/onDetachedFromWindow\(\)\{\s*stop\(\);removeCallbacks\(confirm\)/)
 assert.doesNotMatch(code,/setMaxLines|setEllipsize|GlassMaterial\.capture|BitmapFactory|setLayerType/)
 const draw=code.slice(code.indexOf('void onDraw(Canvas'),code.indexOf('void dispatchDraw('))
 assert.doesNotMatch(draw,/new |\.measure\(|requestLayout\(/)
})

test('二级选项 JVM · 排除非互斥操作，逐像素检查正向、镜像和多行分段',t=>{
 const home=process.env.JAVA_HOME
 const exe=n=>home?path.join(home,'bin',n+(process.platform==='win32'?'.exe':'')):n
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gk-segments-'))
 try{
  const java=path.join(tmp,'SegmentCheck.java')
  fs.writeFileSync(java,`public class SegmentCheck {
   ${code.slice(code.indexOf('static String family('),code.indexOf('static View create('))}
   static void ok(boolean v){if(!v)throw new AssertionError();}
   public static void main(String[] args){
    for(String a:new String[]{"theme:dark","startAt:agenda","noticeFilter:教务","semester:0","studyStatus:past","remind:lead:10","graduateGroup:2"})
     ok(eligible(family(a),3,1)&&!eligible(family(a),3,0)&&!eligible(family(a),3,2));
    for(String a:new String[]{"grid:wall:2","grid:section:text","grid:spacing:compact","grid:preset:solid"})
     ok(eligible(family(a),4,0)&&eligible(family(a),4,1));
    for(String a:new String[]{"close","toggleWeek:1","color:0","preset:odd","grid:",""})
     ok(!eligible(family(a),3,1));
    ok(!family("grid:reset").equals(family("close")));
    ok(!family("remind:examLead:15").equals(family("remind:lead:15")));
    ok(columns(6,360,88)==3&&columns(6,285,100)==2&&columns(4,280,85)==2);
    for(int width:new int[]{181,233,275,309,338,365,492,521,777,1281,2049}){
     for(int count=2;count<=8;count++)for(int preferred:new int[]{56,68,88,104,145,240}){
      int n=columns(count,width,preferred);
      ok(n>=1&&n<=4&&n<=count&&(n==1||n*preferred<=width));
      ok(edge(width,n,0)==0&&edge(width,n,n)==width);
      for(int i=0;i<count;i++){
       int col=i%n,first=edge(width,n,col),next=edge(width,n,col+1);
       ok(next>first&&at((first+next)/2,width,n)==col);
       for(int x=first;x<next;x++)ok((i/n)*n+at(x,width,n)==i);
       for(int x=width-next;x<width-first;x++)ok((i/n)*n+at(width-1-x,width,n)==i);
      }
     }
    }
   }
  }`)
  const compile=spawnSync(exe('javac'),['-source','8','-target','8','-encoding','UTF-8','-d',tmp,java],{encoding:'utf8',timeout:30000})
  assert.equal(compile.status,0,compile.stderr)
  const run=spawnSync(exe('java'),['-cp',tmp,'SegmentCheck'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
})
