package app.guanke.campus;

import android.content.Intent;
import android.graphics.*;
import android.media.ExifInterface;
import android.net.Uri;
import android.util.AtomicFile;
import java.io.*;
import java.util.concurrent.*;

/** One private, flattened photo. No URI, filename or pixels cross the JS bridge. */
final class GridWallpaper {
    static final int PICK=45;
    private static final int LIMIT=16*1024*1024;
    private final NativeUI ui;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private boolean loaded,busy;
    private Uri pendingSelection;
    private Bitmap photo;
    GridWallpaper(NativeUI ui){this.ui=ui;}
    void dispose(){pendingSelection=null;worker.shutdownNow();photo=null;}
    private AtomicFile storage(){
        return new AtomicFile(new File(ui.host.getNoBackupFilesDir(),"timetable-wall.jpg"));
    }
    Bitmap current(){
        if(!loaded&&!busy)change(null,false);
        return photo;
    }
    boolean missing(){return loaded&&!busy&&photo==null;}
    void pick(){
        if(busy){ui.notice("正在处理照片，请稍候");return;}
        Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{ui.host.startActivityForResult(picker,PICK);}
        catch(RuntimeException e){ui.notice("无法打开系统照片选择器");}
    }
    void remove(){change(null,true);}
    void selected(Uri uri){
        if(uri==null||!"content".equals(uri.getScheme()))return;
        pendingSelection=uri;
        resumeSelection();
    }
    // Android can deliver the result to a recreated Activity before its
    // local JS page is ready, or while the old wallpaper is still decoding.
    void resumeSelection(){
        if(pendingSelection==null||busy||worker.isShutdown()||!ui.host.wallpaperReady())return;
        Uri uri=pendingSelection;pendingSelection=null;
        change(uri,false);
    }
    private void change(Uri uri,boolean remove){
        if(worker.isShutdown()||busy)return;
        busy=true;
        if(remove||uri!=null)ui.send("grid:photoBegin");
        worker.execute(()->{
            Bitmap image=null;
            boolean ok=false;
            try{
                AtomicFile file=storage();
                if(remove){
                    file.delete();
                    if(file.getBaseFile().exists())throw new IOException();
                }else if(uri!=null){
                    image=read(uri);
                    if(worker.isShutdown()){image.recycle();return;}
                    save(file,image);
                }else{
                    try(FileInputStream in=file.openRead()){
                        image=BitmapFactory.decodeStream(in);
                    }catch(FileNotFoundException missing){/* First use. */}
                }
                ok=true;
            }catch(IOException|RuntimeException|OutOfMemoryError ignored){/* Preserve the active photo on failure. */}
            final Bitmap next=image;
            final boolean success=ok;
            ui.host.runOnUiThread(()->{
                if(worker.isShutdown())return;
                loaded=true;busy=false;
                if(!success){
                    if(remove||uri!=null)ui.notice(remove?"照片移除失败，请重试":"无法保存照片，请选择 16 MB 以内的常用格式图片");
                    if(!remove&&uri==null)ui.wallpaperChanged();
                    resumeSelection();
                    return;
                }
                photo=next;
                ui.wallpaperChanged();
                if(remove)ui.send("grid:photoDone:0");
                else if(uri!=null)ui.send("grid:photoDone:4");
                resumeSelection();
            });
        });
    }
    private static void save(AtomicFile file,Bitmap image)throws IOException{
        FileOutputStream output=file.startWrite();
        try{
            if(!image.compress(Bitmap.CompressFormat.JPEG,90,output))throw new IOException();
            output.flush();output.getFD().sync();
            file.finishWrite(output);
        }catch(IOException|RuntimeException|OutOfMemoryError e){
            file.failWrite(output);throw e;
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
    private Bitmap read(Uri uri)throws IOException{
        Bytes bytes=new Bytes();
        try(InputStream in=ui.host.getContentResolver().openInputStream(uri)){
            if(in==null)throw new IOException();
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
}
