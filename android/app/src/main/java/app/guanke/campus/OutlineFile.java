package app.guanke.campus;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Read-only grants for one random document in a dedicated cache directory. */
public final class OutlineFile extends ContentProvider {
    static final String AUTHORITY="app.guanke.campus.outline";
    static final String NAME="[0-9a-f]{32}\\.(pdf|docx|doc)";
    static File directory(Context context){return new File(context.getCacheDir(),"outlines");}
    static String mime(String ext){
        return "pdf".equals(ext)?"application/pdf":"docx".equals(ext)?
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/msword";
    }
    @Override public boolean onCreate(){return true;}
    private File find(Uri uri){
        if(!AUTHORITY.equals(uri.getAuthority()) || uri.getPathSegments().size()!=1)return null;
        String name=uri.getLastPathSegment();
        if(name==null || !name.matches(NAME))return null;
        File f=new File(directory(getContext()),name);
        return f.isFile()?f:null;
    }
    @Override public String getType(Uri uri){
        File f=find(uri);return f==null?null:mime(f.getName().substring(33));
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        File f=find(uri);
        if(f==null || !"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
        File f=find(uri);if(f==null)return null;
        String[] columns=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor cursor=new MatrixCursor(columns);
        MatrixCursor.RowBuilder b=cursor.newRow();
        for(String column:columns){
            if(OpenableColumns.DISPLAY_NAME.equals(column))b.add("课程资料"+f.getName().substring(32));
            else if(OpenableColumns.SIZE.equals(column))b.add(f.length());
            else b.add(null);
        }
        return cursor;
    }
    @Override public int delete(Uri u,String s,String[] a){return 0;}
    @Override public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
    @Override public Uri insert(Uri u,ContentValues v){return null;}
}
