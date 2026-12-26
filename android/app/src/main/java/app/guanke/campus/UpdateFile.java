package app.guanke.campus;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Only the one validated APK in the app-private cache is ever exposed.
 * The platform installer receives a temporary, read-only URI grant. */
public final class UpdateFile extends ContentProvider {
    static final Uri URI=Uri.parse("content://app.guanke.campus.update/Guanke.apk");
    static final String MIME="application/vnd.android.package-archive";
    static File ready(Context c){return new File(c.getCacheDir(),"Guanke-update.apk");}
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return URI.equals(uri)?MIME:null;}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        if(!URI.equals(uri)||!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(ready(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] fields,String where,String[] args,String order){
        if(!URI.equals(uri))return null;
        String[] cols=fields==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:fields;
        MatrixCursor result=new MatrixCursor(cols,1);
        MatrixCursor.RowBuilder row=result.newRow();
        for(String key:cols){
            if(OpenableColumns.DISPLAY_NAME.equals(key))row.add("Guanke.apk");
            else if(OpenableColumns.SIZE.equals(key))row.add(ready(getContext()).length());
            else row.add(null);
        }
        return result;
    }
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues v,String w,String[] a){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String w,String[] a){throw new UnsupportedOperationException();}
}
