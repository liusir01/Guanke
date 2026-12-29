package app.guanke.campus;

import android.animation.ValueAnimator;
import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.Build;
import android.text.*;
import android.util.TypedValue;
import android.view.*;
import android.view.inputmethod.*;
import android.view.animation.*;
import android.view.animation.Interpolator;
import android.widget.*;
import org.json.*;
import java.util.*;
import static android.view.ViewGroup.LayoutParams.*;

/** Native Android views for the timetable, navigation, queries and editors.
 * Only typed data and allowlisted actions cross the local model boundary. */
final class NativeUI extends FrameLayout {
    final MainActivity host;
    final float density;
    final int[] accents={0xff367bf5,0xff079d83,0xffed793a,0xff8763e9,0xffe35580,0xff008cb1,0xff599124,0xffae7511};
    final int[] washes={0xffe4efff,0xffdef5ee,0xffffeddf,0xffefe9fc,0xffffe8ee,0xffe1f5fb,0xffedf6e3,0xfffff3d8};
    final String[] tabs={"agenda","table","school","me"};
    final Interpolator settle=new PathInterpolator(.18f,.82f,.22f,1);
    final Interpolator smooth=new PathInterpolator(.2f,.8f,.25f,1);
    final CampusRoot scene;
    private final GlassMaterial.EdgeFade fade;
    final Panels components;
    final TimetableDisplay displayMode;
    final GlassSegments.Transition segments=new GlassSegments.Transition();
    final GridWallpaper wallpaper=new GridWallpaper(this);
    private final StudyRows studyRows=new StudyRows(this);
    private boolean updatingQuery,paperCommit;
    private PaperPreview paperEditor;
    private int paperSelection=-1, paperErrors, paperTarget=-1;
    private final PanelOffsets panelOffsets=new PanelOffsets();
    final GlassPage pageHost;
    private JSONObject last;
    private View content,mask,sheet;
    Bitmap sheetImage,buttonImage;
    private AgendaPane agenda;
    // Keep only the small, collapsed dashboard across a trip to another tab.
    // Never keep its expanded list, or reuse a surface across data revisions.
    private AgendaPane parkedHome;
    private View parkedPage;
    private String parkedKey;
    private void dropHome(){parkedPage=null;parkedHome=null;parkedKey=null;}
    private String lastView="",lastSection="";
    private int lastDate;
    private WeekPager weekPager;
    private View inspector,dailyRows;
    private boolean lastOverview;
    private LinearLayout body;
    private ScrollView mainScroll,sheetScroll;
    private static final Object STUDY_PROGRESS_LABEL=new Object();
    private String active="",signature="",panelKey="",panelSignature="";
    private boolean dark=false,destroyed=false;
    private View waiting,toaster;
    int ink,muted,blue,card,edge,fieldBg,canvasBg;
    private long stamp;
    private int bottomSafe,keyboard;
    int safeHeight(){return getHeight()-getPaddingTop()-bottomSafe;}
    int safeWidth(){return getWidth()-getPaddingLeft()-getPaddingRight();}
    void systemSpace(int left,int top,int right,int bottom,int ime){
        boolean shape=left!=getPaddingLeft()||right!=getPaddingRight()||top!=getPaddingTop()||bottomSafe!=bottom;
        if(!shape&&ime==keyboard)return;
        bottomSafe=bottom;keyboard=ime;
        setPadding(left,top,right,0);
        scene.place(bottomSafe);
        if(shape){
            sheetImage=buttonImage=null;dropHome();positionBar();
            if(mask!=null){FrameLayout.LayoutParams dim=(FrameLayout.LayoutParams)mask.getLayoutParams();dim.setMargins(-left,-top,-right,0);mask.setLayoutParams(dim);}
            if(last!=null){signature="";panelSignature="";post(()->{if(!destroyed)apply(last);});}
        }
        if(sheet!=null){
            FrameLayout.LayoutParams p=(FrameLayout.LayoutParams)sheet.getLayoutParams();
            p.gravity=panelGravity();p.bottomMargin=sheetBottom();sheet.setLayoutParams(p);
        }
    }
    int pickerBottom(){return Math.max(keyboard,bottomSafe);}
    int sheetBottom(){return Math.max(keyboard,bottomSafe)+(safeWidth()>dp(660)?0:dp(6));}
    private int panelGravity(){
        return Gravity.CENTER_HORIZONTAL|(safeWidth()>dp(660)&&keyboard<=bottomSafe?Gravity.CENTER_VERTICAL:Gravity.BOTTOM);
    }
    NativeUI(MainActivity activity){
        super(activity);host=activity;components=new Panels(this);density=getResources().getDisplayMetrics().density;
        displayMode=new TimetableDisplay(this);
        colors((getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES);
        setClipChildren(true);setClipToPadding(false);setFocusable(true);setFocusableInTouchMode(true);
        pageHost=new GlassPage(this);addView(pageHost,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout loading=column();loading.setGravity(Gravity.CENTER);
        ImageView image=new ImageView(host);image.setImageResource(R.mipmap.ic_launcher);
        loading.addView(image,new LinearLayout.LayoutParams(dp(70),dp(70)));
        loading.addView(label("i莞大",22,ink,true,Gravity.CENTER),lp(-1,dp(64)));
        waiting=loading;addView(loading,new FrameLayout.LayoutParams(-1,-1));
        scene=new CampusRoot(this);
        fade=new GlassMaterial.EdgeFade(this);
        addView(fade,new FrameLayout.LayoutParams(-1,0,Gravity.BOTTOM));
        postDelayed(()->{if(last==null&&!destroyed){
            TextView retry=label("重新载入本机课表",16,blue,true,Gravity.CENTER);
            retry.setOnClickListener(v->host.reloadLocal());retry.setBackground(GlassMaterial.Shell.action(this,24,false));
            pad(retry,16,6);touchFeedback(retry);loading.addView(retry,lp(-2,dp(50)));
        }},10000);
    }
    void colors(boolean night){
        dark=night;ink=night?0xffeff4ff:0xff1d3048;muted=night?0xffc4d5eb:0xff455972;
        card=night?0xcf20324b:0xbfffffff;edge=0;
        fieldBg=night?0xaa293c58:0x99edf4ff;blue=night?0xffabd1ff:0xff084ba8;
        canvasBg=night?0xff0c1526:0xfff1f6fe;
        setBackground(new GlassMaterial.Sky(night));
        if(fade!=null){fade.insets(bottomSafe,landscapeTablet());fade.invalidate();}
    }
    private void pageBackground(JSONObject week){
        JSONObject style=week==null?null:week.optJSONObject("style");
        int wall=style==null?0:style.optInt("wall");
        int shade=style==null?0:style.optInt("veil",50);
        Bitmap photo=wall==4?wallpaper.current():wall==5?wallpaper.lake():null;
        if((wall==4||wall==5)&&photo==null)wall=0;
        GridTheme paper=getBackground() instanceof GlassMaterial.Sky?
                ((GlassMaterial.Sky)getBackground()).paper:null;
        if(paper==null?wall==0:paper.matches(wall,shade,photo))return;
        // One root image for every column, inset and tab bar. Reuse it
        // through date changes, scrolling and the three-week pager.
        GlassMaterial.Sky sky=new GlassMaterial.Sky(dark,wall==0?null:new GridTheme(this,style));
        setBackground(sky);sky.setBounds(0,0,getWidth(),getHeight());
        sheetImage=buttonImage=null;
        if(sheet!=null)sheet.invalidate();
        fade.insets(bottomSafe,landscapeTablet());
        fade.invalidate();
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
    void surface(View v,float radius){v.setBackground(radius>=23?new GlassMaterial.Shell(this,radius,false):round(card,radius,edge));}
    TextView label(String s,float size,int color,boolean bold,int gravity){
        TextView v=new TextView(host);v.setText(s);v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP,size);v.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));
        v.setIncludeFontPadding(false);v.setGravity(gravity);v.setLineSpacing(0,1.08f);
        v.setFontFeatureSettings("tnum");
        if(Build.VERSION.SDK_INT>=28) v.setFallbackLineSpacing(true);
        return v;
    }
    TextView bounded(String s,float size,int color,boolean bold,int lines){
        TextView t=label(s,size,color,bold,Gravity.START|Gravity.CENTER_VERTICAL);
        t.setMaxLines(lines);t.setEllipsize(TextUtils.TruncateAt.END);return t;
    }
    LinearLayout column(){LinearLayout v=new LinearLayout(host);v.setOrientation(LinearLayout.VERTICAL);return v;}
    LinearLayout row(){LinearLayout v=new LinearLayout(host);v.setOrientation(LinearLayout.HORIZONTAL);v.setGravity(Gravity.CENTER_VERTICAL);return v;}
    LinearLayout.LayoutParams lp(int width,int height){return new LinearLayout.LayoutParams(width,height);}
    LinearLayout.LayoutParams flex(int h){return new LinearLayout.LayoutParams(0,h,1);}
    void place(LinearLayout parent,View v,int top){
        LinearLayout.LayoutParams p=lp(-1,-2);p.topMargin=dp(top);parent.addView(v,p);
    }
    void pad(View v,int h,int vertical){v.setPadding(dp(h),dp(vertical),dp(h),dp(vertical));}
    boolean night(){return dark;}
    boolean motion(){return ValueAnimator.areAnimatorsEnabled()&&(last==null||!last.optBoolean("reduceMotion"));}
    void wallpaperChanged(){
        if(destroyed||last==null)return;
        // Replacing a photo keeps wall=4, so JSON signatures alone cannot
        // invalidate the existing preview and measured week panes.
        if(weekPager!=null&&weekPager.style.optInt("wall")>=4)signature="";
        if(panelKey.startsWith("gridStyle|")||panelKey.startsWith("gridPaper|"))panelSignature="";
        sheetImage=buttonImage=null;
        apply(last);
    }
    private static final String WIDGET_STATUS="widgetHelpStatus";
    private Dialog widgetDialog;
    private boolean widgetPaused;
    private static boolean xiaomiWidget(){
        for(String name:new String[]{Build.MANUFACTURER,Build.BRAND})
            if("xiaomi".equalsIgnoreCase(name)||"redmi".equalsIgnoreCase(name)||"poco".equalsIgnoreCase(name))return true;
        return false;
    }
    private boolean widgetPanel(){
        return !destroyed&&!host.isFinishing()&&!host.isDestroyed()
                &&isAttachedToWindow()&&isShown()
                &&panelKey.startsWith("widgetHelp|")&&body!=null&&body.findViewWithTag(WIDGET_STATUS)!=null;
    }
    private boolean widgetForeground(){
        return widgetPanel()&&!widgetPaused&&host.hasWindowFocus()&&hasWindowFocus();
    }
    private void widgetFeedback(String text){
        widgetMessage(text);
        // The status row can be above the scroll viewport at larger font sizes.
        if(xiaomiWidget()&&!widgetPaused)notice(text);
    }
    private void dismissWidgetGuide(){
        Dialog dialog=widgetDialog;widgetDialog=null;
        if(dialog!=null&&dialog.isShowing())dialog.dismiss();
    }
    private void showWidgetGuide(){
        if(!xiaomiWidget()||!widgetForeground()||widgetDialog!=null)return;
        Dialog dialog=XiaomiWidgetGuide.create(this,()->queuePin(true),()->widgetSettings("widgetHome"));
        dialog.setOnDismissListener(d->{if(widgetDialog==d)widgetDialog=null;});
        widgetDialog=dialog;
        try{dialog.show();}
        catch(WindowManager.BadTokenException|WindowManager.InvalidDisplayException gone){widgetDialog=null;}
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(!focused)pinFocusLost();else continuePin();
    }
    private void pinFocusLost(){
        removeCallbacks(checkPin);
        if(pinDeadline==0)return;
        long now=android.os.SystemClock.elapsedRealtime();
        if(lostAt==0)lostAt=now;
        // A transient overlay may disappear without another focus callback
        // reaching this child. Probe focus briefly, never send another request.
        if(!widgetPaused&&now-lostAt<3000)postDelayed(checkPin,350);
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
    private int[] previousWidgets;
    private long pinDeadline,pinAttempt,tapUntil,lostAt;
    private boolean guidePending,minimalPin,pinAcknowledged;
    private final Runnable checkPin=this::checkWidgetPlacement;
    private final Runnable retryPin=this::sendWidgetTap;
    private final Runnable pinSignal=()->{
        if(pinAttempt!=0&&!widgetPaused&&widgetPanel())checkWidgetPlacement();
    };
    private String widgetSummary(){
        if(pinDeadline>0)return "已请求添加，请在桌面弹窗中确认。";
        int[] ids=ScheduleWidget.installed(host);
        String count=ids==null?"暂时无法读取组件状态":ids.length==0?"尚未添加组件":"已添加 "+ids.length+" 个组件";
        if(!ScheduleWidget.supported(host))return count+"。当前桌面可能不支持直接添加，可手动添加。";
        return count;
    }
    void widgetMessage(String message){
        if(destroyed)return;
        TextView status=body==null?null:body.findViewWithTag(WIDGET_STATUS);
        if(status!=null)status.setText(message);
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
                notice("组件面板尚未就绪，请稍后再点添加。");
            return;
        }
        if(tapUntil>0)return;
        if(pinDeadline>0){
            checkWidgetPlacement();
            if(pinDeadline>0)widgetFeedback("正在等待桌面确认。若没有弹窗，可按下方说明添加。");
            return;
        }
        // One bounded foreground handoff for this tap only. In particular,
        // dismissing our own guide need not generate a new focus callback.
        minimalPin=minimal;
        tapUntil=android.os.SystemClock.elapsedRealtime()+1500;
        widgetFeedback(minimal?"正在尝试不带预览的添加请求…":
                widgetForeground()?"正在请求桌面添加…":"正在等待窗口就绪…");
        if(xiaomiWidget()||!widgetForeground())postDelayed(retryPin,32);
        else sendWidgetTap();
    }
    private void sendWidgetTap(){
        removeCallbacks(retryPin);
        if(tapUntil==0)return;
        if(!widgetPanel()){stopWidgetPin();return;}
        if(android.os.SystemClock.elapsedRealtime()>tapUntil){
            tapUntil=0;widgetFeedback("窗口未就绪，尚未发出请求。请再点添加到桌面。");return;
        }
        if(!widgetForeground()||widgetDialog!=null&&widgetDialog.isShowing()){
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
        int[] before=ScheduleWidget.installed(host);
        boolean xiaomi=xiaomiWidget();
        guidePending=xiaomi&&!minimalPin;
        ScheduleWidget.Pin request=minimalPin?ScheduleWidget.requestPin(host,true):ScheduleWidget.requestPin(host);
        if(request!=ScheduleWidget.Pin.SENT){
            switch(request){
                case UNSUPPORTED:widgetFeedback("当前桌面未提供直接添加，或系统限制了请求。可回桌面手动添加。");break;
                case RESTRICTED:widgetFeedback("系统限制了添加请求。请检查应用信息中的权限，或回桌面手动添加。");break;
                case LOCKED:widgetFeedback("请解锁手机并回到本页重试，或回桌面手动添加。");break;
                case REJECTED:widgetFeedback("桌面未接受请求。请检查桌面布局锁定和空位，或手动添加。");break;
                default:widgetFeedback("暂时无法连接桌面。请重试或回桌面手动添加。");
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
        int[] after=previousWidgets==null?null:ScheduleWidget.installed(host);
        if(ScheduleWidget.added(previousWidgets,after)){
            stopWidgetPin();
            host.refreshWidget(false);
            widgetFeedback("已添加到桌面，共 "+after.length+" 个组件。");return;
        }
        if(ScheduleWidget.pinResponses()==pinAttempt){
            pinDeadline=tapUntil=0;guidePending=false;
            removeCallbacks(retryPin);dismissWidgetGuide();
            if(!pinAcknowledged){
                pinAcknowledged=true;
                widgetMessage("桌面已响应添加请求，请返回桌面检查组件。");
                // Some launchers publish the new ID just after the callback.
                postDelayed(checkPin,650);
            }
            return;
        }
        if(pinDeadline==0)return;
        if(lostAt>0){continuePin();return;}
        long left=pinDeadline-android.os.SystemClock.elapsedRealtime();
        if(left>0){postDelayed(checkPin,Math.min(3000,left));return;}
        // Keep observing callbacks while this panel stays open. Do not poll
        // indefinitely or infer success from a pre-existing widget.
        pinDeadline=0;
        boolean fallback=guidePending;
        guidePending=false;
        if(after==null){
            widgetMessage("请先查看桌面。若没有新组件，可重试或按下方说明手动添加。");
        }else widgetMessage((after.length>0?"桌面已有 "+after.length+" 个组件。":"")+"尚未确认新增，可重新添加。");
        if(fallback)showWidgetGuide();
        else if(xiaomiWidget())notice("尚未确认新增。请检查桌面，或按下方图示手动添加。");
    }
    void pauseWidget(){
        widgetPaused=true;pinFocusLost();
        removeCallbacks(retryPin);dismissWidgetGuide();
    }
    void resumeWidget(){
        widgetPaused=false;
        if(pinAttempt!=0||tapUntil!=0)continuePin();
        else if(body!=null&&body.findViewWithTag(WIDGET_STATUS)!=null)widgetMessage(widgetSummary());
    }
    boolean inPaperWindow(View v){return paperEditor!=null&&paperEditor.getRootView()==v.getRootView();}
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
    void tap(View v,String action){
        if(action==null||action.isEmpty())return;
        v.setOnClickListener(view->send(action));
        touchFeedback(v);
    }
    void touchFeedback(View v){
        v.setFocusable(true);
        GlassMaterial.Shell.response(this,v);
        v.setOnTouchListener((view,e)->{
            int type=e.getActionMasked();
            if(!motion())return false;
            boolean down=type==MotionEvent.ACTION_DOWN,tracking=type==MotionEvent.ACTION_MOVE;
            if(!down&&!tracking&&type!=MotionEvent.ACTION_UP&&type!=MotionEvent.ACTION_CANCEL)return false;
            float w=view.getWidth(),h=view.getHeight();
            boolean lens=view.getBackground() instanceof GlassMaterial.Shell&&h>0&&h<=dp(55)&&w>0&&w<=dp(164);
            if((down||tracking)&&view.getForeground() instanceof GlassMaterial.Shell)
                view.getForeground().setHotspot(e.getX(),e.getY());
            if(lens){
                // Keep the label and the refracting button on the same layer.
                float tx=0,ty=0,sx=1,sy=1;
                if(down||tracking){
                    float x=e.getX()-.5f*w,y=e.getY()-.5f*h;
                    float minor=Math.min(w,h),major=Math.max(w,h),norm=Math.max(1f,(float)Math.hypot(x,y));
                    tx=minor*(float)Math.tanh(.05f*x/minor);
                    ty=minor*(float)Math.tanh(.05f*y/minor);
                    float grow=4*density/h;
                    sx+=grow*(1f+Math.min(1,w/h)*Math.min(.65f,x*x/(norm*major)));
                    sy+=grow*(1f+Math.min(1,h/w)*Math.min(.65f,y*y/(norm*major)));
                    view.drawableHotspotChanged(e.getX(),e.getY());
                }
                view.animate().translationX(tx).translationY(ty).scaleX(sx).scaleY(sy)
                        .setDuration(tracking?65:down?120:285).setInterpolator(down||tracking?settle:SheetHeader.RETURN).start();
            }else if(!tracking){
                float scale=down?.969f:1f;
                view.animate().scaleX(scale).scaleY(scale).setDuration(down?84:235).setInterpolator(down?smooth:SheetHeader.RETURN).start();
            }
            return false;
        });
    }
    TextView pill(String title,String code,boolean primary){
        TextView b=label(title,14,primary?Color.WHITE:blue,true,Gravity.CENTER);
        b.setMaxLines(2);b.setEllipsize(TextUtils.TruncateAt.END);b.setMinHeight(dp(42));pad(b,13,8);
        b.setBackground(GlassMaterial.Shell.action(this,23,primary));tap(b,code);return b;
    }
    ImageView roundControl(String name,String action,String description,float size){
        ImageView b=Glyph.icon(this,name,blue,size);
        int inset=dp((44-size)/2);b.setPadding(inset,inset,inset,inset);
        b.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        b.setContentDescription(description);b.setBackground(new GlassMaterial.Shell(this,22,false));
        b.setMinimumWidth(dp(44));b.setMinimumHeight(dp(44));tap(b,action);return b;
    }
    View titleBlock(String title,String note,float size){
        LinearLayout v=column();v.setGravity(Gravity.CENTER_VERTICAL);
        v.addView(bounded(title,size,ink,true,2),lp(-1,-2));
        if(!note.isEmpty()){TextView sub=bounded(note,12,muted,false,3);place(v,sub,5);}
        return v;
    }
    private void animateIn(View v,int dx,int dy,float scale,int duration){
        if(!motion())return;
        v.setTranslationX(dp(dx));v.setTranslationY(dp(dy));v.setAlpha(.24f);
        v.setScaleX(scale);v.setScaleY(scale);
        v.animate().translationX(0).translationY(0).scaleX(1f).scaleY(1f).alpha(1f).setDuration(duration).setInterpolator(v==sheet?SheetHeader.OPEN:settle).start();
    }
    private static int dateIndex(JSONObject board){
        return board==null?0:(board.optInt("week")-1)*7+board.optInt("day");
    }
    // Restore after measurement, before drawing the first frame of a new week.
    private static void restoreOffset(ScrollView view,int y){
        if(view==null||y<=0)return;
        view.addOnLayoutChangeListener(new OnLayoutChangeListener(){
            @Override public void onLayoutChange(View v,int l,int t,int r,int b,int ol,int ot,int or,int ob){
                v.removeOnLayoutChangeListener(this);
                v.scrollTo(0,y);
            }
        });
    }
    private boolean updateInspector(JSONObject before,JSONObject next){
        if(before==null||signature.isEmpty()||weekPager==null||inspector==null||
                !(inspector.getParent() instanceof LinearLayout)||!landscapeTablet()||
                !"table".equals(next.optString("tab"))||!before.optString("rows").equals(next.optString("rows")))return false;
        JSONObject week=next.optJSONObject("week");
        JSONArray boards=week==null?null:week.optJSONArray("boards");
        JSONObject center=boards==null?null:boards.optJSONObject(1);
        if(center==null||lastDate==dateIndex(center)||!weekPager.selectDay(week))return false;
        LinearLayout workspace=(LinearLayout)inspector.getParent();
        int index=workspace.indexOfChild(inspector),offset=inspector.getScrollY();
        ViewGroup.LayoutParams size=inspector.getLayoutParams();
        workspace.removeViewAt(index);
        inspector=new TermViews(this).dayPane(week,center);
        if(inspector instanceof ScrollView)restoreOffset((ScrollView)inspector,offset);
        workspace.addView(inspector,index,size);
        lastDate=dateIndex(center);

        return true;
    }
    void apply(JSONObject model){
        if(destroyed)return;
        JSONObject before=last;last=model;
        if(getWidth()==0){post(()->{if(last==model&&getWidth()>0)apply(model);});return;}
        if(waiting!=null){removeView(waiting);waiting=null;}
        boolean changedTheme=dark!=model.optBoolean("dark");
        if(changedTheme)colors(!dark);
        String tab=model.optString("tab","agenda");
        pageBackground("table".equals(tab)?model.optJSONObject("week"):null);
        displayMode.changed();
        JSONObject modal=model.optJSONObject("modal");
        JSONObject home=model.optJSONObject("home");
        int session=model.optInt("session");
        boolean sameData=!changedTheme&&session>0&&before!=null&&before.optInt("session")==session;
        if(!sameData){
            dropHome();
            // A parked snapshot must never outlive its data or account.
            // Reuse the neutral sky during a query; a paged response needn't
            // capture and blur the entire page on each update.
            if(sheet!=null){sheetImage=buttonImage=null;sheet.invalidate();}
        }
        String id;
        if(tab.equals("agenda")&&home!=null){
            // A minute tick must not replace the list or interrupt a scroll.
            id="agenda|"+home.optBoolean("expanded")+"|"+model.optString("action")+"|"+model.optString("actionLabel")
                +"|"+(home.optBoolean("expanded")||model.optJSONArray("rows")!=null&&model.optJSONArray("rows").length()>0?model.optString("rows"):"");
            if(agenda!=null&&!changedTheme&&id.equals(signature))agenda.refresh(home);
        }else id=tab+"|"+model.optString("title")+"|"+model.optString("sub")+"|"+model.optString("action")
            +"|"+model.optString("actionLabel")+"|"+model.optString("week")+"|"+model.optString("rows");
        if(!changedTheme&&!id.equals(signature)&&updateInspector(before,model))signature=id;
        if(!id.equals(signature)||changedTheme){
            int prev=Arrays.asList(tabs).indexOf(active),now=Arrays.asList(tabs).indexOf(tab);
            boolean turn=!active.isEmpty()&&!active.equals(tab);
            int y=mainScroll!=null&&!turn?mainScroll.getScrollY():0;
            View old=content;
            if(turn&&sameData&&agenda!=null&&before.optJSONObject("home")!=null&&
                    !before.optJSONObject("home").optBoolean("expanded")&&!signature.isEmpty()){
                parkedHome=agenda;parkedKey=signature;parkedPage=old;
            }
            active=tab;signature=id;
            JSONObject nextWeek=model.optJSONObject("week");
            String mode=nextWeek==null?tab:nextWeek.optBoolean("daily")?"day":"week";
            boolean overview=nextWeek!=null&&nextWeek.optBoolean("overview");
            JSONArray boards=nextWeek==null?null:nextWeek.optJSONArray("boards");
            JSONObject center=boards==null?null:boards.optJSONObject(1);
            int date=dateIndex(center);
            boolean paged=weekPager!=null&&weekPager.completedSlideTo(center);
            boolean modeChange=!turn&&!mode.equals(lastView);
            boolean reveal=!turn&&lastOverview!=overview;
            int previousDate=lastDate;
            lastView=mode;lastOverview=overview;lastDate=date;
            if(turn||!tab.equals("agenda"))agenda=null;
            content=mainPage(model);
            if(old!=null){
                old.animate().cancel();
                if(turn&&motion()){
                    old.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
                    old.animate().alpha(0).translationX(dp(prev<now?-25:25)).setInterpolator(smooth).setDuration(145)
                         .withEndAction(()->pageHost.removeView(old)).start();
                }else pageHost.removeView(old);
            }
            FrameLayout.LayoutParams param=new FrameLayout.LayoutParams(Math.min(safeWidth(),dp(1510)),-1,Gravity.TOP|Gravity.CENTER_HORIZONTAL);
            pageHost.addView(content,param);
            restoreOffset(mainScroll,y);
            if(turn||old==null)animateIn(content,turn?(prev<now?38:-38):0,turn?0:13,.989f,300);
            else if(modeChange||reveal||changedTheme)animateIn(mainScroll!=null?mainScroll:content,0,modeChange?15:8,.996f,240);
            else if(date>0&&previousDate!=date&&dailyRows!=null){
                // A drag already moved the header. Only bring in the new list.
                // Taps and picker jumps use chronological order across Sundays.
                animateIn(dailyRows,paged?0:date>previousDate?15:-15,0,1,paged?160:220);
            }

        }
        scene.present(Arrays.asList(tabs).indexOf(tab),modal==null);
        pageHost.setImportantForAccessibility(modal==null?IMPORTANT_FOR_ACCESSIBILITY_AUTO:IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        if(modal==null)hidePanel();else showPanel(modal,changedTheme);
        String notice=model.optString("toast");
        if(!notice.isEmpty())notice(notice);
    }
    boolean landscapeTablet(){return safeWidth()>=dp(975)&&safeHeight()>=dp(515)&&safeWidth()>safeHeight();}
    private void positionBar(){
        fade.insets(bottomSafe,landscapeTablet());
        scene.place(bottomSafe);
    }
    static float notesOpacity(int clearance,int scrollY,float density){
        // Notes enter at the lower rim and become opaque above the dock.
        // Never fade the week grid, time axis or the wallpaper itself.
        float t=Math.max(0f,Math.min(1f,(clearance/density-94f)/56f));
        // As soon as the user scrolls, reveal the entering row under
        // the lens as well. No timer, bitmap swap or release gesture.
        t=Math.max(t,Math.min(1f,Math.max(0,scrollY)/(36f*density)));
        return t*t*(3-2*t);
    }
    private View mainPage(JSONObject model){
        boolean firstInspector=inspector==null;
        weekPager=null;inspector=null;dailyRows=null;
        LinearLayout outer=column();String tab=model.optString("tab","agenda");int inset=dp(getWidth()>dp(680)?22:15);
        boolean center=tab.equals("me")||tab.equals("school");
        int limit=dp(center?1090:890);
        JSONObject wk=model.optJSONObject("week");
        JSONArray weekBoards=wk==null?null:wk.optJSONArray("boards");
        JSONObject cur=weekBoards==null?null:weekBoards.optJSONObject(1);
        boolean high=landscapeTablet(),split=high&&cur!=null&&!wk.optBoolean("daily");
        if(tab.equals("agenda")){
            mainScroll=null;
            JSONObject home=model.optJSONObject("home");
            if(home!=null&&parkedPage!=null&&parkedPage.getParent()==null&&signature.equals(parkedKey)){
                View page=parkedPage;agenda=parkedHome;dropHome();
                page.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
                page.setAlpha(1f);page.setTranslationX(0);page.setTranslationY(0);
                page.setScaleX(1f);page.setScaleY(1f);
                agenda.refresh(home);
                return page;
            }
            dropHome();
            agenda=new AgendaPane(this,model,inset,bottomSafe+dp(high?16:96),agenda);
            FrameLayout centered=new FrameLayout(host);
            centered.addView(agenda,new FrameLayout.LayoutParams(AgendaPane.pageWidth(this),-1,Gravity.TOP|Gravity.CENTER_HORIZONTAL));
            return centered;
        }
        boolean narrow=safeWidth()<dp(365);
        int titleInset=(high?inset:dp(23))+(high&&center?Math.max(0,(Math.min(safeWidth(),dp(1510))-limit)/2):0);
        LinearLayout top=row();top.setPadding(titleInset,dp(high?13:5),titleInset,dp(high?13:5));
        String title=model.optString("title");
        View lead;
        if(wk!=null){
            LinearLayout weekName=column();weekName.setGravity(Gravity.CENTER_VERTICAL);
            TextView heading=bounded(title,high?23:narrow?18:20,ink,true,1);
            heading.setAutoSizeTextTypeUniformWithConfiguration(dp(14),dp(high?23:narrow?18:20),1,TypedValue.COMPLEX_UNIT_PX);
            heading.setMaxWidth(dp(160));weekName.addView(heading,lp(-1,dp(high?31:26)));
            TextView dates=bounded(model.optString("sub"),12,muted,false,1);
            dates.setFontFeatureSettings("tnum");dates.setAutoSizeTextTypeUniformWithConfiguration(dp(9),dp(12),1,TypedValue.COMPLEX_UNIT_PX);
            weekName.addView(dates,lp(-1,dp(18)));
            weekName.setContentDescription("选择教学周，当前"+title);
            tap(weekName,"weeks");
            lead=weekName;
        }else {
            lead=titleBlock(title,model.optString("sub"),23);
            lead.setMinimumHeight(dp(high?56:52));
        }
        if(high){
            top.addView(lead,lp(dp(230),wk==null?-2:dp(56)));top.addView(new Space(host),flex(1));
        }else top.addView(lead,flex(wk==null?-2:dp(51)));
        if(wk!=null){
            if(wk.optBoolean("canToday")&&safeWidth()>dp(406))top.addView(roundControl("calendar-clock","today","回到今天",19),lp(dp(44),dp(44)));
            boolean daily=wk.optBoolean("daily");
            String modeName=daily?"日课表":"周课表",target=daily?"周课表":"日课表";
            TextView mode=pill(modeName,daily?"view:week":"view:day",false);
            mode.setMinHeight(dp(44));mode.setTextSize(13);
            mode.setContentDescription("当前是"+modeName+"，切换到"+target);
            mode.setTooltipText("切换到"+target);
            if(!narrow&&getResources().getConfiguration().fontScale<=1.25f)
                Glyph.prefix(mode,daily?"list":"columns-3",dp(17),dp(6));
            pad(mode,narrow?10:12,6);
            addSpace(top,mode,7);
            // Visitors have one labelled action in the banner or inspector.
            // Keep the toolbar action for signed-in users and partial models.
            if(!wk.optBoolean("demo")||cur==null){
                ImageView sync=roundControl(wk.optBoolean("busy")?"hourglass":"refresh-cw","syncMain",
                    wk.optBoolean("busy")?"查看同步进度":wk.optBoolean("demo")?"登录教务":"手动同步课表和调停课",19);
                addSpace(top,sync,6);
            }
            ImageView more=roundControl("settings-2","tableMenu","更多课表操作",22);
            more.setColorFilter(ink);addSpace(top,more,6);
        }else if(!model.optString("action").isEmpty()&&
                !(tab.equals("school")&&SchoolPane.replacesSearch(model.optJSONArray("rows"),model.optString("action")))){
            String fallback=tab.equals("school")?"教务系统":"设置";
            TextView b=pill(model.optString("actionLabel",fallback),model.optString("action"),false);
            b.setMaxWidth(Math.max(dp(106),safeWidth()/2));b.setMinHeight(dp(44));
            String action=model.optString("action");
            String glyph=action.equals("allServices")?"search":model.optString("glyph","settings-2");
            Glyph.prefix(b,glyph,dp(17),dp(6));top.addView(b);
        }
        if(high&&top.getChildCount()>2)CampusActions.trailing(this,top,top.getChildCount()-2);
        boolean glassBar=!high;
        if(!glassBar)outer.addView(top,lp(-1,-2));
        mainScroll=new ScrollView(host);mainScroll.setOverScrollMode(OVER_SCROLL_IF_CONTENT_SCROLLS);mainScroll.setVerticalScrollBarEnabled(false);
        mainScroll.setClipToPadding(false);
        LinearLayout page=column();int gutter=wk!=null?dp(getWidth()>dp(680)?18:8):inset;
        page.setPadding(gutter,dp(2),gutter,bottomSafe+dp(high?20:97));
        if(cur!=null){
            if(wk.optBoolean("welcome")){
                LinearLayout intro=row();surface(intro,20);intro.setPadding(dp(14),dp(6),dp(4),dp(6));
                LinearLayout copy=column();
                copy.addView(bounded("登录后查看你的课表",15,ink,true,2),lp(-1,-2));
                copy.addView(bounded("下方是示例 · 使用学校统一认证",12,muted,false,2),lp(-1,-2));
                intro.addView(copy,flex(-2));
                TextView login=label("登录教务",14,blue,true,Gravity.CENTER);
                pad(login,9,0);Glyph.prefix(login,"lock-keyhole",dp(15),dp(5));
                login.setBackground(GlassMaterial.Shell.action(this,22,false));tap(login,"syncMain");
                intro.addView(login,lp(-2,dp(44)));
                intro.addView(roundControl("x","dismissWelcome","先看示例",17),lp(dp(44),dp(44)));
                place(page,intro,3);
            }else if(wk.optBoolean("demo")&&!TermViews.sidebarLogin(wk,split)||wk.optBoolean("problem")||wk.optBoolean("busy")){
                LinearLayout intro=row();surface(intro,18);intro.setPadding(dp(14),dp(1),dp(6),dp(1));
                boolean demo=wk.optBoolean("demo")&&!wk.optBoolean("busy");
                String summary=wk.optBoolean("busy")?"正在同步":demo?"示例课表":"查看同步状态";
                intro.addView(bounded(summary,13,muted,false,1),flex(-2));
                TextView act=label(demo?"登录教务":"查看",13,blue,true,Gravity.CENTER);pad(act,10,0);
                act.setBackground(GlassMaterial.Shell.action(this,19,false));
                Glyph.prefix(act,demo?"lock-keyhole":"refresh-cw",dp(15),dp(6));tap(act,demo?"syncMain":"syncPanel");intro.addView(act,lp(-2,dp(38)));
                place(page,intro,1);
            }
            if(wk.optBoolean("overview")&&wk.optJSONObject("next")!=null)place(page,makeRow(wk.optJSONObject("next")),5);
            if(!cur.optString("change").isEmpty()){
                int signal=statusInk(cur,front(2));
                TextView b=bounded("  "+cur.optString("change")+"   ›",13,signal,true,1);pad(b,8,8);
                b.setBackground(GlassMaterial.Shell.action(this,17,false));Glyph.prefix(b,"shuffle",dp(16),dp(6));tap(b,"changes");place(page,b,5);
            }
            weekPager=new WeekPager(this,wk);place(page,weekPager,4);
        }
        if(wk!=null&&wk.optBoolean("daily")){
            LinearLayout rows=column();addRows(rows,model.optJSONArray("rows"));
            page.addView(rows,lp(-1,-2));dailyRows=rows;
        }else if(wk!=null&&!high&&model.optJSONArray("rows")!=null&&model.optJSONArray("rows").length()>0){
            // Stage notes below period eleven in the page itself, before
            // both the screen and the optical layer read its display list.
            LinearLayout notes=column();
            addRows(notes,model.optJSONArray("rows"));
            page.addView(notes,lp(-1,-2));
            ScrollView timeline=mainScroll;
            Runnable reveal=()->{
                int clearance=timeline.getHeight()-timeline.getPaddingTop()-bottomSafe-(notes.getTop()-timeline.getScrollY());
                float opacity=notesOpacity(clearance,timeline.getScrollY(),density);
                notes.setAlpha(opacity);
                int visibility=opacity==0?INVISIBLE:VISIBLE;
                if(notes.getVisibility()!=visibility)notes.setVisibility(visibility);
            };
            notes.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->reveal.run());
            timeline.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->reveal.run());
            timeline.setOnScrollChangeListener((v,x,y,px,py)->reveal.run());
        }else if(tab.equals("me")&&ProfilePane.supports(model.optJSONArray("rows"))){
            new ProfilePane(this,Math.min(safeWidth(),limit)-2*gutter).populate(page,model.optJSONArray("rows"));
        }else if(tab.equals("school")&&SchoolPane.supports(model.optJSONArray("rows"))){
            new SchoolPane(this,Math.min(safeWidth(),limit)-2*gutter).populate(page,model.optJSONArray("rows"));
        }else addRows(page,model.optJSONArray("rows"));
        mainScroll.addView(page,new ScrollView.LayoutParams(-1,-2));
        LinearLayout.LayoutParams fill=new LinearLayout.LayoutParams(-1,0,1);
        if(split){
            LinearLayout workspace=row();workspace.setGravity(Gravity.TOP);workspace.addView(mainScroll,flex(-1));
            inspector=new TermViews(this).dayPane(wk,cur);
            if(firstInspector)animateIn(inspector,13,0,1f,265);
            workspace.addView(inspector,
                lp(Math.min(dp(380),Math.max(dp(296),Math.round(.26f*safeWidth()))),-1));
            outer.addView(workspace,fill);
        }else if(wk==null&&safeWidth()>limit){
            FrameLayout centered=new FrameLayout(host);
            View centerPage=glassBar?new CampusNavigation(this,top,mainScroll,false,false):mainScroll;
            centered.addView(centerPage,new FrameLayout.LayoutParams(limit,-1,Gravity.TOP|Gravity.CENTER_HORIZONTAL));
            outer.addView(centered,fill);
        }else outer.addView(glassBar?new CampusNavigation(this,top,mainScroll,false,wk!=null):mainScroll,fill);
        return outer;
    }
    void addSpace(LinearLayout parent,View child,int space){
        LinearLayout.LayoutParams p=lp(-2,-2);p.leftMargin=dp(space);parent.addView(child,p);
    }

    // Keep field indices flat in the bridge. Pair only neighbours from the same form row.
    private boolean fitsFieldPair(JSONObject a, JSONObject b){
        if(b==null||!"field".equals(a.optString("type"))||!"field".equals(b.optString("type")))return false;
        String pair=a.optString("pair");
        if(pair.isEmpty()||!pair.equals(b.optString("pair")))return false;
        int available=Math.min(safeWidth()-dp(14),dp(565))-dp(40);
        return available>=2*Math.max(fieldWidth(a),fieldWidth(b));
    }
    private int fieldWidth(JSONObject field){
        android.text.TextPaint paint=new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
        paint.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,13,getResources().getDisplayMetrics()));
        int heading=dp(35)+(int)Math.ceil(paint.measureText(field.optString("title")));
        String kind=field.optString("input");
        if(!"select".equals(kind)&&!"date".equals(kind)&&!"time".equals(kind))return Math.max(dp(108),heading);
        paint.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,15,getResources().getDisplayMetrics()));
        int needed=dp(46)+(int)Math.ceil(paint.measureText(CampusControls.current(field)));
        return Math.max(dp(108),Math.max(heading,needed));
    }
    void addRows(LinearLayout layout,JSONArray rows){
        addRows(layout,rows,false);
    }
    private void addRows(LinearLayout layout,JSONArray rows,boolean fixedFooter){
        if(rows==null)return;
        boolean widget=layout==body&&layout.findViewWithTag(WIDGET_STATUS)!=null;
        int count=rows.length()-(fixedFooter?1:0);
        for(int i=0;i<count;i++){
            JSONObject r=rows.optJSONObject(i);if(r==null)continue;
            JSONObject next=rows.optJSONObject(i+1);
            if("aboutBrand".equals(r.optString("type"))){
                new ProfilePane(this,components.available()).aboutBrand(layout,r);continue;
            }
            if(widget&&next!=null&&"pinWidget".equals(r.optString("action"))
                    &&"refreshWidget".equals(next.optString("action"))){
                place(layout,components.actions(new JSONArray().put(r).put(next)),14);i++;continue;
            }
            if(widget&&"widgetHome".equals(r.optString("action"))
                    &&"widgetLauncher".equals(CenterViews.display(next,"action"))
                    &&"widgetApp".equals(CenterViews.display(rows.optJSONObject(i+2),"action"))){
                place(layout,CampusControls.widgetLinks(this),14);i+=2;continue;
            }
            if(widget&&"note".equals(r.optString("type"))&&r.optString("action").isEmpty()
                    &&r.optString("sub").isEmpty()){
                if(xiaomiWidget()&&"refreshWidget".equals(CenterViews.display(rows.optJSONObject(i-1),"action"))){
                    place(layout,XiaomiWidgetGuide.steps(this),10);continue;
                }
                boolean footer="widgetApp".equals(CenterViews.display(rows.optJSONObject(i-1),"action"));
                String hint=footer?"组件右上角可刷新本机安排。学校调课后，请先同步教务。":r.optString("title");
                TextView help=label(hint,13,muted,false,Gravity.START);
                help.setLineSpacing(dp(2),1.08f);pad(help,4,0);
                place(layout,help,"note".equals(CenterViews.display(rows.optJSONObject(i-1),"type"))?6:12);
                continue;
            }
            if("report-summary".equals(r.optString("rowKey"))&&next!=null&&"report-stats".equals(next.optString("rowKey"))){
                place(layout,ProfilePane.reportSummary(this,r,next),8);i++;continue;
            }
            if("avatar-icon".equals(r.optString("rowKey"))&&next!=null&&"avatar-tone".equals(next.optString("rowKey"))){
                place(layout,ProfilePane.avatarPicker(this,r,next),8);i++;continue;
            }
            if(next!=null&&("primary".equals(r.optString("type"))&&"danger".equals(next.optString("type"))
                    ||"danger".equals(r.optString("type"))&&"primary".equals(next.optString("type")))){
                place(layout,components.actions(new JSONArray().put(r).put(next)),12);i++;continue;
            }
            if(fitsFieldPair(r,next)){
                LinearLayout pair=row();pair.setGravity(Gravity.TOP);pair.setBaselineAligned(false);
                pair.addView(input(r),flex(-2));
                LinearLayout.LayoutParams right=flex(-2);right.leftMargin=dp(10);
                pair.addView(input(rows.optJSONObject(++i)),right);
                place(layout,pair,8);continue;
            }
            if("grade".equals(r.optString("type"))){
                int first=i;
                while(i+1<rows.length()&&"grade".equals(rows.optJSONObject(i+1).optString("type")))i++;
                components.grades(layout,rows,first,i+1);continue;
            }
            View v=makeRow(r);if(v==null)continue;
            place(layout,v,r.optString("type").equals("heading")?18:fixedFooter?(i==0?2:12):9);
        }
    }
    View classHero(JSONObject entry){
        int tone=entry.optInt("tone"),inkColor=front(tone);
        LinearLayout box=column();pad(box,17,16);
        box.setBackground(round(pale(tone),22,0));
        LinearLayout top=row();box.addView(top,lp(-1,-2));
        TextView date=bounded(entry.optString("sub"),13,inkColor,false,2);top.addView(date,flex(-2));
        int signal=statusInk(entry,inkColor);
        TextView type=label(entry.optString("value"),12,signal,true,Gravity.CENTER);
        type.setBackground(round(mix(card,signal,dark?.11f:.085f),18,0));pad(type,10,5);addSpace(top,type,8);
        TextView time=label(entry.optString("title"),getWidth()>=dp(390)?25:23,ink,true,Gravity.START);
        TextView period=label(entry.optString("period"),14,inkColor,false,Gravity.START);
        if(period.length()>0)place(box,new LabelPair(this,time,period,12,0),12);
        else place(box,time,12);
        View line=new View(host);line.setBackgroundColor(alpha(tint(tone),47));
        LinearLayout.LayoutParams rule=lp(-1,Math.max(1,dp(.6f)));rule.topMargin=dp(14);box.addView(line,rule);
        LinearLayout where=row();place(box,where,12);
        IconView pin=new IconView(host,"roomPin",inkColor);where.addView(pin,lp(dp(30),dp(30)));
        TextView place=label(entry.optString("place"),16,ink,true,Gravity.START|Gravity.CENTER_VERTICAL);
        place.setTextIsSelectable(true);LinearLayout.LayoutParams p=flex(-2);p.leftMargin=dp(5);where.addView(place,p);
        return box;
    }
    View facts(JSONObject entry){return facts(entry,null);}
    View facts(JSONObject entry,JSONArray edits){
        LinearLayout box=column();
        if(edits==null){surface(box,21);pad(box,16,3);}
        else{box.setBackground(new GlassMaterial.Shell(this,21,false));pad(box,5,3);}
        JSONArray entries=entry.optJSONArray("choices");
        if(entries==null)return box;
        for(int i=0;i<entries.length();i++){
            JSONObject r=entries.optJSONObject(i);if(r==null)continue;
            if(i!=0){View rule=new View(host);rule.setBackgroundColor(alpha(muted,32));box.addView(rule,lp(-1,Math.max(1,dp(.6f))));}
            LinearLayout line=row();line.setGravity(Gravity.TOP);pad(line,0,14);
            TextView key=label(r.optString("title"),14,muted,false,Gravity.START);
            TextView value=label(r.optString("value"),15,ink,false,Gravity.START);
            value.setLineSpacing(dp(3),1f);value.setTextIsSelectable(edits==null);
            Glyph.prefix(key,r.optString("glyph","file-text"),dp(16),dp(5));
            LabelPair pair=new LabelPair(this,key,value,10,92);
            if(edits==null)line.addView(pair,lp(-1,-2));
            else{
                JSONObject edit=edits.optJSONObject(i);
                line.setGravity(Gravity.CENTER_VERTICAL);line.setMinimumHeight(dp(48));pad(line,10,10);
                line.setBackground(GlassMaterial.Shell.embedded(this,16));
                line.addView(pair,flex(-2));
                pair.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
                addSpace(line,Glyph.icon(this,"chevron-down",blue,17),5);
                line.setContentDescription(edit.optString("title")+"，"+value.getText());
                tap(line,edit.optString("action"));
            }
            box.addView(line,lp(-1,-2));
        }
        return box;
    }
    View makeRow(JSONObject data){
        String type=data.optString("type"),title=data.optString("title"),sub=data.optString("sub"),action=data.optString("action"),value=data.optString("value");
        if("item".equals(type)&&action.startsWith("studyWeek:"))return components.teachingWeek(data);
        if("report-summary".equals(data.optString("rowKey")))return ProfilePane.reportSummary(this,data,null);
        if("figure".equals(type)&&(data.optString("rowKey").startsWith("report-")||
                data.optString("rowKey").startsWith("academic-")))return new ReportCharts(this).figure(data);
        int tone=data.optInt("tone",0);
        if(data.optBoolean("credit")||data.optBoolean("course"))return studyRows.credit(data);
        switch(type){
            case "slider":return components.slider(data);
            case "styleSwitch":return components.settingSwitch(data);
            case "preview":return components.preview(data);
            case "courseColors":return new GridEditor(this,data).colors();
            case "wallpaper":return new GridEditor(this,data).wallpaper();
            case "filters":return components.filters(data);
            case "inline":return components.inline(data);
            case "commands":return choices(data);
            case "figure":return new TermViews(this).figure(data);
            case "freeChart":return new WeekTools(this).chart(data);
            case "freeRanges":return new WeekTools(this).ranges(data);
            case "weekPreview":return new WeekTools(this).preview(data);
            case "weekPicker":return new TermViews(this).chooser(data);
            case "classHero":return classHero(data);
            case "facts":return facts(data);
            case "field":return input(data);
            case "stats":return studyRows.summary(data);
            case "tiles":case "tools":case "picks":case "strip":return choices(data);
            case "actions":return components.actions(data.optJSONArray("choices"));
            case "primary":case "danger":return components.actions(new JSONArray().put(data));
            case "heading":{
                TextView h=bounded(title,16,ink,true,3);pad(h,5,3);
                Glyph.prefix(h,data.optString("glyph","bookmark"),dp(18),dp(7));
                if(Build.VERSION.SDK_INT>=28)h.setAccessibilityHeading(true);
                return h;
            }
            case "warning":case "note":return studyRows.note(data);
            case "loading":{
                LinearLayout l=row();pad(l,10,14);l.addView(new ProgressBar(host),lp(dp(26),dp(26)));
                TextView text=label(title,14,blue,false,Gravity.START);text.setTag(STUDY_PROGRESS_LABEL);
                pad(text,12,3);l.addView(text,flex(-2));return l;
            }
            case "meter":return meter(data.optDouble("progress"),tone);
            default:break;
        }
        LinearLayout wrapper=column();surface(wrapper,19);pad(wrapper,15,13);
        boolean part=type.equals("part"),metric=type.equals("metric");
        if(part){
            TextView name=label(title,15,ink,true,Gravity.START);
            int accent=statusInk(data,blue);
            Glyph.prefix(name,data.optString("glyph","chart-column"),dp(17),dp(7));
            TextView score=label(value,19,accent,true,Gravity.START);
            if(value.isEmpty())wrapper.addView(name,lp(-1,-2));
            else wrapper.addView(new LabelPair(this,name,score,12,-1),lp(-1,-2));
            if(!sub.isEmpty()){
                TextView weight=label(sub,13,muted,false,Gravity.START);
                weight.setPadding(dp(24),0,0,0);place(wrapper,weight,4);
            }
            if(data.optDouble("progress",-1)>=0)place(wrapper,meter(data.optDouble("progress"),3),11);
            tap(wrapper,action);return wrapper;
        }
        LinearLayout line=row();wrapper.addView(line,lp(-1,-2));
        if(!action.isEmpty()||part||metric){
            int size=part||metric?19:35;
            View symbol=part||metric?Glyph.icon(this,data.optString("glyph","book-open"),statusInk(data,blue),size):Glyph.tile(this,data,tone,size);
            LinearLayout.LayoutParams p=lp(dp(size),dp(size));p.rightMargin=dp(part||metric?8:11);line.addView(symbol,p);
        }
        if(metric){
            LinearLayout copy=column();
            copy.addView(label(title,16,ink,true,Gravity.START),lp(-1,-2));
            if(!data.optString("gradeKind").isEmpty()&&!data.optString("attribute").isEmpty()){
                LinearLayout.LayoutParams tag=lp(-2,-2);tag.topMargin=dp(6);
                copy.addView(components.courseBadge(data.optString("attribute"),data.optString("gradeKind")),tag);
            }
            if(!sub.isEmpty()){
                TextView details=label(sub,12.5f,muted,false,Gravity.START);
                details.setLineSpacing(dp(2),1);place(copy,details,5);
            }
            line.addView(copy,flex(-2));
        }else line.addView(titleBlock(title,sub,15),flex(-2));
        if(!value.isEmpty()){
            int signal=statusInk(data,blue);boolean tagged=data.optInt("signal",-1)>=0;
            TextView t=bounded(value,tagged&&metric&&value.length()>3?14:metric||part?19:13,signal,true,2);
            if(tagged&&!part){t.setBackground(round(alpha(signal,dark?24:18),13,0));pad(t,8,4);}
            t.setMaxWidth(dp(110));addSpace(line,t,6);
        }
        if(!data.optString("editAction").isEmpty()){
            addSpace(line,editEvent(data),6);
        }else if(!action.isEmpty()&&!part){
            String direction=action.startsWith("nativeExpand:")?(data.optBoolean("open")?"chevron-up":"chevron-down"):"chevron-right";
            ImageView arrow=Glyph.icon(this,direction,muted,15);
            LinearLayout.LayoutParams next=lp(dp(16),dp(16));next.leftMargin=dp(7);line.addView(arrow,next);
        }
        if(part&&data.optDouble("progress",-1)>=0)place(wrapper,meter(data.optDouble("progress"),3),11);
        wrapper.setMinimumHeight(dp(49));tap(wrapper,action);return wrapper;
    }
    ImageView editEvent(JSONObject data){
        ImageView edit=roundControl("square-pen",data.optString("editAction"),"编辑日程，"+data.optString("title"),18);
        edit.setTooltipText("编辑日程");
        return edit;
    }
    View meter(double progress,int tone){
        FrameLayout l=new FrameLayout(host);l.setBackground(round(fieldBg,5,0));
        View fill=new View(host);fill.setBackground(round(tint(tone),5,0));
        l.addView(fill,new FrameLayout.LayoutParams(-1,dp(6)));fill.setPivotX(0f);
        float to=(float)Math.max(0,Math.min(1,progress));
        if(motion()&&!updatingQuery){fill.setScaleX(0);fill.animate().scaleX(to).setDuration(340).setInterpolator(settle).start();}else fill.setScaleX(to);
        return l;
    }
    View choices(JSONObject data){
        JSONArray choices=data.optJSONArray("choices");if(choices==null||choices.length()==0)return null;
        String type=data.optString("type");boolean large=type.equals("tiles"),tiny=type.equals("tools"),stats=type.equals("stats"),picks=type.equals("picks");
        String key=data.optString("rowKey");
        if(large&&("sync-actions".equals(key)||"about-links".equals(key)))return components.linkGrid(choices);
        if(type.equals("strip")&&choices.length()==2&&"gradeAnalysis".equals(choices.optJSONObject(0).optString("action"))
                &&"gradePick".equals(choices.optJSONObject(1).optString("action")))return components.gradeActions(choices);
        View segmentsView=GlassSegments.create(this,data,segments);
        if(segmentsView!=null)return segmentsView;
        boolean commands=type.equals("commands");
        int width=sheet!=null?components.available():safeWidth();
        boolean readable=getResources().getConfiguration().fontScale>1.22f;
        int count=choices.length(),columns;
        if(commands){
            columns=width>=dp(285)&&!readable?2:1;
            if(columns==2){
                android.text.TextPaint paint=new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
                paint.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,14,getResources().getDisplayMetrics()));
                paint.setFakeBoldText(true);
                for(int i=0;i<count;i++){
                    JSONObject command=choices.optJSONObject(i);
                    if(command!=null&&paint.measureText(command.optString("title"))+dp(55)>(width-dp(10))/2f){columns=1;break;}
                }
            }
        }
        else if(large)columns=Math.min(count,width>=dp(720)&&!readable?4:2);
        else if(tiny)columns=Math.min(count,readable?2:count==6?3:width>=dp(800)?8:width<dp(320)&&count%2==0?2:4);
        else if(picks)columns=readable?3:5;
        else if(stats)columns=Math.min(count,readable?2:count==6&&width>=dp(335)?3:width<dp(337)&&count==4?2:4);
        else columns=Math.min(count,readable?2:count==6?3:4);
        String first=choices.optJSONObject(0).optString("action");
        boolean colors=picks&&first.startsWith("color:"),weeks=picks&&first.startsWith("toggleWeek:");
        if(colors)columns=width>=dp(360)?8:4;
        if(weeks)columns=readable?4:width>=dp(400)?7:5;
        LinearLayout box=column();
        if(!large&&!commands){
            if(stats&&data.optBoolean("emphasis")){
                box.setBackground(round(dark?0xff263b58:0xffe3eeff,21,edge));
                pad(box,4,9);
            }else{box.setBackground(new GlassMaterial.Shell(this,picks||tiny||stats?20:24,false));pad(box,tiny?5:4,tiny||stats?6:4);}
        }
        LinearLayout group=null;
        for(int i=0;i<choices.length();i++){
            JSONObject r=choices.optJSONObject(i);if(r==null)continue;
            if(i%columns==0){group=row();group.setBaselineAligned(false);if(stats||large||tiny)group.setGravity(Gravity.TOP);place(box,group,i==0?0:large||commands?10:4);}
            String title=Panels.caption(r),code=r.optString("action"),sub=r.optString("sub");
            boolean on=r.optBoolean("on");int tone=r.optInt("tone");
            LinearLayout cell=column();cell.setGravity(large?Gravity.START|Gravity.CENTER_VERTICAL:Gravity.CENTER);
            if(commands){
                cell.setGravity(Gravity.START);cell.setBackground(GlassMaterial.Shell.action(this,19,false));pad(cell,12,11);
                cell.setMinimumHeight(dp(52));cell.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
                TextView main=label(title,14,ink,true,Gravity.START);
                Glyph.prefix(main,r.optString("glyph"),dp(19),dp(6));cell.addView(main,lp(-1,-2));
                if(!sub.isEmpty())place(cell,label(sub,13,muted,false,Gravity.START),5);
            }else if(large||tiny){
                cell.setGravity(Gravity.TOP|(large?Gravity.START:Gravity.CENTER_HORIZONTAL));
                if(large){cell.setBackground(new GlassMaterial.Shell(this,22,false));pad(cell,15,12);}
                else pad(cell,2,7);
                int size=large?39:37;ImageView icon=Glyph.tile(this,r,tone,size);
                cell.addView(icon,lp(dp(size),dp(size)));
                TextView label=bounded(title,large?16:12.5f,ink,large,2);
                if(!large)label.setGravity(Gravity.CENTER);place(cell,label,large?8:6);
                if(large&&!sub.isEmpty())place(cell,bounded(sub,12,muted,false,2),4);
            }else if(colors){
                ImageView swatch=new ImageView(host);
                swatch.setBackground(round(tint(tone),17,on?ink:0));
                if(on){swatch.setImageDrawable(Glyph.from(host,"check",Color.WHITE,dp(20)));pad(swatch,6,6);}
                cell.addView(swatch,lp(dp(32),dp(32)));
                String[] labels={"蓝色","青绿","橙色","紫色","粉色","湖蓝","草绿","金色"};
                cell.setContentDescription(labels[Math.floorMod(tone,labels.length)]);cell.setSelected(on);cell.setMinimumHeight(dp(44));
            }else if(weeks){
                TextView week=label(title,14,on?Color.WHITE:ink,on,Gravity.CENTER);
                week.setBackground(GlassMaterial.Shell.action(this,17,on));week.setMinHeight(dp(36));week.setMinWidth(dp(38));
                cell.addView(week,lp(-2,-2));cell.setContentDescription("第 "+title+" 周");
                cell.setSelected(on);cell.setMinimumHeight(dp(44));
            }else if(stats){
                cell.setGravity(Gravity.TOP|Gravity.CENTER_HORIZONTAL);
                int color=statusInk(r,blue);
                TextView number=label(r.optString("value"),20,color,true,Gravity.CENTER);
                number.setFontFeatureSettings("tnum");cell.addView(number,lp(-1,-2));
                TextView name=label(title,12,statusInk(r,muted),false,Gravity.CENTER);
                // Centre the whole caption. A compound icon in a full-width
                // TextView would attach to the edge and displace the label.
                String glyph=r.optString("glyph");
                if(!glyph.isEmpty()&&!"chart-column".equals(glyph))
                    Glyph.prefix(name,glyph,dp(14),dp(4));
                LinearLayout.LayoutParams caption=lp(-2,-2);caption.topMargin=dp(5);
                cell.addView(name,caption);pad(cell,3,8);
                cell.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
                number.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
                name.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
                cell.setContentDescription(title+"，"+r.optString("value"));
            }else{
                if(on)cell.setBackground(new GlassMaterial.Shell(this,22,false));
                int tintColor=statusInk(r,on?blue:muted);
                TextView t=label(title,picks?12:13,tintColor,on,Gravity.CENTER);t.setMaxLines(2);
                if(code.startsWith("preset:"))cell.addView(t,lp(-1,-2));
                else{
                    ImageView symbol=Glyph.icon(this,r.optString("glyph"),tintColor,picks?14:17);
                    cell.addView(symbol,lp(dp(picks?14:17),dp(picks?14:17)));
                    place(cell,t,4);
                }
                cell.setSelected(on);cell.setMinimumHeight(dp(48));pad(cell,2,6);
            }
            tap(cell,code);
            group.addView(cell,choiceSlot(large||commands,i%columns));
        }
        // A fixed-height spacer mixed with MATCH_PARENT cells can collapse
        // the last row of a wrapping LinearLayout (e.g. one search result).
        if(group!=null)while(group.getChildCount()<columns)
            group.addView(new Space(host),choiceSlot(large||commands,group.getChildCount()));
        return box;
    }
    private LinearLayout.LayoutParams choiceSlot(boolean equalHeight,int index){
        LinearLayout.LayoutParams slot=flex(equalHeight?LayoutParams.MATCH_PARENT:LayoutParams.WRAP_CONTENT);
        if(equalHeight&&index>0)slot.leftMargin=dp(10);
        return slot;
    }
    private Long fieldDate(String text){
        if(text.length()!=10)return null;
        try{
            Calendar c=Calendar.getInstance();c.clear();c.setLenient(false);
            c.set(Integer.parseInt(text.substring(0,4)),Integer.parseInt(text.substring(5,7))-1,Integer.parseInt(text.substring(8,10)));
            return c.getTimeInMillis();
        }catch(IllegalArgumentException ignored){return null;}
    }
    View input(JSONObject f){
        int id=f.optInt("id");String name=f.optString("title"),kind=f.optString("input"),value=f.optString("value");
        LinearLayout box=column();
        if(kind.equals("checkbox"))return components.formSwitch(f);
        if(!name.isEmpty()&&!kind.equals("search")){
            TextView t=bounded(name,13,muted,false,2);pad(t,5,2);
            String glyph=f.optString("glyph");
            switch(f.optString("name")){
                case "name":glyph="pencil-line";break;
                case "kind":glyph="shapes";break;
                case "day":glyph="calendar-range";break;
                case "date":glyph="calendar-days";break;
                case "first":case "begin":glyph="clock-3";break;
                case "last":case "end":glyph="alarm-clock-check";break;
                case "short":glyph="notebook-tabs";break;
                case "teacher":glyph="user-round";break;
                case "room":glyph="map-pin";break;
                case "note":glyph="notebook-text";break;
            }
            Glyph.prefix(t,glyph,dp(16),dp(6));box.addView(t);
        }
        if(kind.equals("select")||kind.equals("date")||kind.equals("time")){
            View sel=CampusControls.selected(this,f,v->{
                if(kind.equals("select")){
                    components.select(v,f);
                }else{
                    Calendar local=Calendar.getInstance();
                    try{
                        String[] digits=value.split(kind.equals("time")?":":"-");
                        if(kind.equals("time"))local.set(2000,0,1,Integer.parseInt(digits[0]),Integer.parseInt(digits[1]));
                        else local.set(Integer.parseInt(digits[0]),Integer.parseInt(digits[1])-1,Integer.parseInt(digits[2]));
                    }catch(Exception ignored){}
                    if(kind.equals("time"))new TimePickerDialog(host,(d,h,m)->field(id,String.format(Locale.ROOT,"%02d:%02d",h,m)),local.get(Calendar.HOUR_OF_DAY),local.get(Calendar.MINUTE),true).show();
                    else{
                        DatePickerDialog picker=new DatePickerDialog(host,(d,y,m,a)->field(id,String.format(Locale.ROOT,"%04d-%02d-%02d",y,m+1,a)),local.get(Calendar.YEAR),local.get(Calendar.MONTH),local.get(Calendar.DAY_OF_MONTH));
                        Long min=fieldDate(f.optString("min")),max=fieldDate(f.optString("max"));
                        if(min!=null&&max!=null&&min<=max){
                            picker.getDatePicker().setMinDate(min);picker.getDatePicker().setMaxDate(max);
                        }
                        picker.show();
                    }
                }
            });
            place(box,sel,3);return box;
        }
        EditText editor=new EditText(host);
        editor.setTag(f.has("name")?"field:"+f.optString("name"):Integer.valueOf(id));
        editor.setTextSize(15);editor.setTextColor(ink);editor.setHintTextColor(muted);editor.setText(value);
        editor.setHint(f.optString("sub"));editor.setBackground(new GlassMaterial.Shell(this,16,false));pad(editor,14,12);editor.setMinHeight(dp(46));
        editor.setFilters(new InputFilter[]{new InputFilter.LengthFilter(Math.max(1,Math.min(1000000,f.optInt("limit",6000))))});
        if(kind.equals("number"))editor.setInputType(InputType.TYPE_CLASS_NUMBER|
                (f.optBoolean("decimal")?InputType.TYPE_NUMBER_FLAG_DECIMAL:0));
        else if(kind.equals("textarea")){editor.setMinLines(3);editor.setMaxLines(7);editor.setGravity(Gravity.START);}
        else editor.setSingleLine(true);
        if(kind.equals("search"))Glyph.prefix(editor,"search",dp(18),dp(9));
        editor.setContentDescription(name);
        editor.setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI|EditorInfo.IME_ACTION_DONE);
        editor.addTextChangedListener(new TextWatcher(){
            public void afterTextChanged(Editable s){if(editor.isAttachedToWindow())field(id,s.toString());}
            public void beforeTextChanged(CharSequence s,int i,int n,int count){}
            public void onTextChanged(CharSequence s,int i,int old,int n){}
        });
        if(kind.equals("search")&&"studyLookup".equals(f.optString("action"))){
            LinearLayout line=row();line.setBaselineAligned(false);
            TextView find=pill(f.optString("actionLabel","查询"),"studyLookup",true);
            find.setMinHeight(dp(46));find.setMinWidth(dp(54));find.setContentDescription("查询学校课程");
            Glyph.prefix(find,"search",dp(17),dp(5));
            editor.setCompoundDrawablesRelative(null,null,null,null);
            editor.setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI|EditorInfo.IME_ACTION_SEARCH);
            editor.setOnEditorActionListener((view,action,event)->{
                if(action!=EditorInfo.IME_ACTION_SEARCH)return false;
                find.performClick();return true;
            });
            line.addView(editor,flex(-2));addSpace(line,find,8);
            return line;
        }
        place(box,editor,3);return box;
    }
    private void hideKeyboard(){InputMethodManager im=(InputMethodManager)host.getSystemService(Context.INPUT_METHOD_SERVICE);if(im!=null)im.hideSoftInputFromWindow(getWindowToken(),0);}
    private String sectionState(JSONArray rows){
        StringBuilder state=new StringBuilder();
        if(rows==null)return "";
        for(int i=0;i<rows.length();i++){
            JSONObject r=rows.optJSONObject(i);if(r==null)continue;
            state.append(r.optString("type")).append('|');
            if("filters".equals(r.optString("type"))||"strip".equals(r.optString("type"))){
                JSONArray choices=r.optJSONArray("choices");
                if(choices!=null)for(int j=0;j<choices.length();j++){
                    JSONObject choice=choices.optJSONObject(j);if(choice==null)continue;
                    if(choice.optBoolean("on"))state.append(choice.optString("action"));
                    state.append(choice.optString("value")).append('/');
                }
            }
        }
        return state.toString();
    }
    private void revealRows(LinearLayout rows,int skip){
        if(!motion())return;
        rows.post(()->{
            if(!rows.isAttachedToWindow())return;
            int delay=0;
            for(int i=skip;i<rows.getChildCount();i++){
                View child=rows.getChildAt(i);
                if(child instanceof GlassSegments||!child.getLocalVisibleRect(new Rect()))continue;
                child.setAlpha(.48f);child.setTranslationY(dp(8));
                child.animate().alpha(1).translationY(0).setStartDelay(delay).setDuration(208)
                    .setInterpolator(settle).withEndAction(()->child.animate().setStartDelay(0)).start();
                delay=Math.min(68,delay+12);
            }
        });
    }
    // The final bridge key component is a visit serial. Remember only the
    // parent scroll positions for this sheet, never form or query contents.
    static final class PanelOffsets {
        private final HashMap<String,Integer> offsets=new HashMap<>();
        private static String route(String key){
            int end=key.lastIndexOf('|');
            return end>0?key.substring(0,end):key;
        }
        void clear(){offsets.clear();}
        int change(String from,String to,int y,int direction){
            if(from.equals(to))return y;
            if(from.isEmpty())return 0;
            if(direction<0){
                Integer parent=offsets.remove(route(to));
                return parent==null?0:parent;
            }
            offsets.put(route(from),y);
            return 0;
        }
    }
    static int panelBodyLimit(int window,int header,int footer,int padding,int parent){
        // LinearLayout has already subtracted its padding and preceding header
        // from the child's measure spec. The footer still needs its own space.
        return Math.max(0,Math.min(parent,Math.round(window*.96f)-header-padding)-footer);
    }
    void showPanel(JSONObject panel,boolean theme){
        String key=panel.optString("key");String data=panel.toString();
        if(panelKey.startsWith("widgetHelp|")&&!key.equals(panelKey))stopWidgetPin();
        // A new page count alone should not replay the panel entrance, reset
        // the scroll position or replace every grade view during pagination.
        if("课程成绩".equals(panel.optString("title"))){
            JSONArray rows=panel.optJSONArray("rows");
            for(int i=0;rows!=null&&i<rows.length();i++){
                JSONObject r=rows.optJSONObject(i);
                if(r==null||!"loading".equals(r.optString("type")))continue;
                data=data.replace(r.toString(),"null");
                if(!theme&&data.equals(panelSignature)&&body!=null){
                    TextView label=body.findViewWithTag(STUDY_PROGRESS_LABEL);
                    if(label!=null){label.setText(r.optString("title"));return;}
                }
                break;
            }
        }
        if(!theme&&data.equals(panelSignature))return;
        String section=sectionState(panel.optJSONArray("rows"));
        boolean changedSection=!section.equals(lastSection);
        lastSection=section;
        panelSignature=data;
        boolean fresh=sheet==null,replace=!key.equals(panelKey);
        boolean query=panel.optBoolean("query");
        boolean paper=key.startsWith("gridPaper|");
        boolean fromPaper=replace&&panelKey.startsWith("gridPaper|");
        if(fromPaper)
            finishPaper(key.startsWith("gridStyle|")&&panel.optBoolean("paperApplied"));
        if(paper){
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
            // Keep the settings route parked underneath a single editor.
            // The draft (including a picked image) outlives a resize.
            panelKey=key;
            paperEditor=PaperPreview.present(paperEditor,this,panel);
            return;
        }
        if(query&&!fresh&&!replace&&!theme&&body!=null&&sheetScroll!=null&&
                sheet.getLayoutParams().width==Math.min(safeWidth()-dp(14),dp(565))){
            // ScrollView preserves its current offset during child layout, then
            // clamps if the filtered content became shorter. No delayed jump,
            // new IME, entrance replay or meter restart on the same query page.
            updatingQuery=true;
            try{studyRows.update(body,panel.optJSONArray("rows"),false);}
            finally{updatingQuery=false;}
            return;
        }
        studyRows.clear();
        int direction=panel.optInt("direction",1)<0?-1:1;
        int current=sheetScroll==null?0:sheetScroll.getScrollY();
        int previous=fromPaper?current:panelOffsets.change(panelKey,key,current,direction);
        View focused=findFocus();Object focus=focused instanceof EditText?focused.getTag():null;
        int cursor=focused instanceof EditText?((EditText)focused).getSelectionStart():-1;
        // Modern devices already blur the underlying native page live. Don't
        // rasterize the page a second time before the first sheet frame.
        if(!livePanelBlur()&&(fresh||(replace&&sheetImage==null&&content!=null&&content.isLaidOut()
                &&pageHost.getChildCount()==1&&pageHost.getChildAt(0)==content)))
            sheetImage=GlassMaterial.capture(this);
        if(fresh){
            View backdrop=new View(host);
            if(livePanelBlur())SheetBlur.set(pageHost,dp(7));
            mask=backdrop;FrameLayout.LayoutParams dim=new FrameLayout.LayoutParams(-1,-1);
            dim.setMargins(-getPaddingLeft(),-getPaddingTop(),-getPaddingRight(),0);addView(backdrop,dim);
            if(motion()){mask.setAlpha(0);mask.animate().alpha(1).setDuration(230).start();}
            LinearLayout panelBox=new LinearLayout(host){
                @Override public boolean dispatchTouchEvent(MotionEvent e){
                    // A retiring sheet cannot commit a second action or
                    // cancel its exit animation through a header drag.
                    if(this!=sheet&&e.getActionMasked()!=MotionEvent.ACTION_CANCEL)return true;
                    return super.dispatchTouchEvent(e);
                }
            };
            panelBox.setOrientation(LinearLayout.VERTICAL);panelBox.setBaselineAligned(false);
            sheet=panelBox;panelBox.setElevation(dp(9));panelBox.setClickable(true);
            // Clip the scroll stretch and animated children to the material's real corners.
            panelBox.setClipChildren(true);panelBox.setClipToPadding(true);
            panelBox.setPadding(0,0,0,dp(11));
            panelBox.setOutlineProvider(ViewOutlineProvider.BACKGROUND);panelBox.setClipToOutline(true);
            addView(panelBox);
        }
        if(fresh||theme)mask.setBackgroundColor(dark?0x54040b16:0x44162946);
        if(replace&&focus!=null)hideKeyboard();
        mask.setOnClickListener(v->{if(!panel.optBoolean("form")&&!applyingPaper())host.event("back","","");});
        LinearLayout panelBox=(LinearLayout)sheet;panelBox.removeAllViews();
        boolean tablet=safeWidth()>dp(660);int bottom=sheetBottom();
        int measuredWidth=Math.min(safeWidth()-dp(14),dp("选择教学周".equals(panel.optString("title"))?632:565));
        FrameLayout.LayoutParams frame=new FrameLayout.LayoutParams(measuredWidth,-2,panelGravity());
        frame.bottomMargin=bottom;panelBox.setLayoutParams(frame);
        // The same refracting surface survives data updates and subpage changes.
        if(fresh||theme)panelBox.setBackground(new GlassMaterial.Shell(this,30,true));
        LinearLayout head=new SheetHeader(this,panelBox,!panel.optBoolean("form"),tablet);
        head.setPadding(dp(16),dp(13),dp(15),dp(7));
        boolean nested=panel.optBoolean("back");
        if(nested)head.addView(roundControl("chevron-left","nativeBack","返回",20),lp(dp(44),dp(44)));
        TextView title=bounded(panel.optString("title"),20,ink,true,3);
        pad(title,nested?10:4,2);title.setLineSpacing(dp(2),1.05f);
        if(Build.VERSION.SDK_INT>=28)title.setAccessibilityHeading(true);
        head.addView(title,flex(-2));
        if(!nested)head.addView(roundControl("x","close","关闭",19),lp(dp(44),dp(44)));
        // A sibling glass bar overlays the scroll region, outside the content recording.
        JSONArray rows=panel.optJSONArray("rows");
        View footer=(key.startsWith("gridStyle|")||paper)?components.gridActions(rows):null;
        if(footer!=null)footer.measure(MeasureSpec.makeMeasureSpec(measuredWidth,MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED));
        sheetScroll=new ScrollView(host){
            @Override protected void onMeasure(int ws,int hs){
                int parent=MeasureSpec.getMode(hs)==MeasureSpec.UNSPECIFIED?Integer.MAX_VALUE:MeasureSpec.getSize(hs);
                int window=NativeUI.this.getHeight()-NativeUI.this.getPaddingTop()-sheetBottom();
                // FrameLayout shifts a centred panel up by the full bottom
                // margin. Keep the same clearance above a tall tablet sheet.
                if((panelGravity()&Gravity.VERTICAL_GRAVITY_MASK)==Gravity.CENTER_VERTICAL)window-=sheetBottom();
                int inset=getPaddingTop();
                int h=inset+panelBodyLimit(window,head.getMeasuredHeight(),footer==null?0:footer.getMeasuredHeight(),
                        panelBox.getPaddingTop()+panelBox.getPaddingBottom(),Math.max(0,parent-inset));
                super.onMeasure(ws,MeasureSpec.makeMeasureSpec(h,MeasureSpec.AT_MOST));
            }
        };
        sheetScroll.setClipToPadding(false);sheetScroll.setVerticalScrollBarEnabled(false);
        sheetScroll.setVerticalFadingEdgeEnabled(true);sheetScroll.setFadingEdgeLength(dp(9));
        body=column();body.setPadding(dp(15),0,dp(15),dp(footer==null?13:5));
        if(key.startsWith("widgetHelp|")){
            TextView status=label(widgetSummary(),14,blue,true,Gravity.START);
            status.setTag(WIDGET_STATUS);status.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
            status.setBackground(round(pale(0),16,0));pad(status,13,11);place(body,status,6);
        }
        if(query)studyRows.update(body,panel.optJSONArray("rows"),true);
        else if(SettingsPanel.render(this,body,panel)){ /* grouped preferences */ }
        else if(footer!=null)addRows(body,rows,true);
        else addRows(body,panel.optJSONArray("rows"));
        if(key.startsWith("widgetHelp|")&&xiaomiWidget()){
            TextView tip=label("若刷新延迟，点「应用信息」检查省电策略和后台自启动。",13,muted,false,Gravity.START);
            tip.setLineSpacing(dp(2),1.08f);pad(tip,4,0);place(body,tip,12);
        }
        sheetScroll.addView(body,new ScrollView.LayoutParams(-1,-2));
        panelBox.addView(new CampusNavigation(this,head,sheetScroll,true,false),lp(-1,-2));
        if(footer!=null)panelBox.addView(footer,lp(-1,-2));
        restoreOffset(sheetScroll,previous);
        if(focus!=null&&!replace){
            View edit=body.findViewWithTag(focus);
            if(edit instanceof EditText){
                EditText et=(EditText)edit;et.requestFocus();et.setSelection(Math.max(0,Math.min(cursor,et.length())));
            }
        }
        if(fresh){
            animateIn(sheet,0,tablet?25:68,.969f,345);
            if(motion())GlassRoute.move(sheet,0);
        }else if(replace){
            if(motion())GlassRoute.move(sheet,direction);
            animateIn(head,12*direction,0,.992f,230);
            animateIn(body,30*direction,3,.986f,282);
        }
        else if(changedSection&&key.startsWith("arrangement|"))revealRows(body,1);
        else if(query){ /* Theme and window changes keep the sheet stationary. */ }
        else if(focus==null&&changedSection&&!paper&&!key.startsWith("gridStyle|")&&!key.startsWith("globalSettings|"))revealRows(body,0);
        panelKey=key;
    }
    boolean livePanelBlur(){return Build.VERSION.SDK_INT>=31&&pageHost.isHardwareAccelerated();}
    @android.annotation.TargetApi(31)
    private static final class SheetBlur{
        static void set(View view,int radius){
            view.setRenderEffect(radius>0?RenderEffect.createBlurEffect(radius,radius,Shader.TileMode.CLAMP):null);
        }
    }
    int getHeightLimit(){return Math.round((getHeight()-getPaddingTop()-sheetBottom())*.96f)-dp(83);}
    private void closePaperEditor(){
        if(paperEditor!=null){paperEditor.close();paperEditor=null;}
    }
    private void finishPaper(boolean acknowledged){
        closePaperEditor();
        boolean applied=paperCommit&&acknowledged;
        removeCallbacks(paperDeadline);
        if(applied)wallpaper.confirmDraft();else wallpaper.cancelDraft();
        paperSelection=paperTarget=-1;paperErrors=0;paperCommit=false;
    }
    void hidePanel(){
        if(panelKey.startsWith("widgetHelp|"))stopWidgetPin();
        if(panelKey.startsWith("gridPaper|"))finishPaper(false);
        panelOffsets.clear();
        if(sheet==null)return;
        hideKeyboard();
        if(android.os.Build.VERSION.SDK_INT>=31)SheetBlur.set(pageHost,0);
        final View old=sheet,shade=mask;
        studyRows.clear();
        sheet=null;sheetImage=buttonImage=null;mask=null;panelKey="";panelSignature="";sheetScroll=null;body=null;
        old.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);shade.setOnClickListener(null);
        if(motion()){
            GlassRoute.move(old,2);
            old.animate().cancel();
            old.animate().translationY(Math.max(dp(130),old.getTranslationY()+dp(88))).alpha(0).scaleX(.96f).scaleY(.96f).setInterpolator(smooth).setDuration(178).withEndAction(()->removeView(old)).start();
            shade.animate().alpha(0).setDuration(170).withEndAction(()->removeView(shade)).start();
            postDelayed(()->{
                if(old.getParent()==this&&sheet!=old)removeView(old);
                if(shade.getParent()==this&&mask!=shade)removeView(shade);
            },Math.round(245*Math.max(1f,ValueAnimator.getDurationScale())));
        }else{removeView(old);removeView(shade);}
        requestFocus();
    }
    void notice(String msg){
        if(paperEditor!=null){paperEditor.message(msg);return;}
        if(toaster!=null)removeView(toaster);
        TextView v=label(msg,14,Color.WHITE,false,Gravity.CENTER);toaster=v;pad(v,18,12);
        v.setBackground(round(0xf2203049,24,0));v.setElevation(dp(11));v.setMaxWidth(Math.min(getWidth()-dp(36),dp(450)));
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        p.bottomMargin=Math.max(bottomSafe+dp(94),keyboard+dp(8));addView(v,p);animateIn(v,0,12,.95f,215);v.announceForAccessibility(msg);
        v.postDelayed(()->{if(v==toaster){
            if(motion())v.animate().alpha(0).translationY(dp(9)).setDuration(180).withEndAction(()->removeView(v)).start();
            else removeView(v);
            toaster=null;
        }},2750);
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);
        if(w!=ow||h!=oh&&keyboard==0){dropHome();sheetImage=buttonImage=null;}
        if(w>0&&(w!=ow||h!=oh))positionBar();
        if(last!=null&&w>0&&(w!=ow||h!=oh&&(sheet==null||paperEditor!=null))){signature="";panelSignature="";post(()->{if(!destroyed)apply(last);});}
    }
    void dispose(){destroyed=true;closePaperEditor();removeCallbacks(paperDeadline);displayMode.covered(true);wallpaper.dispose();pauseWidget();dropHome();studyRows.clear();scene.dismiss();pageHost.release();last=null;sheetImage=buttonImage=null;}
}
