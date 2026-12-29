package app.guanke.campus;

import android.animation.ValueAnimator;
import android.content.res.ColorStateList;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.os.SystemClock;
import android.view.*;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.animation.LinearInterpolator;
import android.widget.TextView;
import org.json.*;

/** Route a single choice row to Mochi. Keep the native wrapping grid for
 * large type, long captions and groups with no current selection. */
final class GlassSegments extends ViewGroup {
    // A single short-lived handoff per NativeUI, never a View, bitmap or Activity.
    static final class Transition {
        private String key;
        private int target,from;
        private long deadline;
        private float x,y,lift,flow,opacity;
        private boolean focus;
        private void begin(GlassSegments view,int index){
            key=view.key;target=index;deadline=SystemClock.uptimeMillis()+650;
            // The sheet can be rebuilt before the first frame of a tap.
            // A drag has already moved the thumb, so don't replay its path.
            from=view.drag?index:view.checked;
            if(view.mochi!=null){
                x=(index+.5f)/view.items.length();
                if(view.getLayoutDirection()==LAYOUT_DIRECTION_RTL)x=1-x;
                y=.5f;lift=flow=0;opacity=1;focus=false;
                return;
            }
            x=view.cx/view.getWidth();y=view.cy/view.getHeight();
            lift=view.lift;flow=view.flow;opacity=view.opacity;
            focus=view.getChildAt(index).hasFocus()&&!view.isInTouchMode();
        }
        private boolean take(String group,int index){
            if(key==null||!key.equals(group))return false;
            key=null;
            return target==index&&SystemClock.uptimeMillis()<=deadline;
        }
    }

    // A strip also represents unrelated commands such as Reset and Done.
    // Only a family of mutually exclusive choices can accept a swipe.
    static String family(String action){
        int end=action.lastIndexOf(':');
        return end<=0||end==action.length()-1?"":action.substring(0,end);
    }
    static boolean eligible(String family,int count,int selected){
        if(count<2||count>8||selected<0||selected>1)return false;
        // A highlighted command is not necessarily a choice. In particular
        // grid:paperCancel and grid:paperApply share a prefix and one is bold.
        switch(family){
            case "grid:section":case "grid:preset":case "grid:wall":case "grid:spacing":
                return true;
            case "theme":case "startAt":case "motion":case "bulletin":case "launch":
            case "days":case "size":case "view":case "filter":case "noticeFilter":
            case "calendarYear":case "semester":case "studyStatus":case "graduateGroup":
            case "remind:lead":case "remind:examLead":
                return selected==1;
            default:return false;
        }
    }
    static int columns(int count,int width,int preferred){
        int fit=Math.max(1,width/Math.max(1,preferred));
        int n=Math.min(Math.min(4,count),fit);
        // Six reminders form a 3 x 2 or 2 x 3 grid. Avoid a lone last
        // option for the four-way sections on narrow or large-type devices.
        if(count==6&&n==4)n=3;
        if(count==4&&n==3)n=2;
        return n;
    }
    static int edge(int width,int n,int boundary){
        return Math.round(width*(boundary/(float)n));
    }
    static boolean singleRow(int count,int cols,int checked,int usable,int required,float fontScale){
        return checked>=0&&checked<count&&count==cols&&fontScale<=1.25f
                &&required>0&&usable/count>=required;
    }
    static int at(int x,int width,int n){
        for(int i=1;i<n;i++)if(x<edge(width,n,i))return i-1;
        return n-1;
    }
    static float clamp(float value,float low,float high){
        return Math.max(low,Math.min(high,value));
    }
    static View create(NativeUI ui,JSONObject data,Transition state){
        if(!"strip".equals(data.optString("type")))return null;
        JSONArray choices=data.optJSONArray("choices");
        if(choices==null||choices.length()<2||choices.length()>8)return null;
        String group=null;
        StringBuilder key=new StringBuilder(data.optString("rowKey"));
        int checked=-1,selected=0;
        for(int i=0;i<choices.length();i++){
            JSONObject item=choices.optJSONObject(i);
            if(item==null||item.optBoolean("disabled")||Panels.caption(item).trim().isEmpty())return null;
            String action=item.optString("action");
            if(i==0)group=family(action);
            else if(!group.equals(family(action)))return null;
            for(int j=0;j<i;j++)if(action.equals(choices.optJSONObject(j).optString("action")))return null;
            key.append('|').append(action.length()).append(':').append(action);
            if(item.optBoolean("on")){selected++;checked=i;}
        }
        if(!eligible(group,choices.length(),selected))return null;
        return new GlassSegments(ui,choices,state,key.toString(),checked);
    }

    private final NativeUI ui;
    private final JSONArray items;
    private final int requiredWidth;
    private View mochi;
    private final Transition state;
    private final String key;
    private final int checked,slop,inset,preferred;
    private final float d;
    private int cols,rowHeight,active=-1,hover=-1,downIndex;
    private boolean initialized,drag,cancelled;
    private float cx,cy,lift,flow,opacity,downX,downY;
    private long lastMove;
    private ValueAnimator animation;
    private final Runnable confirm=()->restore();

    private GlassSegments(NativeUI ui,JSONArray items,Transition state,String key,int checked){
        super(ui.host);
        this.ui=ui;this.items=items;this.state=state;this.key=key;this.checked=checked;
        d=ui.density;inset=ui.dp(5);
        slop=ViewConfiguration.get(getContext()).getScaledTouchSlop();
        setWillNotDraw(false);
        setBackground(new GlassMaterial.Shell(ui,24,false));
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        setDescendantFocusability(FOCUS_AFTER_DESCENDANTS);
        int desired=ui.dp(56),single=desired;
        boolean multiline=false;
        for(int i=0;i<items.length();i++){
            JSONObject item=items.optJSONObject(i);
            final int index=i;
            String title=Panels.caption(item),action=item.optString("action");
            multiline|=title.indexOf('\n')>=0||title.indexOf('\r')>=0;
            TextView label=ui.label(title,13,ui.ink,true,Gravity.CENTER);
            int normal=ui.statusInk(item,ui.muted),accent=ui.statusInk(item,ui.night()?0xffd8ebff:0xff003679);
            ColorStateList ink=new ColorStateList(new int[][]{{android.R.attr.state_selected},{}},new int[]{accent,normal});
            label.setTextColor(ink);label.setGravity(Gravity.CENTER);
            label.setMinHeight(ui.dp(48));ui.pad(label,4,6);
            label.setSelected(i==checked);
            String glyph=item.optString("glyph");
            if(!glyph.isEmpty()){
                Drawable icon=Glyph.from(ui.host,glyph,normal,ui.dp(17));
                icon.setTintList(ink);
                label.setCompoundDrawables(null,icon,null,null);
                label.setCompoundDrawablePadding(ui.dp(4));
            }
            int text=(int)Math.ceil(label.getPaint().measureText(title));
            desired=Math.max(desired,ui.dp(10)+text);
            single=Math.max(single,ui.dp(18)+text);
            label.setFocusable(true);label.setDefaultFocusHighlightEnabled(false);
            label.setOnFocusChangeListener((v,focus)->invalidate());
            label.setOnClickListener(v->commit(index,action));
            label.setAccessibilityDelegate(new AccessibilityDelegate(){
                @Override public void onInitializeAccessibilityNodeInfo(View v,AccessibilityNodeInfo info){
                    super.onInitializeAccessibilityNodeInfo(v,info);
                    info.setClassName("android.widget.RadioButton");
                    info.setCheckable(true);info.setChecked(v.isSelected());
                }
            });
            addView(label,new LayoutParams(-2,-2));
        }
        // Wrapping a long date over two lines costs less space than stacking
        // whole options. Natural text height, including icons, is never capped.
        preferred=Math.min(desired,Math.max(ui.dp(88),Math.round(ui.dp(64)*getResources().getConfiguration().fontScale)));
        // Mochi 0.8.5 reserves 2dp per track edge and 6dp per label edge.
        // Use the untruncated bold measurement with a little room for rounding.
        requiredWidth=multiline?0:single;
        mark(checked);
    }
    @Override protected void onAttachedToWindow(){
        super.onAttachedToWindow();
        // A detached sheet may have been measured for a transition.
        requestLayout();
    }
    @Override protected void onMeasure(int ws,int hs){
        int width=MeasureSpec.getSize(ws),usable=Math.max(1,width-2*inset);
        int count=items.length();
        // The five two-character wallpaper names fit one row on regular
        // phones. A narrower editor uses balanced rows instead of 4 + 1.
        if(count==5&&key.contains("grid:wall:"))
            cols=usable>=5*preferred?5:Math.min(3,columns(count,usable,preferred));
        else cols=columns(count,usable,preferred);
        if(isAttachedToWindow()&&singleRow(count,cols,checked,usable,requiredWidth,
                getResources().getConfiguration().fontScale)){
            if(mochi==null){
                stop();removeCallbacks(confirm);
                int from=state.take(key,checked)?state.from:checked;
                mochi=CampusSegments.create(ui,items,checked,from,index->{
                    if(mochi!=null&&!cancelled&&isAttachedToWindow()&&index>=0&&index<count)
                        commit(index,items.optJSONObject(index).optString("action"));
                });
                for(int i=0;i<count;i++)getChildAt(i).setVisibility(GONE);
                setBackground(null);
                addViewInLayout(mochi,-1,new LayoutParams(-1,-2),true);
            }
            mochi.measure(MeasureSpec.makeMeasureSpec(usable,MeasureSpec.EXACTLY),
                    MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED));
            setMeasuredDimension(width,resolveSize(2*inset+mochi.getMeasuredHeight(),hs));
            return;
        }
        if(mochi!=null){
            removeViewInLayout(mochi);mochi=null;initialized=false;drag=false;
            for(int i=0;i<count;i++)getChildAt(i).setVisibility(VISIBLE);
            setBackground(new GlassMaterial.Shell(ui,24,false));
            mark(checked);
        }
        rowHeight=ui.dp(48);
        int natural=MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED);
        for(int i=0;i<count;i++){
            int col=i%cols;
            int w=Math.max(1,edge(usable,cols,col+1)-edge(usable,cols,col));
            View child=getChildAt(i);
            child.measure(MeasureSpec.makeMeasureSpec(w,MeasureSpec.EXACTLY),natural);
            rowHeight=Math.max(rowHeight,child.getMeasuredHeight());
        }
        int heightSpec=MeasureSpec.makeMeasureSpec(rowHeight,MeasureSpec.EXACTLY);
        for(int i=0;i<count;i++){
            View child=getChildAt(i);
            if(child.getMeasuredHeight()!=rowHeight)
                child.measure(MeasureSpec.makeMeasureSpec(child.getMeasuredWidth(),MeasureSpec.EXACTLY),heightSpec);
        }
        int rows=(count+cols-1)/cols;
        setMeasuredDimension(width,resolveSize(2*inset+rows*rowHeight,hs));
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        if(mochi!=null){
            mochi.layout(inset,inset,inset+mochi.getMeasuredWidth(),inset+mochi.getMeasuredHeight());
            return;
        }
        int width=getWidth()-2*inset;
        boolean rtl=getLayoutDirection()==LAYOUT_DIRECTION_RTL;
        for(int i=0;i<getChildCount();i++){
            View v=getChildAt(i);int col=i%cols;
            int left=edge(width,cols,col),right=edge(width,cols,col+1);
            int y=inset+(i/cols)*rowHeight;
            v.layout(inset+(rtl?width-right:left),y,inset+(rtl?width-left:right),y+rowHeight);
        }
        if(!initialized||changed){
            boolean resume=!initialized&&state.take(key,checked);
            initialized=true;
            if(resume&&checked>=0){
                cx=state.x*getWidth();cy=state.y*getHeight();
                lift=state.lift;flow=state.flow;opacity=state.opacity;
                if(state.focus)getChildAt(checked).requestFocus();
                settle(checked,false,true);
            }else snap(checked);
        }
    }
    private float centerX(int index){
        View v=getChildAt(index);
        return (v.getLeft()+v.getRight())*.5f;
    }
    private float centerY(int index){
        View v=getChildAt(index);
        return (v.getTop()+v.getBottom())*.5f;
    }
    private int itemAt(float x,float y){
        if(x<0||y<0||x>=getWidth()||y>=getHeight()||rowHeight<=0)return -1;
        int width=getWidth()-2*inset;
        int pixel=(int)Math.floor(x)-inset;
        if(getLayoutDirection()==LAYOUT_DIRECTION_RTL)pixel=width-1-pixel;
        int row=Math.max(0,(int)((y-inset)/rowHeight));
        int index=row*cols+at(pixel,width,cols);
        return index<getChildCount()?index:-1;
    }
    private void mark(int index){
        if(index==active)return;
        active=index;
        for(int i=0;i<getChildCount();i++)getChildAt(i).setSelected(i==index);
        invalidate();
    }
    private void commit(int index,String action){
        removeCallbacks(confirm);
        if(index!=checked&&getWidth()>0&&getHeight()>0)state.begin(this,index);
        if(mochi==null){
            mark(index);settle(index,false,true);
            if(index!=checked)postDelayed(confirm,650);
        }
        ui.send(action);
    }
    private void stop(){
        if(animation!=null){animation.cancel();animation=null;}
    }
    private void restore(){
        mark(checked);settle(checked,false,false);
    }
    private void snap(int index){
        stop();lift=flow=0;opacity=index<0?0:1;
        if(index>=0){cx=centerX(index);cy=centerY(index);}
        invalidate();
    }
    private void settle(int index,boolean pressed,boolean tapped){
        stop();
        if(!ui.motion()){snap(index);return;}
        if(index>=0&&opacity==0){cx=centerX(index);cy=centerY(index);}
        float x=cx,y=cy,from=lift,speed=flow,alpha=opacity;
        float tx=index<0?cx:centerX(index),ty=index<0?cy:centerY(index);
        float distance=clamp((tx-cx)*cols/Math.max(1,getWidth()),-1,1);
        float rise=tapped?Math.max(0,1-from)*.095f:0;
        int duration=pressed?330:460;
        animation=ValueAnimator.ofFloat(0,1);
        animation.setDuration(duration);animation.setInterpolator(new LinearInterpolator());
        animation.addUpdateListener(a->{
            float fraction=a.getAnimatedFraction(),seconds=fraction*duration*.001f;
            float glide=KyantMotion.press(seconds);
            float crest=from+(1-from)*KyantMotion.scaleX(Math.min(rise,seconds));
            cx=x+(tx-x)*glide;cy=y+(ty-y)*glide;
            lift=pressed?from+(1-from)*KyantMotion.scaleX(seconds):
                    crest*(1-KyantMotion.scaleY(seconds-rise));
            float wave=KyantMotion.velocity(seconds)-KyantMotion.velocity(seconds-.052f);
            flow=speed*(1-glide)+distance*wave;
            opacity=alpha+((index<0?0:1)-alpha)*glide;
            if(fraction>=1){
                cx=tx;cy=ty;lift=pressed?1:0;flow=0;opacity=index<0?0:1;
            }
            invalidate();
        });
        animation.start();
    }
    // All labels remain keyboard and accessibility targets. Intercept touch
    // locally but leave vertical movement to the enclosing scroll view.
    @Override public boolean dispatchTouchEvent(MotionEvent event){
        if(mochi==null)return super.dispatchTouchEvent(event);
        // Some pointer handlers report a synthetic up during cancellation.
        // Limit the guard to this dispatch so keyboard activation still works.
        cancelled=event.getActionMasked()==MotionEvent.ACTION_CANCEL;
        try{return super.dispatchTouchEvent(event);}
        finally{cancelled=false;}
    }
    @Override public boolean onInterceptTouchEvent(MotionEvent event){
        if(mochi==null)return true;
        float x=event.getX(),y=event.getY();
        if(event.getActionMasked()==MotionEvent.ACTION_DOWN){
            downX=x;downY=y;drag=false;return false;
        }
        int mode=GlassBar.gesture(x-downX,y-downY,y,getHeight(),slop,event.getPointerCount(),drag);
        // Intercepting sends CANCEL to the control on a second finger, a
        // vertical scroll or a release outside, never a selection.
        if(mode<0||x<0||x>=getWidth()){cancelled=true;return true;}
        if(mode==1&&!drag){
            drag=true;
            if(getParent()!=null)getParent().requestDisallowInterceptTouchEvent(true);
        }
        return false;
    }
    @Override public void requestDisallowInterceptTouchEvent(boolean disallow){
        // Mochi consumes a down on the thumb. Let the outer ScrollView
        // intercept until the horizontal direction has actually been chosen.
        if(mochi==null||!disallow)super.requestDisallowInterceptTouchEvent(disallow);
    }
    @Override public boolean onTouchEvent(MotionEvent event){
        if(mochi!=null)return true;
        int action=event.getActionMasked();
        float x=event.getX(),y=event.getY();
        if(action==MotionEvent.ACTION_DOWN){
            downIndex=itemAt(x,y);if(downIndex<0)return false;
            removeCallbacks(confirm);downX=x;downY=y;lastMove=event.getEventTime();
            drag=cancelled=false;hover=downIndex;
            settle(hover,true,false);return true;
        }
        if(cancelled)return true;
        int mode=GlassBar.gesture(x-downX,y-downY,y,getHeight(),slop,event.getPointerCount(),drag);
        int hit=itemAt(x,y);
        boolean outside=(drag||mode==1||action==MotionEvent.ACTION_UP)&&
            (hit<0||hit/cols!=downIndex/cols);
        if(mode<0||action==MotionEvent.ACTION_CANCEL||action==MotionEvent.ACTION_POINTER_DOWN||outside){
            cancelled=true;drag=false;restore();return true;
        }
        if(mode==1&&cols>1){
            if(!drag){
                drag=true;stop();
                if(getParent()!=null)getParent().requestDisallowInterceptTouchEvent(true);
            }
            int start=(downIndex/cols)*cols,last=Math.min(start+cols,getChildCount())-1;
            float a=centerX(start),b=centerX(last);
            float next=clamp(x,Math.min(a,b),Math.max(a,b));
            int index=itemAt(next,centerY(downIndex));
            if(index>=0&&index!=hover){
                hover=index;performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
            }
            float speed=(next-cx)/(Math.max(1,event.getEventTime()-lastMove)*d);
            lastMove=event.getEventTime();
            boolean motion=ui.motion();
            flow=motion?.45f*flow+.55f*clamp(speed,-1,1):0;
            lift=motion?1:0;opacity=1;
            cx=motion?next:centerX(hover);cy=centerY(hover);invalidate();
        }
        if(action==MotionEvent.ACTION_UP){
            boolean click=drag?hover!=checked&&hit==hover:hit==downIndex;
            drag=false;
            if(click)getChildAt(hover).performClick();else restore();
        }
        return true;
    }

    private final Paint surface=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final RectF box=new RectF(),shadow=new RectF();
    private final KyantHighlight edgeLight=new KyantHighlight(true);
    private final Path clip=new Path();
    // Keep one shader per lens. Moving within the sheet changes its sampling
    // transform, not the bitmap. Neither a page capture nor a label is needed.
    static final class Sample {
        private Bitmap image;
        private final Matrix transform=new Matrix();
        private final int[] at=new int[2];
        private int x,y,w,h;
        BitmapShader source;
        boolean changed(NativeUI ui,View target){
            Bitmap next=GlassMaterial.backdrop(ui,target);
            if(next==null||next.isRecycled()||!target.isAttachedToWindow()||ui.getWidth()<1||ui.getHeight()<1){
                clear();return true;
            }
            ui.getLocationInWindow(at);
            int dx=at[0],dy=at[1];
            target.getLocationInWindow(at);
            dx-=at[0];dy-=at[1];
            boolean replace=image!=next||source==null;
            if(!replace&&x==dx&&y==dy&&w==ui.getWidth()&&h==ui.getHeight())return false;
            image=next;x=dx;y=dy;w=ui.getWidth();h=ui.getHeight();
            if(replace)source=null;
            else{
                transform.setScale(w/(float)image.getWidth(),h/(float)image.getHeight());
                transform.postTranslate(x,y);source.setLocalMatrix(transform);
            }
            return true;
        }
        boolean needsSource(){return image!=null&&source==null;}
        void clear(){image=null;source=null;}
    }
    private final Sample sample=new Sample();
    private final Paint sampler=new Paint(Paint.FILTER_BITMAP_FLAG);
    private Canvas raster;
    private Bitmap fallback;
    private float[] mesh;
    private KyantLens lens;
    private boolean tried;
    private Shader coat;
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        super.onSizeChanged(w,h,oldW,oldH);sample.clear();fallback=null;raster=null;
        coat=new LinearGradient(0,0,Math.max(1,w*.25f),Math.max(1,h),
                ui.night()?0xb6345d8d:0xad9fd5ff,ui.night()?0xb91b467a:0xb18dc4ff,Shader.TileMode.CLAMP);
    }
    private void optics(Canvas c,float radius,float depth){
        boolean changed=sample.changed(ui,this);
        if(sample.needsSource())sample.source=GlassMaterial.scene(ui,this);
        BitmapShader scene=sample.source;
        if(scene==null){fallback=null;raster=null;return;}
        if(!tried&&c.isHardwareAccelerated()){tried=true;lens=KyantLens.create();}
        surface.setColor(Color.WHITE);surface.setAlpha(Math.round((148+72*depth)*opacity));
        if(lens!=null&&c.isHardwareAccelerated()){
            try{
                surface.setShader(lens.refract(scene,box,radius,10*d,18*d*depth,.55f*depth));
                c.drawRoundRect(box,radius,radius,surface);return;
            }catch(RuntimeException|LinkageError unavailable){lens=null;}
            finally{surface.setShader(null);}
        }
        // Refresh the small local strip only when its source or position changes.
        if(fallback==null){
            float step=Math.max(d,(float)Math.sqrt((double)getWidth()*getHeight()/64000));
            int w=Math.max(1,(int)(getWidth()/step)),h=Math.max(1,(int)(getHeight()/step));
            fallback=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            raster=new Canvas(fallback);raster.scale(w/(float)getWidth(),h/(float)getHeight());
            changed=true;
            if(mesh==null)mesh=new float[2*(GlassField.COLS+1)*(GlassField.ROWS+1)];
        }
        if(changed){
            fallback.eraseColor(Color.TRANSPARENT);
            sampler.setShader(scene);raster.drawPaint(sampler);sampler.setShader(null);
        }
        GlassField.warp(mesh,cx,cy,box.width()*.5f,box.height()*.5f,getWidth(),getHeight(),0,.24f*depth,1);
        clip.rewind();clip.addRoundRect(box,radius,radius,Path.Direction.CW);
        int save=c.save();c.clipPath(clip);
        c.drawBitmapMesh(fallback,GlassField.COLS,GlassField.ROWS,mesh,0,null,0,surface);
        c.restoreToCount(save);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        if(mochi!=null||!initialized||cols==0)return;
        if(opacity<.002f){sample.clear();fallback=null;raster=null;return;}
        float depth=clamp(lift,0,1),speed=Math.abs(flow);
        float rx=(getWidth()-2*inset)*.5f/cols-d+lift*3*d+speed*5*d;
        float ry=rowHeight*.5f-d+lift*3.5f*d-speed*1.7f*d;
        rx=Math.min(rx,Math.min(cx,getWidth()-cx)-d);
        ry=Math.min(ry,Math.min(cy,getHeight()-cy)-d);
        if(rx<1||ry<1)return;
        box.set(cx-rx,cy-ry,cx+rx,cy+ry);
        float radius=Math.min(Math.min(rx,ry),d*(20+4*depth));
        surface.setStyle(Paint.Style.FILL);
        shadow.set(box);shadow.offset(0,d*(.8f+depth));shadow.inset(-d*.55f,-d*.55f);
        surface.setColor(NativeUI.alpha(ui.night()?0xff000916:0xff31527c,Math.round((18+18*depth)*opacity)));
        c.drawRoundRect(shadow,radius,radius,surface);
        optics(c,radius,.43f+.57f*depth);
        surface.setShader(coat);surface.setAlpha(Math.round(255*opacity*(1-.22f*depth)));
        c.drawRoundRect(box,radius,radius,surface);surface.setShader(null);
        edgeLight.draw(c,box,radius,d,opacity*(.7f+.3f*depth),flow);
    }
    @Override protected void dispatchDraw(Canvas c){
        super.dispatchDraw(c);
        if(mochi!=null)return;
        View focus=getFocusedChild();
        if(focus==null||isInTouchMode())return;
        surface.setStyle(Paint.Style.STROKE);surface.setColor(ui.blue);surface.setStrokeWidth(2*d);
        c.drawRoundRect(focus.getLeft(),focus.getTop(),focus.getRight(),focus.getBottom(),18*d,18*d,surface);
    }
    @Override protected void onDetachedFromWindow(){
        stop();removeCallbacks(confirm);
        sample.clear();fallback=null;raster=null;mesh=null;lens=null;tried=false;
        drag=false;initialized=false;cancelled=true;
        super.onDetachedFromWindow();
    }
}
