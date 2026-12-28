package app.guanke.campus;

import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import java.io.*;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** No campus cookies, device identifiers or timetable data are sent here. */
final class ReleaseUpdate {
    private final MainActivity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final ReleaseSources sources=new ReleaseSources();
    private boolean busy;
    private volatile boolean stopped;
    ReleaseUpdate(MainActivity a){activity=a;}
    void dispose(){
        stopped=true;worker.shutdownNow();sources.close();
    }
    // Store only route indices. No account, URL tokens or package data.
    private SharedPreferences routes(){return activity.getSharedPreferences("release-routes",Context.MODE_PRIVATE);}
    private ReleaseSources.Release latest(ReleaseSources.Target expected)throws Exception{
        String installed=activity.getPackageManager().getPackageInfo(activity.getPackageName(),0).versionName;
        ReleaseSources.Release release=sources.latest(routes().getInt("backup",1),expected,installed);
        if(release.source==1||release.source==2)routes().edit().putInt("backup",release.source).apply();
        return release;
    }
    private static String hex(byte[] bytes){
        final char[] digits="0123456789abcdef".toCharArray();
        StringBuilder text=new StringBuilder(bytes.length*2);
        for(byte b:bytes)text.append(digits[(b&255)>>>4]).append(digits[b&15]);
        return text.toString();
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
        if(!ReleaseSources.version(installed.versionName)||ReleaseSources.compare(version,installed.versionName)<=0)return false;
        long before=Build.VERSION.SDK_INT>=28?installed.getLongVersionCode():installed.versionCode;
        long after=Build.VERSION.SDK_INT>=28?next.getLongVersionCode():next.versionCode;
        Signature[] a=signers(installed),b=signers(next);
        return after>before&&a!=null&&a.length>0&&b!=null&&a.length==b.length&&
            new HashSet<>(Arrays.asList(a)).equals(new HashSet<>(Arrays.asList(b)));
    }
    private String download(JSONObject cfg)throws Exception{
        ReleaseSources.Target requested=ReleaseSources.Target.requested(cfg);
        // Always re-check the live release, even for a previously cached
        // download offer. The UI can never choose a URL or a different hash.
        ReleaseSources.Release metadata=latest(requested);
        ReleaseSources.Target apk=metadata.apk;
        if(!requested.matches(apk))return "verify";
        int last=routes().getInt("apk",0);
        Set<Integer> order=new LinkedHashSet<>();
        order.add(ReleaseSources.GITEE);
        if(last>=0&&last<=2)order.add(last);
        order.add(0);
        if(metadata.source==1)order.add(2);
        order.add(1);order.add(2);
        long end=ReleaseSources.now()+145000;
        boolean invalid=false;
        IOException failure=null;
        for(int route:order){
            if(stopped)return "error";
            if(ReleaseSources.now()>=end)return "timeout";
            // One file, one digest, one source at a time. A partial transfer
            // is discarded before opening the following connection.
            File file=File.createTempFile("upgrade-",".apk",activity.getCacheDir());
            try{
                MessageDigest digest=MessageDigest.getInstance("SHA-256");
                try(OutputStream out=new java.security.DigestOutputStream(new FileOutputStream(file),digest)){
                    sources.fetch(apk,route,out,end);
                }catch(ReleaseSources.Invalid bad){
                    invalid=true;continue;
                }catch(IOException error){
                    failure=error;continue;
                }
                if(file.length()!=apk.size||!hex(digest.digest()).equals(apk.hash)){
                    invalid=true;continue;
                }
                if(!samePublisher(file,apk.v))return "signature";
                if(stopped)return "error";
                // Publish only the fully verified file. A previous successful
                // download must not block a retry or expose a partial write.
                Files.move(file.toPath(),UpdateFile.ready(activity).toPath(),
                    StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
                routes().edit().putInt("apk",route).apply();
                return "ready";
            }finally{if(file.exists())file.delete();}
        }
        if(invalid)return "verify";
        if(failure!=null)throw failure;
        return "error";
    }
    void command(String raw){
        if(stopped||raw==null||raw.length()>600)return;
        try{
            JSONObject cfg=new JSONObject(raw);String cmd=cfg.optString("cmd");
            String link=null;
            switch(cmd){
                case "releases":link="https://spark-official701.github.io/Guanke/#install";break;
                case "aboutSite":link="https://spark-official701.github.io/Guanke/";break;
                case "aboutGitHub":link="https://github.com/spark-official701/Guanke";break;
                case "aboutGitee":link="https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases";break;
                case "aboutFeedback":link="https://github.com/spark-official701/Guanke/issues";break;
                case "aboutLog":link="https://spark-official701.github.io/Guanke/#log";break;
            }
            if(link!=null){
                activity.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(link)));
                return;
            }
            if(!("download".equals(cmd)||"check".equals(cmd)))return;
            final int job=cfg.optInt("id");
            if(busy){activity.releaseResult(new JSONObject().put("type","busy").put("id",job));return;}
            busy=true;
            worker.execute(()->{
                JSONObject reply=new JSONObject();
                try{
                    if("check".equals(cmd)){
                        ReleaseSources.Release release=latest(null);
                        reply.put("release",release.clean).put("type","metadata")
                            .put("origin",release.source==ReleaseSources.GITEE?"gitee":release.source==0?"github":"snapshot");
                    }
                    else reply.put("type",download(cfg));
                }catch(Exception failure){
                    int status=failure instanceof ReleaseSources.HttpFailure?((ReleaseSources.HttpFailure)failure).code:0;
                    String reason=failure instanceof ReleaseSources.Invalid&&"download".equals(cmd)?"verify":
                        failure instanceof java.net.SocketTimeoutException?"timeout":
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
