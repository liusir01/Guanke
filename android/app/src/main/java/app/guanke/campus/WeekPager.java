package app.guanke.campus;

import android.animation.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import android.view.accessibility.AccessibilityNodeInfo;
import android.text.TextUtils;
import org.json.*;

/** Keeps adjacent native week views measured. Only translation changes during a drag. */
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
    final boolean daily;
    float startX,startY,offset;
    boolean horizontal,vertical,busy;
    VelocityTracker velocity;
    ValueAnimator animation;
    private String submittedSlot;
    WeekPager(NativeUI app,JSONObject wk){
        super(app.getContext());ui=app;model=wk;style=wk.optJSONObject("style")!=null?wk.optJSONObject("style"):new JSONObject();boards=wk.optJSONArray("boards");daily=wk.optBoolean("daily");
        ViewConfiguration config=ViewConfiguration.get(getContext());
        slop=config.getScaledTouchSlop();minSpeed=Math.max(ui.dp(420),config.getScaledMinimumFlingVelocity());
        boolean tablet=ui.getWidth()>=ui.dp(650);
        header=ui.dp(tablet?63:52);side=ui.dp(tablet?52:38);
        boolean landscape=ui.landscapeTablet();
        int spare=ui.safeHeight()-ui.dp(landscape?107:tablet?176:151)-header;
        if(wk.optBoolean("demo")&&!landscape)spare-=ui.dp(41);
        int minimum=ui.dp(tablet?53:48),maximum=ui.dp(tablet?91:63);
        int preferred=wk.optBoolean("short")?ui.dp(tablet?50:46):Math.min(maximum,Math.max(minimum,spare/11));
        boolean single=false;
        for(int i=0;i<boards.length();i++){
            JSONObject b=boards.optJSONObject(i);if(b==null)continue;
            JSONArray courses=b.optJSONArray("courses");if(courses==null)continue;
            for(int j=0;j<courses.length();j++){
                JSONObject c=courses.optJSONObject(j);
                if(c.optInt("first")==c.optInt("last")){single=true;break;}
            }
        }
        int minCard=(style.optInt("teacher")==1?14:0)+(style.optInt("time")==1?14:0)+(style.optInt("room",1)==1?14:0);
        line=Math.max(preferred,ui.dp((single?25+minCard:(44+minCard)/2)+style.optInt("vertical",5)));
        setClipChildren(true);setClickable(true);setFocusable(true);
        setContentDescription(daily?"左右滑动选择日期":"左右滑动切换周次");
        for(int i=0;i<3;i++){
            JSONObject b=boards.optJSONObject(i);if(b==null)continue;
            Pane v=new Pane(b);panes[i]=v;
            if(i!=1)v.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            addView(v,new LayoutParams(-1,-1));
        }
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
        super.onMeasure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY));
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        super.onLayout(changed,l,t,r,b);move(offset);
    }
    void move(float distance){
        if(distance!=offset&&isAttachedToWindow()&&!ui.landscapeTablet())ui.bar.requestSample();
        offset=distance;
        for(int i=0;i<3;i++)if(panes[i]!=null){
            float x=(i-1)*getWidth()+distance;
            panes[i].setTranslationX(x);
            panes[i].setVisibility(Math.abs(x)<getWidth()?VISIBLE:INVISIBLE);
        }
    }
    void releaseVelocity(){if(velocity!=null){velocity.recycle();velocity=null;}}
    void record(MotionEvent e){if(velocity==null)velocity=VelocityTracker.obtain();velocity.addMovement(e);}
    void down(MotionEvent e){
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
            case MotionEvent.ACTION_MOVE:lock(e);record(e);break;
            case MotionEvent.ACTION_UP:case MotionEvent.ACTION_CANCEL:releaseVelocity();break;
        }
        return horizontal;
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(busy)return true;
        int kind=e.getActionMasked();
        if(kind==MotionEvent.ACTION_DOWN)down(e);
        if(kind==MotionEvent.ACTION_MOVE)lock(e);
        if(horizontal){
            record(e);float dx=e.getX()-startX;
            if(kind==MotionEvent.ACTION_MOVE){
                if(panes[dx>0?0:2]==null)dx*=.22f;
                move(Math.min(getWidth(),Math.max(-getWidth(),dx)));return true;
            }
            if(kind==MotionEvent.ACTION_CANCEL||kind==MotionEvent.ACTION_UP){
                velocity.computeCurrentVelocity(1000);
                float speed=velocity.getXVelocity();
                boolean forward=dx<0;
                boolean cross=kind==MotionEvent.ACTION_UP&&(Math.abs(dx)>.23f*getWidth()||
                    Math.abs(speed)>minSpeed&&speed*dx>0&&Math.abs(dx)>2*slop);
                int index=forward?2:0;horizontal=false;
                if(Math.abs(speed)>minSpeed&&speed*dx<0)cross=false;
                settle(cross&&panes[index]!=null?index:1,Math.abs(speed));
            }
        }
        if(kind==MotionEvent.ACTION_UP||kind==MotionEvent.ACTION_CANCEL)releaseVelocity();
        return true;
    }
    void settle(int index,float speed){
        busy=true;float target=(1-index)*getWidth();
        int duration=(int)Math.max(145,Math.min(285,1150*Math.abs(target-offset)/Math.max(speed,getWidth()*2.75f)));
        animation=ValueAnimator.ofFloat(offset,target);animation.setDuration(ui.motion()?duration:0);
        animation.setInterpolator(index==1?new android.view.animation.OvershootInterpolator(.5f):ui.settle);
        animation.addUpdateListener(a->move((float)a.getAnimatedValue()));
        animation.addListener(new AnimatorListenerAdapter(){
            boolean cancelled;
            @Override public void onAnimationCancel(Animator a){cancelled=true;}
            @Override public void onAnimationEnd(Animator a){
                if(index==1||cancelled||!isAttachedToWindow()){busy=false;return;}
                submittedSlot=boards.optJSONObject(index).optString("action");
                ui.send(submittedSlot);
                postDelayed(()->{
                    if(isAttachedToWindow()&&busy){submittedSlot=null;move(0);busy=false;}
                },1200);
            }
        });
        animation.start();
    }
    @Override protected void onDetachedFromWindow(){
        if(animation!=null)animation.cancel();releaseVelocity();super.onDetachedFromWindow();
    }
    final class Pane extends FrameLayout {
        final int cols;
        final Paint grid=new Paint(Paint.ANTI_ALIAS_FLAG);
        JSONObject board;
        final Runnable[] refreshHeader;
        final boolean wide,split;
        Pane(JSONObject b){
            super(ui.getContext());board=b;cols=b.optInt("cols",5);wide=ui.getWidth()>=ui.dp(650);split=ui.landscapeTablet()&&!daily;
            setWillNotDraw(false);setClipToOutline(true);
            setBackground(ui.round(ui.night()?0x941b2a40:0xa1ffffff,wide?25:21,0));
            TextView month=ui.label(b.optString("month"),wide?13:11,ui.muted,true,Gravity.CENTER);cell(month,0,0,1);
            JSONArray days=b.optJSONArray("days");
            refreshHeader=new Runnable[days.length()];
            for(int i=0;i<days.length();i++){
                JSONObject a=days.optJSONObject(i);
                boolean today=a.optBoolean("today"),rest=a.optBoolean("off")||a.optString("campus").endsWith("假");
                int index=i+1;
                LinearLayout strip=ui.column();strip.setGravity(Gravity.CENTER);
                TextView dayText=ui.label(today?"今天":a.optString("title"),wide?13:11,ui.muted,today,Gravity.CENTER);
                dayText.setMaxLines(1);strip.addView(dayText);
                String badge=a.optString("badge"),date=a.optString("date");
                android.text.SpannableString value=new android.text.SpannableString(date+badge);
                if(!badge.isEmpty()){
                    int marker=today?Color.WHITE:a.optBoolean("work")?(ui.night()?0xffffca82:0xff9e4302):ui.muted;
                    value.setSpan(new android.text.style.RelativeSizeSpan(.69f),date.length(),value.length(),0);
                    value.setSpan(new android.text.style.ForegroundColorSpan(marker),date.length(),value.length(),0);
                }
                TextView num=ui.label("",wide?19:16,ui.ink,true,Gravity.CENTER);
                num.setText(value);num.setMaxLines(1);
                num.setAutoSizeTextTypeUniformWithConfiguration(ui.dp(10),ui.dp(wide?19:16),1,android.util.TypedValue.COMPLEX_UNIT_PX);
                refreshHeader[i]=()->{
                    boolean chosen=a.optBoolean("selected")||(split&&index==board.optInt("day"));
                    if(today)strip.setBackground(ui.round(0xff135ac2,14,0));
                    else if(chosen)strip.setBackground(ui.round(ui.night()?0xff304b71:0xffd5e9ff,14,0));
                    else if(rest)strip.setBackground(ui.round(NativeUI.alpha(ui.muted,31),14,0));
                    else strip.setBackground(null);
                    dayText.setTextColor(today?Color.WHITE:chosen?ui.blue:ui.muted);
                    num.setTextColor(today?Color.WHITE:chosen?ui.blue:ui.ink);
                    strip.setSelected(chosen||today&&!split&&!daily);
                };
                refreshHeader[i].run();
                strip.setContentDescription((today?"今天，":"")+a.optString("title")+"，"+date+"日 "+a.optString("caption"));
                ui.place(strip,num,3);ui.tap(strip,split?"sideDay:"+(i+1):a.optString("action"));cell(strip,i+1,0,1);
                if(!daily)slotActions(strip,i+1);
            }
            if(daily)return;
            JSONArray times=model.optJSONArray("times");
            for(int i=0;i<11;i++){
                JSONArray pair=times.optJSONArray(i);
                LinearLayout axis=ui.column();axis.setGravity(Gravity.CENTER);
                TextView ordinal=ui.label(Integer.toString(i+1),wide?13:11.5f,ui.muted,true,Gravity.CENTER);axis.addView(ordinal);
                for(int j=0;j<2;j++){
                    TextView tick=ui.label(pair.optString(j),wide?10.5f:9.2f,ui.muted,false,Gravity.CENTER);
                    tick.setMaxLines(1);tick.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,wide?10.5f:9.2f);tick.setFontFeatureSettings("tnum");ui.place(axis,tick,j==0?3:1);
                }
                axis.setContentDescription("第"+(i+1)+"节 "+pair.optString(0)+" 到 "+pair.optString(1));cell(axis,0,i+1,1);
            }
            JSONArray courses=b.optJSONArray("courses");
            for(int i=0;i<courses.length();i++)course(courses.optJSONObject(i));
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
                    float dx=(getWidth()-side-ui.dp(3))/(float)cols;
                    int day=1+(int)Math.floor((e.getX()-side)/dx);
                    int period=1+(int)Math.floor((e.getY()-header)/line);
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
        void course(JSONObject c){
            int first=c.optInt("first"),last=c.optInt("last"),day=c.optInt("day");
            if(first<1||last<first||last>11||day<1||day>cols)return;
            int span=last-first+1;
            boolean thin=!wide&&cols==7;
            int width=(ui.safeWidth()-ui.dp(wide?40:20)-side)/cols-ui.dp(gapSize(wide,cols));
            if(split)width-=Math.min(ui.dp(380),Math.max(ui.dp(296),Math.round(.26f*ui.safeWidth())))/cols;
            int height=span*line-ui.dp(style.optInt("vertical",5));
            LinearLayout card=ui.components.course(c,style,wide,thin,model.optBoolean("short"),width,height,span);
            cell(card,day,first,span);
        }
        void cell(View view,int column,int period,int length){
            view.setTag(new int[]{column,period,length});addView(view,new LayoutParams(1,1));
        }
        @Override protected void onMeasure(int ws,int hs){
            int width=MeasureSpec.getSize(ws),height=MeasureSpec.getSize(hs);
            float dx=(width-side-ui.dp(3))/(float)cols;
            int gap=ui.dp(gapSize(wide,cols)*.5f),gapY=ui.dp(style.optInt("vertical",5));
            for(int i=0;i<getChildCount();i++){
                View v=getChildAt(i);int[] info=(int[])v.getTag();int col=info[0],period=info[1];
                LayoutParams p=(LayoutParams)v.getLayoutParams();
                int left=col==0?0:side+Math.round((col-1)*dx),right=col==0?side:side+Math.round(col*dx);
                int margin=col==0?0:period==0?ui.dp(2):gap;
                p.leftMargin=left+margin;
                p.topMargin=period==0?ui.dp(4):header+(period-1)*line+gapY/2;
                p.width=Math.max(1,right-p.leftMargin-margin);p.height=period==0?header-ui.dp(9):line*info[2]-gapY;
                v.measure(MeasureSpec.makeMeasureSpec(p.width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(p.height,MeasureSpec.EXACTLY));
            }
            setMeasuredDimension(width,height);
        }
        @Override protected void onDraw(Canvas c){
            super.onDraw(c);if(daily)return;
            float dx=(getWidth()-side-ui.dp(3))/(float)cols;
            JSONArray days=board.optJSONArray("days");
            for(int i=0;i<days.length();i++){
                JSONObject date=days.optJSONObject(i);
                boolean today=date.optBoolean("today"),chosen=split&&i+1==board.optInt("day");
                boolean rest=date.optBoolean("off")||date.optString("campus").endsWith("假");
                float x=side+i*dx,pad=ui.dp(.75f);
                if(rest||today||chosen){
                    grid.setColor(rest?(ui.night()?0x485f6d82:0x34717885):NativeUI.alpha(ui.blue,today?(ui.night()?53:33):13));
                    c.drawRoundRect(x+pad,ui.dp(4),x+dx-pad,getHeight()-ui.dp(4),ui.dp(14),ui.dp(14),grid);
                }
            }
            if(style.optInt("frame",1)==0)return;
            boolean strong=style.optInt("lines")==1;
            grid.setColor(NativeUI.alpha(ui.muted,strong?52:30));grid.setStrokeWidth(Math.max(1,ui.density*.5f));
            // Keep the date strip and time gutter free of rules, including in split view.
            for(int i=1;i<cols;i++)c.drawLine(side+i*dx,header,side+i*dx,header+11*line,grid);
            for(int i=1;i<11;i++){
                boolean cut=i==4||i==8;grid.setColor(NativeUI.alpha(ui.muted,strong?(cut?68:47):(cut?42:24)));
                grid.setStrokeWidth(Math.max(1,ui.density*(cut?.74f:.5f)));
                c.drawLine(side,header+i*line,side+cols*dx,header+i*line,grid);
            }
        }
    }
}
