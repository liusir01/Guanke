'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'../android/app/src/main')
const java=name=>fs.readFileSync(path.join(root,'java/app/guanke/campus',name+'.java'),'utf8')
const theme=java('GridTheme'),wall=java('GridWallpaper'),editor=java('GridEditor')
const ui=java('NativeUI'),pager=java('WeekPager'),panels=java('Panels')
test('安卓 · 预览与周课表共用背景、分隔线、课程卡片及设置入口',()=>{
 for(const source of [panels,pager]){
  assert.match(source,/theme\.background\(/)
  assert.match(source,/theme\.divider\(c(?:anvas)?,true,/)
  assert.match(source,/theme\.divider\(c(?:anvas)?,false,/)
  assert.match(source,/GridTheme\.stretched\(/)
 }
 assert.match(theme,/horizontal=frame&&axis!=2;vertical=frame&&axis!=1/)
 assert.match(theme,/canvas\.drawLine\(x,y,across\?end:x,across\?y:end,brush\)/)
 assert.match(panels,/\(i\+2\)%count/)
 assert.match(panels,/style\.optInt\("time"\)==2&&times\.length==2/)
 assert.match(panels,/GridTheme\.paint\(ui,style,tone/)
 assert.match(ui,/areAnimatorsEnabled\(\).*reduceMotion/)
 assert.match(ui,/case "courseColors":return new GridEditor/)
 assert.match(ui,/case "wallpaper":return new GridEditor/)
 assert.match(editor,/setPositiveButton\("使用".*grid:color:/)
 assert.match(editor,/setPositiveButton\("移除".*wallpaper\.remove\(/)
})
test('安卓 · 相册只凭一次性授权读取，取消无副作用，照片不跨桥',()=>{
 assert.doesNotMatch(fs.readFileSync(path.join(root,'AndroidManifest.xml'),'utf8'),/READ_MEDIA_IMAGES|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE/)
 assert.match(java('MainActivity'),/result==RESULT_OK&&data!=null\?data\.getData\(\):null[\s\S]*if\(valid&&ui!=null\)ui\.wallpaper\.selected\(uri\)/)
 assert.match(wall,/ACTION_OPEN_DOCUMENT/)
 assert.match(wall,/worker\.execute\([\s\S]+image=read\(uri\);[\s\S]+save\(file,image\)/)
 assert.match(wall,/getNoBackupFilesDir\(\)/)
 assert.match(wall,/ExifInterface\.TAG_ORIENTATION/)
 assert.match(wall,/image\.compress\(Bitmap\.CompressFormat\.JPEG/)
 assert.match(wall,/file\.failWrite\(output\)/)
 assert.deepEqual([...wall.matchAll(/ui\.send\(([^)]+)\)/g)].map(m=>m[1]),['"grid:wall:0"','"grid:wall:4"'])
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
 ${wall.slice(wall.indexOf('static int sample('),wall.indexOf('private Bitmap read('))}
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
