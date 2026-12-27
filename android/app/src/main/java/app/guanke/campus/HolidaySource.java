package app.guanke.campus;

import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.*;

/** Anonymous, read-only annual feed. Never shares the school's WebView or cookie manager. */
final class HolidaySource {
    private static final String[] SOURCES={
        "https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/",
        "https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/"
    };
    private static final ExecutorService pool=Executors.newFixedThreadPool(2);
    static void read(MainActivity host,int year,int id){
        if(year<2010||year>2099||id<1)return;
        pool.execute(()->{
            JSONObject answer=new JSONObject();
            try{
                answer.put("type","holidays").put("year",year).put("ticket",id);
                for(String source:SOURCES){
                    if(Thread.currentThread().isInterrupted()||host.isDestroyed())return;
                    try{
                        JSONObject value=fetch(source,year);
                        if(value.optInt("year")==year&&value.optJSONArray("days")!=null){answer.put("data",value);break;}
                    }catch(IOException|RuntimeException|JSONException unavailable){}
                }
            }catch(JSONException ignored){}
            host.plannerResult(answer);
        });
    }
    private static JSONObject fetch(String source,int year)throws IOException,JSONException{
        HttpsURLConnection conn=(HttpsURLConnection)new URL(source+year+".json").openConnection();
        conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
        conn.setConnectTimeout(5500);conn.setReadTimeout(5500);
        conn.setRequestProperty("Accept","application/json");
        try{
            if(conn.getResponseCode()!=200||conn.getContentLengthLong()>49152)throw new IOException();
            try(InputStream in=conn.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){
                    if(bytes.size()+n>49152)throw new IOException();
                    bytes.write(buf,0,n);
                }
                return new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8));
            }
        }finally{conn.disconnect();}
    }
}
