package app.guanke.campus;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.io.*;
import java.net.CookieHandler;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Set;
import java.util.concurrent.*;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Public bulletins only. No portal WebView, school session or account data. */
final class NoticeSource {
    private static final int LIMIT=350*1024;
    private static final Pattern DETAIL=Pattern.compile("https://(?:www|jwb)\\.dgut\\.edu\\.cn/info/[0-9]{1,8}/[0-9]{1,12}\\.htm");
    private final ThreadPoolExecutor pool=new ThreadPoolExecutor(2,2,15,TimeUnit.SECONDS,new ArrayBlockingQueue<>(4));
    private final Set<HttpsURLConnection> active=Collections.newSetFromMap(new ConcurrentHashMap<>());
    private final Handler main=new Handler(Looper.getMainLooper());
    private MainActivity host; // Only read or cleared on the main thread.

    NoticeSource(MainActivity host){
        this.host=host;
        pool.allowCoreThreadTimeOut(true);
    }

    static boolean allowed(String url){
        return "https://www.dgut.edu.cn/index/tzgg.htm".equals(url)
            ||"https://jwb.dgut.edu.cn/tzgg/jwtz.htm".equals(url)
            ||url!=null&&DETAIL.matcher(url).matches();
    }

    void command(JSONObject request){
        Object token=request.opt("id"),target=request.opt("url"),open=request.opt("open");
        if(!(token instanceof Integer||token instanceof Long))return;
        long id=((Number)token).longValue();
        if(id<1||id>9007199254740991L)return;
        if(!(target instanceof String)||!allowed((String)target)||open!=null&&!(open instanceof Boolean)){
            reply(id,null);return;
        }
        String url=(String)target;
        if(Boolean.TRUE.equals(open)){
            host.external(Uri.parse(url));return;
        }
        try{
            pool.execute(()->{
                try{reply(id,read(url));}
                catch(IOException|RuntimeException ignored){reply(id,null);}
            });
        }catch(RejectedExecutionException busy){reply(id,null);}
    }

    private void reply(long id,String html){
        if(pool.isShutdown())return;
        // Encode the entire HTML as one JS string literal, preserving line breaks.
        String value=html==null?"\"error\":true":"\"html\":"+JSONObject.quote(html)
            .replace("\u2028","\\u2028").replace("\u2029","\\u2029");
        String payload="{\"id\":"+id+","+value+"}";
        main.post(()->{if(host!=null)host.noticeResult(payload);});
    }

    private String read(String url)throws IOException{
        // WebView cookies are separate. Fail closed if a process-wide HTTP cookie jar is installed.
        if(CookieHandler.getDefault()!=null)throw new IOException();
        long deadline=SystemClock.elapsedRealtime()+10000;
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        active.add(c);
        try{
            if(pool.isShutdown())throw new InterruptedIOException();
            c.setRequestMethod("GET");c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(4000);c.setReadTimeout(5000);
            c.setRequestProperty("Accept","text/html");
            c.setRequestProperty("User-Agent","Mozilla/5.0");
            if(c.getResponseCode()!=200||c.getContentLengthLong()>LIMIT)throw new IOException();
            String type=c.getContentType();
            if(type==null||!"text/html".equalsIgnoreCase(type.split(";",2)[0].trim()))throw new IOException();
            try(InputStream in=c.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                byte[] buffer=new byte[8192];
                for(int n;(n=in.read(buffer))!=-1;){
                    if(pool.isShutdown()||SystemClock.elapsedRealtime()>deadline)throw new InterruptedIOException();
                    if(n>LIMIT-bytes.size())throw new IOException();
                    bytes.write(buffer,0,n);
                }
                if(bytes.size()==0)throw new IOException();
                return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
            }
        }finally{active.remove(c);c.disconnect();}
    }

    void dispose(){
        host=null;main.removeCallbacksAndMessages(null);pool.shutdownNow();
        // TLS disconnect may block. Never wait for it during navigation or teardown.
        if(!active.isEmpty())CompletableFuture.runAsync(()->{
            for(HttpsURLConnection c:active)try{c.disconnect();}catch(RuntimeException ignored){}
        });
    }
}
