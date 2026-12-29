'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'../android/app/src/main')
const java=name=>fs.readFileSync(path.join(root,'java/app/guanke/campus',name+'.java'),'utf8')
const kt=name=>fs.readFileSync(path.join(root,'kotlin/app/guanke/campus',name+'.kt'),'utf8')
const theme=java('GridTheme'),wall=java('GridWallpaper'),ui=java('NativeUI')
const board=kt('ScheduleBoard'),tile=kt('ScheduleTile'),preview=kt('SchedulePreview')
test('安卓 · 预览与周课表共用固定背景、分隔线、课程卡片及设置入口',()=>{
 for(const source of [preview,board]){
  assert.ok(source.includes('GridTheme'))
  assert.match(source,/theme\.divider\(c, true,/)
  assert.match(source,/theme\.divider\(c, false,/)
  assert.match(source,/GridTheme\.stretched\(/)
  assert.match(source,/ScheduleTile\(ui,/)
  assert.match(source,/style\.detailHeight\(span, tablet, compact\)/)
 }
 const root=kt('CampusRoot'),editor=kt('ScheduleEditorColors'),paper=kt('ScheduleEditorPaper')
 assert.match(preview,/theme\.background\(c, size\.width\.roundToInt\(\), size\.height\.roundToInt\(\), false\)/)
 assert.doesNotMatch(board,/theme\.background\(|drawBitmap\(|ui\.wallpaper\.current\(/)
 assert.match(root,/optString\("tab"\) == "table"[\s\S]*?optJSONObject\("week"\)\?\.optJSONObject\("style"\)/)
 assert.match(root,/remember\(wall, style\?\.optInt\("veil"\), night, revision, editor\)/)
 assert.match(root,/theme\.background\(it\.nativeCanvas, w\.toInt\(\), h\.toInt\(\), true\)/)
 assert.match(editor,/GridTheme\.rgb\(value\.trim\(\)\.removePrefix\("#"\)\.uppercase\(\), 0\)/)
 assert.match(editor,/enabled = valid/)
 assert.match(theme,/horizontal=frame&&axis!=2;vertical=frame&&axis!=1/)
 assert.match(theme,/canvas\.drawLine\(x,y,across\?end:x,across\?y:end,brush\)/)
 assert.match(theme,/brush\.setAlpha\(255\);\s*if\(photo!=null\)canvas\.drawBitmap/)
 assert.match(root,/if \(night\) Color\(0xff101929\) else Color\(0xfff5f7fc\)/)
 assert.match(kt('OutlinePdf'),/if \(direction != 0 && ui\.motion\(\)\)/)
 assert.match(java('MainActivity'),/boolean allowMotion\(\)\{return ui!=null&&ui\.motion\(\);/)
 assert.match(preview,/\(index \+ 2\) % choices\.size/)
 assert.match(preview,/heights\[index\], spans\[index\]/)
 assert.match(tile,/text\(room\.take\(at\) \+ "\\n" \+ room\.drop\(at\), meta, 2\)/)
 assert.match(tile,/var space = h - minimumHeading/)
 assert.match(tile,/style\.optInt\("time"\) == 2 && end\.isNotEmpty\(\)/)
 assert.match(tile,/GridTheme\.paint\(ui, style,/)
 assert.match(ui,/areAnimatorsEnabled\(\).*reduceMotion/)
 assert.match(editor,/for \(indices in \(0\.\.7\)\.chunked\(count\)\)/)
 assert.match(editor,/if \(valid\) \{\s*ui\.send\("grid:color:/)
 assert.match(paper,/"wallpaper" -> PaperPhotos/)
 assert.match(paper,/if \(confirm\) \{[\s\S]*?ui\.wallpaper\.remove\(\)/)
})

test('课程时长与教师可见性 · 无效样例回退，普通/紧凑与平板的自动规则一致',()=>{
 assert.match(preview,/if \(a in 1\.\.11 && b in a\.\.11\) b - a \+ 1 else 2/)
 const rule=board.match(/fun JSONObject\.showInstructor\([^\n]+\n[^\n]+\n\s*return ([^\n]+)/)
 assert.ok(rule)
 const visible=require('node:vm').runInNewContext('(mode,span,tablet,compact)=>'+rule[1])
 for(let i=1;i<=11;i++)for(let j=i;j<=11;j++)for(const wide of [true,false])for(const compact of [true,false]){
  const span=j-i+1
  assert.equal(visible(1,span,wide,compact),true)
  assert.equal(visible(2,span,wide,compact),false)
  assert.equal(visible(0,span,wide,compact),span>=3||span===2&&wide&&!compact)
 }
})
test('安卓 · 相册只凭一次性授权读取，取消无副作用，照片不跨桥',()=>{
 assert.doesNotMatch(fs.readFileSync(path.join(root,'AndroidManifest.xml'),'utf8'),/READ_MEDIA_IMAGES|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE/)
 assert.match(java('MainActivity'),/result==RESULT_OK&&data!=null\?data\.getData\(\):null[\s\S]*if\(valid&&ui!=null\)ui\.wallpaper\.selected\(uri\)/)
 assert.match(wall,/ACTION_OPEN_DOCUMENT/)
 const select=wall.slice(wall.indexOf('void resumeSelection('),wall.indexOf('void applyDraft('))
 const apply=wall.slice(wall.indexOf('void applyDraft('),wall.indexOf('private static void save('))
 assert.match(select,/imports\.submit\([\s\S]+task\.load\(uri\)[\s\S]+reading!=task[\s\S]+draft=next/)
 assert.match(wall,/image=read\(uri,this\)/)
 assert.doesNotMatch(select,/save\(|\.delete\(|ui\.commitPaper\(/)
 assert.match(apply,/chosenWall==4\?draft:null/)
 assert.match(apply,/files\.execute\([\s\S]+save\(candidate,image\)[\s\S]+staged=ready;\s+ui\.commitPaper\(\)/)
 assert.match(wall,/getNoBackupFilesDir\(\)/)
 assert.match(wall,/ExifInterface\.TAG_ORIENTATION/)
 assert.match(wall,/image\.compress\(Bitmap\.CompressFormat\.JPEG/)
 assert.match(wall,/output\.getFD\(\)\.sync\(\)/)
 assert.deepEqual([...wall.matchAll(/ui\.send\(([^)]+)\)/g)].map(m=>m[1]).sort(),['"grid:wall:0"','"grid:wall:4"'])
 assert.match(java('MainActivity'),/ready=true;systemAppearance\(\);sendCourse\(\);\s*if\(ui!=null\)ui\.wallpaper\.resumeSelection\(\)/)
 assert.match(wall,/if\(pendingSelection==null\|\|loading\|\|reading!=null\|\|disposed\|\|!ui\.host\.wallpaperReady\(\)\)return;/)
 assert.match(wall,/if\(!editing\|\|saving\|\|pickerSession!=generation/)
 assert.doesNotMatch(apply.slice(0,apply.indexOf('void confirmDraft(')),/Files\.(move|deleteIfExists)|\bphoto=/)
 assert.match(apply,/void confirmDraft\(\)[\s\S]*Files\.deleteIfExists\([\s\S]+Files\.move\([\s\S]+StandardCopyOption\.ATOMIC_MOVE[\s\S]+if\(success\)\{photo=remove\?null:image;/)
 assert.match(wall,/disposed=true;cancelDraft\(\);photo=null/)
 assert.doesNotMatch(wall,/Base64|evaluateJavascript|takePersistableUriPermission/)
 assert.doesNotMatch(theme.slice(theme.indexOf('void background(')),/decode|openInputStream|\.current\(/)
})
test('安卓 JVM · 调色、行高、图片像素上限与降采样边界',t=>{
 const jdk=process.env.JAVA_HOME
 const exe=name=>jdk?path.join(jdk,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-custom-'))
 try{
  const file=path.join(dir,'CheckGrid.java')
  fs.writeFileSync(file,`import java.io.IOException;
public class CheckGrid {
 ${theme.slice(theme.indexOf('static int stretched('),theme.indexOf('static int custom('))}
 ${wall.slice(wall.indexOf('static int sample('),wall.indexOf('private static Bitmap read('))}
 static void ok(boolean value){if(!value)throw new AssertionError();}
 public static void main(String[] args)throws IOException{
  ok(stretched(100,-1)==100&&stretched(100,0)==100&&stretched(100,1)==112&&stretched(100,2)==125);
  for(int i=0;i<0x1000000;i+=1699){
   String hex=Integer.toHexString(i|0x1000000).substring(1).toUpperCase(java.util.Locale.ROOT);
   ok(rgb(hex,0)==(i|0xff000000));
  }
  for(String bad:new String[]{"","00000","abc123","1234567","#00000","ZZZZZZ"})ok(rgb(bad,87)==87);
  for(int n=1;n<=32768;n++){
   int divisor=sample(n,1);
   ok(divisor==sample(1,n)&&n<=divisor*2048&&(divisor==1||n>divisor*1024));
   ok((divisor&(divisor-1))==0);
  }
  for(int[] bad:new int[][]{{0,10},{10,-1},{32769,1},{12000,12000},{Integer.MAX_VALUE,Integer.MAX_VALUE}}){
   try{sample(bad[0],bad[1]);throw new AssertionError();}catch(IOException expected){}
  }
 }
}`)
  const result=spawnSync(exe('javac'),['-source','8','-target','8','-encoding','UTF-8','-d',dir,file],{encoding:'utf8',timeout:30000})
  assert.equal(result.status,0,result.stderr)
  const run=spawnSync(exe('java'),['-cp',dir,'CheckGrid'],{encoding:'utf8',timeout:30000})
  assert.equal(run.status,0,run.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
