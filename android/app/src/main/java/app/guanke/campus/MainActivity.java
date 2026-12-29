package app.guanke.campus;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class MainActivity extends BaseScreen {
    private static final int OPEN=41, SAVE=42, SCHOOL=43, RESTORE=44;
    private static final String ORIGIN="https://appassets.androidplatform.net";
    private WebView web;
    private NativeUI ui;
    private View sceneRoot;
    private ValueCallback<Uri[]> chooser;
    private String saving,received,schoolSession;
    private boolean savingImage;
    private boolean ready,showNext;
    boolean allowMotion(){return ui!=null&&ui.motion();}
    NativeUI windowUI(){return ui;}
    boolean wallpaperReady(){return ready&&trusted()&&!isFinishing()&&!isDestroyed();}
    private boolean widgetRequested;
    void refreshWidget(boolean manual){
        if(!ready||!trusted()){
            if(manual&&ui!=null)ui.widgetMessage("课表尚未载入，请稍后重试。");
            return;
        }
        if(manual)widgetRequested=true;
        web.evaluateJavascript("window.gkRefreshWidget&&window.gkRefreshWidget()",result->{
            if(!manual||!widgetRequested||"true".equals(result)||ui==null)return;
            widgetRequested=false;ui.widgetMessage("未能读取本机课表，请稍后重试。");
        });
    }
    private boolean schoolCover,priorTouchFocus;
    private int priorAccess,priorDescendants,priorFocusable;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private FrameLayout frame;
    private CampusSync sync;
    private ReleaseUpdate releases;
    private OutlineReader outlines;
    private NoticeSource notices;
    void noticeResult(String payload){
        if(!isFinishing()&&!isDestroyed()&&trusted())
            web.evaluateJavascript("window.gkNotices&&window.gkNotices("+payload+")",null);
    }
    private void clearNotices(){
        if(notices!=null){notices.dispose();notices=null;}
    }
    void plannerResult(JSONObject data){
        runOnUiThread(()->{
            // The planner can read its permission before the page's finish event.
            // A valid local request already has a receiver at this point.
            if(isFinishing()||isDestroyed()||!trusted())return;
            String value=data.toString().replace("\u2028","\\u2028").replace("\u2029","\\u2029");
            web.evaluateJavascript("window.gkPlanner&&window.gkPlanner("+value+")",null);
        });
    }
    @Override public void onRequestPermissionsResult(int request,String[] names,int[] values){
        super.onRequestPermissionsResult(request,names,values);PlannerReceiver.permissionResult(this,request);
    }
    void releaseResult(JSONObject data){
        if(ready&&trusted())web.evaluateJavascript("window.gkRelease&&window.gkRelease("+JSONObject.quote(data.toString())+")",null);
    }
    void flushSchoolSession(){
        if(!io.isShutdown())io.execute(()->CookieManager.getInstance().flush());
    }
    void front(){
        // The authenticated school renderer and the Compose scene are siblings.
        if(ui==null||sceneRoot==null||sceneRoot.getParent()!=frame)return;
        sceneRoot.bringToFront();ui.requestFocus();
    }
    void event(String command,String key,String value){
        if(web==null||!trusted())return;
        if("do".equals(command)&&"pick".equals(key)){
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("*/*");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try{startActivityForResult(intent,RESTORE);}catch(ActivityNotFoundException ignored){note("找不到系统文件选择器。");}
            return;
        }
        String obj=new org.json.JSONArray().put(command).put(key).put(value).toString();
        web.evaluateJavascript("window.gkNativeEvent&&window.gkNativeEvent("+obj.replace("\u2028","\\u2028").replace("\u2029","\\u2029")+")",null);
    }
    void reloadLocal(){if(web!=null)web.loadUrl(ORIGIN+"/index.html");}
    // A WebView may delay flushing localStorage. The private, non-backed-up
    // file also covers termination immediately after the first successful sync.
    private final class Device{
        private android.util.AtomicFile snapshot(){
            return new android.util.AtomicFile(new File(getNoBackupFilesDir(),"course-data-v2"));
        }
        @JavascriptInterface public synchronized String loadCached(){
            try{
                byte[] bytes=snapshot().readFully();
                if(bytes.length>6500000)return "";
                return new String(bytes, StandardCharsets.UTF_8);
            }catch(IOException ex){return "";}
        }
        @JavascriptInterface public synchronized boolean cache(String raw){
            if(raw==null||raw.length()>5000000)return false;
            android.util.AtomicFile file=snapshot();
            FileOutputStream out=null;
            try{
                JSONObject o=new JSONObject(raw);
                if(o.optJSONArray("terms")==null||o.getJSONArray("terms").length()>16)return false;
                byte[] bytes=raw.getBytes(StandardCharsets.UTF_8);
                if(bytes.length>6500000)return false;
                out=file.startWrite();out.write(bytes);file.finishWrite(out);
                return true;
            }catch(Exception e){if(out!=null)file.failWrite(out);return false;}
        }
        @JavascriptInterface public void layout(String raw){
            if(raw==null||raw.length()>1800000)return;
            try{
                JSONObject model=new JSONObject(raw);
                if(model.optInt("version")!=3)return;
                // Compare the immutable page independently of an editor or pagination update.
                // Serialization stays on the JS interface thread, never inside drawing or layout.
                JSONObject panel=model.optJSONObject("modal");
                String toast=model.optString("toast");
                model.remove("modal");model.remove("toast");
                String pageId=panel==null?null:model.toString();
                runOnUiThread(()->{if(trusted()&&ui!=null&&!isDestroyed()&&!isFinishing())
                    ui.apply(model,panel,pageId,toast);});
            }catch(Exception ignored){}
        }
        @JavascriptInterface public void planner(String payload){
            if(payload==null||payload.length()>720000)return;
            try{
                JSONObject request=new JSONObject(payload);
                runOnUiThread(()->{if(trusted()&&!isFinishing()&&!isDestroyed())PlannerReceiver.command(MainActivity.this,request);});
            }catch(org.json.JSONException ignored){}
        }
        @JavascriptInterface public void release(String command){
            runOnUiThread(()->{if(trusted()&&releases!=null)releases.command(command);});
        }
        @JavascriptInterface public void notices(String raw){
            if(raw==null||raw.length()>512)return;
            try{
                JSONObject request=new JSONObject(raw);
                runOnUiThread(()->{
                    if(!trusted()||isFinishing()||isDestroyed())return;
                    if(notices==null)notices=new NoticeSource(MainActivity.this);
                    notices.command(request);
                });
            }catch(org.json.JSONException ignored){}
        }
        @JavascriptInterface public void sync(String command){
            if(command==null||command.length()>1200)return;
            runOnUiThread(()->{if(trusted()&&sync!=null)sync.command(command);});
        }
        @JavascriptInterface public boolean preview(String data){
            boolean valid=data!=null&&data.length()<=900000;
            runOnUiThread(()->{
                if(!trusted()||isDestroyed()||isFinishing())return;
                int result=ScheduleWidget.publish(MainActivity.this,valid?data:null);
                if(widgetRequested&&ui!=null){
                    widgetRequested=false;ui.widgetMessage(ScheduleWidget.refreshMessage(result));
                }
            });
            return valid;
        }
        @JavascriptInterface public void shareWeek(String text){
            if(text==null||text.length()>5600000)return;
            runOnUiThread(()->{
                if(trusted()&&!isFinishing()&&!isDestroyed())WeekTools.share(MainActivity.this,text,io);
            });
        }
        @JavascriptInterface public void save(String name,String text){
            if(name==null||text==null||text.length()>6000000)return;
            runOnUiThread(()->{
                if(!trusted()||saving!=null)return;
                boolean ics=name.endsWith(".ics");
                boolean png=name.endsWith(".png");
                if(!ics&&!png&&!name.endsWith(".json"))return;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(png?"image/png":ics?"text/calendar":"application/json");
                i.putExtra(Intent.EXTRA_TITLE,name.replaceAll("[^a-zA-Z0-9.\\u4e00-\\u9fa5_-]",""));
                saving=text;savingImage=png;
                try{startActivityForResult(i,SAVE);}catch(Exception err){saving=null;note("找不到系统文件选择器。");}
            });
        }
        @JavascriptInterface public void outline(String request){
            if(request==null || request.length()>128)return;
            runOnUiThread(()->{
                if(!trusted() || isFinishing() || isDestroyed())return;
                if(outlines==null)outlines=new OutlineReader(MainActivity.this);
                outlines.open(request);
            });
        }
        @JavascriptInterface public void campusPage(String page){
            if(page==null||page.length()>512||!campus(Uri.parse(page)))return;
            runOnUiThread(()->{
                if(!trusted()||isFinishing()||isDestroyed())return;
                if(sync!=null&&sync.clearingSession()){note("正在退出学校登录，请稍后重试。");return;}
                startActivityForResult(new Intent(MainActivity.this,SchoolActivity.class)
                        .putExtra("dark",ui!=null&&ui.night()).putExtra("reduceMotion",!allowMotion())
                        .putExtra("id","home").putExtra("page",page),SCHOOL);
            });
        }
        @JavascriptInterface public void school(String id){
            if(id==null||!id.matches("[A-Za-z]+"))return;
            runOnUiThread(()->{
                if(!trusted())return;
                if(sync!=null&&sync.clearingSession()){note("正在退出学校登录，请稍后重试。");return;}
                startActivityForResult(new Intent(MainActivity.this,SchoolActivity.class)
                        .putExtra("dark",ui!=null&&ui.night()).putExtra("reduceMotion",!allowMotion())
                        .putExtra("id",id),SCHOOL);
            });
        }
        @JavascriptInterface public void theme(boolean dark){
            runOnUiThread(()->{
                if(!trusted())return;
                systemInk(dark);
            });
        }
    }
    @Override void layoutSystemSpace(View root,int left,int top,int right,int bottom,int keyboard){
        safe.set(left,top,right,bottom);keyboardHeight=keyboard;
        if(ui!=null)ui.systemSpace(left,top,right,bottom,keyboard);
        if(sync!=null)sync.systemSpace();
    }
    void schoolInk(boolean shown){
        systemInk(ui!=null && ui.night());
        if(ui==null||shown==schoolCover)return;
        schoolCover=shown;ui.scene.cover(shown);
        ui.displayMode.covered(shown);
        // Only gate the native root. A query sheet may change its own
        // accessibility state behind the school's sign-in screen.
        if(shown){
            priorAccess=ui.getImportantForAccessibility();
            priorDescendants=ui.getDescendantFocusability();
            priorFocusable=ui.getFocusable();
            priorTouchFocus=ui.isFocusableInTouchMode();
            ui.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            ui.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
            ui.setFocusable(false);
            ui.clearFocus();
        }else{
            ui.setFocusable(priorFocusable);
            ui.setFocusableInTouchMode(priorTouchFocus);
            ui.setDescendantFocusability(priorDescendants);
            ui.setImportantForAccessibility(priorAccess);
        }
    }
    private void systemAppearance(){
        if(!trusted())return;
        boolean night=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
        web.evaluateJavascript("window.gkSystemNight&&window.gkSystemNight("+night+")",null);
    }
    @Override public void onConfigurationChanged(Configuration state){
        super.onConfigurationChanged(state);systemAppearance();
        if(ui!=null)ui.displayMode.windowChanged();
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(ui==null)return;
        if(focused)ui.displayMode.windowChanged();else ui.displayMode.cancelPending();
    }
    private boolean trusted(){return web!=null&&(ORIGIN+"/index.html").equals(web.getUrl());}
    private WebResourceResponse lookup(Uri uri){
        String file=uri.getLastPathSegment();
        if(file==null||!file.matches("[a-zA-Z0-9._-]+")||!(ORIGIN+"/"+file).equals(uri.toString())){
            return denied();
        }
        String mime=file.endsWith(".html")?"text/html":file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":file.endsWith(".svg")?"image/svg+xml":file.endsWith(".png")?"image/png":file.endsWith(".webmanifest")?"application/manifest+json":"text/plain";
        try{
            InputStream data=getAssets().open("web/"+file);
            return new WebResourceResponse(mime,file.endsWith(".png")?null:"utf-8",200,"OK",java.util.Collections.singletonMap("Cache-Control","no-store"),data);
        }catch(IOException e){return denied();}
    }
    private WebResourceResponse denied(){
        return new WebResourceResponse("text/plain","utf-8",403,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        showNext=state==null&&getIntent().getBooleanExtra("showNext",false);
        frame=new FrameLayout(this);
        // The local rules engine has no visible, focusable or touchable UI.
        web=new WebView(this);
        // Keep JS active for school events while excluding the invisible surface
        // from the Android hardware display list. There is no web UI in this view.
        web.setAlpha(0f);web.setFocusableInTouchMode(false);
        frame.addView(web,new FrameLayout.LayoutParams(1,1));
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        web.setFocusable(false);web.setClickable(false);
        ui=new NativeUI(this);sceneRoot=ui.scene.create();
        frame.addView(sceneRoot,new FrameLayout.LayoutParams(-1,-1));
        attach(frame);configure(web,true);
        sync=new CampusSync(this,frame,(ticket,quotedReply)->{
            if(!trusted()||!ready)return;
            web.evaluateJavascript("window.gkSyncReport&&window.gkSyncReport("+JSONObject.quote(ticket)+","+quotedReply+")",null);
        });
        releases=new ReleaseUpdate(this);
        web.addJavascriptInterface(new Device(),"GuankeDevice");
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){
                ready=false;
                clearNotices();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                if(req.isForMainFrame()&&campus(u))external(u);
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                return lookup(req.getUrl());
            }
            @Override public void onPageFinished(WebView w,String url){
                if(!trusted())return;
                ready=true;systemAppearance();sendCourse();
                if(ui!=null)ui.wallpaper.resumeSelection();
                w.evaluateJavascript("if(window.GKPlanner?.state.enabled&&GKPlanner.state.permission==='unknown')GKPlanner.refresh()",null);
                nextFromWidget();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> result,FileChooserParams options){
                if(!trusted()||chooser!=null)return false;
                chooser=result;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{startActivityForResult(i,OPEN);}catch(ActivityNotFoundException ex){
                    chooser.onReceiveValue(null);chooser=null;note("没有可用的文件管理器。");
                }
                return true;
            }
        });
        web.loadUrl(ORIGIN+"/index.html");
        // Compose overlays register their own handlers above the page-level fallback.
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed(){ back(); }
        });
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        showNext=intent.getBooleanExtra("showNext",false);
        nextFromWidget();
    }
    private void nextFromWidget(){
        if(!showNext||!ready||!trusted())return;
        showNext=false;
        web.evaluateJavascript("window.gkOpenNext && window.gkOpenNext()",null);
    }
    void back(){
        if(ui!=null&&ui.scene.dismiss())return;
        if(ui!=null&&ui.applyingPaper())return;
        if(sync!=null&&sync.cancel())return;
        if(!ready||!trusted()){finish();return;}
        web.evaluateJavascript("window.gkBack && window.gkBack()",s->{if(!"true".equals(s))moveTaskToBack(true);});
    }
    private void sendCourse(){
        if(!ready||!trusted())return;
        if(schoolSession!=null){
            web.evaluateJavascript("window.gkSchoolSession&&window.gkSchoolSession("+JSONObject.quote(schoolSession)+")",null);
            schoolSession=null;
        }
        if(received==null)return;
        String js="window.gkImportFromSchool("+JSONObject.quote(received)+")";
        received=null;web.evaluateJavascript(js,null);
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        boolean valid=uri!=null&&"content".equals(uri.getScheme());
        if(code==GridWallpaper.PICK){
            if(valid&&ui!=null)ui.wallpaper.selected(uri);
            else if(result==RESULT_OK&&ui!=null)ui.notice("无法读取这张照片");
            return;
        }
        if(code==RESTORE&&valid){
            io.execute(()->{
                try(InputStream stream=getContentResolver().openInputStream(uri);ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                    if(stream==null)throw new IOException();
                    byte[] buffer=new byte[24576];int length;
                    while((length=stream.read(buffer))!=-1){
                        if(bytes.size()+length>16*1024*1024)throw new IOException();
                        bytes.write(buffer,0,length);
                    }
                    String encoded=android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP);
                    runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())event("restore","",encoded);});
                }catch(IOException|RuntimeException e){
                    runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())note("无法读取文件。JSON 备份最大 16 MB，Excel 最大 4 MB。");});
                }
            });
        }
        if(code==OPEN&&chooser!=null){
            chooser.onReceiveValue(valid?new Uri[]{uri}:null);chooser=null;
        }
        if(code==SCHOOL&&result==RESULT_OK&&data!=null){
            String state=data.getStringExtra("schoolSession");
            if("cleared".equals(state)||"interactive".equals(state))schoolSession=state;
            received=data.getStringExtra("timetable");sendCourse();
        }
        if(code==SAVE){
            final String content=saving;saving=null;
            final boolean png=savingImage;savingImage=false;
            if(valid&&content!=null)io.execute(()->{
                try(OutputStream os=getContentResolver().openOutputStream(uri,"wt")){
                    if(os==null)throw new IOException();
                    os.write(png?android.util.Base64.decode(content,android.util.Base64.NO_WRAP):content.getBytes(StandardCharsets.UTF_8));
                    os.flush();runOnUiThread(()->note("文件已保存"));
                }catch(Exception e){runOnUiThread(()->note("保存失败，请重新选择位置。"));}
            });
        }
    }
    @Override protected void onResume(){
        super.onResume();systemAppearance();
        if(ui!=null){ui.resumeWidget();ui.displayMode.windowChanged();}
        if(ready)refreshWidget(false);
        if(ready&&trusted())web.evaluateJavascript("window.gkSyncResume&&window.gkSyncResume();window.gkPlannerWake&&window.gkPlannerWake()",null);
    }
    @Override protected void onPause(){
        if(ui!=null){ui.pauseWidget();ui.displayMode.cancelPending();}
        if(ready&&trusted())web.evaluateJavascript("window.gkSyncPause&&window.gkSyncPause()",null);
        // The system cookie store owns expiry. Flushing it never exports or
        // rewrites a session cookie or turns it into a permanent credential.
        flushSchoolSession();
        super.onPause();
    }
    @Override protected void onDestroy(){
        if(ui!=null)ui.displayMode.cancelPending();
        clearNotices();
        if(outlines!=null)outlines.dispose();
        if(releases!=null){releases.dispose();releases=null;}
        if(sync!=null){sync.dispose();sync=null;}
        if(chooser!=null)chooser.onReceiveValue(null);
        if(web!=null){
            web.removeJavascriptInterface("GuankeDevice");frame.removeView(web);
            web.stopLoading();web.destroy();web=null;
        }
        if(ui!=null)ui.dispose();ui=null;sceneRoot=null;io.shutdown();super.onDestroy();
    }
}
