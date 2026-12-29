package app.guanke.campus;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import java.io.IOException;
import java.util.concurrent.ExecutorService;

/** One-shot read grant for the exported preview. */
final class WeekTools {
    static void share(MainActivity host,String encoded,ExecutorService io){
        if(io.isShutdown())return;
        io.execute(()->{
            try{
                Uri uri=WeekImageFile.create(host.getApplicationContext(),encoded);
                host.runOnUiThread(()->{
                    if(host.isFinishing()||host.isDestroyed())return;
                    Intent send=new Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    send.setClipData(ClipData.newRawUri("分享图片",uri));
                    try{host.startActivity(Intent.createChooser(send,"分享图片"));}
                    catch(RuntimeException unavailable){host.note("无法打开分享菜单，可以先保存图片。");}
                });
            }catch(IOException|RuntimeException invalid){
                host.runOnUiThread(()->{
                    if(!host.isFinishing()&&!host.isDestroyed())host.note("暂时无法分享图片，请重新生成。");
                });
            }
        });
    }
}
