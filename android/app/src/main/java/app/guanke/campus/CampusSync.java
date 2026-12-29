package app.guanke.campus;

import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.SystemClock;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.util.Locale;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Dedicated browser for school pages. It never has a JavascriptInterface.
 * The local coordinator can only open the two public entry points and inspect the
 * expected, already rendered, school views. Authentication belongs to the school.
 */
final class CampusSync {
    interface Listener {void report(String ticket, String quotedReply);}
    // Only sizable packets leave the UI thread. One worker, no polling, no
    // WebView access from the worker and no thread retained between sessions.
    private static final ThreadPoolExecutor REPORTS=new ThreadPoolExecutor(
        0,1,10,TimeUnit.SECONDS,new LinkedBlockingQueue<>());
    private final MainActivity host;
    private final Listener listener;
    private final FrameLayout root;
    private WebView page;
    private LinearLayout layer,toolbar;
    private TextView domain;
    private ProgressBar progress;
    private String ticket="", phase="", javascript;
    private boolean ready, visible, interactive, leaving;
    private int generation,returnsToHTTPS,reading=-1;
    private long readStarted;
    private boolean authRetried,recoverPending,loginTouched,clearing;
    boolean clearingSession(){return clearing;}
    CampusSync(MainActivity h,FrameLayout root,Listener listener){
        this.host=h;this.listener=listener;this.root=root;
        javascript=h.asset("school-sync.js");
    }
    private int dp(int n){return Math.round(host.getResources().getDisplayMetrics().density*n);}
    boolean onScreen(){return visible;}
    void systemSpace(){
        if(layer!=null)layer.setPadding(host.safe.left,host.safe.top,host.safe.right,Math.max(host.safe.bottom,host.keyboardHeight));
    }
    private boolean valid(){return page!=null&&!host.isFinishing()&&!host.isDestroyed();}
    private void emit(String type){
        if(!valid())return;
        try{listener.report(ticket,quoteReport(new JSONObject().put("type",type).put("phase",phase)));}catch(JSONException ignored){}
    }
    private static Uri uri(WebView w){return Uri.parse(w.getUrl()==null?"":w.getUrl());}
    private static boolean school(Uri u){return BaseScreen.campus(u)&&"jwx.dgut.edu.cn".equalsIgnoreCase(u.getHost());}
    static boolean loginRoute(Uri u){
        if(!BaseScreen.campus(u))return false;
        String path=u.getPath()==null?"":u.getPath().toLowerCase(Locale.ROOT);
        String host=u.getHost().toLowerCase(Locale.ROOT);
        return path.contains("login")||path.contains("authserver")||path.contains("oauth")||path.contains("logout")||path.contains("sso/")||
            host.startsWith("auth.")||host.startsWith("sso.")||host.startsWith("cas.");
    }
    private static boolean auth(Uri u){return BaseScreen.campus(u)&&(!school(u)||loginRoute(u));}
    private void loginInteraction(View target){
        if(target!=page||!valid()||!interactive||!visible||loginTouched||"changes".equals(phase))return;
        loginTouched=true;emit("authInteraction");
    }
    private int navigating(){
        // A provisional navigation cancels the old JS callback. Release the
        // coordinator's pending read before pageReady, not on its 5 s watchdog.
        boolean interrupted=reading==generation;
        generation++;reading=-1;ready=false;
        if(interrupted)emit("wait");
        return generation;
    }
    private void open(String url){
        if(!valid())return;
        navigating();page.stopLoading();page.loadUrl(url);
    }
    // Redirect callbacks can be delivered in several orders. Coalesce them
    // and ignore a late cancellation once the trusted page has taken over.
    private boolean promote(WebView v,Uri u,String method){
        String safe=BaseScreen.protectedReturn(u,method);
        if(safe==null)return false;
        if(recoverPending)return true;
        if(returnsToHTTPS>=3){emit("network");return true;}
        returnsToHTTPS++;recoverPending=true;
        final int jump=navigating();
        v.post(()->{if(v!=page)return;recoverPending=false;if(jump==generation)open(safe);});
        return true;
    }
    private void rejected(WebView v){
        if(!valid()||v!=page||leaving||recoverPending)return;
        final int epoch=generation;
        v.postDelayed(()->{
            if(v!=page||epoch!=generation||!valid()||leaving||recoverPending)return;
            if(ready&&school(uri(v))&&!auth(uri(v)))return;
            emit("blocked");
        },500);
    }
    @SuppressLint("SetJavaScriptEnabled")
    private void create(){
        returnsToHTTPS=0;authRetried=false;recoverPending=false;
        layer=new LinearLayout(host);systemSpace();
        layer.setOrientation(LinearLayout.VERTICAL);
        layer.setBackgroundColor(0xfff3f6fd);
        LinearLayout bar=toolbar=new LinearLayout(host);
        boolean dark=host.windowUI()!=null&&host.windowUI().night();
        int link=dark?0xffabd1ff:0xff084ba8;
        bar.setBackground(WindowGlass.bar(bar,dark));
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(9),0,dp(9),0);
        Button close=new Button(host,null,android.R.attr.borderlessButtonStyle);
        close.setText("取消");close.setTextColor(link);close.setTextSize(15);
        close.setBackgroundTintList(null);close.setBackground(new WindowActionGlass(close,dark,false,host.allowMotion()));
        close.setPadding(dp(4),0,dp(4),0);
        close.setOnClickListener(v->cancel());
        domain=new TextView(host);domain.setTextColor(dark?0xffeff4ff:0xff172c47);domain.setTextSize(14);
        domain.setGravity(Gravity.CENTER);
        domain.setText("东莞理工学院\n正在连接教务系统");domain.setMaxLines(2);
        bar.addView(close,new LinearLayout.LayoutParams(dp(70),-1));
        bar.addView(domain,new LinearLayout.LayoutParams(0,-2,1));
        Button reload=new Button(host,null,android.R.attr.borderlessButtonStyle);
        reload.setText("重试");reload.setTextSize(15);reload.setTextColor(link);
        reload.setBackgroundTintList(null);reload.setBackground(new WindowActionGlass(reload,dark,false,host.allowMotion()));
        reload.setPadding(dp(4),0,dp(4),0);
        reload.setOnClickListener(v->{if(valid()){returnsToHTTPS=0;open(BaseScreen.PORTAL);}});
        bar.addView(reload,new LinearLayout.LayoutParams(dp(70),-1));
        layer.addView(bar,new LinearLayout.LayoutParams(-1,dp(61)));
        progress=new ProgressBar(host,null,android.R.attr.progressBarStyleHorizontal);
        layer.addView(progress,new LinearLayout.LayoutParams(-1,dp(3)));
        page=new WebView(host);host.configure(page,false);
        // The school WebView is only revealed for authentication. Report one
        // interaction bit, never a field value, a key, or a touch position.
        loginTouched=false;
        page.setOnTouchListener((v,e)->{
            if(e.getActionMasked()==MotionEvent.ACTION_DOWN)loginInteraction(v);
            return false;
        });
        page.setOnKeyListener((v,key,e)->{
            if(e.getAction()==KeyEvent.ACTION_DOWN)loginInteraction(v);
            return false;
        });
        layer.addView(page,new LinearLayout.LayoutParams(-1,0,1));
        root.addView(layer,0,new FrameLayout.LayoutParams(-1,-1));
        layer.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        layer.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
        WebSettings s=page.getSettings();
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(page,false);
        page.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView v,int n){
                if(v!=page)return;
                progress.setProgress(n);progress.setVisibility(n==100?View.INVISIBLE:View.VISIBLE);
            }
        });
        page.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
                if(w!=page)return true;
                if(BaseScreen.campus(req.getUrl()))return false;
                if(req.isForMainFrame()){
                    if(promote(w,req.getUrl(),req.getMethod()))return true;
                    if(!"about".equalsIgnoreCase(req.getUrl().getScheme()))rejected(w);
                }
                return true;
            }
            @Override public void onPageStarted(WebView w,String url,Bitmap bmp){
                if(w!=page)return;
                Uri u=Uri.parse(url);
                if(!BaseScreen.campus(u)){
                    if("about".equalsIgnoreCase(u.getScheme()))return;
                    w.stopLoading();if(!promote(w,u,"GET"))rejected(w);return;
                }
                navigating();recoverPending=false;
                domain.setText("学校统一身份认证\n"+u.getHost());
                if(auth(u)&&interactive)emit("login");
            }
            @Override public void onPageFinished(WebView w,String url){
                if(w!=page||url==null||!url.equals(w.getUrl()))return;
                Uri u=Uri.parse(url);
                if(!BaseScreen.campus(u)){
                    if("about".equalsIgnoreCase(u.getScheme())||BaseScreen.protectedReturn(u,"GET")!=null)return;
                    rejected(w);return;
                }
                domain.setText((auth(u)?"学校统一身份认证":"学校教务系统")+"\n"+u.getHost());
                ready=true;
                if(auth(u))emit("login");
                else if(school(u)){
                    host.flushSchoolSession();
                    if(BaseScreen.COURSE.equals("https://jwx.dgut.edu.cn"+u.getPath())||BaseScreen.PORTAL.equals("https://jwx.dgut.edu.cn"+u.getPath()))
                        emit(visible&&!"changes".equals(phase)?"trusted":"pageReady");
                }
            }
            @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){
                if(w==page&&r.isForMainFrame()&&!leaving){
                    if(BaseScreen.protectedReturn(r.getUrl(),r.getMethod())!=null){
                        if(returnsToHTTPS==0)promote(w,r.getUrl(),r.getMethod());
                        return;
                    }
                    if(!authRetried&&!visible&&"GET".equals(r.getMethod())&&school(r.getUrl())&&
                       (e.getErrorCode()==ERROR_CONNECT||e.getErrorCode()==ERROR_TIMEOUT||e.getErrorCode()==ERROR_HOST_LOOKUP)){
                        authRetried=true;int saved=navigating();
                        w.postDelayed(()->{if(w==page&&generation==saved)open(BaseScreen.PORTAL);},1000);
                        return;
                    }
                    emit(e.getErrorCode()==ERROR_FAILED_SSL_HANDSHAKE?"tls":"network");
                }
            }
            @Override public void onReceivedHttpError(WebView w,WebResourceRequest r,WebResourceResponse e){
                if(w==page&&r.isForMainFrame()&&e.getStatusCode()>=400)emit("network");
            }
        });
    }
    private void show(boolean yes){
        if(!valid()||yes==visible||yes&&!interactive)return;
        visible=yes;host.schoolInk(yes);
        if(yes){
            layer.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
            layer.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            layer.bringToFront();page.requestFocus();
            WindowGlass.enter(toolbar,host.allowMotion());
        }else{
            InputMethodManager im=(InputMethodManager)host.getSystemService(android.content.Context.INPUT_METHOD_SERVICE);
            if(im!=null)im.hideSoftInputFromWindow(page.getWindowToken(),0);
            layer.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            layer.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
            host.front();
        }
    }
    private boolean current(WebView target,int epoch,String token,String stage){
        if(page!=target||!valid()||!ready||clearing||leaving||reading!=epoch||
                epoch!=generation||!token.equals(ticket)||!stage.equals(phase))return false;
        Uri u=uri(target);
        return school(u)&&!loginRoute(u);
    }
    // Marshal once, on the same worker that validates large responses. The
    // local WebView receives escaped JSON text and never executes page data.
    private static String quoteReport(JSONObject json){
        return JSONObject.quote(json.toString()).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
    }
    private static String encoded(String raw,String stage){
        try{return quoteReport(new JSONObject(raw).put("phase",stage));}
        catch(JSONException|RuntimeException malformed){return null;}
    }
    private void deliver(WebView target,int epoch,String token,String stage,String result){
        if(!current(target,epoch,token,stage))return;
        reading=-1;
        if(result==null)emit("invalid");
        else listener.report(token,result);
    }
    private void poll(JSONObject msg)throws JSONException{
        if(!valid()||!ready){emit("wait");return;}
        // The coordinator polls again after 5s without a callback. Do not
        // replay a comparison click whose outcome we cannot establish.
        if("comparison".equals(phase)&&reading==generation&&SystemClock.uptimeMillis()-readStarted>=5000
                &&current(page,generation,ticket,phase)){
            generation++;reading=-1;emit("incomplete");return;
        }
        if(reading==generation)return;
        Uri u=uri(page);
        if(auth(u)){emit("login");return;}
        if(!school(u)){if("about".equalsIgnoreCase(u.getScheme())||recoverPending||BaseScreen.protectedReturn(u,"GET")!=null)emit("wait");else rejected(page);return;}
        final WebView target=page;
        final int epoch=generation;
        final String token=ticket,stage=phase;
        JSONObject cfg=new JSONObject().put("ticket",ticket).put("phase",phase)
            .put("bound","changes".equals(phase)&&msg.optBoolean("bound"))
            .put("confirmEmpty",msg.optBoolean("confirmEmpty")).put("page",msg.optInt("page")).put("seen",msg.optInt("seen")).put("week",msg.optInt("week")).put("part",msg.optInt("part"));
        if("list".equals(phase)&&msg.optString("keyword").length()<=48)cfg.put("keyword",msg.optString("keyword"));
        if("comparison".equals(phase)){
            JSONArray choices=msg.optJSONArray("choices");
            if(choices==null||choices.length()>3){emit("invalid");return;}
            for(int i=0;i<choices.length();i++){
                Object label=choices.opt(i);
                if(!(label instanceof String)||((String)label).trim().isEmpty()||((String)label).length()>90){
                    emit("invalid");return;
                }
            }
            cfg.put("choices",choices);
        }
        if(javascript.isEmpty()){emit("invalid");return;}
        reading=epoch;readStarted=SystemClock.uptimeMillis();
        // Android's page world is shared. Never call a reader function from
        // the school's JS namespace, even if a previous poll installed one.
        target.evaluateJavascript(javascript+"("+cfg.toString()+")",raw->{
            if(!current(target,epoch,token,stage))return;
            if(raw!=null&&raw.length()>550000){reading=-1;emit("incomplete");return;}
            if(raw==null||!raw.startsWith("{")){
                reading=-1;emit("wait");return;
            }
            if(raw.length()<8192){deliver(target,epoch,token,stage,encoded(raw,stage));return;}
            REPORTS.execute(()->{
                final String reply=encoded(raw,stage);
                host.runOnUiThread(()->deliver(target,epoch,token,stage,reply));
            });
        });
    }
    void command(String raw){
        if(raw==null||raw.length()>1200)return;
        try{
            JSONObject msg=new JSONObject(raw);
            String cmd=msg.optString("cmd"),token=msg.optString("ticket");
            if(!token.matches("[a-zA-Z0-9-]{3,64}"))return;
            if("logout".equals(cmd)){
                dispose();
                if(clearing)return;
                clearing=true;
                CookieManager.getInstance().removeAllCookies(ok->{
                    clearing=false;host.flushSchoolSession();
                    if(valid())open(BaseScreen.PORTAL);
                });
                return;
            }
            if("start".equals(cmd)){
                String next=msg.optString("phase","course");
                if(!next.matches("course|grade|exam|attendance|completion|classroom|plan|result|inclass|level|teach|cal|list|record|verify|status|comparison|graduation|conclusion|progress"))return;
                dispose();ticket=token;phase=next;interactive=msg.optBoolean("interactive");
                create();if(!clearing)open(BaseScreen.PORTAL);return;
            }
            if(!valid()||!ticket.equals(token))return;
            switch(cmd){
                case "recover":if(!recoverPending)open(BaseScreen.PORTAL);return;
                case "reveal":if(!"changes".equals(phase))show(true);return;
                case "hide":show(false);return;
                case "course":if("course".equals(phase))open(BaseScreen.COURSE);return;
                case "home":
                    if(!"course".equals(phase))return;
                    phase="changes";show(false);generation++;reading=-1;
                    if(!school(uri(page))||!"/framework/xsMainV.htmlx".equals(uri(page).getPath()))open(BaseScreen.PORTAL);
                    return;
                case "poll":if(phase.equals(msg.optString("phase")))poll(msg);return;
                case "finish":dispose();
            }
        }catch(JSONException ignored){}
    }
    boolean cancel(){
        if(!visible)return false;
        emit("cancel");dispose();return true;
    }
    void dispose(){
        if(page==null)return;
        host.flushSchoolSession();leaving=true;generation++;reading=-1;show(false);
        WebView v=page;page=null;
        v.stopLoading();v.setWebViewClient(new WebViewClient());v.setWebChromeClient(null);
        layer.removeView(v);root.removeView(layer);v.destroy();
        layer=toolbar=null;host.schoolInk(false);domain=null;progress=null;ticket="";visible=false;ready=false;leaving=false;
    }
}
