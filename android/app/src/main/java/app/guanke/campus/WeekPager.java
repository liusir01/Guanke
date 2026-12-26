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
    final JSONObject model;
    final JSONArray boards;
    final View[] panes=new View[3];
    final int slop,minSpeed,header,line,side;
    final boolean daily;
    float startX,startY,offset;
    boolean horizontal,vertical,busy;
    VelocityTracker velocity;
    ValueAnimator animation;
    WeekPager(NativeUI app,JSONObject wk){
        super(app.getContext());ui=app;model=wk;boards=wk.optJSONArray("boards");daily=wk.optBoolean("daily");
        ViewConfiguration config=ViewConfiguration.get(getContext());
        slop=config.getScaledTouchSlop();minSpeed=Math.max(ui.dp(420),config.getScaledMinimumFlingVelocity());
        boolean tablet=ui.getWidth()>=ui.dp(650);
        header=ui.dp(tablet?63:52);side=ui.dp(tablet?52:38);
        boolean landscape=ui.landscapeTablet();
        int spare=ui.getHeight()-ui.dp(landscape?107:tablet?176:151)-header;
        if(wk.optBoolean("demo")&&!landscape)spare-=ui.dp(41);
        int minimum=ui.dp(tablet?53:48),maximum=ui.dp(tablet?91:63);
        line=wk.optBoolean("short")?ui.dp(tablet?50:46):
            Math.min(maximum,Math.max(minimum,spare/11));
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
            setWillNotDraw(false);setBackground(ui.round(ui.night()?0x911b2a40:0xadffffff,wide?25:21,ui.edge));
            TextView month=ui.label(b.optString("month"),wide?13:11,ui.muted,true,Gravity.CENTER);cell(month,0,0,1);
            JSONArray days=b.optJSONArray("days");
            for(int i=0;i<days.length();i++){
                JSONObject a=days.optJSONObject(i);boolean dark=a.optBoolean("selected")||(split?i+1==board.optInt("day"):a.optBoolean("today")&&!daily);
                LinearLayout strip=ui.column();strip.setGravity(Gravity.CENTER);
                if(dark)strip.setBackground(ui.round(0xff145bc3,17,0));
                else if(a.optBoolean("today"))strip.setBackground(ui.round(ui.pale(0),17,0));
                int label=dark?Color.WHITE:a.optBoolean("today")?ui.blue:ui.muted;
                strip.addView(ui.label(a.optString("title"),wide?13:11,label,false,Gravity.CENTER));
                TextView num=ui.label(a.optString("date"),wide?19:16,dark?Color.WHITE:ui.ink,true,Gravity.CENTER);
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
            int span=last-first+1,tone=c.optInt("tone");
            boolean small=model.optBoolean("short"),single=span==1,thin=!wide&&cols==7;
            int ink=ui.front(tone),pad=ui.dp(wide?10:thin?3:5);
            String title=c.optString("title"),sub=c.optString("sub"),teacher=c.optString("teacher"),flag=c.optString("flag");
            LinearLayout card=ui.column();
            int base=ui.pale(tone),accent=ui.tint(tone);
            GradientDrawable bg=new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{NativeUI.mix(base,accent,ui.night()?.13f:.084f),NativeUI.mix(base,Color.WHITE,ui.night()?.01f:.13f)});
            bg.setCornerRadius(ui.dp(wide?15:thin?10:12));
            bg.setStroke(c.optBoolean("live")?ui.dp(2):Math.max(1,ui.dp(.6f)),c.optBoolean("live")?accent:NativeUI.alpha(accent,25));
            card.setBackground(bg);
            card.setPadding(pad,ui.dp(single?2:wide?10:7),pad,ui.dp(single?2:wide?9:7));
            if(!flag.isEmpty()&&!single){
                TextView f=ui.bounded(flag,wide?12:10,ink,true,1);card.addView(f,ui.lp(-1,ui.dp(wide?23:16)));
            }
            int max=single?(small&&!sub.isEmpty()?1:2):span==2?(small?3:4):6;
            int titleColor=NativeUI.mix(ink,ui.ink,ui.night()?.46f:.42f);
            float font=wide?15:thin?11.6f:12.65f;
            TextView name=ui.bounded(title,font,titleColor,true,max);
            name.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,font);
            name.setGravity(Gravity.START|Gravity.TOP);name.setLineSpacing(ui.dp(1),1f);
            name.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
            name.setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE);
            if(!wide){
                JSONArray lines=c.optJSONArray("balanced");
                float approx=((ui.getWidth()-ui.dp(20)-side)/(float)cols-2*pad-ui.dp(thin?3:5));
                int limit=(int)(approx/name.getPaint().measureText("课"));
                if(lines!=null&&limit>=2&&limit<=5)name.setText(lines.optString(limit-2,title));
            }
            name.setMaxLines(single&& !sub.isEmpty()&&line<ui.dp(58)?1:max);
            card.addView(name,new LinearLayout.LayoutParams(-1,0,1));
            if(wide&&span>=2&&!teacher.isEmpty()&&!small){
                TextView who=ui.bounded(teacher,12,NativeUI.mix(ink,ui.muted,.40f),false,1);
                LinearLayout.LayoutParams p=ui.lp(-1,-2);p.bottomMargin=ui.dp(5);card.addView(who,p);
            }
            if(!sub.isEmpty()){
                TextView room=ui.bounded(sub,wide?13:thin?10.25f:11.1f,ink,wide,single||small||wide?1:2);
                room.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,wide?13:thin?10.25f:11.1f);
                room.setFontFeatureSettings("tnum");
                if(wide&&!single){
                    LinearLayout place=ui.row();place.setGravity(Gravity.CENTER_VERTICAL);
                    place.addView(new IconView(getContext(),"roomPin",ink),ui.lp(ui.dp(20),ui.dp(21)));
                    place.addView(room,ui.flex(-2));card.addView(place,ui.lp(-1,-2));
                }else card.addView(room,ui.lp(-1,-2));
            }
            if(!teacher.isEmpty()&&span>=3&&!wide)ui.place(card,ui.bounded(teacher,10,ink,false,1),3);
            card.setContentDescription(title+" "+flag+" "+c.optString("time")+" "+sub+" "+teacher);
            ui.tap(card,c.optString("action"));cell(card,day,first,span);
        }
        void cell(View view,int column,int period,int length){
            view.setTag(new int[]{column,period,length});addView(view,new LayoutParams(1,1));
        }
        @Override protected void onMeasure(int ws,int hs){
            int width=MeasureSpec.getSize(ws),height=MeasureSpec.getSize(hs);
            float dx=(width-side-ui.dp(3))/(float)cols;
            int gap=ui.dp(wide?4:cols==7?1.65f:2.55f);
            for(int i=0;i<getChildCount();i++){
                View v=getChildAt(i);int[] info=(int[])v.getTag();int col=info[0],period=info[1];
                LayoutParams p=(LayoutParams)v.getLayoutParams();
                int left=col==0?0:side+Math.round((col-1)*dx),right=col==0?side:side+Math.round(col*dx);
                p.leftMargin=left+(col==0?0:gap);
                p.topMargin=period==0?ui.dp(4):header+(period-1)*line+ui.dp(2.5f);
                p.width=Math.max(1,right-p.leftMargin-(col==0?0:gap));p.height=period==0?header-ui.dp(9):line*info[2]-ui.dp(5);
                v.measure(MeasureSpec.makeMeasureSpec(p.width,MeasureSpec.EXACTLY),MeasureSpec.makeMeasureSpec(p.height,MeasureSpec.EXACTLY));
            }
            setMeasuredDimension(width,height);
        }
        @Override protected void onDraw(Canvas c){
            super.onDraw(c);if(daily)return;
            float dx=(getWidth()-side-ui.dp(3))/(float)cols;
            JSONArray days=board.optJSONArray("days");
            for(int i=0;i<days.length();i++){
                if(split?i+1!=board.optInt("day"):!days.optJSONObject(i).optBoolean("today"))continue;
                grid.setColor(NativeUI.alpha(ui.blue,ui.night()?17:10));
                float pad=ui.dp(1.5f);
                c.drawRoundRect(side+i*dx+pad,header,side+(i+1)*dx-pad,getHeight()-ui.dp(5),ui.dp(13),ui.dp(13),grid);
            }
            for(int i=0;i<11;i++){
                boolean cut=i==4||i==8;grid.setColor(NativeUI.alpha(ui.muted,cut?48:21));
                grid.setStrokeWidth(Math.max(1,ui.density*(cut?.85f:.55f)));
                c.drawLine(ui.dp(7),header+i*line,getWidth()-ui.dp(8),header+i*line,grid);
            }
        }
    }
}
