package app.guanke.campus;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** The bridge accepts indices, never a URL, a path, or a student's search terms. */
final class OutlineReader {
    private final MainActivity host;
    private final ExecutorService queue=Executors.newSingleThreadExecutor();
    private JSONObject catalog;
    private Dialog dialog;
    private OutlineReader child;
    private volatile int generation;
    private volatile HttpsURLConnection connection;
    OutlineReader(MainActivity activity){host=activity;}
    private boolean alive(int seq){return generation==seq && !host.isDestroyed() && !host.isFinishing();}
    void dispose(){
        stop();dismiss();
        queue.shutdownNow();
    }
    private void stop(){
        generation++;
        if(child!=null){child.dispose();child=null;}
        HttpsURLConnection c=connection;
        if(c!=null)new Thread(c::disconnect,"Close outline").start();
    }
    private void dismiss(){if(dialog!=null){dialog.dismiss();dialog=null;}}
    private AlertDialog.Builder alert(){
        return new AlertDialog.Builder(host,host.windowUI().night()?
                android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert);
    }
    private void present(AlertDialog.Builder builder){
        AlertDialog sheet=builder.create();dialog=sheet;
        sheet.setOnDismissListener(d->{if(dialog==d)dialog=null;});
        GlassRoute.present(host.windowUI(),sheet);
    }
    void open(String message){
        if(message==null || message.length()>128 || host.isFinishing() || host.isDestroyed())return;
        final String cmd;final int id;
        try {
            JSONObject obj=new JSONObject(message);
            cmd=obj.getString("cmd");id=obj.getInt("id");
            if(!cmd.matches("department|page|read") || id<0)return;
        }catch(JSONException e){return;}
        open(cmd,id);
    }
    private void open(String cmd,int id){
        if(queue.isShutdown()||host.isFinishing()||host.isDestroyed())return;
        stop();dismiss();
        int seq=generation;
        if(cmd.equals("read")){
            ProgressBar wait=new ProgressBar(host);wait.setPadding(40,40,40,40);
            present(alert().setTitle("正在读取学院资料").setView(wait)
                .setNegativeButton("取消",(d,i)->stop()).setOnCancelListener(d->stop()));
        }
        queue.execute(()->{
            try{fetch(seq,cmd,id);}
            catch(Exception e){
                host.runOnUiThread(()->{if(alive(seq)){
                    unreadable(cmd,id,null);
                }});
            }
        });
    }
    private static void check(boolean condition) throws IOException {if(!condition)throw new IOException("Invalid resource");}
    private void fetch(int seq,String cmd,int id) throws Exception {
        if(catalog==null){
            try(InputStream in=host.getAssets().open("web/outline-data.js")){
                String js=new String(OutlineDocument.load(in,3*1024*1024),StandardCharsets.UTF_8);
                catalog=new JSONObject(js.substring(js.indexOf('{'),js.lastIndexOf('}')+1));
                check(catalog.getInt("schema")==1);
            }
        }
        boolean read=cmd.equals("read"),department=cmd.equals("department");
        JSONArray entry=read?catalog.getJSONArray("items").getJSONArray(id):null;
        JSONArray file=read?catalog.getJSONArray("files").getJSONArray(entry.getInt(1)):null;
        JSONArray page=department?null:catalog.getJSONArray("pages").getJSONArray(read?file.getInt(0):id);
        JSONArray school=catalog.getJSONArray("departments").getJSONArray(department?id:page.getInt(0));
        String slug=school.getString(0),path=department?school.getString(2):page.getString(1);
        check(slug.matches("[a-z0-9-]+") && path.matches("/[a-zA-Z0-9_/]+\\.htm"));
        String origin="https://"+slug+".dgut.edu.cn",source=origin+path;
        if(!read){
            host.runOnUiThread(()->{if(alive(seq))try{
                dismiss();
                OutlinePage browser=new OutlinePage(host,source,school.optString(1),url->publicLink(seq,url));
                browser.setOnDismissListener(d->{
                    if(dialog==d){dialog=null;stop();}
                });
                dialog=browser;browser.show();
            }catch(RuntimeException e){host.note("学院页面暂时无法读取。");}});
            return;
        }
        String wb=file.getString(2);
        int owner=file.getInt(1);
        check(owner>0 && wb.matches("[0-9A-F]{32}"));
        boolean archive=file.getString(3).equals("zip");
        check(entry.length()==(archive?10:4));
        String declared=archive?entry.getString(4):file.getString(3);
        int packed=archive?entry.getInt(6):0;
        long offset=archive?entry.getLong(5):0;
        check(!archive || (packed>0 && packed<=OutlineDocument.LIMIT && offset>=0 && offset<0x100000000L));
        int limit=archive?packed+4096:OutlineDocument.LIMIT;
        URL url=new URL(origin+"/system/_content/download.jsp?urltype=news.DownloadAttachUrl&owner="+owner+"&wbfileid="+wb);
        if(!alive(seq))return;
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection();connection=c;
        byte[] bytes;
        try{
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(12000);c.setReadTimeout(18000);
            c.setRequestProperty("Referer",source);
            c.setRequestProperty("Accept-Encoding","identity");
            if(archive)c.setRequestProperty("Range","bytes="+offset+"-"+(offset+limit-1));
            check(c.getResponseCode()==(archive?206:200) && c.getContentLengthLong()<=limit);
            if(archive)check(String.valueOf(c.getHeaderField("Content-Range")).startsWith("bytes "+offset+"-"));
            try(InputStream in=c.getInputStream()){bytes=OutlineDocument.load(in,limit);}
        }finally{connection=null;c.disconnect();}
        if(!alive(seq))return;
        if(archive)bytes=OutlineDocument.extract(bytes,packed,entry.getInt(7),entry.getLong(8),entry.getInt(9));
        // Some college attachments use the other Word suffix. Only switch
        // between these two approved types, after checking the container.
        String ext=OutlineDocument.actual(bytes,declared);
        File dir=OutlineFile.directory(host);
        check(dir.isDirectory()||dir.mkdirs());
        File[] previous=dir.listFiles();
        if(previous!=null)for(File f:previous)if(f.getName().matches(OutlineFile.NAME) &&
            f.lastModified()<System.currentTimeMillis()-3600000L)f.delete();
        File out=new File(dir,UUID.randomUUID().toString().replace("-","")+"."+ext);
        try(FileOutputStream os=new FileOutputStream(out)){os.write(bytes);}
        String title=entry.getString(0);
        OutlineWord parsed=null;
        if(!ext.equals("pdf")){
            try{parsed=OutlineWord.read(out,ext);}
            catch(Exception unreadable){/* Offer an explicit original document action below. */}
        }
        final OutlineWord word=parsed;
        host.runOnUiThread(()->{
            if(!alive(seq))return;
            dismiss();
            try{
                if(ext.equals("pdf"))dialog=new OutlinePdf(host,out,title,queue,()->external(out),()->{
                    if(alive(seq))unreadable("read",id,out);
                });
                else if(word!=null)dialog=new OutlineText(host,word,title,ext,()->external(out),out,queue);
                else{unreadable("read",id,out);return;}
                dialog.setOnDismissListener(d->{if(dialog==d)dialog=null;});
                dialog.show();
            }catch(RuntimeException error){unreadable("read",id,out);}
        });
    }
    private void publicLink(int seq,Uri url){
        if(!alive(seq)||!BaseScreen.campus(url))return;
        String wb=url.getQueryParameter("wbfileid"),owner=url.getQueryParameter("owner");
        if(wb==null||!wb.matches("[0-9a-fA-F]{32}")||owner==null||!owner.matches("[0-9]{1,10}"))return;
        try{
            JSONArray files=catalog.getJSONArray("files"),items=catalog.getJSONArray("items");
            for(int i=0;i<files.length();i++){
                JSONArray f=files.getJSONArray(i);
                if(!owner.equals(f.getString(1))||!wb.equalsIgnoreCase(f.getString(2)))continue;
                JSONArray page=catalog.getJSONArray("pages").getJSONArray(f.getInt(0));
                String hostname=catalog.getJSONArray("departments").getJSONArray(page.getInt(0)).getString(0)+".dgut.edu.cn";
                if(!hostname.equalsIgnoreCase(url.getHost()))return;
                if(f.getString(3).equals("zip")){
                    host.note("这是整包资料，请返回教学大纲搜索课名，点「查看文件」单独阅读。");return;
                }
                for(int k=0;k<items.length();k++){
                    JSONArray entry=items.getJSONArray(k);
                    if(entry.length()!=4||entry.getInt(1)!=i)continue;
                    if(child==null){child=new OutlineReader(host);child.catalog=catalog;}
                    child.open("read",k);return;
                }
                break;
            }
        }catch(JSONException ignored){}
        host.note("暂未收录这份附件，请返回教学大纲搜索课名。");
    }
    private void unreadable(String cmd,int id,File original){
        dismiss();
        if(host.isDestroyed()||host.isFinishing())return;
        String msg=original==null?"请检查网络，或到学院网站查看附件。":"暂时无法预览这份文档，可以用其他应用打开。";
        AlertDialog.Builder b=alert().setTitle("暂时无法预览").setMessage(msg)
            .setNegativeButton("关闭",null);
        if(original!=null)b.setPositiveButton("其他应用打开",(d,i)->external(original));
        else b.setPositiveButton("重试",(d,i)->open(cmd,id));
        if(cmd.equals("read")&&catalog!=null){
            try{
                int f=catalog.getJSONArray("items").getJSONArray(id).getInt(1);
                int page=catalog.getJSONArray("files").getJSONArray(f).getInt(0);
                b.setNeutralButton("学院网站",(d,i)->open("page",page));
            }catch(JSONException ignored){}
        }
        present(b);
    }
    // The system viewer is offered only when the user explicitly requests it.
    private void external(File out){
        Uri uri=new Uri.Builder().scheme("content").authority(OutlineFile.AUTHORITY).appendPath(out.getName()).build();
        Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,OutlineFile.mime(out.getName().substring(33)))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{host.startActivity(intent);}
        catch(RuntimeException e){host.note("这台设备暂时没有适合打开该文件的应用。");}
    }
}
