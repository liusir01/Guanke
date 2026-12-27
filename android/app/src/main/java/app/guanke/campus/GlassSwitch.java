package app.guanke.campus;

import android.graphics.*;
import android.os.SystemClock;
import android.view.*;
import android.widget.CompoundButton;
import org.json.JSONObject;

/** A checkable Android control. The on-screen rail is projected through
 * the moving thumb without reading the screen or allocating per frame. */
final class GlassSwitch extends CompoundButton {
    interface Changed {void set(boolean on);}
    // Settings panels are rebuilt from the new state immediately after a tap.
    // Keep the active spring with the screen so it survives that replacement.
    static final class Transition {
        private String id="";
        private boolean goal;
        private long time;
        private float from,pressure;
        void begin(String id,boolean goal,float from,float pressure){
            this.id=id;this.goal=goal;this.from=from;this.pressure=pressure;
            time=SystemClock.uptimeMillis();
        }
    }
    private final NativeUI ui;
    private final Transition spring;
    private final String key;
    private final Changed changed;
    private final int slop,off,on;
    private final float d;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final RectF rail=new RectF(),thumb=new RectF(),shadow=new RectF();
    private final Path lens=new Path();
    private final Matrix matrix=new Matrix();
    private final Shader coat,crease,reflection,under;
    private final BlurMaskFilter diffusion=new BlurMaskFilter(4f,BlurMaskFilter.Blur.NORMAL);
    private static final int COLS=16,ROWS=10;
    private final float[] mesh=new float[2*(COLS+1)*(ROWS+1)];
    private Bitmap texture;
    private Canvas surface;
    private boolean held,dragging,cancelled,thumbTouch;
    private float downX,downY,origin,phase,pressure;
    private long touchTime;
    private final int side;

    GlassSwitch(NativeUI ui,JSONObject row,boolean setting,Transition spring,Changed changed){
        super(ui.host);this.ui=ui;this.spring=spring;this.changed=changed;d=ui.density;
        String caption=row.optString("title");
        key=(setting?"pref:":"form:"+row.optInt("id")+":")+caption;
        off=ui.night()?0xff52647d:0xffc6cfdd;on=ui.night()?0xff27b373:0xff18b96d;
        side=ui.dp(setting?14:8);
        setButtonDrawable(null);setBackground(setting?ui.round(ui.card,18,0):null);
        setText(caption);setTextColor(ui.ink);setTextSize(setting?15:14);
        setTypeface(setting?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
        setGravity(Gravity.START|Gravity.CENTER_VERTICAL);setIncludeFontPadding(false);
        setMinHeight(ui.dp(setting?54:49));setMaxLines(3);
        setPadding(side,ui.dp(7),side+ui.dp(73),ui.dp(7));
        Glyph.prefix(this,row.optString("glyph"),ui.dp(setting?20:17),ui.dp(9));
        setChecked(row.optBoolean("on"));phase=isChecked()?1:0;
        setFocusable(true);setClickable(true);
        slop=ViewConfiguration.get(ui.host).getScaledTouchSlop();
        coat=new LinearGradient(0,-15*d,0,15*d,new int[]{0xffffffff,0xfff6faff,0xffeff6fe,0xffffffff},
            new float[]{0,.46f,.86f,1},Shader.TileMode.CLAMP);
        crease=new LinearGradient(-10*d,-14*d,12*d,15*d,new int[]{0xffffffff,0x67e1f2ff,0xc6ffffff,0x45b4e5ff,0xffffffff},
            new float[]{0,.29f,.60f,.82f,1},Shader.TileMode.CLAMP);
        reflection=new RadialGradient(0,0,19*d,0xcfffffff,0x00ffffff,Shader.TileMode.CLAMP);
        under=new RadialGradient(0,0,16*d,0xceffffff,0x00d5f3ff,Shader.TileMode.CLAMP);
    }
    @Override public CharSequence getAccessibilityClassName(){return "android.widget.Switch";}
    @Override public void toggle(){
        if(!isEnabled())return;
        boolean target=!isChecked();
        rebound(target);
        super.setChecked(target);
        changed.set(target);
    }
    private void rebound(boolean value){
        if(ui.motion()){
            spring.begin(key,value,phase,Math.max(.27f,pressure));
            postInvalidateOnAnimation();
        }else{phase=value?1:0;pressure=0;invalidate();}
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(!isEnabled())return false;
        float x=e.getX(),y=e.getY(),dx=x-downX,dy=y-downY;
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                touchTime=SystemClock.uptimeMillis();origin=phase;downX=x;downY=y;
                thumbTouch=x>getWidth()-side-70*d;
                held=true;cancelled=dragging=false;setPressed(true);invalidate();return true;
            case MotionEvent.ACTION_MOVE:
                if(cancelled)return true;
                if(!dragging&&Math.abs(dy)>slop&&Math.abs(dy)>Math.abs(dx)){
                    cancelled=true;held=false;setPressed(false);rebound(isChecked());return true;
                }
                if(!dragging&&thumbTouch&&Math.abs(dx)>slop){
                    dragging=true;
                    if(getParent()!=null)getParent().requestDisallowInterceptTouchEvent(true);
                }
                if(dragging){
                    phase=Math.max(0f,Math.min(1f,origin+dx/(25*d)));invalidate();
                }
                return true;
            case MotionEvent.ACTION_CANCEL:case MotionEvent.ACTION_UP:
                if(dragging&&getParent()!=null)getParent().requestDisallowInterceptTouchEvent(false);
                held=false;setPressed(false);
                boolean commit=e.getActionMasked()==MotionEvent.ACTION_UP&&!cancelled&&
                    (dragging||x>=0&&x<getWidth()&&y>=0&&y<getHeight());
                if(commit&&(!dragging||(phase>=.5f)!=isChecked())){
                    performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                    performClick();
                }else rebound(isChecked());
                dragging=false;cancelled=false;return true;
        }
        return true;
    }
    private void animateThumb(){
        long now=SystemClock.uptimeMillis();
        if(held){
            if(!ui.motion())pressure=0;
            else{
                float t=Math.min(1f,(now-touchTime)/138f);
                pressure=1-(1-t)*(1-t);
                if(t<1)postInvalidateOnAnimation();
            }
            return;
        }
        float t=(now-spring.time)/340f;
        float goal=isChecked()?1:0;
        if(!ui.motion()||t>=1f||!key.equals(spring.id)||isChecked()!=spring.goal){
            pressure=0;phase=goal;return;
        }
        float settle=(float)(Math.exp(-7*t)*(Math.cos(9*t)+.78*Math.sin(9*t)));
        phase=goal+(spring.from-goal)*settle;
        pressure=spring.pressure*(1-t)*(1-t);
        postInvalidateOnAnimation();
    }
    private void fill(Canvas c,RectF r,int color){
        float radius=r.height()*.5f;
        p.setShader(null);p.setStyle(Paint.Style.FILL);p.setColor(color);
        c.drawRoundRect(r,radius,radius,p);
    }
    private void refract(Canvas c,int railColor,float cx,float cy){
        if(surface==null){
            texture=Bitmap.createBitmap(180,108,Bitmap.Config.ARGB_8888);
            surface=new Canvas(texture);
        }
        texture.eraseColor(ui.night()?0xff27394e:0xfff1f6fc);
        p.setStyle(Paint.Style.FILL);p.setShader(null);p.setColor(railColor);
        p.setMaskFilter(diffusion);
        surface.drawRoundRect(30,22,150,86,32,32,p);
        p.setMaskFilter(null);
        for(int row=0,n=0;row<=ROWS;row++){
            float v=54f*row/ROWS-27;
            for(int col=0;col<=COLS;col++){
                float u=90f*col/COLS-45;
                float x=u+(rail.centerX()-cx)/d;
                float r=Math.min(1,(x*x/500f+v*v/362f));
                float lensPower=pressure*(.16f-r*.27f);
                mesh[n++]=cx+d*x*(1+lensPower);
                mesh[n++]=cy+d*v*(1+lensPower);
            }
        }
        lens.rewind();lens.addRoundRect(thumb,thumb.height()/2,thumb.height()/2,Path.Direction.CW);
        int save=c.save();c.clipPath(lens);p.setAlpha(235);
        c.drawBitmapMesh(texture,COLS,ROWS,mesh,0,null,0,p);
        c.restoreToCount(save);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        animateThumb();
        float cy=getHeight()*.5f,right=getWidth()-side;
        rail.set(right-58*d,cy-16*d,right,cy+16*d);
        int railColor=NativeUI.mix(off,on,Math.max(0,Math.min(1,phase)));
        fill(c,rail,railColor);
        float cx=rail.left+(17.7f+22.6f*phase)*d;
        float width=(15.2f+5.7f*pressure)*d,height=(13.4f+4.9f*pressure)*d;
        thumb.set(cx-width,cy-height,cx+width,cy+height);
        shadow.set(thumb);shadow.offset(0,1.2f*d);
        shadow.inset(-.6f*d,-.6f*d);fill(c,shadow,ui.night()?0x3c041126:0x22233b56);
        if(pressure>.015f)refract(c,railColor,cx,cy);
        matrix.setTranslate(cx,cy);
        coat.setLocalMatrix(matrix);crease.setLocalMatrix(matrix);
        p.setStyle(Paint.Style.FILL);p.setShader(coat);p.setAlpha((int)(255-155*pressure));
        c.drawRoundRect(thumb,height,height,p);
        matrix.setTranslate(cx-width*.45f,cy-height*.81f);
        reflection.setLocalMatrix(matrix);p.setShader(reflection);p.setAlpha(226);
        c.drawRoundRect(thumb,height,height,p);
        if(pressure>.01f){
            matrix.setTranslate(cx+width*.37f,cy+height);
            under.setLocalMatrix(matrix);p.setShader(under);p.setAlpha((int)(155*pressure));
            c.drawRoundRect(thumb,height,height,p);
        }
        p.setShader(crease);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d*(.85f+.72f*pressure));
        p.setAlpha(242);c.drawRoundRect(thumb,height,height,p);p.setShader(null);
        if(isFocused()&&!isInTouchMode()){
            p.setColor(ui.blue);p.setStrokeWidth(1.6f*d);
            rail.inset(-3*d,-3*d);c.drawRoundRect(rail,19*d,19*d,p);
        }
    }
}
