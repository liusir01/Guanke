package app.guanke.campus;

import android.animation.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import android.text.TextUtils;
import org.json.*;

/** Keeps adjacent native week views measured. Only translation changes during a drag. */
final class WeekPager extends FrameLayout {
    final NativeUI ui;
    final JSONObject model,style;
    float gapSize(boolean wide,int cols){
        float base=style.optInt("gap",5);
        return cols==7&&!wide?Math.min(8f,base):base;
    }
    final JSONArray boards;
    final View[] panes=new View[3];
    final int slop,minSpeed,header,line,side;
    final boolean daily;
    float startX,startY,offset;
    boolean horizontal,vertical,busy;
    VelocityTracker velocity;
    ValueAnimator animation;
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
    @Override protected void onMeasure(int ws,int hs){
        int width=MeasureSpec.getSize(ws),height=header+(daily?0:line*11+ui.dp(4));
        super.onMeasure(MeasureSpec.makeMeasureSpec(width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(height,MeasureSpec.EXACTLY));
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        super.onLayout(changed,l,t,r,b);move(offset);
    }
    void move(float distance){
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
                ui.send(boards.optJSONObject(index).optString("action"));
                postDelayed(()->{if(isAttachedToWindow()&&busy){move(0);busy=false;}},1200);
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
        final JSONObject board;
        final boolean wide,split;
        Pane(JSONObject b){
            super(ui.getContext());board=b;cols=b.optInt("cols",5);wide=ui.getWidth()>=ui.dp(650);split=ui.landscapeTablet()&&!daily;
            setWillNotDraw(false);setClipToOutline(true);
            int edge=style.optInt("frame",1)!=0&&!daily?NativeUI.alpha(ui.muted,ui.night()?76:55):0;
            setBackground(ui.round(ui.night()?0x941b2a40:0xa1ffffff,wide?25:21,edge));
            TextView month=ui.label(b.optString("month"),wide?13:11,ui.muted,true,Gravity.CENTER);cell(month,0,0,1);
            JSONArray days=b.optJSONArray("days");
            for(int i=0;i<days.length();i++){
                JSONObject a=days.optJSONObject(i);
                boolean today=a.optBoolean("today"),rest=a.optBoolean("off")||a.optString("campus").endsWith("假");
                boolean chosen=a.optBoolean("selected")||(split&&i+1==board.optInt("day"));
                LinearLayout strip=ui.column();strip.setGravity(Gravity.CENTER);
                if(today)strip.setBackground(ui.round(0xff135ac2,14,0));
                else if(chosen)strip.setBackground(ui.round(ui.night()?0xff304b71:0xffd5e9ff,14,0));
                else if(rest)strip.setBackground(ui.round(NativeUI.alpha(ui.muted,31),14,0));
                int label=today?Color.WHITE:chosen?ui.blue:ui.muted;
                TextView dayText=ui.label(today?"今天":a.optString("title"),wide?13:11,label,today,Gravity.CENTER);
                dayText.setMaxLines(1);strip.addView(dayText);
                String badge=a.optString("badge"),date=a.optString("date");
                android.text.SpannableString value=new android.text.SpannableString(date+badge);
                if(!badge.isEmpty()){
                    int marker=today?Color.WHITE:a.optBoolean("work")?(ui.night()?0xffffca82:0xff9e4302):ui.muted;
                    value.setSpan(new android.text.style.RelativeSizeSpan(.69f),date.length(),value.length(),0);
                    value.setSpan(new android.text.style.ForegroundColorSpan(marker),date.length(),value.length(),0);
                }
                TextView num=ui.label("",wide?19:16,today?Color.WHITE:chosen?ui.blue:ui.ink,true,Gravity.CENTER);
                num.setText(value);num.setMaxLines(1);
                num.setAutoSizeTextTypeUniformWithConfiguration(ui.dp(10),ui.dp(wide?19:16),1,android.util.TypedValue.COMPLEX_UNIT_PX);
                strip.setSelected(chosen||today&&!split&&!daily);
                strip.setContentDescription((today?"今天，":"")+a.optString("title")+"，"+date+"日 "+a.optString("caption"));
                ui.place(strip,num,3);ui.tap(strip,split?"sideDay:"+(i+1):a.optString("action"));cell(strip,i+1,0,1);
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
                    c.drawRoundRect(x+pad,header,x+dx-pad,getHeight()-ui.dp(4),ui.dp(10),ui.dp(10),grid);
                }
                if(today||chosen){
                    grid.setColor(NativeUI.alpha(ui.blue,today?242:136));
                    c.drawRoundRect(x+.18f*dx,header-ui.dp(3.5f),x+.82f*dx,header-ui.dp(today?.8f:2f),ui.dp(2),ui.dp(2),grid);
                }
            }
            if(style.optInt("frame",1)==0)return;
            boolean strong=style.optInt("lines")==1;
            grid.setColor(NativeUI.alpha(ui.muted,strong?52:30));grid.setStrokeWidth(Math.max(1,ui.density*.5f));
            for(int i=0;i<cols;i++)c.drawLine(side+i*dx,header,side+i*dx,getHeight()-ui.dp(9),grid);
            for(int i=0;i<11;i++){
                boolean cut=i==0||i==4||i==8;grid.setColor(NativeUI.alpha(ui.muted,strong?(cut?68:47):(cut?42:24)));
                grid.setStrokeWidth(Math.max(1,ui.density*(cut?.74f:.5f)));
                c.drawLine(ui.dp(7),header+i*line,getWidth()-ui.dp(8),header+i*line,grid);
            }
        }
    }
}
