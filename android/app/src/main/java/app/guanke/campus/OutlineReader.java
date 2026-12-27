package app.guanke.campus;

import android.app.AlertDialog;
import android.content.*;
import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.zip.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import org.xmlpull.v1.XmlPullParser;

/** The bridge accepts indices, never a URL, a path, or a student's search terms. */
final class OutlineReader {
    private final MainActivity host;
    private final ExecutorService queue=Executors.newSingleThreadExecutor();
    private JSONObject catalog;
    private AlertDialog dialog;
    private volatile int generation;
    private volatile HttpsURLConnection connection;
    OutlineReader(MainActivity activity){host=activity;}
    private boolean alive(int seq){return generation==seq && !host.isDestroyed() && !host.isFinishing();}
    void dispose(){
        generation++;
        if(dialog!=null)dialog.dismiss();
        queue.shutdownNow();
    }
    private void stop(){
        generation++;
        HttpsURLConnection c=connection;
        if(c!=null)new Thread(c::disconnect,"Close outline").start();
    }
    private void dismiss(){if(dialog!=null){dialog.dismiss();dialog=null;}}
    void open(String message){
        if(message==null || message.length()>128 || host.isFinishing() || host.isDestroyed())return;
        final String cmd;final int id;
        try {
            JSONObject obj=new JSONObject(message);
            cmd=obj.getString("cmd");id=obj.getInt("id");
            if(!cmd.matches("department|page|read") || id<0)return;
        }catch(JSONException e){return;}
        stop();dismiss();
        int seq=generation;
        if(cmd.equals("read")){
            ProgressBar wait=new ProgressBar(host);wait.setPadding(40,40,40,40);
            dialog=new AlertDialog.Builder(host).setTitle("正在读取学院资料").setView(wait)
                .setNegativeButton("取消",(d,i)->stop()).setOnCancelListener(d->stop()).show();
        }
        queue.execute(()->{
            try{fetch(seq,cmd,id);}
            catch(Exception e){
                host.runOnUiThread(()->{if(alive(seq)){
                    dismiss();host.note("学院文件暂时无法读取，请检查网络或打开学院原页。");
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
                host.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(source)).addCategory(Intent.CATEGORY_BROWSABLE));
            }catch(RuntimeException e){host.note("请先安装支持 HTTPS 的浏览器。");}});
            return;
        }
        String wb=file.getString(2);
        int owner=file.getInt(1);
        check(owner>0 && wb.matches("[0-9A-F]{32}"));
        boolean archive=file.getString(3).equals("zip");
        String ext=archive?entry.getString(4):file.getString(3);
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
        OutlineDocument.validate(bytes,ext);
        File dir=OutlineFile.directory(host);
        check(dir.isDirectory()||dir.mkdirs());
        File[] previous=dir.listFiles();
        if(previous!=null)for(File f:previous)if(f.getName().matches(OutlineFile.NAME) &&
            f.lastModified()<System.currentTimeMillis()-3600000L)f.delete();
        File out=new File(dir,UUID.randomUUID().toString().replace("-","")+"."+ext);
        try(FileOutputStream os=new FileOutputStream(out)){os.write(bytes);}
        String title=entry.getString(0);
        String text=ext.equals("docx")?extractText(out):"";
        host.runOnUiThread(()->{
            if(!alive(seq))return;
            dismiss();
            if(ext.equals("pdf"))new Pages(seq,out,title).show();
            else if(!text.isEmpty())preview(out,title,text);
            else external(out);
        });
    }
    // A bounded text preview for Word documents; retain the original for system readers.
    private static String extractText(File file){
        try(ZipFile zip=new ZipFile(file)){
            ZipEntry doc=zip.getEntry("word/document.xml");
            if(doc==null || doc.getSize()<=0 || doc.getSize()>4194304)return "";
            try(InputStream in=zip.getInputStream(doc)){
                byte[] xml=OutlineDocument.load(in,4194304);
                XmlPullParser p=android.util.Xml.newPullParser();
                p.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);
                p.setInput(new ByteArrayInputStream(xml),null);
                StringBuilder buf=new StringBuilder();
                for(int event=p.next();event!=XmlPullParser.END_DOCUMENT && buf.length()<100000;event=p.next()){
                    if(event==XmlPullParser.START_TAG && "t".equals(p.getName()))buf.append(p.nextText());
                    if(event==XmlPullParser.END_TAG && "p".equals(p.getName()))buf.append('\n');
                }
                return buf.toString().trim()+(buf.length()>=100000?"\n…请用其他应用查看完整文件。":"");
            }
        }catch(Exception ignored){return "";}
    }
    private void external(File out){
        Uri uri=new Uri.Builder().scheme("content").authority(OutlineFile.AUTHORITY).appendPath(out.getName()).build();
        Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,OutlineFile.mime(out.getName().substring(33)))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{host.startActivity(intent);}
        catch(RuntimeException e){host.note("请安装支持此格式的阅读器，或打开学院原页。");}
    }
    private void preview(File original,String title,String text){
        TextView body=new TextView(host);body.setText(text);body.setTextSize(16);
        body.setTextIsSelectable(true);body.setLineSpacing(8,1.1f);body.setPadding(44,24,44,24);
        ScrollView scroll=new ScrollView(host);scroll.addView(body);
        dialog=new AlertDialog.Builder(host).setTitle(title+" · 文字预览").setView(scroll)
            .setNegativeButton("完成",null).setPositiveButton("打开原件",(d,i)->external(original)).show();
    }
    private final class Pages {
        final int seq;
        final File file;
        final String title;
        final ImageView image=new ImageView(host);
        final ScrollView scroll=new ScrollView(host);
        final Button prev=new Button(host),next=new Button(host);
        int serial,index;
        boolean closed;
        Pages(int seq,File f,String title){this.seq=seq;file=f;this.title=title;}
        void show(){
            LinearLayout panel=new LinearLayout(host);panel.setOrientation(LinearLayout.VERTICAL);
            image.setAdjustViewBounds(true);image.setScaleType(ImageView.ScaleType.FIT_START);
            scroll.addView(image,new FrameLayout.LayoutParams(-1,-2));
            panel.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
            LinearLayout controls=new LinearLayout(host);panel.addView(controls);
            Button open=new Button(host);open.setText("打开原件");open.setOnClickListener(v->external(file));
            prev.setText("上一页");next.setText("下一页");prev.setOnClickListener(v->draw(index-1));next.setOnClickListener(v->draw(index+1));
            for(Button b:new Button[]{prev,open,next})controls.addView(b,new LinearLayout.LayoutParams(0,-2,1));
            dialog=new AlertDialog.Builder(host).setTitle(title).setView(panel).setNegativeButton("完成",null).show();
            dialog.setOnDismissListener(d->{closed=true;image.setImageDrawable(null);});
            dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT,(int)(host.getResources().getDisplayMetrics().heightPixels*.86));
            draw(0);
        }
        void draw(int number){
            prev.setEnabled(false);next.setEnabled(false);int stamp=++serial;
            int width=Math.min(1800,host.getResources().getDisplayMetrics().widthPixels);
            queue.execute(()->{
                try(ParcelFileDescriptor fd=ParcelFileDescriptor.open(file,ParcelFileDescriptor.MODE_READ_ONLY);
                    PdfRenderer pdf=new PdfRenderer(fd);
                    PdfRenderer.Page page=pdf.openPage(number)){
                    int count=pdf.getPageCount();
                    float scale=Math.min(width/(float)page.getWidth(),2640f/page.getHeight());
                    Bitmap bitmap=Bitmap.createBitmap(Math.max(1,(int)(page.getWidth()*scale)),
                        Math.max(1,(int)(page.getHeight()*scale)),Bitmap.Config.ARGB_8888);
                    bitmap.eraseColor(Color.WHITE);
                    page.render(bitmap,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    host.runOnUiThread(()->{
                        if(closed||!alive(seq)||stamp!=serial)return;
                        index=number;
                        String position="第 "+(index+1)+" / "+count+" 页";
                        dialog.setTitle(title+" · "+position);
                        image.setContentDescription(title+" "+position);image.setImageBitmap(bitmap);scroll.scrollTo(0,0);
                        prev.setEnabled(number>0);next.setEnabled(number+1<count);
                    });
                }catch(Exception e){host.runOnUiThread(()->{if(!closed&&alive(seq)){dismiss();external(file);}});}
            });
        }
    }
}
