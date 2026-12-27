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
        private Bitmap[] rails;
        private int muted,accent;
        // Generate two blurred rail masks once per theme for this panel.
        // A switch only interpolates them during contact, with no CPU blur
        // or bitmap allocation on each touch move.
        private Bitmap[] masks(int off,int on,boolean night){
            if(rails!=null&&off==muted&&on==accent)return rails;
            muted=off;accent=on;
            Paint material=new Paint(Paint.ANTI_ALIAS_FLAG);
            material.setMaskFilter(new BlurMaskFilter(2.15f,BlurMaskFilter.Blur.NORMAL));
            rails=new Bitmap[2];
            for(int i=0;i<2;i++){
                Bitmap picture=Bitmap.createBitmap(180,108,Bitmap.Config.ARGB_8888);
                Canvas canvas=new Canvas(picture);
                canvas.drawColor(night?0xff22334d:0xfff5f9ff);
                int pigment=i==1?on:off;
                material.setShader(new LinearGradient(0,22,0,86,
                    new int[]{NativeUI.mix(pigment,0xff0e182e,.13f),pigment,
                        NativeUI.mix(pigment,Color.WHITE,.15f)},null,Shader.TileMode.CLAMP));
                canvas.drawRoundRect(32,22,148,86,32,32,material);
                rails[i]=picture;
            }
            return rails;
        }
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
    private final Shader coat,crease,reflection,under,railShade;
    private static final int COLS=16,ROWS=10;
    private final float[] mesh=new float[2*(COLS+1)*(ROWS+1)];
    private boolean held,dragging,cancelled,thumbTouch;
    private float downX,downY,origin,phase,pressure,lean;
    private long touchTime;
    private final int side;

    GlassSwitch(NativeUI ui,JSONObject row,boolean setting,Transition spring,Changed changed){
        super(ui.host);this.ui=ui;this.spring=spring;this.changed=changed;d=ui.density;
        String caption=row.optString("title");
        key=(setting?"pref:":"form:"+row.optInt("id")+":")+caption;
        off=ui.night()?0xff5b6c83:0xffbbc7d7;on=ui.night()?0xff26c37c:0xff10b868;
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
        coat=new LinearGradient(0,-15*d,0,15*d,
            new int[]{0xffffffff,0xf8fbfdff,0xe7f1f7ff,0xfffcfeff},
            new float[]{0,.43f,.81f,1},Shader.TileMode.CLAMP);
        crease=new LinearGradient(-12*d,-14*d,12*d,15*d,new int[]{0xffffffff,0x59eefcff,0x99ffffff,0x1c7bb0c4,0xffffffff},
            new float[]{0,.29f,.60f,.79f,1},Shader.TileMode.CLAMP);
        reflection=new RadialGradient(0,0,13*d,0xffffffff,0x00ffffff,Shader.TileMode.CLAMP);
        under=new RadialGradient(0,0,12*d,0xd4ffffff,0x00d8f6ff,Shader.TileMode.CLAMP);
        railShade=new LinearGradient(0,-16*d,0,16*d,new int[]{0x230d2235,0x00000000,0x00ffffff,0x32ffffff},
            new float[]{0,.19f,.8f,1},Shader.TileMode.CLAMP);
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
            spring.begin(key,value,phase,Math.max(.68f,pressure));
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
                held=true;cancelled=dragging=false;lean=0;
                if(ui.motion())spring.masks(off,on,ui.night());
                setPressed(true);invalidate();return true;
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
                    phase=Math.max(0f,Math.min(1f,origin+dx/(23*d)));
                    lean=Math.max(-1,Math.min(1,dy/(16*d)));
                    invalidate();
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
                float t=Math.min(1f,(now-touchTime)/118f);
                pressure=1-(1-t)*(1-t);
                if(t<1)postInvalidateOnAnimation();
            }
            return;
        }
        float t=(now-spring.time)/392f;
        float goal=isChecked()?1:0;
        if(!ui.motion()||t>=1f||!key.equals(spring.id)||isChecked()!=spring.goal){
            pressure=0;phase=goal;return;
        }
        float settle=(float)(Math.exp(-7.4*t)*(Math.cos(8.65*t)+.8555*Math.sin(8.65*t)));
        phase=goal+(spring.from-goal)*settle;
        pressure=spring.pressure*(1-t)*(1-t)*(1+1.8f*t);
        postInvalidateOnAnimation();
    }
    private void fill(Canvas c,RectF r,int color){
        float radius=r.height()*.5f;
        p.setShader(null);p.setStyle(Paint.Style.FILL);p.setColor(color);
        c.drawRoundRect(r,radius,radius,p);
    }
    private void refract(Canvas c,float strength,float cx,float cy){
        Bitmap[] masks=spring.masks(off,on,ui.night());
        // The masks live in density-independent coordinates, so lens movement
        // changes the projected position of the rail rather than the texture.
        float offX=(rail.centerX()-cx)/d,offY=(rail.centerY()-cy)/d;
        float ax=thumb.width()*.5f/d,ay=thumb.height()*.5f/d;
        for(int row=0,n=0;row<=ROWS;row++){
            float y=54f*row/ROWS-27+offY;
            for(int col=0;col<=COLS;col++){
                float x=90f*col/COLS-45+offX;
                float r=Math.min(1,x*x/(ax*ax)+y*y/(ay*ay));
                float lensPower=1+pressure*(.22f-.285f*r);
                mesh[n++]=cx+d*x*lensPower;
                mesh[n++]=cy+d*y*lensPower;
            }
        }
        float curve=thumb.height()*.5f;
        lens.rewind();lens.addRoundRect(thumb,curve,curve,Path.Direction.CW);
        int save=c.save();c.clipPath(lens);p.setColor(Color.WHITE);
        if(strength<.999f)c.drawBitmapMesh(masks[0],COLS,ROWS,mesh,0,null,0,p);
        if(strength>.001f){
            p.setAlpha(Math.round(strength*255));
            c.drawBitmapMesh(masks[1],COLS,ROWS,mesh,0,null,0,p);
        }
        c.restoreToCount(save);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        animateThumb();
        float middle=getHeight()*.5f,right=getWidth()-side;
        float strength=Math.max(0,Math.min(1,phase));
        rail.set(right-58*d,middle-16*d,right,middle+16*d);
        int railColor=NativeUI.mix(off,on,strength);
        fill(c,rail,railColor);
        matrix.setTranslate(rail.centerX(),middle);railShade.setLocalMatrix(matrix);
        p.setColor(Color.WHITE);p.setShader(railShade);c.drawRoundRect(rail,16*d,16*d,p);
        float cx=rail.left+(17.4f+23.2f*phase)*d,cy=middle+1.8f*lean*pressure*d;
        float glide=4*strength*(1-strength);
        float width=(15.1f+5.8f*pressure+1.7f*glide)*d,height=(13.35f+5.35f*pressure-.8f*glide)*d;
        thumb.set(cx-width,cy-height,cx+width,cy+height);
        shadow.set(thumb);shadow.offset(0,d*(1.1f+.82f*pressure));
        shadow.inset(-.3f*d,-.3f*d);fill(c,shadow,ui.night()?0x43041126:0x25233b56);
        shadow.inset(-.85f*d,-.85f*d);fill(c,shadow,ui.night()?0x1c041126:0x12233b56);
        if(pressure>.01f)refract(c,strength,cx,cy);
        matrix.setTranslate(cx,cy);
        coat.setLocalMatrix(matrix);crease.setLocalMatrix(matrix);
        p.setStyle(Paint.Style.FILL);p.setShader(coat);p.setAlpha((int)(249-197*pressure));
        c.drawRoundRect(thumb,height,height,p);
        float bias=.15f+.51f*strength;
        matrix.setTranslate(cx-width*bias,cy-height*(.85f-.18f*lean));
        reflection.setLocalMatrix(matrix);p.setShader(reflection);p.setAlpha(230);
        c.drawRoundRect(thumb,height,height,p);
        matrix.setTranslate(cx+width*bias,cy+height*.96f);
        under.setLocalMatrix(matrix);p.setShader(under);p.setAlpha((int)(107+107*pressure));
        c.drawRoundRect(thumb,height,height,p);
        p.setShader(crease);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(d*(.8f+.43f*pressure));
        p.setAlpha(246);c.drawRoundRect(thumb,height,height,p);p.setShader(null);
        if(isFocused()&&!isInTouchMode()){
            p.setColor(ui.blue);p.setStrokeWidth(1.6f*d);
            rail.inset(-3*d,-3*d);c.drawRoundRect(rail,19*d,19*d,p);
        }
    }
}
