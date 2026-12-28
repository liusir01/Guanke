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
    private final LinearLayout screen;
    private final WeekPager pager;
    private GridTheme paper;
    private Dialog dialog;

    static View create(NativeUI ui,JSONObject row){
        LinearLayout box=ui.column();
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setPadding(0,ui.dp(8),0,ui.dp(6));
        // Keep both sliders above the sticky actions on phones. Short
        // windows can still scroll the sheet and open the actual-size view.
        int space=ui.getHeightLimit()-ui.dp(415);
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
        }
    }

    private void updatePaper(){
        paper=new GridTheme(ui,style,ui.wallpaper.preview());
        invalidate();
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
        JSONObject week=copy(row.optJSONObject("week"));
        style=copy(row.optJSONObject("style"));
        JSONArray boards=week.optJSONArray("boards"),times=week.optJSONArray("times");
        JSONObject board=boards==null?null:boards.optJSONObject(1);
        try{week.put("style",style);}catch(JSONException e){throw new IllegalArgumentException(e);}
        pager=valid(board,times)?new WeekPager(ui,week):null;
        setWillNotDraw(false);
        setBackground(style.optInt("wall")==0?new GlassMaterial.Sky(ui.night()):ui.round(ui.canvasBg,0,0));
        updatePaper();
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
        screen=ui.column();
        screen.setPivotX(0);screen.setPivotY(0);
        screen.addView(header(board,owner),ui.lp(-1,ui.dp(56)));
        // The actual pager supplies all dates, times and course typography. Keep its tap,
        // drag and accessibility actions unreachable even in the enlarged preview.
        ScrollView scroll=new ScrollView(ui.host){
            @Override public boolean dispatchTouchEvent(MotionEvent event){return expanded&&onTouchEvent(event);}
        };
        scroll.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        scroll.setDescendantFocusability(FOCUS_BLOCK_DESCENDANTS);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setOverScrollMode(OVER_SCROLL_NEVER);
        if(pager!=null){
            pager.panes[1].setBackground(null);
            scroll.addView(pager,new ScrollView.LayoutParams(-1,-2));
        }
        screen.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout.LayoutParams bottom=ui.lp(-1,ui.dp(59));
        bottom.setMargins(ui.dp(11),ui.dp(7),ui.dp(11),ui.dp(6));
        screen.addView(dock(),bottom);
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

    private LinearLayout dock(){
        LinearLayout bar=ui.row();
        bar.setBackground(ui.round(glass(),30,ui.edge));
        bar.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        int p=ui.dp(4);bar.setPadding(p,p,p,p);
        for(int i=0;i<ui.tabs.length;i++){
            boolean selected="table".equals(ui.tabs[i]);
            int color=selected?ui.blue:ui.ink;
            LinearLayout tab=ui.column();tab.setGravity(Gravity.CENTER);
            if(selected)tab.setBackground(ui.round(NativeUI.alpha(ui.blue,29),26,0));
            tab.addView(new IconView(ui.host,"tab:"+ui.tabs[i],color),ui.lp(ui.dp(22),ui.dp(22)));
            tab.addView(text(ui.bar.titles[i],11,color,true,Gravity.CENTER),ui.lp(-1,ui.dp(17)));
            bar.addView(tab,new LinearLayout.LayoutParams(0,-1,1));
        }
        return bar;
    }

    @Override protected void onMeasure(int ws,int hs){
        int w=MeasureSpec.getSize(ws),h=MeasureSpec.getSize(hs);
        setMeasuredDimension(w,h);
        int width=expanded?w:Math.max(ui.dp(340),Math.min(ui.dp(430),Math.min(ui.getWidth(),ui.getHeight())));
        int height=expanded?h:Math.max(Math.round(width*h/(float)Math.max(1,w)),
            ui.dp(177)+(pager==null?0:pager.header+11*pager.line));
        screen.setPadding(getPaddingLeft()+ui.dp(8),expanded?getPaddingTop()+ui.dp(4):ui.dp(25),
            getPaddingRight()+ui.dp(8),expanded?getPaddingBottom():ui.dp(12));
        screen.measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY));
        if(!expanded){
            screen.setScaleX(w/(float)Math.max(1,width));
            screen.setScaleY(h/(float)Math.max(1,height));
        }
    }

    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        screen.layout(0,0,screen.getMeasuredWidth(),screen.getMeasuredHeight());
    }

    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);
        if(expanded){
            paper.background(canvas,getWidth(),getHeight(),true);
        }else if(getWidth()>0&&getHeight()>0){
            // Preserve the phone crop and physical header lighting even if a tall
            // week needs slightly more vertical compression than its backdrop.
            int w=screen.getWidth(),h=Math.round(w*(float)getHeight()/getWidth());
            if(w<1||h<1)return;
            int save=canvas.save();
            canvas.scale(getWidth()/(float)w,getHeight()/(float)h);
            paper.background(canvas,w,h,true);
            canvas.restoreToCount(save);
        }
    }

    @Override public boolean onInterceptTouchEvent(MotionEvent e){return !expanded;}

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
        if(Build.VERSION.SDK_INT>=29)window.setNavigationBarContrastEnforced(false);
        if(Build.VERSION.SDK_INT>=30){
            window.setDecorFitsSystemWindows(false);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            view.setOnApplyWindowInsetsListener((v,insets)->{
                Insets safe=insets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
                return insets;
            });
        }
        full.setContentView(view);
        full.setOnDismissListener(d->{if(dialog==full)dialog=null;});
        dialog=full;
        full.show();
        window.setLayout(-1,-1);
        if(Build.VERSION.SDK_INT>=30&&window.getInsetsController()!=null){
            int icons=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            window.getInsetsController().setSystemBarsAppearance(ui.night()?0:icons,icons);
        }
        WindowGlass.enter(view.screen,ui.motion());
    }

    @Override protected void onDetachedFromWindow(){
        if(dialog!=null){dialog.dismiss();dialog=null;}
        super.onDetachedFromWindow();
    }
}
