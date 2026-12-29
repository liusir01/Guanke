package app.guanke.campus;
import android.app.AlertDialog;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.*;

/** Separate school surface, with no JavascriptInterface or access to the local app. */
public final class SchoolActivity extends BaseScreen {
    private WebView web;
    private final Intent reply=new Intent();
    private void noteSession(String value){
        reply.putExtra("schoolSession",value);setResult(RESULT_OK,reply);
    }
    private void loginInteraction(){
        if(reply.hasExtra("schoolSession")||web.getUrl()==null)return;
        if(CampusSync.loginRoute(Uri.parse(web.getUrl())))noteSession("interactive");
    }
    private TextView host;
    private ProgressBar progress;
    private String id,title="",path="",group="",sub="";
    private boolean located;
    private int returnsToHTTPS;
    private Button action;
    private ValueCallback<Uri[]> chosen;
    private final int PICK=111;
    private boolean night,reduceMotion;
    private int dp(int d){return Math.round(getResources().getDisplayMetrics().density*d);}
    private Button control(String name,Runnable task){
        Button b=new Button(this,null,android.R.attr.borderlessButtonStyle);
        b.setText(name);b.setTextSize(14);b.setTextColor(night?0xffabd1ff:0xff1559d5);
        b.setBackgroundTintList(null);
        b.setBackground(new WindowActionGlass(b,night,false,!reduceMotion));
        b.setAllCaps(false);b.setPadding(dp(5),0,dp(5),0);b.setMinWidth(0);b.setMinimumWidth(dp(44));
        b.setMinHeight(dp(48));
        b.setOnClickListener(v->task.run());return b;
    }
    private LinearLayout row(){
        LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);l.setBackground(WindowGlass.bar(l,night));
        l.setPadding(dp(6),0,dp(6),0);return l;
    }
    private boolean isCourse(){return "schedule".equals(id);}
    private String target(){
        String page=getIntent().getStringExtra("page");
        return "home".equals(id)&&page!=null&&page.length()<=512&&campus(Uri.parse(page))?page:PORTAL;
    }
    private void read(){
        if(!schoolPage()) {note("请先完成学校登录，打开学期理论课表。");return;}
        web.evaluateJavascript(asset("read-school.js"),raw->{
            if(!schoolPage()||raw==null||raw.length()>180000||!raw.startsWith("{")){
                note("请进入「培养服务 › 我的课表 › 学期理论课表」，将周次切为全部，再点读取。也可导出 Excel。");
                return;
            }
            try{
                JSONObject o=new JSONObject(raw);
                if(o.optJSONArray("rows")==null)throw new JSONException("rows");
                setResult(RESULT_OK,reply.putExtra("timetable",raw));finish();
            }catch(Exception e){note("未能读取，请改用导出文件。");}
        });
    }
    private String locateScript(){
        return asset("locate.js")+"("+JSONObject.quote(group)+","+JSONObject.quote(sub)+","+JSONObject.quote(title)+")";
    }
    private void locate(){
        if(title.isEmpty()||"home".equals(id)){web.loadUrl(PORTAL);return;}
        if(!schoolPage()||!"/framework/xsMainV.htmlx".equals(Uri.parse(web.getUrl()).getPath())){
            note("请先在学校页面登录并进入学生主页。");return;
        }
        String js=locateScript();
        web.evaluateJavascript(js,r->note("若未打开，请在教务菜单中选择\n"+path));
    }
    private boolean schoolPage(){
        String url=web.getUrl();if(url==null)return false;
        Uri uri=Uri.parse(url);
        return campus(uri)&&"jwx.dgut.edu.cn".equalsIgnoreCase(uri.getHost());
    }
    private String wideLayout,desktopAgent;
    private boolean desktopSet;
    private int navigation;
    private void desktop(WebSettings settings){
        wideLayout=asset("desktop.js");
        Matcher chrome=Pattern.compile("Chrome/[0-9.]+").matcher(settings.getUserAgentString());
        String browser=chrome.find()?chrome.group():"Chrome/120.0.0.0";
        desktopAgent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "+browser+" Safari/537.36";
        settings.setUseWideViewPort(true);settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(true);settings.setBuiltInZoomControls(true);settings.setDisplayZoomControls(false);
    }
    private void fitPage(WebView view){
        if(schoolPage()&&!wideLayout.isEmpty())view.evaluateJavascript(wideLayout,null);
    }
    // Start with the normal authentication UA. Only the authenticated student
    // landing page has the menu. Never reload a ticket, login or form POST.
    private void studentHome(WebView v,int turn,int attempts){
        if(turn!=navigation||isFinishing()||isDestroyed()||!schoolPage()||
                !"/framework/xsMainV.htmlx".equals(Uri.parse(v.getUrl()).getPath()))return;
        String ready="location.origin==='https://jwx.dgut.edu.cn' && location.pathname==='/framework/xsMainV.htmlx' && "+
            "!document.querySelector('input[type=password]') && !!document.querySelector('.menu-one-label,li.menu-three,.menu-two-label')";
        v.evaluateJavascript(ready,value->{
            if(turn!=navigation||isFinishing()||isDestroyed()||!schoolPage())return;
            if(!"true".equals(value)||v.getProgress()<100){
                if(attempts>0)v.postDelayed(()->studentHome(v,turn,attempts-1),350);
                return;
            }
            if(!desktopSet){
                desktopSet=true;
                v.getSettings().setUserAgentString(desktopAgent);
            }
            fitPage(v);
            if(!located&&!title.isEmpty()&&!"home".equals(id)){
                located=true;v.evaluateJavascript(locateScript(),null);
            }
        });
    }
    private AlertDialog.Builder alert(){
        return new AlertDialog.Builder(this,night?android.R.style.Theme_Material_Dialog_Alert:
                android.R.style.Theme_Material_Light_Dialog_Alert);
    }
    private void present(AlertDialog.Builder dialog){
        if(!isFinishing()&&!isDestroyed())WindowGlass.present(dialog,night,!reduceMotion);
    }
    private void present(AlertDialog.Builder dialog,boolean destructive){
        if(!isFinishing()&&!isDestroyed())WindowGlass.present(dialog.create(),night,!reduceMotion,destructive);
    }
    private void options(){
        String[] opts={"重新加载","学校学生端首页","打开学期理论课表","在系统浏览器打开","清除校内浏览器会话"};
        present(alert().setTitle("教务窗口").setItems(opts,(dlg,i)->{
            if(i==0)web.reload();
            if(i==1)web.loadUrl(PORTAL);
            if(i==2){id="schedule";group="培养服务";sub="我的课表";title="学期理论课表";located=false;action.setText("定位课表");web.loadUrl(PORTAL);}
            if(i==3)external(Uri.parse(target()));
            if(i==4)present(alert().setTitle("清除教务会话？").setMessage("清除应用内的学校登录 Cookie 和网页缓存。已导入的个人课表会保留。").setNegativeButton("取消",null).setPositiveButton("清除",(a,b)->{
                web.stopLoading();web.clearCache(true);web.clearHistory();
                CookieManager.getInstance().removeAllCookies(ok->{CookieManager.getInstance().flush();noteSession("cleared");finish();});
            }),true);
        }));
    }
    private void error(){
        if(isFinishing()||isDestroyed())return;
        present(alert().setTitle("学校页面暂时无法打开").setMessage("请检查网络，或用浏览器打开学校网站。").setNeutralButton("关闭",null)
                .setNegativeButton("重试",(d,i)->web.loadUrl(target())).setPositiveButton("系统浏览器",(d,i)->external(Uri.parse(target()))));
    }
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        night=getIntent().getBooleanExtra("dark",false);
        reduceMotion=getIntent().getBooleanExtra("reduceMotion",false);
        id=getIntent().getStringExtra("id");
        try{
            JSONArray menus=new JSONArray(asset("menus.json"));
            for(int i=0;i<menus.length();i++){
                JSONArray m=menus.getJSONArray(i);
                if(m.getString(0).equals(id)){
                    title=m.getString(3);
                    sub=m.getString(2);group=m.getString(1);
                    path=m.getString(1)+" › "+(sub.isEmpty()||sub.equals(m.getString(1))?"":sub+" › ")+title;
                    break;
                }
            }
        }catch(Exception ignored){}
        LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);
        LinearLayout tools=row();
        tools.addView(control("完成",this::finish));
        host=new TextView(this);host.setGravity(Gravity.CENTER);host.setTextColor(night?0xffeff4ff:0xff193151);host.setTextSize(13);host.setMaxLines(2);
        tools.addView(host,new LinearLayout.LayoutParams(0,-2,1));
        tools.addView(control("更多",this::options));tools.setMinimumHeight(dp(48));body.addView(tools,-1,-2);
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);body.addView(progress,-1,dp(3));
        web=new WebView(this);body.addView(web,new LinearLayout.LayoutParams(-1,0,1));configure(web,false);
        web.setOnTouchListener((v,e)->{
            if(e.getActionMasked()==MotionEvent.ACTION_DOWN)loginInteraction();
            return false;
        });
        web.setOnKeyListener((v,key,e)->{
            if(e.getAction()==KeyEvent.ACTION_DOWN)loginInteraction();
            return false;
        });
        WebSettings settings=web.getSettings();
        desktop(settings);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        LinearLayout actions=row();
        actions.addView(control("后退",this::back));
        actions.addView(control("缩小",()->web.zoomOut()));actions.addView(control("放大",()->web.zoomIn()));
        action=control(isCourse()?"定位课表":("home".equals(id)?"教务首页":"定位菜单"),this::locate);
        actions.addView(action,new LinearLayout.LayoutParams(0,-2,1));
        actions.setMinimumHeight(dp(50));body.addView(actions,-1,-2);attach(body);
        body.setBackgroundColor(night?0xff101929:0xfff4f7fc);systemInk(night);
        body.post(()->{
            if(isDestroyed()||isFinishing())return;
            WindowGlass.enter(tools,!reduceMotion);WindowGlass.enter(actions,!reduceMotion);
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                if(campus(u))return false;
                String safe=req.isForMainFrame()?protectedReturn(u,req.getMethod()):null;
                if(safe!=null&&returnsToHTTPS<2){
                    returnsToHTTPS++;v.post(()->{if(!isFinishing()&&!isDestroyed())v.loadUrl(safe);});return true;
                }
                if(req.isForMainFrame())note("应用内只打开学校 HTTPS 页面。其他业务请从更多菜单进入系统浏览器。");
                return true;
            }
            @Override public void onPageStarted(WebView v,String u,android.graphics.Bitmap icon){
                navigation++;
                Uri uri=Uri.parse(u);
                if(!campus(uri)){v.stopLoading();return;}
                if(uri.getPath()!=null&&uri.getPath().toLowerCase(java.util.Locale.ROOT).contains("logout"))noteSession("interactive");
                host.setText("jwx.dgut.edu.cn".equalsIgnoreCase(uri.getHost())?"电脑版 · "+uri.getHost():uri.getHost());progress.setVisibility(View.VISIBLE);
            }
            @Override public void onPageCommitVisible(WebView v,String u){fitPage(v);}
            @Override public void onPageFinished(WebView v,String u){
                fitPage(v);
                progress.setVisibility(View.INVISIBLE);CookieManager.getInstance().flush();
                if(schoolPage()&&"/framework/xsMainV.htmlx".equals(Uri.parse(u).getPath()))
                    studentHome(v,navigation,12);
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame()&&e.getErrorCode()!=ERROR_FAILED_SSL_HANDSHAKE)error();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView w,int p){progress.setProgress(p);}
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(chosen!=null||!schoolPage())return false;
                chosen=cb;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);
                try{startActivityForResult(i,PICK);}catch(Exception e){chosen.onReceiveValue(null);chosen=null;}
                return true;
            }
        });
        web.setDownloadListener((url,ua,disposition,mime,bytes)->{
            if(isCourse())note("可回到课表页点右上角同步。下载文件请从「更多」进入系统浏览器。");
            else note("请从「更多」进入系统浏览器完成下载。");
        });
        registerBack(this::back);
        web.loadUrl(target());
        if(!path.isEmpty()&&!"home".equals(id))note(isCourse()?"打开课表可双指缩放，回到课表页可手动同步。":path+"\n登录后点「定位菜单」。");
    }
    private void back(){if(web.canGoBack())web.goBack();else finish();}
    @Override public void onBackPressed(){back();}
    @Override protected void onActivityResult(int c,int r,Intent data){
        super.onActivityResult(c,r,data);
        if(c==PICK&&chosen!=null){
            Uri u=r==RESULT_OK&&data!=null?data.getData():null;
            chosen.onReceiveValue(u!=null&&"content".equals(u.getScheme())&&schoolPage()?new Uri[]{u}:null);
            chosen=null;
        }
    }
    @Override protected void onDestroy(){
        if(chosen!=null)chosen.onReceiveValue(null);
        if(web!=null){web.stopLoading();((ViewGroup)web.getParent()).removeView(web);web.destroy();}
        super.onDestroy();
    }
}
