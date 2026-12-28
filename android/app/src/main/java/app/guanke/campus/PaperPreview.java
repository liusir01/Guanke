package app.guanke.campus;

import android.app.Dialog;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import org.json.*;

/** A read-only, scaled week. The wallpaper belongs to the frame, never to the scroll content. */
final class PaperPreview extends FrameLayout {
    private static final Object TAG=new Object();
    private final NativeUI ui;
    private final JSONObject style;
    private final boolean expanded;
    private final Window previewWindow;
    private final boolean immersive;
    private final FrameLayout screen;
    private final LinearLayout page;
    private final ScrollView scroll;
    private final GlassBar dock;
    private final WeekPager pager;
    private GridTheme paper;
    private Dialog dialog;

    static View create(NativeUI ui,JSONObject row){
        LinearLayout box=ui.column();
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setPadding(0,ui.dp(8),0,ui.dp(6));
        // Keep both sliders above the sticky actions on phones. Short
        // windows can still scroll the sheet and open the actual-size view.
        int space=ui.getHeightLimit()-ui.dp(366);
        int h=Math.max(ui.dp(184),Math.min(space,Math.min(ui.dp(320),ui.safeHeight()/3)));
        int small=Math.min(ui.getWidth(),ui.getHeight()),large=Math.max(ui.getWidth(),ui.getHeight());
        float ratio=large>0?Math.max(.44f,Math.min(.57f,small/(float)large)):.48f;
        PaperPreview sample=new PaperPreview(ui,row,null);
        sample.setTag(TAG);
        box.addView(sample,ui.lp(Math.round(h*ratio),h));
        TextView hint=ui.label("点按放大",12,ui.blue,true,Gravity.CENTER);
        Glyph.prefix(hint,"search",ui.dp(14),ui.dp(4));
        hint.setPadding(0,ui.dp(9),0,ui.dp(2));
        hint.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        box.addView(hint,ui.lp(-2,-2));
        box.setContentDescription("放大查看课表壁纸预览");
        box.setFocusable(true);
        box.setOnClickListener(v->sample.open(row));
        ui.touchFeedback(box);
        return box;
    }

    // Only the local style copy changes during dragging. The sheet commits on release.
    static void adjust(View parent,String field,int value){
        if(parent==null)return;
        PaperPreview sample=parent.findViewWithTag(TAG);
        if(sample==null)return;
        boolean fill="fill".equals(field);
        if(!fill&&!"veil".equals(field))return;
        int amount=Math.max(fill?60:0,Math.min(100,value));
        if(amount==sample.style.optInt(field,fill?100:50))return;
        try{sample.style.put(field,amount);}catch(JSONException e){return;}
        if(!fill){
            sample.updatePaper();
        }else if(sample.pager!=null){
            // Pane assigns [column, period, span] to every cell. Leave text and live borders intact.
            ViewGroup pane=(ViewGroup)sample.pager.panes[1];
            for(int i=0;i<pane.getChildCount();i++){
                View cell=pane.getChildAt(i);
                if(!(cell.getTag() instanceof int[])||!(cell.getBackground() instanceof GradientDrawable))continue;
                int[] slot=(int[])cell.getTag();
                if(slot.length<2||slot[0]<1||slot[1]<1)continue;
                GradientDrawable paint=(GradientDrawable)cell.getBackground();
                if(paint.getColor()!=null)
                    paint.setColor(NativeUI.alpha(paint.getColor().getDefaultColor(),Math.round(amount*2.55f)));
            }
            sample.dock.requestSample();
        }
    }

    private void updatePaper(){
        paper=new GridTheme(ui,style,ui.wallpaper.preview());
        page.invalidate();
        dock.requestSample();
    }

    private static JSONObject copy(JSONObject source){
        JSONObject result=new JSONObject();
        if(source!=null)try{
            for(java.util.Iterator<String> iter=source.keys();iter.hasNext();){
                String key=iter.next();
                result.put(key,source.opt(key));
            }
        }catch(JSONException e){throw new IllegalArgumentException(e);}
        return result;
    }

    private PaperPreview(NativeUI app,JSONObject row,Dialog owner){
        super(app.host);
        ui=app;expanded=owner!=null;
        previewWindow=expanded?owner.getWindow():null;
        JSONObject week=copy(row.optJSONObject("week"));
        style=copy(row.optJSONObject("style"));
        immersive=expanded&&ui.displayMode.previewImmersive();
        JSONArray boards=week.optJSONArray("boards"),times=week.optJSONArray("times");
        JSONObject board=boards==null?null:boards.optJSONObject(1);
        try{week.put("style",style);}catch(JSONException e){throw new IllegalArgumentException(e);}
        pager=valid(board,times)?new WeekPager(ui,week):null;
        setClipToPadding(false);
        if(!expanded){
            setOutlineProvider(new ViewOutlineProvider(){
                @Override public void getOutline(View view,Outline out){
                    out.setRoundRect(0,0,getWidth(),getHeight(),ui.dp(17));
                }
            });
            setClipToOutline(true);
            setElevation(ui.dp(3));
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            setDescendantFocusability(FOCUS_BLOCK_DESCENDANTS);
        }
        // The page and the glass share the same coordinate system even when
        // their common parent is scaled down to the size of the miniature.
        screen=new FrameLayout(ui.host);
        screen.setPivotX(0);screen.setPivotY(0);
        page=new LinearLayout(ui.host){
            @Override protected void onDraw(Canvas canvas){
                super.onDraw(canvas);
                drawPaper(canvas);
            }
        };
        page.setOrientation(LinearLayout.VERTICAL);
        page.setWillNotDraw(false);
        page.setBackground(style.optInt("wall")==0?new GlassMaterial.Sky(ui.night()):ui.round(ui.canvasBg,0,0));
        page.addView(header(board,owner),ui.lp(-1,ui.dp(56)));
        // The actual pager supplies all dates, times and course typography. Keep its tap,
        // drag and accessibility actions unreachable even in the enlarged preview.
        scroll=new ScrollView(ui.host){
            @Override public boolean dispatchTouchEvent(MotionEvent event){return expanded&&onTouchEvent(event);}
        };
        scroll.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        scroll.setDescendantFocusability(FOCUS_BLOCK_DESCENDANTS);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setOverScrollMode(OVER_SCROLL_NEVER);
        scroll.setClipToPadding(false);
        if(pager!=null){
            pager.panes[1].setBackground(null);
            scroll.addView(pager,new ScrollView.LayoutParams(-1,-2));
        }
        page.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        screen.addView(page,new LayoutParams(-1,-1));
        dock=new GlassBar(ui,page);
        dock.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        dock.setDescendantFocusability(FOCUS_BLOCK_DESCENDANTS);
        dock.setFocusable(false);
        dock.choose(java.util.Arrays.asList(ui.tabs).indexOf("table"),ui.night());
        screen.addView(dock,new LayoutParams(-1,ui.dp(80),Gravity.BOTTOM|Gravity.LEFT));
        scroll.setOnScrollChangeListener((v,x,y,oldX,oldY)->dock.requestSample());
        updatePaper();
        addView(screen);
    }

    private static boolean valid(JSONObject board,JSONArray times){
        if(board==null||times==null||times.length()<11)return false;
        JSONArray days=board.optJSONArray("days");
        if(days==null||days.length()==0||days.length()!=board.optInt("cols"))return false;
        for(int i=0;i<days.length();i++)if(days.optJSONObject(i)==null)return false;
        for(int i=0;i<11;i++)if(times.optJSONArray(i)==null)return false;
        return true;
    }

    private TextView text(String value,float dp,int color,boolean bold,int gravity){
        TextView label=ui.label(value,dp,color,bold,gravity);
        label.setTextSize(TypedValue.COMPLEX_UNIT_DIP,dp);
        label.setSingleLine();
        label.setEllipsize(android.text.TextUtils.TruncateAt.END);
        return label;
    }

    private int glass(){return ui.night()?0xd123334a:0xdfffffff;}

    private LinearLayout header(JSONObject board,Dialog owner){
        LinearLayout bar=ui.row();
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(ui.dp(8),0,ui.dp(4),0);
        LinearLayout title=ui.column();
        title.addView(text(board==null?"课表":board.optString("title"),20,ui.ink,true,Gravity.START));
        if(board!=null)title.addView(text(board.optString("sub"),12,ui.ink,false,Gravity.START));
        bar.addView(title,new LinearLayout.LayoutParams(0,-2,1));
        TextView mode=text("周课表",13,ui.blue,true,Gravity.CENTER);
        mode.setBackground(ui.round(glass(),21,ui.edge));
        bar.addView(mode,ui.lp(ui.dp(70),ui.dp(40)));
        String[] glyphs=expanded?new String[]{"x"}:new String[]{"refresh-cw","settings-2"};
        for(String name:glyphs){
            ImageView icon=new ImageView(ui.host);
            icon.setImageDrawable(Glyph.from(ui.host,name,ui.ink,ui.dp(21)));
            icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
            int p=ui.dp(expanded?13:10);
            icon.setPadding(p,p,p,p);
            icon.setBackground(ui.round(glass(),24,ui.edge));
            LinearLayout.LayoutParams lp=ui.lp(ui.dp(expanded?48:40),ui.dp(expanded?48:40));
            lp.leftMargin=ui.dp(6);
            bar.addView(icon,lp);
            if(expanded){
                icon.setContentDescription("关闭壁纸预览");
                icon.setFocusable(true);
                icon.setOnClickListener(v->owner.dismiss());
                ui.touchFeedback(icon);
            }
        }
        return bar;
    }

    @Override protected void onMeasure(int ws,int hs){
        int w=MeasureSpec.getSize(ws),h=MeasureSpec.getSize(hs);
        setMeasuredDimension(w,h);
        int width=expanded?w:Math.max(ui.dp(340),Math.min(ui.dp(430),Math.min(ui.getWidth(),ui.getHeight())));
        int height=expanded?h:Math.max(Math.round(width*h/(float)Math.max(1,w)),
            ui.dp(181)+(pager==null?0:pager.header+11*pager.line));
        page.setPadding(getPaddingLeft()+ui.dp(8),expanded?getPaddingTop()+ui.dp(4):ui.dp(25),
            getPaddingRight()+ui.dp(8),0);
        int bottom=expanded?getPaddingBottom()+ui.dp(2):ui.dp(10);
        // Let real lessons scroll beneath the lens, with room to bring the
        // last period fully above it at the end of the scroll range.
        scroll.setPadding(0,0,0,bottom+ui.dp(84));
        LayoutParams p=(LayoutParams)dock.getLayoutParams();
        int available=width-getPaddingLeft()-getPaddingRight();
        int side=available>ui.dp(630)?(available-ui.dp(435))/2:ui.dp(9);
        p.setMargins(getPaddingLeft()+side,0,getPaddingRight()+side,bottom);
        screen.measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY));
        if(!expanded){
            screen.setScaleX(w/(float)Math.max(1,width));
            screen.setScaleY(h/(float)Math.max(1,height));
        }
    }

    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        screen.layout(0,0,screen.getMeasuredWidth(),screen.getMeasuredHeight());
        if(changed)dock.requestSample();
    }

    private void drawPaper(Canvas canvas){
        if(expanded){
            paper.background(canvas,getWidth(),getHeight(),true);
        }else if(getWidth()>0&&getHeight()>0){
            // Preserve the phone crop and physical header lighting even if a tall
            // week needs slightly more vertical compression than its backdrop.
            int w=screen.getWidth(),h=Math.round(w*(float)getHeight()/getWidth());
            if(w<1||h<1)return;
            int save=canvas.save();
            canvas.scale(1f,screen.getHeight()/(float)h);
            paper.background(canvas,w,h,true);
            canvas.restoreToCount(save);
        }
    }

    @Override public boolean onInterceptTouchEvent(MotionEvent e){return !expanded;}

    // All bar requests belong to the independent dialog. Dismissing it returns
    // control to the settings window without touching the saved preference.
    @SuppressWarnings("deprecation")
    private void previewBars(){
        if(previewWindow==null)return;
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController bars=previewWindow.getInsetsController();
            if(bars==null)return;
            int icons=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            bars.setSystemBarsAppearance(ui.night()?0:icons,icons);
            if(immersive){
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.navigationBars());
            }else bars.show(WindowInsets.Type.navigationBars());
        }else{
            int flags=View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                |View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            if(!ui.night())flags|=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            if(immersive)flags|=View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            previewWindow.getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override public void onWindowFocusChanged(boolean focus){
        super.onWindowFocusChanged(focus);
        if(expanded&&focus)previewBars();
    }

    @Override protected void onConfigurationChanged(android.content.res.Configuration config){
        super.onConfigurationChanged(config);
        if(expanded&&hasWindowFocus()){
            previewBars();
            requestApplyInsets();
        }
    }

    @SuppressWarnings("deprecation")
    private WindowInsets previewInsets(View view,WindowInsets insets){
        // The preview dock never opens a different page. A hidden or
        // transient navigation bar need not reserve a permanent three-key gap.
        int left,top,right,bottom;
        if(Build.VERSION.SDK_INT>=30){
            Insets safe=immersive?insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout())
                :insets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            left=safe.left;top=safe.top;right=safe.right;bottom=safe.bottom;
        }else{
            boolean hidden=immersive&&(view.getWindowSystemUiVisibility()&View.SYSTEM_UI_FLAG_HIDE_NAVIGATION)!=0;
            top=Math.max(insets.getSystemWindowInsetTop(),insets.getStableInsetTop());
            left=hidden?0:Math.max(insets.getSystemWindowInsetLeft(),insets.getStableInsetLeft());
            right=hidden?0:Math.max(insets.getSystemWindowInsetRight(),insets.getStableInsetRight());
            bottom=hidden?0:Math.max(insets.getSystemWindowInsetBottom(),insets.getStableInsetBottom());
            if(Build.VERSION.SDK_INT>=28&&insets.getDisplayCutout()!=null){
                DisplayCutout cutout=insets.getDisplayCutout();
                left=Math.max(left,cutout.getSafeInsetLeft());top=Math.max(top,cutout.getSafeInsetTop());
                right=Math.max(right,cutout.getSafeInsetRight());bottom=Math.max(bottom,cutout.getSafeInsetBottom());
            }
        }
        view.setPadding(left,top,right,immersive?Math.max(bottom,ui.dp(5)):bottom);
        return insets;
    }

    private void open(JSONObject row){
        if(dialog!=null||ui.host.isFinishing()||ui.host.isDestroyed()||!isAttachedToWindow())return;
        Dialog full=new Dialog(ui.host,ui.night()?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);
        full.setOwnerActivity(ui.host);
        full.setTitle("壁纸预览");
        full.setCancelable(true);
        JSONObject local=copy(row);
        try{local.put("style",style);}catch(JSONException e){return;}
        PaperPreview view=new PaperPreview(ui,local,full);
        Window window=full.getWindow();
        if(window==null)return;
        window.setWindowAnimations(0);
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        if(Build.VERSION.SDK_INT>=28){
            window.setNavigationBarDividerColor(Color.TRANSPARENT);
            WindowManager.LayoutParams params=window.getAttributes();
            params.layoutInDisplayCutoutMode=Build.VERSION.SDK_INT>=30?
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS:
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(params);
        }
        if(Build.VERSION.SDK_INT>=29){
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        if(Build.VERSION.SDK_INT>=30)window.setDecorFitsSystemWindows(false);
        else view.previewBars();
        view.setOnApplyWindowInsetsListener(view::previewInsets);
        full.setContentView(view);
        full.setOnDismissListener(d->{if(dialog==full)dialog=null;});
        dialog=full;
        full.show();
        window.setLayout(-1,-1);
        if(Build.VERSION.SDK_INT>=30)view.previewBars();
        WindowGlass.enter(view.screen,ui.motion());
    }

    @Override protected void onDetachedFromWindow(){
        if(dialog!=null){dialog.dismiss();dialog=null;}
        dock.release();
        super.onDetachedFromWindow();
    }
}
