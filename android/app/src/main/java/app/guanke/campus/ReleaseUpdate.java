package app.guanke.campus;

import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** No campus cookies, device identifiers or timetable data are sent here. */
final class ReleaseUpdate {
    private static final String REPO="https://github.com/spark-official701/Guanke";
    private static final String API="https://api.github.com/repos/spark-official701/Guanke/releases/latest";
    private static final int MAX_SIZE=33554432;
    private final MainActivity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private boolean busy;
    private volatile boolean stopped;
    private volatile HttpsURLConnection connection;
    ReleaseUpdate(MainActivity a){activity=a;}
    void dispose(){
        stopped=true;worker.shutdownNow();
        HttpsURLConnection c=connection;
        if(c!=null)new Thread(c::disconnect,"GuankeUpdateClose").start();
    }
    private static String hex(byte[] bytes){
        final char[] digits="0123456789abcdef".toCharArray();
        StringBuilder text=new StringBuilder(bytes.length*2);
        for(byte b:bytes)text.append(digits[(b&255)>>>4]).append(digits[b&15]);
        return text.toString();
    }
    private static final class HttpFailure extends IOException {
        final int code;
        HttpFailure(int code){this.code=code;}
    }
    private void read(String initial,OutputStream dst,int bound)throws IOException{
        URL url=new URL(initial);
        for(int hops=0;hops<5&&!stopped;hops++){
            String host=url.getHost().toLowerCase(Locale.ROOT);
            if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null||
               (url.getPort()!=-1&&url.getPort()!=443))throw new IOException("scheme");
            if(API.equals(initial)?!"api.github.com".equals(host):
                !Arrays.asList("github.com","release-assets.githubusercontent.com","objects.githubusercontent.com","github-releases.githubusercontent.com").contains(host))
                throw new IOException("host");
            HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
            connection=c;
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(11000);c.setReadTimeout(API.equals(initial)?17000:35000);
            c.setRequestProperty("Cache-Control","no-cache");
            c.setUseCaches(false);c.setRequestProperty("User-Agent","Guanke-Release-Check");
            c.setRequestProperty("Accept",API.equals(initial)?"application/vnd.github+json":"application/octet-stream");
            try{
                int status=c.getResponseCode();
                if(status==301||status==302||status==303||status==307||status==308){
                    String location=c.getHeaderField("Location");
                    if(location==null)throw new IOException("redirect");
                    url=new URL(url,location);continue;
                }
                if(status!=200)throw new HttpFailure(status);
                if(c.getContentLengthLong()>bound)throw new IOException("response");
                try(InputStream in=new BufferedInputStream(c.getInputStream())){
                    int size=0;byte[] bytes=new byte[16384];
                    for(int n;(n=in.read(bytes))!=-1;){
                        if(stopped||n>bound-size)throw new IOException("size");
                        dst.write(bytes,0,n);size+=n;
                    }
                    return;
                }
            }finally{c.disconnect();connection=null;}
        }
        throw new IOException("redirect limit");
    }
    private JSONObject latest()throws Exception{
        ByteArrayOutputStream data=new ByteArrayOutputStream();
        read(API,data,262144);
        JSONObject obj=new JSONObject(data.toString(StandardCharsets.UTF_8.name()));
        if(obj.getBoolean("draft")||obj.getBoolean("prerelease"))throw new IOException("pre-release");
        JSONArray allowed=new JSONArray(),assets=obj.getJSONArray("assets");
        // Forward only the release version, asset names and integrity metadata.
        for(int i=0;i<assets.length();i++){
            JSONObject asset=assets.getJSONObject(i);
            if(asset.optString("name").endsWith("-android.apk"))
                allowed.put(new JSONObject(asset,new String[]{"name","size","state","browser_download_url","digest"}));
        }
        JSONObject out=new JSONObject(obj,new String[]{"tag_name","draft","prerelease"});
        return out.put("assets",allowed);
    }
    private static Signature[] signers(PackageInfo p){
        if(Build.VERSION.SDK_INT>=28){
            if(p.signingInfo==null)return null;
            return p.signingInfo.getApkContentsSigners();
        }
        return p.signatures;
    }
    private boolean samePublisher(File apk,String version)throws Exception{
        PackageManager pm=activity.getPackageManager();
        int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo installed=pm.getPackageInfo(activity.getPackageName(),flags);
        PackageInfo next=pm.getPackageArchiveInfo(apk.getAbsolutePath(),flags);
        if(next==null||!installed.packageName.equals(next.packageName)||!version.equals(next.versionName))return false;
        long before=Build.VERSION.SDK_INT>=28?installed.getLongVersionCode():installed.versionCode;
        long after=Build.VERSION.SDK_INT>=28?next.getLongVersionCode():next.versionCode;
        Signature[] a=signers(installed),b=signers(next);
        return after>before&&a!=null&&a.length>0&&b!=null&&a.length==b.length&&
            new HashSet<>(Arrays.asList(a)).equals(new HashSet<>(Arrays.asList(b)));
    }
    private String download(JSONObject cfg)throws Exception{
        String v=cfg.getString("v"),hash=cfg.getString("hash");int size=cfg.getInt("size");
        if(!v.matches("[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}")||!hash.matches("[0-9a-f]{64}")||size<10000||size>MAX_SIZE)return "verify";
        String path=REPO+"/releases/download/v"+v+"/Guanke-"+v+"-android.apk";
        JSONObject release=latest();
        JSONArray assets=release.getJSONArray("assets");
        boolean match=false;
        if(("v"+v).equals(release.getString("tag_name")))for(int i=0;i<assets.length();i++){
            JSONObject a=assets.getJSONObject(i);
            if(path.equals(a.optString("browser_download_url"))&&("sha256:"+hash).equals(a.optString("digest"))&&
               "uploaded".equals(a.optString("state"))&&size==a.optLong("size"))match=true;
        }
        if(!match)return "verify";
        File file=File.createTempFile("upgrade-",".apk",activity.getCacheDir());
        try{
            MessageDigest digest=MessageDigest.getInstance("SHA-256");
            try(OutputStream out=new java.security.DigestOutputStream(new FileOutputStream(file),digest)){
                read(path,out,size);
            }
            if(size!=file.length()||!hex(digest.digest()).equals(hash))return "verify";
            if(!samePublisher(file,v))return "signature";
            if(stopped||!file.renameTo(UpdateFile.ready(activity)))return "error";
            return "ready";
        }finally{if(file.exists())file.delete();}
    }
    void command(String raw){
        if(stopped||raw==null||raw.length()>600)return;
        try{
            JSONObject cfg=new JSONObject(raw);String cmd=cfg.optString("cmd");
            if("releases".equals(cmd)){
                activity.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(REPO+"/releases/latest")));
                return;
            }
            if(!("download".equals(cmd)||"check".equals(cmd)))return;
            final int job=cfg.optInt("id");
            if(busy){activity.releaseResult(new JSONObject().put("type","busy").put("id",job));return;}
            busy=true;
            worker.execute(()->{
                JSONObject reply=new JSONObject();
                try{
                    if("check".equals(cmd))reply.put("release",latest()).put("type","metadata");
                    else reply.put("type",download(cfg));
                }catch(Exception failure){
                    int status=failure instanceof HttpFailure?((HttpFailure)failure).code:0;
                    String reason=failure instanceof java.net.SocketTimeoutException?"timeout":
                        status==403||status==429?"limited":status==404&&"check".equals(cmd)?"missing":"error";
                    try{reply.put("type",reason);}catch(JSONException ignored){}
                }
                activity.runOnUiThread(()->{
                    busy=false;
                    if(stopped||activity.isDestroyed()||activity.isFinishing())return;
                    String type=reply.optString("type","error");
                    if("ready".equals(type)){
                        try{
                            if(!activity.hasWindowFocus())throw new IllegalStateException("not foreground");
                            Intent start=new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.URI,UpdateFile.MIME);
                            start.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            start.setClipData(ClipData.newRawUri("Guanke",UpdateFile.URI));
                            activity.startActivity(start);
                        }catch(Exception unavailable){type="installer";}
                    }
                    try{activity.releaseResult(reply.put("type",type).put("id",job));}catch(JSONException ignored){}
                });
            });
        }catch(Exception ignored){activity.note("应用更新服务暂不可用。");}
    }
}
