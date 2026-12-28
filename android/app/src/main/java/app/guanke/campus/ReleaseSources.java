package app.guanke.campus;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** Public release endpoints only. No URLs supplied by the UI or release JSON
 * are followed. Only the small manifests may overlap, never package transfers. */
final class ReleaseSources {
    static final String REPO="https://github.com/spark-official701/Guanke";
    private static final String API="https://api.github.com/repos/spark-official701/Guanke/releases/";
    private static final String PAGES="https://spark-official701.github.io/Guanke/";
    private static final String MIRROR_PATH="/Liu1Jiahua2/guanke-updates-test/";
    private static final String MIRROR="https://gitee.com"+MIRROR_PATH;
    private static final String CN_LIST=MIRROR_PATH+"raw/master/latest.json";
    static final int GITEE=3;
    private static final String[] METADATA={API+"latest",PAGES+"latest.json",
        "https://raw.githubusercontent.com/spark-official701/Guanke/main/docs/latest.json",
        "https://gitee.com"+CN_LIST};
    private static final Set<String> ASSET_HOSTS=new HashSet<>(Arrays.asList(
        "release-assets.githubusercontent.com","objects.githubusercontent.com","github-releases.githubusercontent.com"));
    private static final Pattern VERSION=Pattern.compile("(?:0|[1-9][0-9]{0,3})(?:\\.(?:0|[1-9][0-9]{0,3})){2}");
    private static final int MAX_SIZE=33554432,MAX_JSON=262144;
    private static final long CHECK_MS=13500;
    private static final long COMPARE_MS=3300;
    private final Set<HttpsURLConnection> open=Collections.newSetFromMap(new ConcurrentHashMap<>());
    private final ThreadPoolExecutor readers=new ThreadPoolExecutor(3,3,15,TimeUnit.SECONDS,
        new LinkedBlockingQueue<>(),r->new Thread(r,"GuankeReleaseRead"));
    private volatile boolean closed;
    // Download attempts share one deadline on ReleaseUpdate's serial worker.
    private long transferEnd;
    private int attempts;

    ReleaseSources(){readers.allowCoreThreadTimeOut(true);}
    static long now(){return TimeUnit.NANOSECONDS.toMillis(System.nanoTime());}
    static boolean version(String v){return v!=null&&VERSION.matcher(v).matches();}
    static int compare(String a,String b){
        String[] x=a.split("\\."),y=b.split("\\.");
        for(int i=0;i<3;i++){
            int order=Integer.compare(Integer.parseInt(x[i]),Integer.parseInt(y[i]));
            if(order!=0)return order;
        }
        return 0;
    }
    static final class Invalid extends IOException {}
    static final class HttpFailure extends IOException {
        final int code;
        HttpFailure(int code){this.code=code;}
    }
    private static long number(JSONObject data,String key)throws Invalid{
        Object v=data.opt(key);
        if(!(v instanceof Integer||v instanceof Long))throw new Invalid();
        long n=((Number)v).longValue();
        if(n<1||n>9007199254740991L)throw new Invalid();
        return n;
    }
    static final class Target {
        final String v,hash,name;
        final int size;
        final long assetId;
        Target(String version,String sha,long bytes,long id)throws Invalid{
            if(!ReleaseSources.version(version)||!sha.matches("[0-9a-f]{64}")||bytes<10000||bytes>MAX_SIZE)throw new Invalid();
            v=version;hash=sha;size=(int)bytes;assetId=id;
            name="Guanke-"+v+"-android.apk";
        }
        static Target requested(JSONObject input)throws Invalid{
            return new Target(input.optString("v",""),input.optString("hash",""),number(input,"size"),
                input.has("assetId")?number(input,"assetId"):0);
        }
        boolean matches(Target other){
            return other!=null&&v.equals(other.v)&&hash.equals(other.hash)&&size==other.size&&
                (assetId==0||assetId==other.assetId);
        }
        String[] routes(){
            return new String[]{REPO+"/releases/download/v"+v+"/"+name,
                API+"assets/"+assetId,PAGES+"files/"+name,
                MIRROR+"releases/download/v"+v+"/"+name};
        }
    }
    static final class Release {
        final int source;
        final String v;
        final Target apk;
        final JSONObject clean;
        Release(int source,JSONObject data)throws Exception{
            this.source=source;
            if(!Boolean.FALSE.equals(data.opt("draft"))||!Boolean.FALSE.equals(data.opt("prerelease")))throw new Invalid();
            String tag=data.optString("tag_name","");
            if(!tag.startsWith("v")||!version(tag.substring(1)))throw new Invalid();
            v=tag.substring(1);
            clean=new JSONObject().put("id",number(data,"id")).put("tag_name",tag)
                .put("draft",false).put("prerelease",false);
            Object notes=data.opt("body");
            if(notes instanceof String&&((String)notes).length()<=12000)clean.put("body",notes);
            if(source!=0||data.has("published_at")){
                String published=data.optString("published_at","");
                if(published.length()>40)throw new Invalid();
                Instant.parse(published);
                clean.put("published_at",published);
            }
            JSONArray all=data.getJSONArray("assets"),assets=new JSONArray();
            Target selected=null;
            String name="Guanke-"+v+"-android.apk";
            for(int i=0;i<all.length();i++){
                JSONObject raw=all.getJSONObject(i);
                if(!name.equals(raw.opt("name")))continue;
                if("new".equals(raw.opt("state"))||"open".equals(raw.opt("state")))continue;
                String digest=raw.optString("digest","");
                if(selected!=null||!"uploaded".equals(raw.opt("state"))||!digest.startsWith("sha256:"))throw new Invalid();
                selected=new Target(v,digest.substring(7),number(raw,"size"),number(raw,"id"));
                String url=selected.routes()[0];
                if(!url.equals(raw.opt("browser_download_url")))throw new Invalid();
                assets.put(new JSONObject().put("id",selected.assetId).put("name",selected.name)
                    .put("size",selected.size).put("digest",digest).put("state","uploaded").put("browser_download_url",url));
            }
            // A newly published release may still be waiting for the Android file.
            apk=selected;clean.put("assets",assets);
        }
    }

    private void disconnectPending(){
        HttpsURLConnection[] active=open.toArray(new HttpsURLConnection[0]);
        if(active.length==0)return;
        // Some TLS implementations block in disconnect(). Never run that on
        // the UI thread or hold up a successful reply waiting for a loser.
        new Thread(()->{
            for(HttpsURLConnection c:active)try{c.disconnect();}catch(RuntimeException ignored){}
        },"GuankeReleaseClose").start();
    }
    void close(){
        closed=true;readers.shutdownNow();disconnectPending();
    }
    private int remaining(long deadline)throws IOException{
        if(closed||Thread.currentThread().isInterrupted())throw new InterruptedIOException();
        long ms=deadline-now();
        if(ms<=0)throw new SocketTimeoutException();
        return (int)Math.min(ms,Integer.MAX_VALUE);
    }
    private static boolean redirect(int status){
        return status==301||status==302||status==303||status==307||status==308;
    }
    static boolean allowed(URI next,URI first,boolean metadata){
        String host=next.getHost();
        if(!"https".equalsIgnoreCase(next.getScheme())||host==null||next.getRawUserInfo()!=null||
            next.getRawFragment()!=null||(next.getPort()!=-1&&next.getPort()!=443))return false;
        if(first.equals(next)){
            if(metadata)return Arrays.asList(METADATA).contains(first.toASCIIString());
            String url=first.toASCIIString();
            return url.startsWith(REPO+"/releases/download/v")||url.startsWith(API+"assets/")||
                url.startsWith(PAGES+"files/")||url.startsWith(MIRROR+"releases/download/v");
        }
        // The public mirror delegates the exact file to its own content host.
        // Its temporary query strings are never stored in preferences or logs.
        if(metadata)return METADATA[GITEE].equals(first.toASCIIString())&&
            "raw.giteeusercontent.com".equalsIgnoreCase(host)&&CN_LIST.equals(next.getRawPath());
        if(first.toASCIIString().startsWith(MIRROR+"releases/download/v")){
            String name=first.getRawPath().substring(first.getRawPath().lastIndexOf('/')+1);
            String path=next.getRawPath();
            if("gitee.com".equalsIgnoreCase(host)){
                String prefix=MIRROR_PATH+"attach_files/",suffix="/download/"+name;
                return path.startsWith(prefix)&&path.endsWith(suffix)&&path.length()>prefix.length()+suffix.length()&&
                    path.substring(prefix.length(),path.length()-suffix.length()).matches("[0-9]{1,20}");
            }
            return "foruda.gitee.com".equalsIgnoreCase(host)&&path.startsWith("/attach_file/")&&
                !path.contains("..")&&!path.toLowerCase(Locale.ROOT).contains("%2e");
        }
        if(!("github.com".equals(first.getHost())||"api.github.com".equals(first.getHost())))return false;
        return ASSET_HOSTS.contains(host.toLowerCase(Locale.ROOT))&&next.getRawPath().startsWith("/github-production-release-asset");
    }
    private void read(String initial,OutputStream out,int bound,boolean metadata,long deadline)throws IOException{
        URI first=URI.create(initial),target=first;
        for(int hops=0;hops<5;hops++){
            if(!allowed(target,first,metadata))throw new IOException("destination");
            int left=remaining(deadline);
            HttpsURLConnection c=(HttpsURLConnection)target.toURL().openConnection();
            open.add(c);
            try{
                remaining(deadline);
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(Math.min(left,metadata?4600:6500));
                c.setReadTimeout(Math.min(left,metadata?5900:13500));
                c.setUseCaches(false);
                c.setRequestProperty("Cache-Control","no-cache");
                c.setRequestProperty("Accept-Encoding","identity");
                c.setRequestProperty("User-Agent","Guanke-Release-Check");
                c.setRequestProperty("Accept",metadata?(initial.equals(METADATA[0])?"application/vnd.github+json":"application/json, text/plain"):"application/octet-stream");
                int status=c.getResponseCode();
                if(redirect(status)){
                    String location=c.getHeaderField("Location");
                    if(location==null||location.isEmpty())throw new IOException("redirect");
                    try{target=target.resolve(location);}catch(IllegalArgumentException bad){throw new IOException("redirect");}
                    continue;
                }
                if(status!=200)throw new HttpFailure(status);
                long length=c.getContentLengthLong();
                String mime=c.getContentType();
                if(mime!=null){
                    mime=mime.toLowerCase(Locale.ROOT);
                    if(mime.contains("html")||!metadata&&(mime.startsWith("text/")||mime.contains("json")))throw new Invalid();
                }
                if(length>bound||(!metadata&&length>=0&&length!=bound))throw new Invalid();
                int total=0;
                try(InputStream in=new BufferedInputStream(c.getInputStream())){
                    if(!metadata){
                        // Reject an HTML error page even if it is served as an APK.
                        in.mark(4);
                        if(in.read()!='P'||in.read()!='K'||in.read()!=3||in.read()!=4)throw new Invalid();
                        in.reset();
                    }
                    byte[] bytes=new byte[16384];
                    for(int n;(n=in.read(bytes))!=-1;){
                        remaining(deadline);
                        if(n>bound-total)throw new Invalid();
                        out.write(bytes,0,n);total+=n;
                    }
                }
                if(total==0||length>=0&&length!=total||!metadata&&total!=bound)throw new Invalid();
                return;
            }finally{open.remove(c);c.disconnect();}
        }
        throw new IOException("redirect limit");
    }

    private Release readRelease(int source,long deadline)throws Exception{
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        read(METADATA[source],bytes,MAX_JSON,true,deadline);
        return new Release(source,new JSONObject(bytes.toString(StandardCharsets.UTF_8.name())));
    }
    private static boolean upgrade(Release item,String installed){
        return item.apk!=null&&(!version(installed)||compare(item.v,installed)>0);
    }
    private static boolean preferred(Release a,Release b,String installed){
        if(b==null)return true;
        // A higher tag still waiting for its APK must not hide an available
        // upgrade. If there is no upgrade, keep the newest publication state.
        boolean ready=upgrade(a,installed);
        if(ready!=upgrade(b,installed))return ready;
        int order=compare(a.v,b.v);
        if(order!=0)return order>0;
        if((a.apk!=null)!=(b.apk!=null))return a.apk!=null;
        return a.source==GITEE||a.source==0&&b.source!=GITEE;
    }
    Release latest(int preferredBackup,Target expected,String installed)throws Exception{
        long end=now()+CHECK_MS,next=0;
        int[] order=preferredBackup==2?new int[]{GITEE,0,2,1}:new int[]{GITEE,0,1,2};
        CompletionService<Release> ready=new ExecutorCompletionService<>(readers);
        List<Future<Release>> jobs=new ArrayList<>(order.length);
        Release best=null;
        int pending=0;
        boolean mismatch=false;
        Exception failure=null;
        try{
            while(true){
                long time=now();
                if(best!=null&&(time>=end||pending==0&&jobs.size()==order.length)){
                    // The UI identifies a lagging snapshot by its origin. A
                    // stale API result would otherwise look authoritative.
                    if(best.source==0&&version(installed)&&compare(best.v,installed)<0)throw new Invalid();
                    return best;
                }
                if(pending==0&&jobs.size()==order.length){
                    if(mismatch)throw new Invalid();
                    throw failure!=null?failure:new IOException("manifest");
                }
                if(best==null)remaining(end);
                if(jobs.size()<order.length&&(pending==0||time>=next)){
                    int source=order[jobs.size()];
                    final long deadline=end;
                    jobs.add(ready.submit(()->readRelease(source,deadline)));
                    pending++;
                    next=time+(best!=null?350:source==GITEE?1800:1150);
                    continue;
                }
                // No interval timer. Wake only for completion, a slow-route
                // hedge, or the common deadline (which also bounds slow DNS).
                long until=jobs.size()<order.length?Math.min(next,end):end;
                Future<Release> f=ready.poll(Math.max(1,until-time),TimeUnit.MILLISECONDS);
                if(f==null)continue;
                pending--;
                try{
                    Release result=f.get();
                    if(expected!=null){
                        if(expected.matches(result.apk))return result;
                        mismatch=true;next=0;continue;
                    }
                    boolean usable=upgrade(result,installed);
                    boolean first=best==null;
                    if(preferred(result,best,installed))best=result;
                    // Preserve the fast path for an available mirror update or
                    // a first successful GitHub response after a failed mirror.
                    if(usable&&(result.source==GITEE||first&&(result.source==0||pending==0)))return best;
                    // A stale response from any endpoint must not prevent the
                    // other snapshots from starting. All share one comparison
                    // window, never a fresh timeout for each response.
                    if(usable||result.v.equals(installed))end=Math.min(end,now()+COMPARE_MS);
                    next=0;
                }catch(ExecutionException failed){
                    Throwable reason=failed.getCause();
                    if(reason instanceof Exception&&(f==jobs.get(0)||failure==null))failure=(Exception)reason;
                    next=0;
                }
            }
        }finally{
            for(Future<Release> job:jobs)job.cancel(true);
            disconnectPending();
        }
    }
    void fetch(Target apk,int route,OutputStream dst,long deadline)throws IOException{
        if(apk.assetId<=0)throw new Invalid();
        String[] paths=apk.routes();
        if(deadline!=transferEnd){transferEnd=deadline;attempts=0;}
        // Reserve time for every untried source. An early failure leaves its
        // unused time to subsequent attempts, including the entire last slot.
        long start=now();
        int remainingRoutes=Math.max(1,paths.length-attempts++);
        long routeEnd=Math.min(deadline,start+Math.max(1,(deadline-start)/remainingRoutes));
        read(paths[route],dst,apk.size,false,routeEnd);
    }
}
