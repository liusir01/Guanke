package app.guanke.campus;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.UUID;

/** Only a single, freshly generated PNG can be shared by each read grant. */
public final class WeekImageFile extends ContentProvider {
    private static final String AUTHORITY="app.guanke.campus.weekimage";
    private static final String FILE="[a-f0-9]{32}\\.png";
    private static final long LIFETIME=30L*60*1000;
    private static File folder(Context context){return new File(context.getCacheDir(),"week-share");}

    // The app can be killed while the chooser is visible. Keep the local file
    // through process recreation and also enforce the deadline on every read.
    @Override public boolean onCreate(){
        File dir=folder(getContext());
        new Thread(()->{
            File[] files=dir.listFiles();
            if(files!=null)for(File file:files)if(file.getName().matches(FILE))expire(file);
        },"week-share-cleanup").start();
        return true;
    }
    private static void expire(File file){
        long age=System.currentTimeMillis()-file.lastModified();
        if(age<0||age>=LIFETIME){file.delete();return;}
        new Handler(Looper.getMainLooper()).postDelayed(
            ()->new Thread(()->file.delete(),"week-share-expire").start(),LIFETIME-age);
    }

    static Uri create(Context context,String encoded) throws IOException {
        if(encoded==null||encoded.isEmpty()||encoded.length()>5600000)throw new IOException();
        byte[] bytes=Base64.decode(encoded,Base64.NO_WRAP);
        BitmapFactory.Options info=new BitmapFactory.Options();info.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,info);
        // web/week-image.js renders a 1260px canvas with at most 24 extra entries.
        if(!"image/png".equals(info.outMimeType)||info.outWidth!=1260||info.outHeight<1||info.outHeight>4200)
            throw new IOException();
        File dir=folder(context);
        if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
        File image=new File(dir,UUID.randomUUID().toString().replace("-","")+".png");
        if(!image.createNewFile())throw new IOException();
        try(FileOutputStream stream=new FileOutputStream(image)){
            stream.write(bytes);
        }catch(IOException|RuntimeException e){image.delete();throw e;}
        expire(image);
        return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(image.getName()).build();
    }

    private File find(Uri uri){
        if(!"content".equals(uri.getScheme())||!AUTHORITY.equals(uri.getAuthority())
                ||uri.getPathSegments().size()!=1||uri.getQuery()!=null||uri.getFragment()!=null)return null;
        String name=uri.getLastPathSegment();
        if(name==null||!name.matches(FILE))return null;
        File f=new File(folder(getContext()),name);
        long age=System.currentTimeMillis()-f.lastModified();
        return age>=0&&age<LIFETIME&&f.isFile()?f:null;
    }
    @Override public String getType(Uri uri){return find(uri)==null?null:"image/png";}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException {
        File image=find(uri);
        if(image==null||!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(image,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
        File image=find(uri);if(image==null)return null;
        String[] columns=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor cursor=new MatrixCursor(columns);
        MatrixCursor.RowBuilder row=cursor.newRow();
        for(String column:columns){
            if(OpenableColumns.DISPLAY_NAME.equals(column))row.add("i莞大-课表.png");
            else if(OpenableColumns.SIZE.equals(column))row.add(image.length());
            else row.add(null);
        }
        return cursor;
    }
    @Override public int delete(Uri uri,String where,String[] args){return 0;}
    @Override public int update(Uri uri,ContentValues values,String where,String[] args){return 0;}
    @Override public Uri insert(Uri uri,ContentValues values){return null;}
}
