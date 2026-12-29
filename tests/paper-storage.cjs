'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const source=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const wall=source('GridWallpaper'),theme=source('GridTheme')
test('安卓 · 草稿和课表分别读取照片，桥接消息只含选项',()=>{
 assert.match(theme,/this\(ui,style,style\.optInt\("wall"\)==4\?ui\.wallpaper\.current\(\):null\)/)
 assert.match(theme,/GridTheme\(NativeUI ui,JSONObject style,Bitmap image\)[\s\S]*photo=wall==5\?ui\.wallpaper\.lake\(\):wall==4\?image:null/)
 assert.deepEqual([...wall.matchAll(/ui\.send\(([^)]+)\)/g)].map(m=>m[1]),['"grid:wall:0"','"grid:wall:4"'])
 assert.doesNotMatch(wall,/Base64|evaluateJavascript|takePersistableUriPermission/)
})

test('安卓 · 只有当前申请收到应用成功回执后才提交壁纸',()=>{
 const ui=source('NativeUI')
 assert.match(ui,/paperTarget!=paperSelection\|\|paperSelection<0/)
 assert.match(ui,/finishPaper\(key\.startsWith\("gridStyle\|"\)&&panel!=null&&panel\.optBoolean\("paperApplied"\)\)/)
 assert.match(ui,/boolean applied=paperCommit&&acknowledged;[\s\S]*if\(applied\)wallpaper\.confirmDraft\(\);else wallpaper\.cancelDraft\(\)/)
 assert.match(ui,/if\(replace&&panelKey\.startsWith\("gridPaper\|"\)\)\s*finishPaper\(/)
 assert.match(ui,/String key=panel==null\?"":panel\.optString\("key"\)/)
 assert.match(ui,/void dispose\(\)\{[\s\S]*?removeCallbacks\(paperDeadline\)[\s\S]*?wallpaper\.dispose\(\)/)
 assert.match(wall,/void dispose\(\)\{[\s\S]*?cancelDraft\(\)/)
 assert.match(ui,/errors!=paperErrors[\s\S]*if\(!replace\)rejectPaper\(\)/)
 assert.match(ui,/postDelayed\(paperDeadline,16000\)/)
 assert.match(ui,/postDelayed\(paperDeadline,30000\)/)
 assert.match(ui,/void rejectPaper\(\)\{\s+removeCallbacks\(paperDeadline\);\s+paperCommit=false;\s+wallpaper\.rejectDraft\(\)/)
 assert.match(wall,/getApplicationContext\(\)\.getContentResolver\(\)/)
 assert.match(wall,/openAssetFileDescriptor\(uri,"r",task\.signal\)/)
 assert.match(wall,/ui\.postDelayed\(task,30000\)/)
 assert.match(wall,/future\.cancel\(true\)/)
})

// Run the production session/worker logic on the JVM. Only Android's picker,
// bitmap codec and private AtomicFile API are replaced with local fixtures.
test('安卓 JVM · 预览、取消、替换、重试、移除以及过期回调',t=>{
 const exe=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 if(spawnSync(exe('javac'),['-version']).error?.code==='ENOENT'){t.skip('需要 JDK 或 JAVA_HOME');return}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-paper-'))
 try{
  const code=`
import java.util.concurrent.*;
import java.io.*;
import java.lang.ref.WeakReference;
import java.nio.file.*;
${wall.slice(wall.indexOf('final class GridWallpaper'),wall.indexOf('// Read a bounded snapshot'))}
 static final CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);
 static void drain()throws Exception{files.submit(()->{}).get(3,TimeUnit.SECONDS);}
 static void shutdown(){files.shutdown();imports.shutdownNow();}
 private static Bitmap read(Uri uri,Selection task)throws IOException{
  if(uri.id==-99){
   entered.countDown();
   while(release.getCount()!=0)try{release.await();}catch(InterruptedException ignored){}
  }else if(uri.id==-2)throw new SecurityException();
  else if(uri.id<0)throw new IOException();
  return new Bitmap(uri.id);
 }
}
class ContentResolver{}
class CancellationSignal {void cancel(){}}
class Intent {
 static final String ACTION_OPEN_DOCUMENT="",CATEGORY_OPENABLE="";
 static final int FLAG_GRANT_READ_URI_PERMISSION=1;
 Intent(String a){} Intent addCategory(String a){return this;}
 Intent setType(String t){return this;} Intent addFlags(int f){return this;}
}
class Uri { int id; Uri(int id){this.id=id;} String getScheme(){return "content";} }
class Bitmap {
 final int id;
 Bitmap(int id){this.id=id;}
 void recycle(){}
 enum CompressFormat { JPEG }
 static boolean fail;
 boolean compress(CompressFormat fmt,int quality,OutputStream out)throws IOException{
  out.write(id);return !fail;
 }
}
class BitmapFactory {static Bitmap decodeStream(InputStream in)throws IOException{return new Bitmap(in.read());}}
class AtomicFile {
 final File file;
 AtomicFile(File f){file=f;}
 FileInputStream openRead()throws IOException{return new FileInputStream(file);}
}
class NativeUI {
 final NativeUI host=this;
 final BlockingQueue<Runnable> messages=new LinkedBlockingQueue<>();
 Runnable timeout;
 void postDelayed(Runnable task,int ms){timeout=task;}
 void removeCallbacks(Runnable task){if(timeout==task)timeout=null;}
 NativeUI getApplicationContext(){return this;}
 ContentResolver getContentResolver(){return new ContentResolver();}
 boolean ready=true;int commits,alerts;String last="";
 void runOnUiThread(Runnable r){messages.add(r);}
 void flush()throws Exception{
  Runnable r=messages.poll(3,TimeUnit.SECONDS);
  if(r==null)throw new AssertionError("worker timeout");
  r.run();
 }
 File getNoBackupFilesDir(){return new File(".");}
 void startActivityForResult(Intent i,int request){}
 boolean wallpaperReady(){return ready;}
 void wallpaperChanged(){}
 void notice(String text){alerts++;}
 void commitPaper(){commits++;}
 void send(String message){last=message;}
}
public class CheckPaper {
 static void check(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] a)throws Exception{
  Path file=Paths.get("timetable-wall.jpg");Files.write(file,new byte[]{1});
  NativeUI u=new NativeUI();GridWallpaper w=new GridWallpaper(u);
  try{
   Path orphan=Paths.get("timetable-wall-draft-old.tmp");Files.write(orphan,new byte[]{9});
   w.beginDraft();w.pick();w.selected(new Uri(2));u.flush();u.flush();
   check(!Files.exists(orphan)&&w.preview().id==2&&w.current().id==1&&u.last.equals("grid:wall:4"));
   w.beginDraft();check(w.preview().id==2);
   w.cancelDraft();check(w.preview().id==1&&Files.readAllBytes(file)[0]==1);
   w.beginDraft();w.pick();w.cancelDraft();w.beginDraft();w.selected(new Uri(3));
   w.applyDraft(4);check(u.commits==1&&w.current().id==1);w.confirmDraft();
   w.beginDraft();w.pick();w.selected(new Uri(-99));
   check(GridWallpaper.entered.await(3,TimeUnit.SECONDS));u.timeout.run();
   check(u.alerts==1&&u.timeout==null);
   w.preferPreset();w.applyDraft(2);check(u.commits==2);w.confirmDraft();
   w.beginDraft();u.ready=false;w.pick();w.selected(new Uri(5));w.applyDraft(4);check(u.alerts==2);
   u.ready=true;w.resumeSelection();w.applyDraft(4);check(u.alerts==3);u.flush();
   GridWallpaper.release.countDown();u.flush();check(w.preview().id==5);
   w.applyDraft(2);check(u.commits==3);w.confirmDraft();
   check(w.current().id==1&&Files.readAllBytes(file)[0]==1);
   w.beginDraft();w.pick();w.selected(new Uri(6));u.flush();
   w.pick();w.selected(new Uri(-1));u.flush();check(w.preview().id==6&&u.alerts==4);
   w.pick();w.selected(new Uri(-2));u.flush();check(w.preview().id==6&&u.alerts==5);
   Bitmap.fail=true;w.applyDraft(4);check(w.applying());u.flush();
   check(!w.applying()&&u.commits==3&&w.preview().id==6&&Files.readAllBytes(file)[0]==1);
   Bitmap.fail=false;w.applyDraft(4);w.applyDraft(4);u.flush();
   check(u.commits==4&&w.current().id==1&&Files.readAllBytes(file)[0]==1);
   w.rejectDraft();GridWallpaper.drain();
   check(!w.applying()&&w.preview().id==6&&Files.readAllBytes(file)[0]==1);
   w.applyDraft(4);u.flush();w.cancelDraft();GridWallpaper.drain();
   check(w.current().id==1&&Files.readAllBytes(file)[0]==1);
   w.beginDraft();w.pick();w.selected(new Uri(6));u.flush();
   w.applyDraft(4);u.flush();w.confirmDraft();u.flush();
   check(w.current().id==6&&Files.readAllBytes(file)[0]==6);
   w.beginDraft();w.remove();check(w.preview()==null&&w.current().id==6&&u.last.equals("grid:wall:0"));
   w.applyDraft(0);w.rejectDraft();w.cancelDraft();check(Files.exists(file)&&w.preview().id==6);
   w.beginDraft();w.pick();w.selected(new Uri(7));u.flush();
   w.applyDraft(4);w.dispose();u.flush();GridWallpaper.drain();
   check(Files.readAllBytes(file)[0]==6);
   w=new GridWallpaper(u);w.beginDraft();u.flush();check(w.current().id==6);
   w.remove();w.applyDraft(0);check(Files.exists(file));w.confirmDraft();u.flush();
   check(w.current()==null&&!Files.exists(file));
   GridWallpaper.drain();
   check(new File(".").listFiles((dir,n)->n.startsWith("timetable-wall-draft-")).length==0);
  }finally{GridWallpaper.release.countDown();w.dispose();GridWallpaper.shutdown();}
 }
}
`
  fs.writeFileSync(path.join(dir,'CheckPaper.java'),code)
  for(const [name,args] of [['javac',['-encoding','UTF-8','CheckPaper.java']],['java',['-cp','.','CheckPaper']]]){
   const r=spawnSync(exe(name),args,{cwd:dir,encoding:'utf8',timeout:15000})
   assert.equal(r.status,0,r.stderr||String(r.error))
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
