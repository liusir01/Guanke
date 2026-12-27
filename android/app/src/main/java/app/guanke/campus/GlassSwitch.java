package app.guanke.campus;

import android.graphics.*;
import android.os.Build;
import android.os.SystemClock;
import android.view.*;
import android.widget.CompoundButton;
import org.json.JSONObject;

/** A single checkable row. Only the knob samples our panel and its own rail. */
final class GlassSwitch extends CompoundButton {
    interface Changed {void set(boolean on);}
    private static final float RAIL_W=64,RAIL_H=28,THUMB_W=40,THUMB_H=24,TRAVEL=20;
    private static final float PRESS_MS=128,SETTLE_MS=380;

    // Rendering a changed setting replaces the row. Preserve its release, but
    // never keep a view, background texture or captured panel in this state.
    static final class Transition {
        private String id="";
        private boolean goal;
        private long time;
        private float from,pressure,rise,lean,speed;
        void begin(String key,boolean value,float from,float pressure,float lean,float speed,boolean activate){
            id=key;goal=value;this.from=from;this.pressure=pressure;
            this.lean=lean;this.speed=speed;
            // A quick tap can end before the first frame. Finish the lift on
            // the replacement view instead of jumping to a full-sized knob.
            rise=activate?(1-pressure)*94f:0;
            time=SystemClock.uptimeMillis();
        }
    }

    // This tiny local texture represents just the rail seen through the glass.
    // It is allocated on contact and reused for both AGSL and the mesh fallback.
    private static final class RailTexture {
        static final int W=192,H=112;
        final Bitmap image=Bitmap.createBitmap(W,H,Bitmap.Config.ARGB_8888);
        final Canvas canvas=new Canvas(image);
        final BitmapShader shader=new BitmapShader(image,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
        final Matrix placement=new Matrix();
        private int oldColor,oldBase;
        private float oldPress=-1;
        void update(int color,int base,float press,float density,RectF rail){
            placement.setScale(.5f*density,.5f*density);
            placement.postTranslate(rail.centerX()-W*.25f*density,rail.centerY()-H*.25f*density);
            shader.setLocalMatrix(placement);
            if(color==oldColor&&oldBase==base&&press==oldPress)return;
            oldColor=color;oldBase=base;oldPress=press;
            image.eraseColor(base);
            // Leave the exterior transparent so the actual panel, not the
            // green track, is visible at the two ends of the expanded lens.
            float w=RAIL_W*(.66f+.09f*press),h=RAIL_H*.75f*press;
            pen.setColor(color);
            canvas.drawRoundRect(W*.5f-w,H*.5f-h,W*.5f+w,H*.5f+h,h,h,pen);
        }
    }

    private final NativeUI ui;
    private final Transition spring;
    private final String key;
    private final Changed changed;
    private final int slop,off,on,side;
    private final float d;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final RectF rail=new RectF(),thumb=new RectF(),shadow=new RectF();
    private final Path cut=new Path();
    private final Matrix matrix=new Matrix();
    private final Shader rim,inner,railShade;
    private static final int COLS=30,ROWS=18;
    private float[] mesh;
    private RailTexture texture;
    private KyantLens lens;
    private Shader combined;
    private final int[] location=new int[2];
    private int sceneX,sceneY;
    private boolean attempted,failed,held,dragging,thumbTouch,dragState;
    private float downX,downY,origin,phase,pressure,lift,lean,speed,startPressure;
    private long touchTime,lastMove;

    GlassSwitch(NativeUI ui,JSONObject row,boolean setting,Transition spring,Changed changed){
        super(ui.host);this.ui=ui;this.spring=spring;this.changed=changed;d=ui.density;
        String caption=row.optString("title");
        key=(setting?"pref:":"form:"+row.optInt("id")+":")+caption;
        off=ui.night()?0xff586173:0xffcdd2db;on=ui.night()?0xff30d178:0xff25be68;
        side=ui.dp(14);
        setButtonDrawable(null);setBackground(setting?ui.round(ui.card,18,0):null);
        setText(caption);setTextColor(ui.ink);setTextSize(setting?15:14);
        setTypeface(setting?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
        setGravity(Gravity.START|Gravity.CENTER_VERTICAL);setIncludeFontPadding(false);
        setMinHeight(ui.dp(setting?54:49));setMaxLines(3);
        setPaddingRelative(setting?side:ui.dp(8),ui.dp(7),side+ui.dp(RAIL_W+15),ui.dp(7));
        Glyph.prefix(this,row.optString("glyph"),ui.dp(setting?20:17),ui.dp(9));
        setChecked(row.optBoolean("on"));phase=isChecked()?1:0;
        setFocusable(true);setClickable(true);
        slop=ViewConfiguration.get(ui.host).getScaledTouchSlop();
        rim=new LinearGradient(-20*d,-15*d,20*d,15*d,
            new int[]{0xffffffff,0x66ffffff,0x1a91c4d5,0xadffffff,0xffffffff},
            new float[]{0,.27f,.53f,.77f,1},Shader.TileMode.CLAMP);
        inner=new LinearGradient(0,-18*d,0,18*d,
            new int[]{0x6610273a,0x0a10273a,0x00000000,0x8cffffff},
            new float[]{0,.22f,.7f,1},Shader.TileMode.CLAMP);
        railShade=new LinearGradient(0,-14*d,0,14*d,
            new int[]{0x20102030,0x00000000,0x00ffffff,0x25ffffff},
            new float[]{0,.19f,.8f,1},Shader.TileMode.CLAMP);
    }
    @Override public CharSequence getAccessibilityClassName(){return "android.widget.Switch";}
    private boolean rtl(){return getLayoutDirection()==LAYOUT_DIRECTION_RTL;}
    private static float unit(float v){return Math.max(0,Math.min(1,v));}
    private void feedback(boolean checked){
        int effect=HapticFeedbackConstants.CLOCK_TICK;
        if(Build.VERSION.SDK_INT>=34)effect=checked?HapticFeedbackConstants.TOGGLE_ON:HapticFeedbackConstants.TOGGLE_OFF;
        performHapticFeedback(effect);
    }
    @Override public void toggle(){
        if(!isEnabled())return;
        boolean target=!isChecked();
        if(!dragging)feedback(target);
        rebound(target,true);
        super.setChecked(target);
        changed.set(target);
    }
    private void rebound(boolean value,boolean activate){
        if(ui.motion()){
            spring.begin(key,value,phase,pressure,lean,speed,activate);
            postInvalidateOnAnimation();
        }else{
            phase=value?1:0;pressure=lift=lean=speed=0;invalidate();
        }
    }
    private void moveThumb(float dx,float dy,long time){
        float next=unit(origin+(rtl()?-dx:dx)/(TRAVEL*d));
        float velocity=(next-phase)*45f/Math.max(1L,time-lastMove);
        speed=.38f*speed+.62f*Math.max(-1,Math.min(1,velocity));
        lastMove=time;phase=next;lean=Math.max(-1,Math.min(1,dy/(16*d)));
        boolean target=phase>=.5f;
        if(target!=dragState){dragState=target;feedback(target);}
        invalidate();
    }
    private void release(boolean commit){
        if(!held)return;
        animateThumb();
        if(dragging&&getParent()!=null)getParent().requestDisallowInterceptTouchEvent(false);
        held=false;setPressed(false);
        if(commit&&(!dragging||dragState!=isChecked()))performClick();
        else rebound(isChecked(),false);
        dragging=false;
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(!isEnabled()||!isClickable()){release(false);return false;}
        float x=e.getX(),y=e.getY(),dx=x-downX,dy=y-downY;
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                animateThumb();
                touchTime=SystemClock.uptimeMillis();lastMove=e.getEventTime();startPressure=pressure;
                origin=phase;downX=x;downY=y;
                thumbTouch=(rtl()?x:getWidth()-x)<side+(RAIL_W+10)*d;
                held=true;dragging=false;dragState=isChecked();lean=speed=0;
                setPressed(true);invalidate();return true;
            case MotionEvent.ACTION_MOVE:
            case MotionEvent.ACTION_UP:
                if(!held)return true;
                if(!dragging&&Math.max(Math.abs(dx),Math.abs(dy))>slop){
                    if(!thumbTouch||Math.abs(dy)>Math.abs(dx)){
                        release(false);return true;
                    }
                    dragging=true;
                    if(getParent()!=null)getParent().requestDisallowInterceptTouchEvent(true);
                }
                if(dragging)moveThumb(dx,dy,e.getEventTime());
                if(e.getActionMasked()==MotionEvent.ACTION_UP)
                    release(dragging||x>=0&&x<getWidth()&&y>=0&&y<getHeight());
                return true;
            case MotionEvent.ACTION_POINTER_DOWN:
            case MotionEvent.ACTION_CANCEL:
                release(false);return true;
        }
        return true;
    }
    private static float springResponse(float t,float loss,float frequency){
        if(t>=1)return 0;
        return (float)(Math.exp(-loss*t)*(Math.cos(frequency*t)+loss/frequency*Math.sin(frequency*t)));
    }
    private void animateThumb(){
        long now=SystemClock.uptimeMillis();
        float goal=isChecked()?1:0;
        if(!ui.motion()){
            if(!held)phase=goal;
            lift=pressure=lean=speed=0;return;
        }
        if(held){
            float remaining=1-unit((now-touchTime)/PRESS_MS);
            lift=pressure=1-(1-startPressure)*remaining*remaining*remaining;
            if(now-lastMove>35)speed*=.65f;
            if(remaining>0||Math.abs(speed)>.005f)postInvalidateOnAnimation();
            return;
        }
        float elapsed=now-spring.time;
        if(elapsed>=SETTLE_MS+spring.rise||!key.equals(spring.id)||isChecked()!=spring.goal){
            phase=goal;lift=pressure=lean=speed=0;return;
        }
        float t=elapsed/SETTLE_MS;
        float settle=springResponse(t,6.9f,8f);
        phase=goal+(spring.from-goal)*settle;
        speed=spring.speed*settle+(goal-spring.from)*(float)(Math.exp(-6*t)*Math.sin(8*t))*2;
        lean=spring.lean*settle;
        if(elapsed<spring.rise){
            float tail=1-elapsed/spring.rise;
            lift=1-(1-spring.pressure)*tail*tail;
        }else{
            float peak=spring.rise>0?1:spring.pressure;
            lift=peak*springResponse((elapsed-spring.rise)/SETTLE_MS,5.7f,9.2f);
        }
        pressure=unit(lift);
        postInvalidateOnAnimation();
    }
    private void fill(Canvas c,RectF r,int color){
        float radius=r.height()*.5f;
        p.setShader(null);p.setStyle(Paint.Style.FILL);p.setColor(color);
        c.drawRoundRect(r,radius,radius,p);
    }
    private void refract(Canvas c,int railColor){
        if(texture==null)texture=new RailTexture();
        if(!attempted&&c.isHardwareAccelerated()){
            attempted=true;lens=KyantLens.create();
        }
        if(lens!=null&&c.isHardwareAccelerated()){
            try{
                getLocationInWindow(location);
                if(combined==null||sceneX!=location[0]||sceneY!=location[1]){
                    sceneX=location[0];sceneY=location[1];
                    BitmapShader backdrop=GlassMaterial.scene(ui,this);
                    combined=backdrop==null?texture.shader:
                        new ComposeShader(backdrop,texture.shader,PorterDuff.Mode.SRC_OVER);
                }
                texture.update(railColor,combined==texture.shader?ui.card:Color.TRANSPARENT,pressure,d,rail);
                float radius=thumb.height()*.5f;
                p.setStyle(Paint.Style.FILL);p.setColor(Color.WHITE);
                p.setShader(lens.refract(combined,thumb,radius,5*d*pressure,10*d*pressure,pressure));
                c.drawRoundRect(thumb,radius,radius,p);
                return;
            }catch(RuntimeException|LinkageError unsupported){
                lens=null;combined=null;failed=true;
                android.util.Log.w("GuankeGlass","Using mesh for switch");
            }finally{p.setShader(null);}
        }
        // Pre-33 and software rendering use the same rail and geometry. Bend
        // the texture near the perimeter and leave the center strip in place.
        texture.update(railColor,ui.card,pressure,d,rail);
        if(mesh==null)mesh=new float[2*(COLS+1)*(ROWS+1)];
        float cx=thumb.centerX(),cy=thumb.centerY(),radius=thumb.height()*.5f;
        float flat=thumb.width()*.5f-radius;
        for(int row=0,n=0;row<=ROWS;row++){
            float y=rail.centerY()+RailTexture.H*.5f*d*(row/(float)ROWS-.5f);
            for(int col=0;col<=COLS;col++){
                float x=rail.centerX()+RailTexture.W*.5f*d*(col/(float)COLS-.5f);
                float nx=x-cx-Math.max(-flat,Math.min(flat,x-cx)),ny=y-cy;
                float distance=(float)Math.sqrt(nx*nx+ny*ny);
                float edge=unit((distance/radius-.30f)/.65f);
                float bend=4.8f*d*pressure*edge*edge*(3-2*edge)/Math.max(distance,.01f);
                mesh[n++]=x+nx*bend;mesh[n++]=y+ny*bend;
            }
        }
        cut.rewind();cut.addRoundRect(thumb,radius,radius,Path.Direction.CW);
        int save=c.save();c.clipPath(cut);
        p.setStyle(Paint.Style.FILL);p.setColor(Color.WHITE);
        c.drawBitmapMesh(texture.image,COLS,ROWS,mesh,0,null,0,p);
        c.restoreToCount(save);
    }
    private void clearLens(){
        combined=null;lens=null;attempted=failed;
    }
    @Override protected void onDetachedFromWindow(){
        clearLens();texture=null;mesh=null;held=dragging=false;
        super.onDetachedFromWindow();
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        animateThumb();
        float middle=getHeight()*.5f,left=rtl()?side:getWidth()-side-RAIL_W*d;
        float strength=unit(phase);
        rail.set(left,middle-RAIL_H*.5f*d,left+RAIL_W*d,middle+RAIL_H*.5f*d);
        int railColor=NativeUI.mix(off,on,strength);
        if(!isEnabled())railColor=NativeUI.mix(railColor,ui.card,.52f);
        fill(c,rail,railColor);
        matrix.setTranslate(rail.centerX(),middle);railShade.setLocalMatrix(matrix);
        p.setColor(Color.WHITE);p.setShader(railShade);
        c.drawRoundRect(rail,RAIL_H*.5f*d,RAIL_H*.5f*d,p);p.setShader(null);

        float cx=rail.centerX()+(rtl()?-1:1)*TRAVEL*(phase-.5f)*d;
        float cy=middle+lean*pressure*d*1.9f;
        float stretch=Math.min(1,Math.abs(speed))*.047f*pressure;
        float scale=1+.50f*lift;
        float width=THUMB_W*.5f*d*scale*(1+stretch),height=THUMB_H*.5f*d*scale*(1-stretch);
        thumb.set(cx-width,cy-height,cx+width,cy+height);
        shadow.set(thumb);shadow.offset(0,d*(.85f+pressure*.75f));
        shadow.inset(-.65f*d,-.65f*d);fill(c,shadow,ui.night()?0x33000917:0x17203451);
        shadow.inset(-.8f*d,-.8f*d);fill(c,shadow,ui.night()?0x17000917:0x0c203451);
        if(pressure>.008f)refract(c,railColor);
        else if(!held&&lift==0)clearLens();
        int white=isEnabled()?Color.WHITE:ui.night()?0xffbdc5d1:0xfff1f3f7;
        fill(c,thumb,NativeUI.alpha(white,Math.round(255*(1-pressure))));
        if(pressure>.008f){
            // Two different widths keep the inside light soft and the outer
            // specular edge crisp. Both follow the actual deformed capsule.
            matrix.setTranslate(cx,cy);inner.setLocalMatrix(matrix);
            float inset=1.6f*d*pressure;
            shadow.set(thumb);shadow.inset(inset,inset);
            p.setStyle(Paint.Style.STROKE);p.setShader(inner);
            p.setStrokeWidth(2*inset);p.setAlpha(Math.round(208*pressure));
            c.drawRoundRect(shadow,height-inset,height-inset,p);
            matrix.setTranslate(cx+speed*5*d,cy+lean*3*d);rim.setLocalMatrix(matrix);
            p.setShader(rim);p.setStrokeWidth(1.12f*d);p.setAlpha(Math.round(255*pressure));
            c.drawRoundRect(thumb,height,height,p);p.setShader(null);
        }
        if(isFocused()&&!isInTouchMode()){
            p.setColor(ui.blue);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(1.6f*d);
            rail.inset(-3*d,-3*d);c.drawRoundRect(rail,17*d,17*d,p);
        }
    }
}
