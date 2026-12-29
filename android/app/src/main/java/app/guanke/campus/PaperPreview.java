package app.guanke.campus;

import android.app.Dialog;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import org.json.*;

/** One window for the entire draft. The controls float on the actual-size
 * timetable. A change to the photo, tint or sliders does not replace the week. */
final class PaperPreview extends FrameLayout {
    private static final Object TAG=new Object();
    private final NativeUI ui;
    private final JSONObject style;
    private final Dialog dialog;
    private final Window previewWindow;
    private final boolean immersive,night;
    private final FrameLayout screen;
    private final GlassPage page;
    private final LinearLayout boardLayer;
    private final ScrollView scroll,tools;
    private final GlassBar dock;
    private final WeekPager pager;
    private final PaperTray tray;
    private final TextView fold,apply;
    private final LinearLayout controls;
    private final String boardId;
    private final int viewport,viewHeight;
    private GridTheme paper;
    private Bitmap lastPhoto;
    private boolean opened=true,missing;
    private int selected=-1;
    private TextView status;
    private final Runnable clearStatus=this::hideStatus;
    private void hideStatus(){
        if(status!=null){screen.removeView(status);status=null;}
    }

    static PaperPreview present(PaperPreview current,NativeUI ui,JSONObject panel){
        JSONArray rows=panel.optJSONArray("rows");
        JSONObject row=rows==null?null:rows.optJSONObject(0);
        if(row==null||!"paperPreview".equals(row.optString("type"))||row.optJSONObject("style")==null){
            ui.send("grid:paperCancel");
            return current;
        }
        if(ui.host.isFinishing()||ui.host.isDestroyed())return current;
        boolean expanded=current==null||current.opened;
        int y=0;
        if(current!=null){
            if(current.night==ui.night()&&current.viewport==ui.safeWidth()&&current.viewHeight==ui.safeHeight()
                    &&current.immersive==ui.displayMode.previewImmersive()&&current.boardId.equals(identity(row))){
                current.bind(rows,panel.optBoolean("paperSaving"));
                return current;
            }
            y=current.scroll.getScrollY();
            current.close();
        }
        Dialog owner=new Dialog(ui.host,ui.night()?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar){
            @Override public void cancel(){
                // Back, keyboard escape and a predictive back gesture all
                // unwind the very same draft through the native bridge.
                if(isShowing()&&!ui.applyingPaper())ui.send("grid:paperCancel");
            }
        };
        owner.setOwnerActivity(ui.host);
        owner.setTitle("课表壁纸");
        owner.setCancelable(true);
        owner.setCanceledOnTouchOutside(false);
        PaperPreview view=new PaperPreview(ui,row,owner);
        view.opened=expanded;
        view.bind(rows,panel.optBoolean("paperSaving"));
        view.open();
        if(y>0){int offset=y;view.scroll.post(()->view.scroll.scrollTo(0,offset));}
        return view;
    }

    private static String identity(JSONObject row){
        JSONObject week=row.optJSONObject("week");
        return week==null?"":week.optString("boards")+"|"+week.optString("times");
    }
    void close(){
        removeCallbacks(clearStatus);
        if(dialog.isShowing())dialog.dismiss();
    }
    void message(String value){
        removeCallbacks(clearStatus);
        clearStatus.run();
        status=ui.label(value,14,Color.WHITE,false,Gravity.CENTER);
        ui.pad(status,16,10);status.setElevation(ui.dp(12));status.setBackground(ui.round(0xf221304a,10,0));
        LayoutParams lp=new LayoutParams(-2,-2,Gravity.CENTER);
        lp.setMargins(ui.dp(18),0,ui.dp(18),0);
        screen.addView(status,lp);status.announceForAccessibility(value);
        postDelayed(clearStatus,2900);
    }

    private void bind(JSONArray rows,boolean saving){
        JSONObject next=rows.optJSONObject(0).optJSONObject("style");
        int wall=next.optInt("wall");
        Bitmap photo=ui.wallpaper.preview();
        boolean unavailable=wall==4&&ui.wallpaper.missing();
        boolean refresh=selected!=wall||photo!=lastPhoto||missing!=unavailable;
        lastPhoto=photo;selected=wall;missing=unavailable;
        try{style.put("wall",wall);}catch(JSONException ignored){}
        apply.setEnabled(!saving&&!unavailable);
        apply.setAlpha(apply.isEnabled()?1f:.58f);
        if(refresh){
            controls.removeAllViews();
            for(int i=1;i<rows.length();i++){
                JSONObject data=rows.optJSONObject(i);
                if(data==null||"paper-actions".equals(data.optString("rowKey")))continue;
                String type=data.optString("type");
                if(!"strip".equals(type)&&!"wallpaper".equals(type)&&!"slider".equals(type))continue;
                ui.place(controls,ui.makeRow(data),i==1?0:3);
            }
            boardLayer.setBackground(wall==0?new GlassMaterial.Sky(night):ui.round(ui.canvasBg,0,0));
        }
        adjust(this,"veil",next.optInt("veil",50));
        adjust(this,"fill",next.optInt("fill",100));
        if(refresh||paper==null||wall==5&&!paper.matches(wall,style.optInt("veil",50),ui.wallpaper.lake()))updatePaper();
        fold(false);
    }

    private void fold(boolean animate){
        fold.setText(opened?"收起":"调节");
        fold.setContentDescription(opened?"收起调节面板":"展开调节面板");
        Glyph.prefix(fold,opened?"chevron-down":"settings-2",ui.dp(16),ui.dp(4));
        if(!animate){tray.setVisibility(opened?VISIBLE:GONE);return;}
        tray.animate().cancel();tray.setVisibility(VISIBLE);
        if(!ui.motion()){tray.setVisibility(opened?VISIBLE:GONE);return;}
        if(opened){tray.setTranslationY(ui.dp(32));tray.setAlpha(0);}
        tray.animate().alpha(opened?1f:0).translationY(opened?0:ui.dp(32))
            .setDuration(opened?235:175).setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f))
            .setUpdateListener(a->tray.refresh()).withEndAction(()->{
                if(!opened)tray.setVisibility(GONE);
                tray.setTranslationY(0);tray.setAlpha(1);tray.refresh();
            }).start();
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
            // Reuse the decoded image, crop and shaders for the entire drag.
            if(sample.paper!=null){
                sample.paper.setVeil(amount);
                sample.boardLayer.invalidate();sample.dock.requestSample();sample.tray.refresh();
            }else sample.updatePaper();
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
            sample.dock.requestSample();sample.tray.refresh();
        }
    }

    private void updatePaper(){
        paper=new GridTheme(ui,style,ui.wallpaper.preview());
        boardLayer.invalidate();
        dock.requestSample();tray.refresh();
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
        ui=app;dialog=owner;previewWindow=dialog.getWindow();
        viewport=ui.safeWidth();viewHeight=ui.safeHeight();night=ui.night();
        boardId=identity(row);
        JSONObject week=copy(row.optJSONObject("week"));
        style=copy(row.optJSONObject("style"));
        immersive=ui.displayMode.previewImmersive();
        JSONArray boards=week.optJSONArray("boards"),times=week.optJSONArray("times");
        JSONObject board=boards==null?null:boards.optJSONObject(1);
        try{week.put("style",style);}catch(JSONException e){throw new IllegalArgumentException(e);}
        pager=valid(board,times)?new WeekPager(ui,week):null;
        setTag(TAG);
        setClipToPadding(false);
        screen=new FrameLayout(ui.host);
        page=new GlassPage(ui);
        boardLayer=new LinearLayout(ui.host){
            @Override protected void onDraw(Canvas canvas){
                super.onDraw(canvas);
                if(paper!=null)paper.background(canvas,getWidth(),getHeight(),true);
            }
        };
        boardLayer.setOrientation(LinearLayout.VERTICAL);
        boardLayer.setWillNotDraw(false);
        page.addView(boardLayer,new LayoutParams(-1,-1));
        fold=command("收起","chevron-down",false);
        apply=command("应用","check",true);
        boardLayer.addView(header(board),ui.lp(-1,ui.dp(ui.landscapeTablet()?80:58)));
        // Let the week scroll through the glass without opening an item or
        // changing the selected page in the user's real timetable.
        scroll=new ScrollView(ui.host){
            @Override public boolean dispatchTouchEvent(MotionEvent event){return onTouchEvent(event);}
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
        boardLayer.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        screen.addView(page,new LayoutParams(-1,-1));
        dock=new GlassBar(ui,page);
        page.bindDock(dock);
        dock.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        dock.setDescendantFocusability(FOCUS_BLOCK_DESCENDANTS);
        dock.setFocusable(false);
        dock.choose(java.util.Arrays.asList(ui.tabs).indexOf("table"),ui.night());
        screen.addView(dock,new LayoutParams(-1,ui.dp(80),Gravity.BOTTOM|Gravity.LEFT));
        tray=new PaperTray(ui,page);
        tray.setClickable(true);
        controls=ui.column();controls.setPadding(ui.dp(12),ui.dp(12),ui.dp(12),ui.dp(9));
        tools=new ScrollView(ui.host);
        tools.setOverScrollMode(OVER_SCROLL_IF_CONTENT_SCROLLS);
        tools.setVerticalScrollBarEnabled(true);
        tools.addView(controls,new ScrollView.LayoutParams(-1,-2));
        tray.addView(tools,new LayoutParams(-1,-2));
        screen.addView(tray,new LayoutParams(-1,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL));
        scroll.setOnScrollChangeListener((v,x,y,oldX,oldY)->{dock.requestSample();tray.refresh();});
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


    private TextView command(String name,String glyph,boolean primary){
        TextView b=ui.label(name,14,primary?Color.WHITE:ui.blue,true,Gravity.CENTER);
        b.setSingleLine();b.setMinWidth(ui.dp(48));b.setMinimumHeight(ui.dp(46));
        b.setAutoSizeTextTypeUniformWithConfiguration(12,Math.max(14,Math.min(19,
            Math.round(14*getResources().getConfiguration().fontScale))),1,TypedValue.COMPLEX_UNIT_DIP);
        Glyph.prefix(b,glyph,ui.dp(16),ui.dp(4));
        ui.pad(b,10,3);
        b.setBackground(GlassMaterial.Shell.action(ui,23,primary));
        ui.touchFeedback(b);
        return b;
    }

    private LinearLayout header(JSONObject board){
        LinearLayout row=ui.row();
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView cancel=command("取消","x",false);
        ui.tap(cancel,"grid:paperCancel");ui.tap(apply,"grid:paperApply");
        boolean narrow=ui.safeWidth()<ui.dp(353);
        int width=ui.dp(narrow?65:80);
        row.addView(cancel,ui.lp(width,ui.dp(48)));
        LinearLayout title=ui.column();
        TextView week=ui.bounded(board==null?"课表":board.optString("title"),18,ui.ink,true,1);
        TextView date=ui.bounded(board==null?"课表壁纸":board.optString("sub"),12,ui.muted,false,1);
        int anchor=ui.landscapeTablet()?Gravity.START|Gravity.CENTER_VERTICAL:Gravity.CENTER;
        week.setGravity(anchor);date.setGravity(anchor);
        if(ui.landscapeTablet())title.setPadding(ui.dp(16),0,0,0);
        week.setAutoSizeTextTypeUniformWithConfiguration(12,20,1,TypedValue.COMPLEX_UNIT_DIP);
        date.setAutoSizeTextTypeUniformWithConfiguration(10,14,1,TypedValue.COMPLEX_UNIT_DIP);
        title.addView(week,ui.lp(-1,ui.dp(27)));title.addView(date,ui.lp(-1,ui.dp(20)));
        title.setContentDescription("课表壁纸，"+week.getText()+"，"+date.getText());
        row.addView(title,ui.flex(-2));
        fold.setOnClickListener(v->{opened=!opened;fold(true);});
        row.addView(fold,ui.lp(width,ui.dp(48)));
        LinearLayout.LayoutParams a=ui.lp(width,ui.dp(48));a.leftMargin=ui.dp(6);row.addView(apply,a);
        return row;
    }

    @Override protected void onMeasure(int ws,int hs){
        int width=MeasureSpec.getSize(ws),height=MeasureSpec.getSize(hs);
        setMeasuredDimension(width,height);
        int left=getPaddingLeft(),right=getPaddingRight(),top=getPaddingTop();
        int available=width-left-right,bottom=getPaddingBottom()+ui.dp(2);
        boolean high=ui.landscapeTablet(),wide=available>=ui.dp(740)&&width>height;
        int gutter=ui.dp(wide?17:9);
        boardLayer.setPadding(left+gutter,top+ui.dp(high?0:4),right+gutter,0);
        int offset=high?ui.dp(10):ui.dp(84);
        scroll.setPadding(0,0,0,bottom+offset);
        LayoutParams bar=(LayoutParams)dock.getLayoutParams();
        int side=available>ui.dp(630)?(available-ui.dp(high?368:435))/2:ui.dp(9);
        bar.gravity=(high?Gravity.TOP:Gravity.BOTTOM)|Gravity.LEFT;
        bar.setMargins(left+side,high?top:0,right+side,high?0:bottom);
        int padding=ui.dp(wide?19:12);
        LayoutParams pane=(LayoutParams)tray.getLayoutParams();
        pane.gravity=Gravity.BOTTOM|(wide?Gravity.RIGHT:Gravity.CENTER_HORIZONTAL);
        pane.width=Math.max(1,Math.min(available-2*padding,ui.dp(wide?393:486)));
        int maxArea=Math.max(ui.dp(114),Math.round((height-top-bottom)*(wide?.68f:.46f)));
        int gap=bottom+(high?padding:ui.dp(84));
        pane.setMargins(wide?left+padding:0,Math.max(top+ui.dp(high?90:65),height-gap-maxArea),wide?right+padding:0,gap);
        screen.measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY));
    }

    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        screen.layout(0,0,screen.getMeasuredWidth(),screen.getMeasuredHeight());
        if(changed){dock.requestSample();tray.refresh();}
    }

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
        if(focus)previewBars();
    }

    @Override protected void onConfigurationChanged(android.content.res.Configuration config){
        super.onConfigurationChanged(config);
        if(hasWindowFocus()){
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
        view.setPadding(left,top,right,bottom);
        return insets;
    }

    private void open(){
        Window window=previewWindow;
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
        else previewBars();
        setOnApplyWindowInsetsListener(this::previewInsets);
        dialog.setContentView(this);
        dialog.show();
        window.setLayout(-1,-1);
        if(Build.VERSION.SDK_INT>=30)previewBars();
        WindowGlass.enter(screen,ui.motion());
    }

    @Override protected void onDetachedFromWindow(){
        removeCallbacks(clearStatus);
        tray.animate().cancel();
        dock.release();
        super.onDetachedFromWindow();
    }
}
