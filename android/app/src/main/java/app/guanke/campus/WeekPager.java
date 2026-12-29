package app.guanke.campus;

import android.animation.*;
import android.graphics.*;
import android.view.*;
import android.widget.*;
import android.view.accessibility.AccessibilityNodeInfo;
import org.json.*;

/** Adjacent native weeks stay measured. Dragging transforms entire panes,
 * including their dates and time axes, without re-laying out the courses. */
final class WeekPager extends FrameLayout {
    final NativeUI ui;
    JSONObject model;
    final JSONObject style;
    float gapSize(boolean wide,int cols){
        float base=style.optInt("gap",5);
        return cols==7&&!wide?Math.min(8f,base):base;
    }
    JSONArray boards;
    final View[] panes=new View[3];
    final int slop,minSpeed,header,line,side;
    final float scale;
    final boolean daily;
    float startX,startY,offset;
    boolean horizontal,vertical,busy;
    private boolean animateDrag;
    VelocityTracker velocity;
    ValueAnimator animation;
    private String submittedSlot;
    WeekPager(NativeUI app,JSONObject wk){
        super(app.getContext());ui=app;model=wk;style=wk.optJSONObject("style")!=null?wk.optJSONObject("style"):new JSONObject();boards=wk.optJSONArray("boards");daily=wk.optBoolean("daily");
        ViewConfiguration config=ViewConfiguration.get(getContext());
        slop=config.getScaledTouchSlop();minSpeed=Math.max(ui.dp(420),config.getScaledMinimumFlingVelocity());
        boolean tablet=ui.safeWidth()>=ui.dp(650);
        scale=Math.min(tablet?1.38f:1.24f,Math.max(1,getResources().getConfiguration().fontScale));
        header=ui.dp((tablet?63:54)+(scale-1)*(tablet?45:34));
        // The axis does not inherit course gaps. Measure the double-digit
        // ordinal and both time rows before allocating eleven equal periods.
        TextView ordinal=axisText("11",tablet,true),clock=axisText("08:30",tablet,false);
        int probe=MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED);
        ordinal.measure(probe,probe);clock.measure(probe,probe);
        side=Math.max(ui.dp(tablet?52:38),Math.max(ordinal.getMeasuredWidth(),clock.getMeasuredWidth())+ui.dp(9));
        int axisHeight=ordinal.getMeasuredHeight()+2*clock.getMeasuredHeight()+ui.dp(9);
        boolean landscape=ui.landscapeTablet();
        int spare=ui.safeHeight()-ui.dp(landscape?107:tablet?176:151)-header;
        if(wk.optBoolean("demo")&&!landscape)spare-=ui.dp(41);
        int minimum=ui.dp(tablet?53:48),maximum=ui.dp(tablet?91:63);
        int preferred=wk.optBoolean("short")?ui.dp(tablet?50:46):Math.min(maximum,Math.max(minimum,spare/11));
        int courseHeight=0;
        for(int i=0;i<boards.length();i++){
            JSONObject b=boards.optJSONObject(i);if(b==null)continue;
            JSONArray courses=b.optJSONArray("courses");if(courses==null)continue;
            for(int j=0;j<courses.length();j++){
                JSONObject c=courses.optJSONObject(j);
                // A clock or a grouped event badge fits inside its own card.
                // It must never expand all eleven periods of adjacent weeks.
                if(c==null||EventTile.matches(c))continue;
                int span=Panels.courseSpan(c.optInt("first"),c.optInt("last"));
                int details=Panels.detailHeight(style,tablet,wk.optBoolean("short"),span);
                int flag=c.optString("flag").isEmpty()?0:20;
                float required=((span==1?28:44)+details+flag)*scale+style.optInt("vertical",5);
                courseHeight=Math.max(courseHeight,ui.dp(required/span));
            }
        }
        line=GridTheme.stretched(Math.max(Math.max(preferred,axisHeight),courseHeight),style.optInt("stretch"));
        setClipChildren(true);setClickable(true);setFocusable(true);
        setContentDescription(daily?"左右滑动选择日期":"左右滑动切换周次");
        for(int i=0;i<3;i++){
            JSONObject b=boards.optJSONObject(i);if(b==null)continue;
            Pane v=new Pane(b);panes[i]=v;
            if(i!=1)v.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            addView(v,new LayoutParams(-1,-1));
        }
    }
    private boolean customPaper(){return style.optInt("wall")>0;}
    // Only the glyphs travel with the pager. The wallpaper belongs to the window.
    private int axisInk(){return ui.night()?Color.WHITE:0xff09172b;}
    private int haloColor(){return ui.night()?0xff020916:Color.WHITE;}
    private float haloRadius(){return Math.max(1f,ui.density*.86f);}
    private void protectText(TextView v){
        if(customPaper())v.setShadowLayer(haloRadius(),0,0,haloColor());
    }
    private TextView axisText(String value,boolean tablet,boolean number){
        TextView label=ui.label(value,12,customPaper()?axisInk():ui.muted,number,Gravity.CENTER);
        float size=number?(tablet?13:11.5f):(tablet?10.5f:9.5f);
        label.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,size*scale);
        label.setFontFeatureSettings("tnum");label.setMaxLines(1);
        if(!number&&customPaper())label.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        protectText(label);
        return label;
    }
    boolean completedSlideTo(JSONObject center){
        return busy&&submittedSlot!=null&&center!=null&&submittedSlot.equals(center.optString("action"));
    }
    // A tablet weekday tap changes only the selection and inspector. A new
    // course, style, term, banner or calendar must still repaint the whole page.
    private static boolean sameOutside(JSONObject a,JSONObject b,String... ignored){
        if(a==null||b==null)return a==b;
        if(a.length()!=b.length())return false;
        nextKey:for(java.util.Iterator<String> it=a.keys();it.hasNext();){
            String key=it.next();
            for(String name:ignored)if(name.equals(key))continue nextKey;
            if(!b.has(key)||!a.optString(key).equals(b.optString(key)))return false;
        }
        return true;
    }
    boolean selectDay(JSONObject next){
        if(next==null||daily||busy||offset!=0||!(panes[1] instanceof Pane)||!((Pane)panes[1]).split)return false;
        JSONArray pages=next.optJSONArray("boards");
        if(pages==null||pages.length()!=boards.length()||!sameOutside(model,next,"boards"))return false;
        for(int i=0;i<boards.length();i++){
            if(!sameOutside(boards.optJSONObject(i),pages.optJSONObject(i),
                    "day","active","timeline","dayStamp","available","action"))return false;
        }
        model=next;boards=pages;
        for(int i=0;i<panes.length;i++)if(panes[i]!=null)((Pane)panes[i]).selectDay(boards.optJSONObject(i));
        return true;
    }
    @Override protected void onMeasure(int ws,int hs){
        int width=MeasureSpec.getSize(ws),height=header+(daily?0:line*11+ui.dp(4));
        // A neighbouring week must already use its own final geometry during
        // a drag. Reserving the union of breaks would shift empty weeks too.
        int center=height;
        for(int i=0;i<panes.length;i++)if(panes[i]!=null){
            Pane pane=(Pane)panes[i];
            int natural=height+pane.bands.extra();
            pane.measure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),
                    MeasureSpec.makeMeasureSpec(natural,MeasureSpec.EXACTLY));
            if(i==1)center=natural;
        }
        setMeasuredDimension(width,center);
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        super.onLayout(changed,l,t,r,b);move(offset);
    }
    // Compress resistance at the first and last week. The cap is in screen
    // pixels so pulling across a wide tablet cannot expose half a blank page.
    static float edgePull(float delta,float cap){
        if(cap<=0)return 0;
        return delta*cap/(2.4f*cap+Math.abs(delta));
    }
    static float paneScale(float distance,int width){
        if(width<1)return 1;
        float t=Math.min(1,Math.abs(distance)/width);
        return 1-.064f*t*(1-t);
    }
    // Normalized critically damped return with a finite, exact endpoint.
    static float returnProgress(float t){
        if(t<=0)return 0;
        if(t>=1)return 1;
        double x=t*7;
        return (float)((1-(1+x)*Math.exp(-x))/(1-8*Math.exp(-7)));
    }
    void move(float distance){
        offset=distance;
        float zoom=animateDrag&&isHardwareAccelerated()&&panes[distance>0?0:2]!=null
                ?paneScale(distance,getWidth()):1;
        for(int i=0;i<3;i++)if(panes[i]!=null){
            float x=(i-1)*getWidth()+distance;
            panes[i].setTranslationX(x);
            if(panes[i].getScaleX()!=zoom){
                panes[i].setScaleX(zoom);panes[i].setScaleY(zoom);
            }
            panes[i].setVisibility(Math.abs(x)<getWidth()?VISIBLE:INVISIBLE);
        }
    }
    void releaseVelocity(){if(velocity!=null){velocity.recycle();velocity=null;}}
    void record(MotionEvent e){if(velocity==null)velocity=VelocityTracker.obtain();velocity.addMovement(e);}
    void down(MotionEvent e){
        animateDrag=ui.motion();
        startX=e.getX();startY=e.getY();horizontal=vertical=false;releaseVelocity();record(e);
    }
    void lock(MotionEvent e){
        float x=Math.abs(e.getX()-startX),y=Math.abs(e.getY()-startY);
        if(!vertical&&!horizontal&&Math.max(x,y)>slop){
            horizontal=x>y*1.12f;vertical=!horizontal;
            if(horizontal)getParent().requestDisallowInterceptTouchEvent(true);
        }
    }
    @Override public boolean onInterceptTouchEvent(MotionEvent e){
        if(busy)return true;
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:down(e);break;
            case MotionEvent.ACTION_POINTER_DOWN:
            case MotionEvent.ACTION_POINTER_UP:
                // A second finger can arrive before the child has released
                // the grid gesture. Do not mistake its position for a swipe.
                vertical=true;releaseVelocity();return true;
            case MotionEvent.ACTION_MOVE:lock(e);record(e);break;
            case MotionEvent.ACTION_UP:case MotionEvent.ACTION_CANCEL:releaseVelocity();break;
        }
        return horizontal;
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(busy)return true;
        int kind=e.getActionMasked();
        if(kind==MotionEvent.ACTION_POINTER_DOWN||kind==MotionEvent.ACTION_POINTER_UP){
            horizontal=false;vertical=true;releaseVelocity();
            if(offset!=0)settle(1,0);
            return true;
        }
        if(kind==MotionEvent.ACTION_DOWN)down(e);
        if(kind==MotionEvent.ACTION_MOVE)lock(e);
        if(horizontal){
            record(e);float dx=e.getX()-startX;
            if(kind==MotionEvent.ACTION_MOVE){
                if(panes[dx>0?0:2]==null)
                    dx=animateDrag?edgePull(dx,Math.min(ui.dp(48),getWidth()*.14f)):0;
                move(Math.min(getWidth(),Math.max(-getWidth(),dx)));return true;
            }
            if(kind==MotionEvent.ACTION_CANCEL||kind==MotionEvent.ACTION_UP){
                velocity.computeCurrentVelocity(1000);
                float speed=velocity.getXVelocity();
                int index=TimetableMetrics.target(dx,speed,getWidth(),minSpeed,slop,
                        kind==MotionEvent.ACTION_CANCEL,panes[0]!=null,panes[2]!=null);
                horizontal=false;
                settle(index,Math.abs(speed));
            }
        }
        if(kind==MotionEvent.ACTION_UP||kind==MotionEvent.ACTION_CANCEL)releaseVelocity();
        return true;
    }
    void settle(int index,float speed){
        busy=true;float target=(1-index)*getWidth();
        if(!ui.motion()||offset==target){
            finishSettle(index,target,false);return;
        }
        int duration=(int)Math.max(145,Math.min(285,1150*Math.abs(target-offset)/Math.max(speed,getWidth()*2.75f)));
        animation=ValueAnimator.ofFloat(offset,target);
        animation.setDuration(index==1?Math.max(178,Math.min(236,duration)):duration);
        if(index==1)animation.setInterpolator(WeekPager::returnProgress);
        else animation.setInterpolator(ui.settle);
        animation.addUpdateListener(a->move((float)a.getAnimatedValue()));
        animation.addListener(new AnimatorListenerAdapter(){
            boolean cancelled;
            @Override public void onAnimationCancel(Animator a){cancelled=true;}
            @Override public void onAnimationEnd(Animator a){
                finishSettle(index,target,cancelled);
            }
        });
        animation.start();
    }
    private void finishSettle(int index,float target,boolean cancelled){
        animateDrag=false;
        if(index==1||cancelled||!isAttachedToWindow()){move(0);busy=false;return;}
        move(target);
        submittedSlot=boards.optJSONObject(index).optString("action");
        ui.send(submittedSlot);
        postDelayed(()->{
            if(isAttachedToWindow()&&busy){submittedSlot=null;move(0);busy=false;}
        },1200);
    }
    @Override protected void onDetachedFromWindow(){
        if(animation!=null)animation.cancel();
        submittedSlot=null;busy=horizontal=vertical=animateDrag=false;
        move(0);releaseVelocity();super.onDetachedFromWindow();
    }
    /** Keep the date itself on the column axis. A holiday or make-up mark
     * occupies its own trailing slot, never part of the centered number. */
    private final class DayTab extends View {
        final String weekday,date,mark;
        final boolean wide,today,work;
        final Paint label=new Paint(Paint.ANTI_ALIAS_FLAG),number=new Paint(Paint.ANTI_ALIAS_FLAG),
                badge=new Paint(Paint.ANTI_ALIAS_FLAG);
        float headingY,dateY,badgeX;
        DayTab(JSONObject day,boolean wide){
            super(ui.host);this.wide=wide;
            today=day.optBoolean("today");work=day.optBoolean("work");
            weekday=today?"今天":day.optString("title");
            date=day.optString("date");mark=day.optString("badge");
            label.setTextAlign(Paint.Align.CENTER);
            number.setTextAlign(Paint.Align.CENTER);
            label.setTypeface(today?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
            number.setTypeface(Typeface.DEFAULT_BOLD);number.setFontFeatureSettings("tnum");
            badge.setTypeface(Typeface.DEFAULT_BOLD);
            setContentDescription((today?"今天，":"")+day.optString("title")+"，"+date+"日 "+day.optString("caption"));
        }
        void state(boolean chosen,boolean rest){
            if(today)setBackground(ui.round(0xff135ac2,14,0));
            else if(chosen)setBackground(ui.round(ui.night()?0xff304b71:0xffd5e9ff,14,0));
            else if(rest)setBackground(ui.round(NativeUI.alpha(ui.muted,18),14,0));
            else setBackground(null);
            label.setColor(today?Color.WHITE:chosen?ui.blue:customPaper()?axisInk():ui.muted);
            number.setColor(today?Color.WHITE:chosen?ui.blue:customPaper()?axisInk():ui.ink);
            badge.setColor(today?Color.WHITE:work?(ui.night()?0xffffca82:0xff9e4302):ui.muted);
            if(customPaper()){
                // Today and the selected date already have a solid accent behind them.
                if(today||chosen){
                    label.clearShadowLayer();number.clearShadowLayer();badge.clearShadowLayer();
                }else{
                    label.setShadowLayer(haloRadius(),0,0,haloColor());
                    number.setShadowLayer(haloRadius(),0,0,haloColor());
                    badge.setShadowLayer(haloRadius(),0,0,haloColor());
                }
            }
            invalidate();
        }
        @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
            float unit=ui.density;
            label.setTextSize(Math.min((wide?13:11)*scale*unit,w*.455f));
            number.setTextSize((wide?19:16)*scale*unit);
            badge.setTextSize((wide?11:9)*unit*scale);
            // Use a two-digit sample for every column so a single-digit
            // holiday and the following weekday keep the same baseline.
            float fit=Math.min(1f,w/(number.measureText("88")+2*(badge.measureText("补")+unit*1.5f)));
            number.setTextSize(number.getTextSize()*fit);badge.setTextSize(badge.getTextSize()*fit);
            float gap=2*unit;
            float leading=label.descent()-label.ascent(),digits=number.descent()-number.ascent();
            float top=(h-leading-digits-gap)*.5f;
            headingY=Math.round(top-label.ascent());
            dateY=Math.round(top+leading+gap-number.ascent());
            badgeX=(w+number.measureText(date))*.5f+unit;
        }
        @Override protected void onDraw(Canvas c){
            float center=getWidth()*.5f;
            c.drawText(weekday,center,headingY,label);c.drawText(date,center,dateY,number);
            if(!mark.isEmpty())c.drawText(mark,badgeX,dateY,badge);
        }
    }
    final class Pane extends FrameLayout {
        final int cols;
        final Paint grid=new Paint(Paint.ANTI_ALIAS_FLAG);
        final GridTheme theme=new GridTheme(ui,style);
        final TimetableBands bands;
        final java.util.ArrayList<JSONObject> gaps=new java.util.ArrayList<>();
        JSONObject board;
        final Runnable[] refreshHeader;
        final boolean wide,split;
        private int boardWidth=-1,firstCourse=-1;
        Pane(JSONObject b){
            super(ui.getContext());board=b;cols=b.optInt("cols",5);wide=ui.safeWidth()>=ui.dp(650);split=ui.landscapeTablet()&&!daily;
            bands=new TimetableBands(cols,header,line,ui.dp((wide?54:46)*scale+4));
            setWillNotDraw(false);setClipToOutline(true);
            setBackground(ui.round(customPaper()?Color.TRANSPARENT:ui.night()?0x941b2a40:0xa1ffffff,wide?25:21,0));
            TextView month=ui.label(b.optString("month"),11,customPaper()?axisInk():ui.muted,true,Gravity.CENTER);
            month.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,(wide?13:11)*scale);
            protectText(month);
            month.setFontFeatureSettings("tnum");cell(month,0,0,1);
            JSONArray days=b.optJSONArray("days");
            refreshHeader=new Runnable[days.length()];
            for(int i=0;i<days.length();i++){
                JSONObject a=days.optJSONObject(i);
                boolean today=a.optBoolean("today"),rest=a.optBoolean("off")||a.optString("campus").endsWith("假");
                int index=i+1;
                DayTab strip=new DayTab(a,wide);
                refreshHeader[i]=()->{
                    boolean chosen=a.optBoolean("selected")||(split&&index==board.optInt("day"));
                    strip.state(chosen,rest);
                    strip.setSelected(chosen||today&&!split&&!daily);
                };
                refreshHeader[i].run();
                ui.tap(strip,split?"sideDay:"+(i+1):a.optString("action"));cell(strip,i+1,0,1);
                if(!daily)slotActions(strip,i+1);
            }
            if(daily)return;
            JSONArray breaks=b.optJSONArray("gaps");
            for(int i=0;breaks!=null&&i<breaks.length();i++){
                JSONObject entry=breaks.optJSONObject(i);
                if(entry!=null&&bands.insert(entry.optInt("day"),entry.optInt("after",-1)))gaps.add(entry);
            }
            for(int after=0;after<=11;after++)if(bands.hasGap(after)){
                String name=after==0?"课前":after==11?"课后":after==4?"午间":after==8?"傍晚":"课间";
                TextView hint=axisText(name,wide,false);
                hint.setContentDescription(after==0?"第一节前":after==11?"第十一节后":"第"+after+"节后，"+name);
                cell(hint,0,after+1,0);
            }
            JSONArray times=model.optJSONArray("times");
            for(int i=0;i<11;i++){
                JSONArray pair=times.optJSONArray(i);
                LinearLayout axis=ui.column();axis.setGravity(Gravity.CENTER);
                ui.place(axis,axisText(Integer.toString(i+1),wide,true),0);
                for(int j=0;j<2;j++){
                    ui.place(axis,axisText(pair.optString(j),wide,false),j==0?3:1);
                }
                axis.setContentDescription("第"+(i+1)+"节 "+pair.optString(0)+" 到 "+pair.optString(1));cell(axis,0,i+1,1);
            }
        }
        void selectDay(JSONObject next){
            int old=board.optInt("day")-1,day=next.optInt("day")-1;
            board=next;
            if(old>=0&&old<refreshHeader.length)refreshHeader[old].run();
            if(day>=0&&day<refreshHeader.length)refreshHeader[day].run();
            invalidate();
        }
        // Only the empty surface gets these events. Card and header gestures stay with their views.
        private int heldDay,heldPeriod;
        private final Runnable hold=()->{
            if(busy||horizontal||vertical||!isAttachedToWindow()||panes[1]!=this||offset!=0||heldPeriod==0)return;
            getParent().requestDisallowInterceptTouchEvent(true);
            performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
            sendSlot(heldDay,heldPeriod);heldPeriod=0;
        };
        private void sendSlot(int day,int period){
            ui.send("addSlot:"+board.optInt("week")+":"+day+":"+period);
        }
        private boolean openCell(int day,int period){
            if(daily||day<1||day>cols||period<1||period>11)return false;
            JSONArray cards=board.optJSONArray("courses");
            for(int i=0;cards!=null&&i<cards.length();i++){
                JSONObject card=cards.optJSONObject(i);
                if(card!=null&&card.optInt("day")==day&&card.optInt("first")<=period&&period<=card.optInt("last"))return false;
            }
            return true;
        }
        @Override public boolean onTouchEvent(MotionEvent e){
            switch(e.getActionMasked()){
                case MotionEvent.ACTION_DOWN:
                    if(daily||busy||panes[1]!=this||getWidth()<=side+ui.dp(3))return false;
                    int day=TimetableMetrics.dayAt(e.getX(),boardWidth,side,cols);
                    int period=bands.periodAt(e.getY());
                    if(!openCell(day,period))return false;
                    heldDay=day;heldPeriod=period;
                    postDelayed(hold,ViewConfiguration.getLongPressTimeout());
                    return true;
                case MotionEvent.ACTION_MOVE:
                    if(!horizontal&&!vertical&&Math.abs(e.getX()-startX)<=slop&&Math.abs(e.getY()-startY)<=slop)return true;
                    break;
            }
            heldPeriod=0;removeCallbacks(hold);return true;
        }
        @Override protected void onDetachedFromWindow(){
            heldPeriod=0;removeCallbacks(hold);super.onDetachedFromWindow();
        }
        // Expose only available periods on the date header, without 77 extra focus stops.
        private void slotActions(View strip,int day){
            strip.setAccessibilityDelegate(new View.AccessibilityDelegate(){
                static final int BASE=0x7f0a7000;
                @Override public void onInitializeAccessibilityNodeInfo(View v,AccessibilityNodeInfo info){
                    super.onInitializeAccessibilityNodeInfo(v,info);
                    for(int period=1;period<=11;period++)if(openCell(day,period)){
                        info.addAction(new AccessibilityNodeInfo.AccessibilityAction(BASE+period,"第 "+period+" 节添加安排"));
                    }
                }
                @Override public boolean performAccessibilityAction(View v,int action,android.os.Bundle args){
                    int period=action-BASE;
                    if(period>=1&&period<=11&&openCell(day,period)&&panes[1]==Pane.this&&!busy){
                        sendSlot(day,period);return true;
                    }
                    return super.performAccessibilityAction(v,action,args);
                }
            });
        }
        private int edge(int boundary){return TimetableMetrics.edge(boardWidth,side,cols,boundary);}
        private void course(JSONObject c,int gap,int gapY){
            if(c==null)return;
            int first=c.optInt("first"),last=c.optInt("last"),day=c.optInt("day");
            if(first<1||last<first||last>11||day<1||day>cols)return;
            for(int start=first;start<=last;){
                int end=bands.segmentEnd(day,start,last);
                tile(c,gap,gapY,start,end-start+1,start!=first);
                start=end+1;
            }
        }
        private void tile(JSONObject c,int gap,int gapY,int first,int span,boolean continuation){
            int day=c.optInt("day");
            boolean thin=!wide&&cols==7;
            int width=Math.max(1,edge(day)-edge(day-1)-2*gap);
            boolean event=span==0||EventTile.matches(c);
            int space=event?Math.min(gapY,ui.dp(4)):gapY;
            int height=(span==0?bands.gapHeight:bands.height(first,first+span-1))-space;
            LinearLayout card=event?EventTile.create(ui,c,style,wide,thin,width,height):
                    ui.components.course(c,style,wide,thin,model.optBoolean("short"),width,height,span);
            if(continuation){
                // Both visible parts open the same record. Only announce it once.
                card.setFocusable(false);
                card.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            }
            // PaperPreview treats a zero row as the date header. Keep gaps
            // one-based as well, so its fill slider includes pre-class cards.
            if(event)card.setTag(new int[]{day,span==0?first+1:first,span,space});
            else card.setTag(new int[]{day,first,span});
            addViewInLayout(card,-1,new LayoutParams(width,height),true);
        }
        void cell(View view,int column,int period,int length){
            view.setTag(new int[]{column,period,length});addView(view,new LayoutParams(1,1));
        }
        @Override protected void onMeasure(int ws,int hs){
            int width=MeasureSpec.getSize(ws),height=MeasureSpec.getSize(hs);
            int gap=ui.dp(gapSize(wide,cols)*.5f),gapY=ui.dp(style.optInt("vertical",5));
            // Build once at the real pager width (including the tablet
            // inspector). A header selection and drag only move existing views.
            int available=Math.max(side+cols,width-ui.dp(3));
            if(available!=boardWidth){
                boardWidth=available;
                if(!daily){
                    if(firstCourse<0)firstCourse=getChildCount();
                    if(getChildCount()>firstCourse)removeViewsInLayout(firstCourse,getChildCount()-firstCourse);
                    JSONArray courses=board.optJSONArray("courses");
                    for(int i=0;courses!=null&&i<courses.length();i++)course(courses.optJSONObject(i),gap,gapY);
                    for(JSONObject entry:gaps)tile(entry,gap,gapY,entry.optInt("after"),0,false);
                }
            }
            for(int i=0;i<getChildCount();i++){
                View v=getChildAt(i);int[] info=(int[])v.getTag();int col=info[0],period=info[1];
                LayoutParams p=(LayoutParams)v.getLayoutParams();
                int left=col==0?0:edge(col-1),right=edge(col);
                boolean inBreak=info[2]==0,heading=period==0&&!inBreak;
                if(inBreak)period--;
                int margin=col==0?0:heading?ui.dp(2):gap;
                p.leftMargin=left+margin;
                int space=col==0?0:gapY;
                if(info.length>3)space=info[3];
                p.topMargin=heading?ui.dp(4):(inBreak?bands.gapTop(period):bands.periodTop(period))+space/2;
                p.width=Math.max(1,right-p.leftMargin-margin);
                p.height=heading?header-ui.dp(8):(inBreak?bands.gapHeight:bands.height(period,period+info[2]-1))-space;
                v.measure(MeasureSpec.makeMeasureSpec(p.width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(p.height,MeasureSpec.EXACTLY));
            }
            setMeasuredDimension(width,height);
        }
        @Override protected void onDraw(Canvas c){
            super.onDraw(c);
            if(daily)return;
            JSONArray days=board.optJSONArray("days");
            for(int i=0;i<days.length();i++){
                JSONObject date=days.optJSONObject(i);
                boolean today=date.optBoolean("today"),chosen=split&&i+1==board.optInt("day");
                boolean rest=date.optBoolean("off")||date.optString("campus").endsWith("假");
                float pad=ui.dp(.75f);
                if(rest||today||chosen){
                    grid.setColor(today||chosen?NativeUI.alpha(ui.blue,today?(ui.night()?47:27):15):
                            NativeUI.alpha(ui.muted,ui.night()?29:17));
                    c.drawRoundRect(edge(i)+pad,ui.dp(4),edge(i+1)-pad,getHeight()-ui.dp(4),ui.dp(14),ui.dp(14),grid);
                }
            }
            // Keep the date strip and time gutter free of rules, including in split view.
            if(bands.extra()!=0){
                for(int i=1;i<cols;i++)theme.divider(c,false,edge(i),header,bands.bottom(),false);
                for(int i=0;i<=11;i++){
                    if(i>0&&(i<11||bands.hasGap(i)))
                        theme.divider(c,true,side,bands.gapTop(i),edge(cols),i==4||i==8);
                    if(i<11&&bands.hasGap(i))
                        theme.divider(c,true,side,bands.periodTop(i+1),edge(cols),false);
                }
                return;
            }
            for(int i=1;i<cols;i++)theme.divider(c,false,edge(i),header,header+11*line,false);
            for(int i=1;i<11;i++){
                theme.divider(c,true,side,header+i*line,edge(cols),i==4||i==8);
            }
        }
    }
}
