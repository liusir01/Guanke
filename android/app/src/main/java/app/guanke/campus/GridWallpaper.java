package app.guanke.campus;

import android.content.Intent;
import android.content.ContentResolver;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.CancellationSignal;
import android.util.AtomicFile;
import java.io.*;
import java.lang.ref.WeakReference;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.concurrent.*;

/** One private, flattened photo. No URI, filename or pixels cross the JS bridge. */
final class GridWallpaper {
    static final int PICK=45;
    private static final int LIMIT=16*1024*1024;
    // Serialize private files across Activity recreation. A slow document provider
    // cannot occupy this queue. All pool threads retire after a short idle period.
    private static final ExecutorService files=new ThreadPoolExecutor(0,1,10,TimeUnit.SECONDS,new LinkedBlockingQueue<>());
    private static final ExecutorService imports=new ThreadPoolExecutor(0,2,10,TimeUnit.SECONDS,new SynchronousQueue<>());
    private static final String TEMP="timetable-wall-draft-";
    private static boolean cleaned;
    private final NativeUI ui;
    private boolean loaded,loading,editing,removed,saving,disposed;
    private int generation,pickerSession=-1;
    private Uri pendingSelection;
    private Bitmap photo,draft;
    private File staged;
    private Selection reading;
    GridWallpaper(NativeUI ui){this.ui=ui;}
    void dispose(){
        disposed=true;cancelDraft();photo=null;
    }
    private File storage(){
        File dir=ui.host.getNoBackupFilesDir();
        if(dir==null)throw new IllegalStateException("Private storage unavailable");
        return new File(dir,"timetable-wall.jpg");
    }
    private static void discard(File candidate){
        if(candidate!=null)try{candidate.delete();}catch(SecurityException ignored){/* Retry on startup. */}
    }
    Bitmap current(){
        if(!loaded&&!loading&&!disposed){
            loading=true;
            files.execute(()->{
                Bitmap image=null;
                try{
                    File file=storage();
                    if(!cleaned){
                        cleaned=true;
                        File[] stale=file.getParentFile().listFiles((dir,name)->name.startsWith(TEMP)&&name.endsWith(".tmp"));
                        if(stale!=null)for(File item:stale)discard(item);
                    }
                    try(FileInputStream in=new AtomicFile(file).openRead()){
                        image=BitmapFactory.decodeStream(in);
                    }
                }catch(IOException|RuntimeException|OutOfMemoryError ignored){/* Missing or unreadable. */}
                final Bitmap next=image;
                ui.host.runOnUiThread(()->{
                    if(disposed)return;
                    photo=next;loaded=true;loading=false;
                    ui.wallpaperChanged();
                    resumeSelection();
                });
            });
        }
        return photo;
    }
    void beginDraft(){
        if(editing||disposed)return;
        editing=true;generation++;
        current();
    }
    void cancelDraft(){
        rejectDraft();
        abandonRead();
        editing=false;removed=false;draft=null;
    }
    boolean applying(){return saving;}
    private void abandonRead(){
        generation++;pendingSelection=null;pickerSession=-1;
        if(reading!=null){
            Selection old=reading;reading=null;
            ui.removeCallbacks(old);
            old.stop();
        }
    }
    void preferPreset(){
        if(editing&&!saving)abandonRead();
    }
    Bitmap preview(){return removed?null:draft!=null?draft:current();}
    boolean missing(){return loaded&&reading==null&&preview()==null;}
    void pick(){
        if(!editing||saving)return;
        if(reading!=null){ui.notice("正在处理照片，请稍候");return;}
        Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        pickerSession=generation;
        try{ui.host.startActivityForResult(picker,PICK);}
        catch(RuntimeException e){pickerSession=-1;ui.notice("无法打开系统照片选择器");}
    }
    void remove(){
        if(!editing||saving)return;
        preferPreset();removed=true;draft=null;
        ui.wallpaperChanged();
        ui.send("grid:wall:0");
    }
    void selected(Uri uri){
        if(!editing||saving||pickerSession!=generation||uri==null||!"content".equals(uri.getScheme()))return;
        pickerSession=-1;
        pendingSelection=uri;
        resumeSelection();
    }
    // A provider may return a pipe or never return from open. Keep neither the
    // Activity nor its bitmap alive in that case. Only the active request can win.
    private static final class Selection implements Runnable {
        final WeakReference<GridWallpaper> owner;
        final CancellationSignal signal=new CancellationSignal();
        final ContentResolver resolver;
        volatile InputStream stream;
        Future<?> future;
        Selection(GridWallpaper source){
            owner=new WeakReference<>(source);
            resolver=source.ui.host.getApplicationContext().getContentResolver();
        }
        @Override public void run(){
            GridWallpaper w=owner.get();
            if(w!=null&&w.reading==this){
                w.abandonRead();
                w.ui.notice("读取照片超时，请重选或使用本机照片");
            }
        }
        void stop(){
            if(future!=null)future.cancel(true);
            // Never block a tap waiting for a remote provider to acknowledge cancellation.
            CompletableFuture.runAsync(()->{
                try{signal.cancel();}catch(RuntimeException ignored){}
                InputStream in=stream;
                if(in!=null)try{in.close();}catch(IOException|RuntimeException ignored){}
            });
        }
        void load(Uri uri){
            Bitmap image=null;
            try{image=read(uri,this);}
            catch(IOException|RuntimeException|OutOfMemoryError ignored){/* Retain the previous selection. */}
            finally{stream=null;}
            GridWallpaper w=owner.get();
            final Bitmap next=image;
            if(w!=null)w.ui.host.runOnUiThread(()->w.complete(this,next));
            else if(next!=null)next.recycle();
        }
    }
    void resumeSelection(){
        if(pendingSelection==null||loading||reading!=null||disposed||!ui.host.wallpaperReady())return;
        Uri uri=pendingSelection;pendingSelection=null;
        Selection task=new Selection(this);
        reading=task;
        try{
            task.future=imports.submit(()->task.load(uri));
            ui.postDelayed(task,30000);
        }catch(RejectedExecutionException e){
            reading=null;
            ui.notice("照片服务繁忙，请稍后重试");
        }
    }
    private void complete(Selection task,Bitmap next){
        if(reading!=task){
            if(next!=null)next.recycle();
            return;
        }
        ui.removeCallbacks(task);reading=null;
        if(next==null){
            ui.notice("无法读取照片，请选择 16 MB 以内的常用格式图片");
        }else{
            draft=next;removed=false;
            ui.wallpaperChanged();
            ui.send("grid:wall:4");
        }
    }
    void applyDraft(int chosenWall){
        if(!editing||saving||disposed||chosenWall<0||chosenWall>5)return;
        if(reading!=null||pendingSelection!=null||loading){
            ui.notice("正在处理照片，请稍后再点应用");return;
        }
        if(chosenWall==4&&preview()==null){ui.notice("请重新选择照片");return;}
        final Bitmap image=chosenWall==4?draft:null;
        saving=true;
        if(image==null){
            ui.commitPaper();
            return;
        }
        // Stage the exact JPEG first. The live file stays untouched until JS
        // explicitly acknowledges that it persisted this draft.
        final int session=generation;
        files.execute(()->{
            File candidate=null;
            try{
                candidate=File.createTempFile(TEMP,".tmp",storage().getParentFile());
                save(candidate,image);
            }catch(IOException|RuntimeException|OutOfMemoryError e){
                discard(candidate);
                candidate=null;
            }
            final File ready=candidate;
            ui.host.runOnUiThread(()->{
                if(!saving||session!=generation){
                    if(ready!=null)files.execute(()->discard(ready));
                }else if(ready==null){
                    saving=false;
                    ui.notice("壁纸保存失败，请检查可用空间后重试");
                }else{
                    staged=ready;
                    ui.commitPaper();
                }
            });
        });
    }
    // A failed settings write keeps the editable draft for retry.
    void rejectDraft(){
        generation++;
        saving=false;
        File abandoned=staged;staged=null;
        if(abandoned!=null)files.execute(()->discard(abandoned));
    }
    void confirmDraft(){
        if(!saving)return;
        final File ready=staged;staged=null;
        final boolean remove=removed;
        final Bitmap image=draft;
        cancelDraft();
        if(ready==null&&!remove)return;
        files.execute(()->{
            boolean ok=false;
            try{
                File file=storage();
                if(remove)Files.deleteIfExists(file.toPath());
                else Files.move(ready.toPath(),file.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
                ok=true;
            }catch(IOException|RuntimeException ignored){
                discard(ready);
            }
            final boolean success=ok;
            ui.host.runOnUiThread(()->{
                if(disposed)return;
                if(success){photo=remove?null:image;ui.wallpaperChanged();}
                else ui.notice(remove?"照片移除失败，请重试":"无法替换照片，已保留原图，请重试");
            });
        });
    }
    private static void save(File file,Bitmap image)throws IOException{
        try(FileOutputStream output=new FileOutputStream(file)){
            if(!image.compress(Bitmap.CompressFormat.JPEG,90,output))throw new IOException();
            output.flush();output.getFD().sync();
        }
    }
    // Read a bounded snapshot once, even when the provider returns a pipe.
    private static final class Bytes extends ByteArrayOutputStream {
        Bytes(){super(65536);}
        byte[] data(){return buf;}
    }
    static int sample(int width,int height)throws IOException{
        int longest=Math.max(width,height);
        if(width<1||height<1||longest>32768||(long)width*height>125000000L)throw new IOException();
        int sample=1;
        while(longest>2048*sample)sample*=2;
        return sample;
    }
    private static Bitmap read(Uri uri,Selection task)throws IOException{
        Bytes bytes=new Bytes();
        try(AssetFileDescriptor source=task.resolver.openAssetFileDescriptor(uri,"r",task.signal);
            InputStream in=source==null?null:source.createInputStream()){
            task.stream=in;
            if(in==null||task.signal.isCanceled())throw new IOException();
            byte[] block=new byte[32768];
            int count;
            while((count=in.read(block))!=-1){
                if(Thread.currentThread().isInterrupted()||count<=0||bytes.size()+count>LIMIT)throw new IOException();
                bytes.write(block,0,count);
            }
        }
        BitmapFactory.Options options=new BitmapFactory.Options();
        options.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes.data(),0,bytes.size(),options);
        options.inSampleSize=sample(options.outWidth,options.outHeight);
        options.inJustDecodeBounds=false;
        int orientation=1;
        try(ByteArrayInputStream in=new ByteArrayInputStream(bytes.data(),0,bytes.size())){
            orientation=new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);
        }catch(IOException unsupported){/* No readable EXIF, e.g. older WebP. */}
        Bitmap source=BitmapFactory.decodeByteArray(bytes.data(),0,bytes.size(),options);
        if(source==null)throw new IOException();
        try{
            Matrix transform=new Matrix();
            switch(orientation){
                case 2:transform.setScale(-1,1);break;
                case 3:transform.setRotate(180);break;
                case 4:transform.setScale(1,-1);break;
                case 5:transform.setRotate(90);transform.postScale(-1,1);break;
                case 6:transform.setRotate(90);break;
                case 7:transform.setRotate(-90);transform.postScale(-1,1);break;
                case 8:transform.setRotate(-90);break;
            }
            int w=source.getWidth(),h=source.getHeight();
            float factor=Math.min(1f,1600f/Math.max(w,h));
            transform.postScale(factor,factor);
            RectF bounds=new RectF(0,0,w,h);
            transform.mapRect(bounds);transform.postTranslate(-bounds.left,-bounds.top);
            Bitmap clean=Bitmap.createBitmap(Math.max(1,Math.round(bounds.width())),Math.max(1,Math.round(bounds.height())),Bitmap.Config.ARGB_8888);
            Canvas canvas=new Canvas(clean);
            canvas.drawColor(Color.WHITE);
            canvas.drawBitmap(source,transform,new Paint(Paint.FILTER_BITMAP_FLAG));
            return clean;
        }finally{source.recycle();}
    }

    // Shipped independently of the one local photograph. Decode on first
    // selection only, on the file worker, never inside draw() or a gesture.
    private Bitmap lake;
    private boolean lakeRequested;
    Bitmap lake(){
        if(!lakeRequested&&!disposed){
            lakeRequested=true;
            files.execute(()->{
                Bitmap decoded=null;
                try(InputStream input=ui.host.getAssets().open("web/lake.jpg")){
                    decoded=BitmapFactory.decodeStream(input);
                }catch(IOException|RuntimeException|OutOfMemoryError ignored){/* Retain the theme background. */}
                Bitmap image=decoded;
                ui.host.runOnUiThread(()->{
                    if(disposed)return;
                    if(image==null){ui.notice("暂时无法载入湖畔，请重新打开应用");return;}
                    lake=image;ui.wallpaperChanged();
                });
            });
        }
        return lake;
    }
}
