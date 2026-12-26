package app.guanke.campus;

import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.util.Locale;

/** Dedicated browser for school pages. It never has a JavascriptInterface.
 * The local coordinator can only open the two public entry points and inspect the
 * expected, already rendered, school views. Authentication belongs to the school.
 */
final class CampusSync {
    interface Listener {void report(String ticket, JSONObject reply);}
    private final MainActivity host;
    private final Listener listener;
    private final FrameLayout root;
    private WebView page;
    private LinearLayout layer;
    private TextView domain;
    private ProgressBar progress;
    private String ticket="", phase="", javascript;
    private boolean ready, visible, interactive, leaving;
    private int generation,returnsToHTTPS;
    private boolean authRetried;
    CampusSync(MainActivity h,FrameLayout root,Listener listener){
        this.host=h;this.listener=listener;this.root=root;
        javascript=h.asset("school-sync.js");
    }
    private int dp(int n){return Math.round(host.getResources().getDisplayMetrics().density*n);}
    private boolean valid(){return page!=null&&!host.isFinishing()&&!host.isDestroyed();}
    private void emit(String type){
        if(!valid())return;
        try{listener.report(ticket,new JSONObject().put("type",type).put("phase",phase));}catch(JSONException ignored){}
    }
    private static Uri uri(WebView w){return Uri.parse(w.getUrl()==null?"":w.getUrl());}
    private static boolean school(Uri u){return BaseScreen.campus(u)&&"jwx.dgut.edu.cn".equalsIgnoreCase(u.getHost());}
    private static boolean auth(Uri u){
        if(!BaseScreen.campus(u))return false;
        String path=u.getPath()==null?"":u.getPath().toLowerCase(Locale.ROOT);
        return !school(u)||path.contains("login")||path.contains("authserver")||path.contains("oauth")||path.contains("logout")||path.contains("sso/");
    }
    private void open(String url){
        if(!valid())return;
        generation++;ready=false;page.stopLoading();page.loadUrl(url);
    }
    @SuppressLint("SetJavaScriptEnabled")
    private void create(){
        returnsToHTTPS=0;authRetried=false;
        layer=new LinearLayout(host);
        layer.setOrientation(LinearLayout.VERTICAL);
        layer.setBackgroundColor(0xfff3f6fd);
        LinearLayout bar=new LinearLayout(host);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(9),0,dp(9),0);
        Button close=new Button(host,null,android.R.attr.borderlessButtonStyle);
        close.setText("取消");close.setTextColor(0xff145ed4);close.setTextSize(15);
        close.setOnClickListener(v->cancel());
        domain=new TextView(host);domain.setTextColor(0xff172c47);domain.setTextSize(14);
        domain.setText("东莞理工学院\n正在连接教务系统");domain.setMaxLines(2);
        bar.addView(close,new LinearLayout.LayoutParams(dp(70),-1));
        bar.addView(domain,new LinearLayout.LayoutParams(0,-2,1));
        Button reload=new Button(host,null,android.R.attr.borderlessButtonStyle);
        reload.setText("重试");reload.setTextSize(15);reload.setTextColor(0xff145ed4);
        reload.setOnClickListener(v->{if(valid()){returnsToHTTPS=0;open(BaseScreen.PORTAL);}});
        bar.addView(reload,new LinearLayout.LayoutParams(dp(70),-1));
        layer.addView(bar,new LinearLayout.LayoutParams(-1,dp(61)));
        progress=new ProgressBar(host,null,android.R.attr.progressBarStyleHorizontal);
        layer.addView(progress,new LinearLayout.LayoutParams(-1,dp(3)));
        page=new WebView(host);host.configure(page,false);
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
                    String safe=BaseScreen.protectedReturn(req.getUrl(),req.getMethod());
                    if(safe!=null&&returnsToHTTPS<2){
                        returnsToHTTPS++;ready=false;int expected=++generation;
                        w.post(()->{if(w==page&&expected==generation)open(safe);});
                    }else emit("blocked");
                }
                return true;
            }
            @Override public void onPageStarted(WebView w,String url,Bitmap bmp){
                if(w!=page)return;
                generation++;ready=false;
                Uri u=Uri.parse(url);
                if(!BaseScreen.campus(u)){w.stopLoading();if(returnsToHTTPS>0&&BaseScreen.protectedReturn(u,"GET")!=null)return;emit("blocked");return;}
                domain.setText("学校统一身份认证\n"+u.getHost());
                if(auth(u)&&interactive)emit("login");
            }
            @Override public void onPageFinished(WebView w,String url){
                if(w!=page||url==null||!url.equals(w.getUrl()))return;
                Uri u=Uri.parse(url);
                if(!BaseScreen.campus(u)){if(returnsToHTTPS>0&&BaseScreen.protectedReturn(u,"GET")!=null)return;emit("blocked");return;}
                domain.setText((auth(u)?"学校统一身份认证":"学校教务系统")+"\n"+u.getHost());
                ready=true;
                if(auth(u))emit("login");
                else if(school(u)){
                    host.flushSchoolSession();
                    if(visible&&!"changes".equals(phase)&&(BaseScreen.COURSE.equals("https://jwx.dgut.edu.cn"+u.getPath())||BaseScreen.PORTAL.equals("https://jwx.dgut.edu.cn"+u.getPath())))emit("trusted");
                }
            }
            @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){
                if(w==page&&r.isForMainFrame()&&!leaving){
                    if(returnsToHTTPS>0&&BaseScreen.protectedReturn(r.getUrl(),r.getMethod())!=null)return;
                    if(!authRetried&&!visible&&"GET".equals(r.getMethod())&&school(r.getUrl())&&
                       (e.getErrorCode()==ERROR_CONNECT||e.getErrorCode()==ERROR_TIMEOUT||e.getErrorCode()==ERROR_HOST_LOOKUP)){
                        authRetried=true;int saved=++generation;ready=false;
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
        visible=yes;
        if(yes){
            layer.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
            layer.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
            layer.bringToFront();page.requestFocus();
        }else{
            InputMethodManager im=(InputMethodManager)host.getSystemService(android.content.Context.INPUT_METHOD_SERVICE);
            if(im!=null)im.hideSoftInputFromWindow(page.getWindowToken(),0);
            layer.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            layer.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
            host.front();
        }
    }
    private void poll(JSONObject msg)throws JSONException{
        if(!valid()||!ready){emit("wait");return;}
        Uri u=uri(page);
        if(auth(u)){emit("login");return;}
        if(!school(u)){emit("blocked");return;}
        final WebView target=page;
        final int epoch=generation;
        JSONObject cfg=new JSONObject().put("ticket",ticket).put("phase",phase)
            .put("confirmEmpty",msg.optBoolean("confirmEmpty")).put("page",msg.optInt("page")).put("seen",msg.optInt("seen")).put("week",msg.optInt("week"));
        if(javascript.isEmpty()){emit("invalid");return;}
        target.evaluateJavascript(javascript+"("+cfg.toString()+")",raw->{
            if(page!=target||!valid()||epoch!=generation||!school(uri(target)))return;
            if(raw==null||raw.length()>550000||!raw.startsWith("{")){emit("wait");return;}
            try{
                JSONObject obj=new JSONObject(raw);
                obj.put("phase",phase);
                listener.report(ticket,obj);
            }catch(JSONException e){emit("invalid");}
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
                CookieManager.getInstance().removeAllCookies(ok->CookieManager.getInstance().flush());
                return;
            }
            if("start".equals(cmd)){
                String next=msg.optString("phase","course");
                if(!next.matches("course|grade|exam|attendance|completion|classroom"))return;
                dispose();ticket=token;phase=next;interactive=msg.optBoolean("interactive");
                create();open(BaseScreen.PORTAL);return;
            }
            if(!valid()||!ticket.equals(token))return;
            switch(cmd){
                case "reveal":if(!"changes".equals(phase))show(true);return;
                case "hide":show(false);return;
                case "course":if("course".equals(phase))open(BaseScreen.COURSE);return;
                case "home":
                    if(!"course".equals(phase))return;
                    phase="changes";show(false);generation++;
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
        host.flushSchoolSession();leaving=true;generation++;show(false);
        WebView v=page;page=null;
        v.stopLoading();v.setWebViewClient(new WebViewClient());v.setWebChromeClient(null);
        layer.removeView(v);root.removeView(layer);v.destroy();
        layer=null;domain=null;progress=null;ticket="";visible=false;ready=false;leaving=false;
    }
}
