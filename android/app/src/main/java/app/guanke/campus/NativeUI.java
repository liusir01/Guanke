package app.guanke.campus;

import android.animation.ValueAnimator;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.widget.FrameLayout;
import org.json.JSONArray;
import org.json.JSONObject;

/** Lifecycle, device actions and the typed bridge. All app content is composed in CampusRoot. */
final class NativeUI extends FrameLayout {
    final MainActivity host;
    final float density;
    final int[] accents={0xff367bf5,0xff079d83,0xffed793a,0xff8763e9,0xffe35580,0xff008cb1,0xff599124,0xffae7511};
    final int[] washes={0xffe4efff,0xffdef5ee,0xffffeddf,0xffefe9fc,0xffffe8ee,0xffe1f5fb,0xffedf6e3,0xfffff3d8};
    final String[] tabs={"agenda","table","school","me"};
    final CampusRoot scene;
    final TimetableDisplay displayMode;
    final GridWallpaper wallpaper=new GridWallpaper(this);
    private boolean paperCommit;
    private int paperSelection=-1, paperErrors, paperTarget=-1;
    private JSONObject last;
    private String panelKey="";
    private boolean dark=false,destroyed=false;
    int ink,muted,blue,card,edge,fieldBg,canvasBg;
    private int safeLeft,safeTop,safeRight,bottomSafe,keyboard;

    NativeUI(MainActivity activity){
        super(activity);host=activity;density=getResources().getDisplayMetrics().density;
        displayMode=new TimetableDisplay(this);
        colors((getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES);
        setClipChildren(true);setClipToPadding(false);setFocusable(true);setFocusableInTouchMode(true);
        scene=new CampusRoot(this);
    }
    private int safeHeight(){return getHeight()-safeTop-bottomSafe;}
    private int safeWidth(){return getWidth()-safeLeft-safeRight;}
    void systemSpace(int left,int top,int right,int bottom,int ime){
        safeLeft=left;safeTop=top;safeRight=right;bottomSafe=bottom;keyboard=ime;
        position();
    }
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        super.onSizeChanged(w,h,oldW,oldH);position();
    }
    private void position(){
        if(scene!=null)scene.place(landscapeTablet(),safeLeft,safeTop,safeRight,bottomSafe,Math.max(keyboard,bottomSafe));
    }
    boolean landscapeTablet(){return safeWidth()>=dp(975)&&safeHeight()>=dp(515)&&safeWidth()>safeHeight();}
    void colors(boolean night){
        dark=night;ink=night?0xffeff4ff:0xff1d3048;muted=night?0xffc4d5eb:0xff455972;
        card=night?0xcf20324b:0xbfffffff;edge=0;
        fieldBg=night?0xaa293c58:0x99edf4ff;blue=night?0xffabd1ff:0xff084ba8;
        canvasBg=night?0xff0c1526:0xfff1f6fe;
    }
    // Consistent contrast across cards, narrow schedule cells and both system appearances.
    int statusInk(JSONObject data,int fallback){
        switch(data.optInt("signal",-1)){
            case 0:return dark?0xffa5d7ff:0xff0a4fa8;
            case 1:return dark?0xff77ebc4:0xff00634f;
            case 2:return dark?0xffffc785:0xff904000;
            case 3:return dark?0xffdbbcff:0xff6138a9;
            case 4:return dark?0xffffadb8:0xffaa1535;
            case 7:return muted;
            default:return fallback;
        }
    }
    int tint(int i){return accents[Math.floorMod(i,8)];}
    int pale(int i){return dark?mix(0xff192840,tint(i),.27f):washes[Math.floorMod(i,8)];}
    int front(int i){return dark?mix(tint(i),Color.WHITE,.74f):mix(tint(i),0xff071935,.56f);}
    static int mix(int a,int b,float t){
        return Color.rgb(Math.round(Color.red(a)*(1-t)+Color.red(b)*t),Math.round(Color.green(a)*(1-t)+Color.green(b)*t),Math.round(Color.blue(a)*(1-t)+Color.blue(b)*t));
    }
    static int alpha(int color,int a){return(color&0xffffff)|(a<<24);}
    int dp(float v){return Math.round(density*v);}
    GradientDrawable round(int color,float radius,int stroke){
        return new SmoothSurface(color,dp(radius),stroke,Math.max(1,dp(.7f)));
    }
    boolean night(){return dark;}
    boolean motion(){return ValueAnimator.areAnimatorsEnabled()&&(last==null||!last.optBoolean("reduceMotion"));}
    void wallpaperChanged(){
        if(!destroyed&&last!=null)scene.refreshPaper();
    }
    private boolean widgetPaused;
    static boolean xiaomiWidget(){
        for(String name:new String[]{Build.MANUFACTURER,Build.BRAND})
            if("xiaomi".equalsIgnoreCase(name)||"redmi".equalsIgnoreCase(name)||"poco".equalsIgnoreCase(name))return true;
        return false;
    }
    private boolean widgetPanel(){
        return !destroyed&&!host.isFinishing()&&!host.isDestroyed()
                &&isAttachedToWindow()&&isShown()
                &&panelKey.startsWith("widgetHelp|");
    }
    private boolean widgetForeground(){
        return widgetPanel()&&!widgetPaused&&host.hasWindowFocus()&&hasWindowFocus();
    }
    private void dismissWidgetGuide(){scene.guide(false);}
    private void showWidgetGuide(){
        if(xiaomiWidget()&&widgetForeground())scene.guide(true);
    }
    void manualWidgetGuide(){
        if(!widgetPanel()||widgetPaused||!xiaomiWidget())return;
        // A manual guide is informational. Cancel only an unsent tap, never
        // the observer for a real request that may still finish binding.
        if(tapUntil!=0){
            tapUntil=0;removeCallbacks(retryPin);
            widgetMessage(widgetSummary());
        }
        scene.manualGuide();
    }
    void retryWidget(){
        if(!scene.guiding())return;
        dismissWidgetGuide();queuePin(true);
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(!focused)pinFocusLost();else continuePin();
    }
    private void pinFocusLost(){
        removeCallbacks(checkPin);
        if(pinDeadline==0)return;
        long now=android.os.SystemClock.elapsedRealtime();
        if(lostAt==0){lostAt=now;focusProbeUntil=now+3000;}
        // A transient overlay may disappear without another focus callback
        // reaching this child. Probe focus briefly, never send another request.
        if(widgetPaused)return;
        if(now<focusProbeUntil){postDelayed(checkPin,350);return;}
        // No focus event arrived. Keep listening for a late binding but let
        // the next explicit tap start a fresh request, even on a silent ROM.
        pinDeadline=lostAt=0;guidePending=false;
        widgetMessage("尚未确认新增，请查看桌面。若没有新组件，可重试或手动添加。");
    }
    private void continuePin(){
        if(widgetPaused||!widgetPanel())return;
        if(tapUntil>0){
            removeCallbacks(retryPin);postDelayed(retryPin,32);
        }else if(pinDeadline>0){
            if(!widgetForeground()){
                // onResume often precedes window focus. Check once after
                // dispatch instead of counting that interval as user input.
                removeCallbacks(checkPin);postDelayed(checkPin,350);return;
            }
            long now=android.os.SystemClock.elapsedRealtime();
            if(lostAt>0){
                // A very short focus loss can be a launcher that silently
                // closed. A longer absence may mean the user cancelled.
                if(now-lostAt>3000)guidePending=false;
                lostAt=0;
                pinDeadline=Math.max(now+450,Math.min(pinDeadline,now+1500));
            }
            removeCallbacks(checkPin);postDelayed(checkPin,300);
        }else if(pinAttempt!=0)checkWidgetPlacement();
    }
    @Override protected void onDetachedFromWindow(){
        stopWidgetPin();
        super.onDetachedFromWindow();
    }
    private void stopWidgetPin(){
        guidePending=false;previousWidgets=null;pinDeadline=pinAttempt=tapUntil=lostAt=0;
        ScheduleWidget.unwatch(pinSignal);
        removeCallbacks(checkPin);removeCallbacks(retryPin);dismissWidgetGuide();
    }
    private int[] previousWidgets,knownWidgets;
    private int reportedCount;
    private long pinDeadline,pinAttempt,tapUntil,lostAt,focusProbeUntil;
    private boolean guidePending,minimalPin,pinAcknowledged;
    private final Runnable checkPin=this::checkWidgetPlacement;
    private final Runnable retryPin=this::sendWidgetTap;
    private final Runnable pinSignal=()->{
        if(pinAttempt!=0&&!widgetPaused&&widgetPanel())checkWidgetPlacement();
    };
    private int[] readWidgets(){
        int[] ids=ScheduleWidget.installed(host);
        if(ids!=null&&ids.length>0)knownWidgets=ScheduleWidget.mergeIds(knownWidgets,ids);
        return ids;
    }
    private String widgetSummary(){
        if(pinDeadline>0)return "已请求添加，请在桌面弹窗中确认。";
        int[] ids=readWidgets();
        String count=ids==null?"暂时无法读取组件状态":ids.length==0?"尚未添加组件":"已添加 "+ids.length+" 个组件";
        if(!ScheduleWidget.supported(host))return count+"。当前桌面可能不支持直接添加，可手动添加。";
        return count;
    }
    void widgetMessage(String message){
        if(destroyed)return;
        if(panelKey.startsWith("widgetHelp|"))scene.widgetMessage(message);
        else notice(message);
    }
    private void widgetSettings(String action){
        if(!panelKey.startsWith("widgetHelp|"))return;
        stopWidgetPin();
        Intent target;
        switch(action){
            case "widgetHome":target=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);break;
            case "widgetLauncher":target=new Intent(android.provider.Settings.ACTION_HOME_SETTINGS);break;
            case "widgetApp":target=new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.fromParts("package",host.getPackageName(),null));break;
            default:return;
        }
        try{host.startActivity(target);}
        catch(RuntimeException unavailable){
            if("widgetHome".equals(action)){widgetMessage("请用系统手势或主屏键回到桌面，长按空白处添加。");return;}
            widgetMessage("当前系统无法直达该页面，请在设置中搜索「默认桌面」或「应用管理」。");
            try{host.startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS));}
            catch(RuntimeException ignored){/* Keep the manual instructions visible. */}
        }
    }
    private void pinWidget(){queuePin(false);}
    private void queuePin(boolean minimal){
        if(!widgetPanel()){
            if(!destroyed&&isAttachedToWindow()&&panelKey.startsWith("widgetHelp|"))
                widgetMessage("组件面板尚未就绪，请稍后重试。");
            return;
        }
        if(tapUntil>0)return;
        if(pinDeadline>0){
            checkWidgetPlacement();
            if(pinDeadline>0)widgetMessage("正在等待桌面确认，也可手动添加。");
            return;
        }
        // One bounded foreground handoff for this tap only. In particular,
        // dismissing our own guide need not generate a new focus callback.
        minimalPin=minimal;
        tapUntil=android.os.SystemClock.elapsedRealtime()+1500;
        widgetMessage(minimal?"正在尝试不带预览的添加请求…":
                widgetForeground()?"正在请求桌面添加…":"正在等待窗口就绪…");
        if(xiaomiWidget()||!widgetForeground())postDelayed(retryPin,32);
        else sendWidgetTap();
    }
    private void sendWidgetTap(){
        removeCallbacks(retryPin);
        if(tapUntil==0)return;
        if(!widgetPanel()){stopWidgetPin();return;}
        if(android.os.SystemClock.elapsedRealtime()>tapUntil){
            tapUntil=0;widgetMessage("窗口未就绪，尚未发出请求。请重试。");return;
        }
        if(!widgetForeground()||scene.guiding()){
            postDelayed(retryPin,100);return;
        }
        // A delayed success may beat a retry after the guide closed.
        if(minimalPin&&pinAttempt!=0){
            checkWidgetPlacement();
            if(tapUntil==0)return;
        }
        tapUntil=0;lostAt=0;pinAcknowledged=false;
        ScheduleWidget.unwatch(pinSignal);
        previousWidgets=null;pinAttempt=0;
        // A stale empty or partial read must not turn a previously seen
        // instance into a new one. Do not infer an empty baseline from null.
        int[] before=readWidgets();
        if(knownWidgets!=null)before=knownWidgets;
        reportedCount=-1;
        boolean xiaomi=xiaomiWidget();
        guidePending=xiaomi&&!minimalPin;
        ScheduleWidget.Pin request=minimalPin?ScheduleWidget.requestPin(host,true):ScheduleWidget.requestPin(host);
        if(request!=ScheduleWidget.Pin.SENT){
            switch(request){
                case UNSUPPORTED:widgetMessage("桌面未提供直接添加，可手动添加。");break;
                case RESTRICTED:widgetMessage("系统限制了添加，请检查应用权限。");break;
                case LOCKED:widgetMessage("请解锁手机后重试。");break;
                case REJECTED:widgetMessage("桌面未接受请求，请检查布局锁定和空位。");break;
                default:widgetMessage("暂时无法连接桌面，请重试或手动添加。");
            }
            if(guidePending)showWidgetGuide();
            guidePending=false;return;
        }
        // Some launchers allow pinning but hide widget IDs. Keep the timeout
        // active without treating an unknown set of previous IDs as empty.
        previousWidgets=before;
        pinAttempt=ScheduleWidget.pinAttempt();
        ScheduleWidget.watch(pinSignal);
        pinDeadline=android.os.SystemClock.elapsedRealtime()+(xiaomi?2200:5000);
        widgetMessage(widgetSummary());postDelayed(checkPin,1000);
    }
    private void checkWidgetPlacement(){
        removeCallbacks(checkPin);
        if(pinAttempt==0||!widgetPanel()||widgetPaused)return;
        if(pinDeadline>0&&!widgetForeground()&&ScheduleWidget.pinResponses()!=pinAttempt){
            pinFocusLost();return;
        }
        int[] after=readWidgets();
        if(ScheduleWidget.added(previousWidgets,after)){
            stopWidgetPin();
            host.refreshWidget(false);
            widgetMessage("已添加到桌面，共 "+after.length+" 个组件。");return;
        }
        if(ScheduleWidget.pinResponses()==pinAttempt){
            pinDeadline=tapUntil=0;guidePending=false;
            removeCallbacks(retryPin);dismissWidgetGuide();
            if(!pinAcknowledged||after!=null&&after.length!=reportedCount){
                reportedCount=after==null?-1:after.length;
                widgetMessage("桌面已响应添加请求。"+(reportedCount>0?"当前检测到 "+reportedCount+" 个组件。":"")+"请返回桌面检查组件。");
            }
            if(!pinAcknowledged){
                pinAcknowledged=true;
                // Some launchers publish the new ID just after the callback.
                postDelayed(checkPin,650);
            }
            return;
        }
        if(pinDeadline==0&&(after==null||after.length==reportedCount))return;
        if(lostAt>0){continuePin();return;}
        long left=pinDeadline-android.os.SystemClock.elapsedRealtime();
        if(left>0){postDelayed(checkPin,Math.min(3000,left));return;}
        // Keep observing callbacks while this panel stays open. Do not poll
        // indefinitely or infer success from a pre-existing widget.
        pinDeadline=0;
        boolean fallback=guidePending;
        guidePending=false;
        reportedCount=after==null?-1:after.length;
        if(after==null){
            widgetMessage("请查看桌面。若没有新组件，可重试或手动添加。");
        }else if(previousWidgets==null&&after.length>0){
            // An instance is visible now, but it could predate this request.
            // Avoid prompting another pin while the user checks the desktop.
            dismissWidgetGuide();
            widgetMessage("当前检测到 "+after.length+" 个组件，尚未确认新增。可手动添加。");
            return;
        }else widgetMessage((after.length>0?"桌面已有 "+after.length+" 个组件。":"")+"尚未确认新增，可重试或手动添加。");
        if(fallback)showWidgetGuide();
    }
    void pauseWidget(){
        widgetPaused=true;pinFocusLost();
        removeCallbacks(retryPin);dismissWidgetGuide();
    }
    void resumeWidget(){
        widgetPaused=false;
        // onResume may precede focus by several frames after a long absence.
        // Restart only the bounded focus probe, not the cancellation timer.
        if(pinDeadline>0)focusProbeUntil=android.os.SystemClock.elapsedRealtime()+3000;
        if(pinAttempt!=0||tapUntil!=0)continuePin();
        else if(widgetPanel())widgetMessage(widgetSummary());
    }
    boolean applyingPaper(){return paperCommit||wallpaper.applying();}
    private final Runnable paperDeadline=()->{
        if(!applyingPaper())return;
        rejectPaper();
        notice("课表设置保存超时，已保留原图，请重试");
    };
    private void rejectPaper(){
        removeCallbacks(paperDeadline);
        paperCommit=false;
        wallpaper.rejectDraft();
    }
    void commitPaper(){
        if(destroyed||!panelKey.startsWith("gridPaper|")||!host.wallpaperReady()){
            rejectPaper();
            if(!destroyed)notice("课表尚未就绪，请稍后重试");
            return;
        }
        paperCommit=true;
        removeCallbacks(paperDeadline);
        postDelayed(paperDeadline,16000);
        host.event("do","grid:paperApply","");
    }
    void send(String action){
        if(destroyed||action==null||action.isEmpty()||applyingPaper())return;
        if("grid:paperApply".equals(action)){
            if(!panelKey.startsWith("gridPaper|"))return;
            if(paperTarget!=paperSelection||paperSelection<0){
                notice("正在更新预览，请稍后再点应用");return;
            }
            removeCallbacks(paperDeadline);
            wallpaper.applyDraft(paperSelection);
            if(wallpaper.applying()&&!paperCommit)postDelayed(paperDeadline,30000);
            return;
        }
        if(panelKey.startsWith("gridPaper|")&&action.matches("grid:wall:[0-5]")){
            paperTarget=action.charAt(action.length()-1)-'0';
            if(paperTarget!=4)wallpaper.preferPreset();
        }
        if("pinWidget".equals(action)){pinWidget();return;}
        if("refreshWidget".equals(action)){host.refreshWidget(true);return;}
        if("widgetHome".equals(action)||"widgetLauncher".equals(action)||"widgetApp".equals(action)){
            widgetSettings(action);return;
        }
        host.event("do",action,"");
    }
    void field(int id,String value){if(!destroyed)host.event("field",Integer.toString(id),value);}
    void back(){if(!destroyed&&!applyingPaper())host.back();}
    void notice(String msg){if(!destroyed)scene.notice(msg);}
    void apply(JSONObject model,JSONObject panel,String pageId,String toast){
        if(destroyed)return;
        last=model;
        boolean night=model.optBoolean("dark");
        if(night!=dark)colors(night);
        displayMode.changed();
        String key=panel==null?"":panel.optString("key");
        boolean replace=!key.equals(panelKey);
        if(replace&&panelKey.startsWith("widgetHelp|"))stopWidgetPin();
        if(replace&&panelKey.startsWith("gridPaper|"))
            finishPaper(key.startsWith("gridStyle|")&&panel!=null&&panel.optBoolean("paperApplied"));
        if(panel!=null&&key.startsWith("gridPaper|")){
            int errors=panel.optInt("paperError");
            JSONArray list=panel.optJSONArray("rows");
            JSONObject first=list==null?null:list.optJSONObject(0);
            JSONObject draft=first==null?null:first.optJSONObject("style");
            paperSelection=draft==null?-1:draft.optInt("wall");
            if(replace||errors!=paperErrors){
                if(!replace)rejectPaper();
                paperTarget=paperSelection;paperErrors=errors;
                wallpaper.beginDraft();
            }
        }
        panelKey=key;
        if(replace&&key.startsWith("widgetHelp|")){
            knownWidgets=null;
            scene.widgetMessage(widgetSummary());
        }
        scene.present(model,panel,pageId);
        if(!toast.isEmpty())notice(toast);
    }
    private void finishPaper(boolean acknowledged){
        boolean applied=paperCommit&&acknowledged;
        removeCallbacks(paperDeadline);
        if(applied)wallpaper.confirmDraft();else wallpaper.cancelDraft();
        paperSelection=paperTarget=-1;paperErrors=0;paperCommit=false;
    }
    void dispose(){
        destroyed=true;
        removeCallbacks(paperDeadline);
        displayMode.covered(true);wallpaper.dispose();stopWidgetPin();
        scene.dispose();last=null;
    }
}
