package app.guanke.campus;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.os.SystemClock;
import android.view.*;
import android.view.animation.*;
import android.widget.*;

/** The dock samples only our local views, never a school page. It reuses a
 * low resolution strip. Motion uses only cached shaders, geometry and view transforms. */
final class GlassBar extends FrameLayout {
    final NativeUI ui;
    final GlassMaterial.EdgeFade edgeFade;
    final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    final RectF rim=new RectF(),lens=new RectF();
    final Matrix zoom=new Matrix();
    GlassMaterial.Optics optics,crystal;
    private final GlassInk ink;
    private final Matrix lowerLight=new Matrix();
    final RectF gleam=new RectF();
    final Path cut=new Path();
    float[] mesh;
    int pad;
    private int[] pixels,buffer;
    private Canvas recorder;
    private long lastDrag,lastMove;
    private float flow,velocity;
    private final Runnable afterTurn=this::requestSample;
    private final Runnable rest=this::settleDrag;
    private final Runnable confirm=this::verifyChoice;
    LinearGradient water,lightRay;
    RadialGradient caustic,pool;
    LinearGradient equator;
    private float finger=.45f;
    float stretch,previousPos,tilt;int glideTo=-1,hover=-1;
    private final Matrix glint=new Matrix();
    final IconView[] glyphs=new IconView[4];
    final TextView[] labels=new TextView[4];
    final LinearLayout[] slots=new LinearLayout[4];
    final String[] titles={"课表","日程","教务","我的"};
    final int[] origin=new int[2],dest=new int[2];
    Bitmap sample; BitmapShader shader;
    int chosen=-1;boolean night,pending,released,drag;
    float pos,pulse,down;
    ValueAnimator glide,pressure;
    final Runnable refresh=this::resample;
    LinearGradient veil,shine;
    GlassBar(NativeUI app){
        super(app.getContext());ui=app;setClipChildren(false);setWillNotDraw(false);
        edgeFade=new GlassMaterial.EdgeFade(ui);
        optics=GlassMaterial.create();crystal=GlassMaterial.create();ink=new GlassInk(ui.density);
        setOutlineProvider(new ViewOutlineProvider(){
            @Override public void getOutline(View v,Outline out){
                int d=ui.dp(3),y=ui.dp(7);
                if(v.getHeight()<=y*2||v.getWidth()<=d*2)out.setEmpty();
                else{out.setRoundRect(d,y,v.getWidth()-d,v.getHeight()-y,(v.getHeight()-y*2)/2f);out.setAlpha(.43f);}
            }
        });
        setElevation(ui.dp(7));
        if(android.os.Build.VERSION.SDK_INT>=28){
            setOutlineAmbientShadowColor(0xff375684);setOutlineSpotShadowColor(0xff1c3a68);
        }
        LinearLayout inner=ui.row();inner.setClipChildren(false);inner.setPadding(ui.dp(9),0,ui.dp(9),0);
        for(int i=0;i<4;i++){
            LinearLayout slot=ui.column();slots[i]=slot;slot.setGravity(Gravity.CENTER);
            String code="tab:"+ui.tabs[i];
            glyphs[i]=new IconView(getContext(),code,ui.ink);
            labels[i]=ui.label(titles[i],11,ui.ink,true,Gravity.CENTER);
            slot.addView(glyphs[i],ui.lp(ui.dp(24),ui.dp(24)));
            ui.place(slot,labels[i],3);
            slot.setFocusable(true);slot.setContentDescription(titles[i]);slot.setOnClickListener(v->ui.send(code));
            inner.addView(slot,ui.flex(-1));
        }
        addView(inner,new LayoutParams(-1,-1));setClickable(true);
    }
    void choose(int index,boolean dark){
        if(night!=dark||chosen<0){night=dark;materials();}
        boolean first=chosen<0;
        int accent=night?0xffc9ebff:0xff004291,base=night?0xfff1f5ff:0xff28374a;
        removeCallbacks(confirm);
        removeCallbacks(afterTurn);
        // The page under the floating bar animates for up to 365 ms.
        // Refresh once at rest rather than retaining a faded outgoing page.
        if(ui.motion())postDelayed(afterTurn,412);
        ink.palette(base,accent);
        for(int i=0;i<4;i++){
            boolean on=i==index;int color=on?accent:base;
            glyphs[i].ink(color);labels[i].setTextColor(color);slots[i].setSelected(on);
            // During a drag GlassInk magnifies the real glyphs in one optical field.
        }
        chosen=index;
        if(first||!ui.motion()){
            if(glide!=null)glide.cancel();
            pos=index;stretch=0;flow=0;invalidate();
        }
        else if(!drag)slide(index);
        requestSample();
    }
    float slotWidth(){return Math.max(1,(getWidth()-ui.dp(18))/4f);}
    void updatePosition(){invalidate();}
    private void verifyChoice(){
        if(!drag&&chosen>=0&&Math.abs(pos-chosen)>.02f)slide(chosen);
    }
    private void settleDrag(){
        if(!drag||released)return;
        long now=SystemClock.uptimeMillis();
        float damping=(float)Math.exp(-Math.max(0,now-lastMove)/56f);
        lastMove=now;
        stretch*=damping;flow*=damping;
        if(stretch<.002f&&Math.abs(flow)<.005f){stretch=0;flow=0;}
        else postOnAnimation(rest);
        updatePosition();
    }
    @Override protected void dispatchDraw(Canvas canvas){
        // At rest Android paints the original text and vector icons directly.
        // The moving pass only needs a small, cached alpha mask of the four labels.
        boolean moving=pulse>.015f||stretch>.006f||drag||Math.abs(pos-chosen)>.025f;
        if(moving&&ui.motion()&&lens.width()>0&&ink.ready(slots,getWidth(),getHeight())){
            ink.draw(canvas,lens,Math.max(0,pulse),stretch);
        }else super.dispatchDraw(canvas);
    }
    void slide(int index){
        if(glide!=null&&glide.isRunning()&&glideTo==index)return;
        if(glide!=null)glide.cancel();
        glideTo=index;
        final float from=pos,speed=flow,width=stretch;
        if(!ui.motion()||(Math.abs(pos-index)<.004f&&width<.01f)){
            pos=index;stretch=0;flow=0;updatePosition();return;
        }
        final float dist=Math.min(1,Math.abs(index-from));
        glide=ValueAnimator.ofFloat(0,1);glide.setDuration(402);
        glide.setInterpolator(new LinearInterpolator());
        glide.addUpdateListener(v->{
            float t=(float)v.getAnimatedValue();
            double decay=Math.exp(-7.2*t),angle=8.7*t;
            float tail=(float)(decay*(Math.cos(angle)+.827586*Math.sin(angle)));
            float wave=(float)(decay*Math.sin(angle));
            pos=t>=1?index:from+(index-from)*(1-tail);
            flow=t>=1?0:Math.max(-1,Math.min(1,speed*tail+Math.signum(index-from)*dist*wave*2.5f));
            stretch=t>=1?0:Math.max(-.04f,Math.min(.23f,width*tail+dist*wave*.445f));
            updatePosition();
        });
        glide.start();
    }
    void press(float goal){
        if(pressure!=null)pressure.cancel();
        if(!ui.motion()){pulse=0;stretch=0;tilt=0;updatePosition();return;}
        final float lean=tilt;
        pressure=ValueAnimator.ofFloat(pulse,goal);pressure.setDuration(goal==1?125:305);
        pressure.setInterpolator(goal==1?ui.settle:new OvershootInterpolator(.75f));
        pressure.addUpdateListener(v->{
            pulse=(float)v.getAnimatedValue();
            if(goal==0)tilt=lean*(1-v.getAnimatedFraction());
            updatePosition();
        });pressure.start();
    }
    private float at(float x){return Math.max(0,Math.min(3,(x-ui.dp(9))/slotWidth()-.5f));}
    private void follow(MotionEvent e){
        final long now=e.getEventTime();
        float step=Math.max(1,Math.min(55,now-lastDrag));
        previousPos=pos;pos=at(e.getX());
        lastDrag=now;lastMove=SystemClock.uptimeMillis();
        if(ui.motion()){
            velocity=Math.min(1,Math.max(-1,(pos-previousPos)*80f/step));
            flow+=.54f*(velocity-flow);
            stretch+=.62f*(.205f*Math.abs(flow)-stretch);
            finger=Math.max(.08f,Math.min(.92f,(e.getX()-9*ui.density-pos*slotWidth())/slotWidth()-.25f*flow));
            tilt=Math.max(-1,Math.min(1,(e.getY()/Math.max(1,getHeight())-.5f)*2));
            removeCallbacks(rest);postOnAnimation(rest);
        }else{stretch=flow=tilt=0;}
        int target=Math.round(pos);
        if(hover!=target){hover=target;performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);}
        updatePosition();
    }
    @Override public boolean onInterceptTouchEvent(MotionEvent e){
        float x=e.getX();
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
                removeCallbacks(confirm);removeCallbacks(rest);
                lastDrag=e.getEventTime();
                down=x;drag=false;hover=Math.round(at(x));finger=Math.max(.08f,Math.min(.92f,(x-9*ui.density-hover*slotWidth())/slotWidth()));press(1);
                if(ui.motion())slide(hover);break;
            case MotionEvent.ACTION_MOVE:
                if(Math.abs(x-down)>ui.dp(7)){
                    if(glide!=null)glide.cancel();
                    drag=true;follow(e);return true;
                }break;
            case MotionEvent.ACTION_CANCEL:
                slide(Math.max(0,chosen));press(0);break;
            case MotionEvent.ACTION_UP:
                if(e.getY()<0||e.getY()>getHeight())slide(Math.max(0,chosen));
                else postDelayed(confirm,490);
                press(0);break;
        }
        return false;
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(!drag){
            if(e.getActionMasked()==MotionEvent.ACTION_UP||e.getActionMasked()==MotionEvent.ACTION_CANCEL){
                press(0);slide(Math.max(0,chosen));
            }
            return super.onTouchEvent(e);
        }
        int act=e.getActionMasked();
        if(act!=MotionEvent.ACTION_CANCEL)follow(e);
        if(act==MotionEvent.ACTION_UP||act==MotionEvent.ACTION_CANCEL){
            drag=false;removeCallbacks(rest);press(0);
            int to=act==MotionEvent.ACTION_UP?Math.round(pos):Math.max(0,chosen);
            slide(to);if(to!=chosen){postDelayed(confirm,490);slots[to].performClick();}
        }
        return true;
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);ink.reset();invalidateOutline();materials();requestSample();
    }
    void materials(){
        float h=Math.max(getHeight(),1);
        float w=Math.max(getWidth(),1);
        veil=new LinearGradient(0,0,w*.06f,h,night?new int[]{0x5b293852,0x4612253d,0x4c19283d}:
            new int[]{0x72ffffff,0x69ffffff,0x5affffff},new float[]{0,.47f,1},Shader.TileMode.CLAMP);
        shine=new LinearGradient(w*.04f,0,w*.96f,h,new int[]{0xf5ffffff,0x32ffffff,0x99f2f9ff,0x26ffffff,0xefffffff},null,Shader.TileMode.CLAMP);
        water=new LinearGradient(0,h*.08f,h*.12f,h*.90f,night?new int[]{0x645880af,0x3e35639c,0x40297eb3}:
            new int[]{0x74ffffff,0x205792e1,0x50f4fdff},new float[]{0,.57f,1},Shader.TileMode.CLAMP);
        lightRay=new LinearGradient(0,h*.08f,0,h*.93f,new int[]{0x36ffffff,0x00ffffff,0x03121d3c,0x1affffff},new float[]{0,.19f,.87f,1},Shader.TileMode.CLAMP);
        caustic=new RadialGradient(0,0,h*.47f,night?0xc498d8ff:0xf8ffffff,0x00ffffff,Shader.TileMode.CLAMP);
        pool=new RadialGradient(0,0,h*.38f,night?0xac77dfff:0xe4ffffff,0x00a9ddff,Shader.TileMode.CLAMP);
        equator=new LinearGradient(0,h*.045f,h*.12f,h*.96f,new int[]{0xfffaffff,0x42f0fcff,0x2986b4d1,0x83c6edff,0xfeffffff},new float[]{0,.15f,.52f,.81f,1},Shader.TileMode.CLAMP);
        invalidate();
    }
    void requestSample(){
        // Coalesce native scroll callbacks. The lens itself never asks the
        // view hierarchy to paint while it follows a finger.
        if(!pending&&!released){pending=true;postOnAnimation(refresh);}
    }
    void resample(){
        pending=false;
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        pad=ui.dp(19);
        int fullW=getWidth()+2*pad,fullH=getHeight()+2*pad;
        float step=Math.max(2f,ui.density*1.78f);
        int w=Math.max(2,Math.round(fullW/step)),h=Math.max(2,Math.round(fullH/step));
        if(sample==null||sample.getWidth()!=w||sample.getHeight()!=h){
            sample=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            recorder=new Canvas(sample);
            pixels=new int[w*h];buffer=new int[w*h];
            shader=new BitmapShader(sample,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        }
        sample.eraseColor(ui.canvasBg);
        // Match final dock coordinates even if a sheet is fading out.
        ui.getLocationInWindow(origin);origin[0]+=getLeft();origin[1]+=getTop();
        Canvas c=recorder;
        int restore=c.save();
        c.scale(w/(float)fullW,h/(float)fullH);
        c.translate(pad,pad);
        try{
            if(ui.getBackground()!=null){
                int save=c.save();ui.getLocationInWindow(dest);
                c.translate(dest[0]-origin[0],dest[1]-origin[1]);ui.getBackground().draw(c);c.restoreToCount(save);
            }
            ui.pageHost.getLocationInWindow(dest);
            c.translate(dest[0]-origin[0],dest[1]-origin[1]);ui.pageHost.draw(c);
            if(edgeFade.getHeight()>0){
                c.translate(edgeFade.getLeft()-ui.pageHost.getLeft(),edgeFade.getTop()-ui.pageHost.getTop());
                edgeFade.draw(c);
            }
        }catch(RuntimeException ignored){sample.eraseColor(ui.canvasBg);}
        finally{c.restoreToCount(restore);}
        sample.getPixels(pixels,0,w,0,0,w,h);
        GlassField.soften(pixels,buffer,w,h,3,night);
        sample.setPixels(pixels,0,w,0,0,w,h);
        zoom.setScale(fullW/(float)w,fullH/(float)h);
        zoom.postTranslate(-pad,-pad);
        shader.setLocalMatrix(zoom);
        invalidate();
    }
    void fill(Canvas c,RectF box,float radius,int color,Shader s){
        paint.setStyle(Paint.Style.FILL);paint.setColor(color);paint.setShader(s);
        c.drawRoundRect(box,radius,radius,paint);paint.setShader(null);
    }
    void outline(Canvas c,RectF box,float radius,float stroke,int alpha){
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(stroke);paint.setShader(shine);paint.setAlpha(alpha);
        c.drawRoundRect(box,radius,radius,paint);paint.setShader(null);
    }
    void refraction(Canvas c,RectF box,float radius,float factor,int alpha){
        if(shader==null||box.isEmpty())return;
        boolean focus=box==lens;
        float power=focus?1.14f+pulse*.47f:.90f;
        GlassMaterial.Optics glass=focus?crystal:optics;
        if(glass!=null&&c.isHardwareAccelerated()){
            float light=focus?-.65f+.78f*flow+(finger-.5f)*pulse:-.66f;
            try{
                Shader effect=glass.warp(shader,box,ui.density,power,light,factor,night);
                fill(c,box,radius,NativeUI.alpha(Color.WHITE,alpha),effect);
                return;
            }catch(RuntimeException unavailable){optics=crystal=null;}
        }
        if(mesh==null)mesh=new float[2*(GlassField.COLS+1)*(GlassField.ROWS+1)];
        GlassField.warp(mesh,box.centerX(),box.centerY(),box.width()*.5f,box.height()*.5f,
            getWidth(),getHeight(),pad,.33f*power,factor);
        cut.rewind();cut.addRoundRect(box,radius,radius,Path.Direction.CW);
        int save=c.save();c.clipPath(cut);
        paint.setColor(Color.WHITE);paint.setAlpha(alpha);paint.setShader(null);paint.setStyle(Paint.Style.FILL);
        c.drawBitmapMesh(sample,GlassField.COLS,GlassField.ROWS,mesh,0,null,0,paint);
        c.restoreToCount(save);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        float d=ui.density,w=getWidth(),h=getHeight();
        rim.set(3*d,7*d,w-3*d,h-7*d);
        if(rim.isEmpty()||veil==null)return;
        float r=rim.height()*.5f;
        refraction(c,rim,r,1.023f,251);
        fill(c,rim,r,Color.WHITE,veil);
        fill(c,rim,r,Color.WHITE,lightRay);
        outline(c,rim,r,d*.79f,night?124:221);
        float a=slotWidth(),cx=9*d+(pos+.5f)*a;
        float depth=Math.max(0,Math.min(1,pulse));
        float wide=a*(.476f+stretch*.59f)+6.4f*d*depth;
        float top=d*(12f-9.3f*depth+9.2f*stretch);
        float shift=tilt*2.15f*d;
        lens.set(Math.max(1.3f*d,cx-wide),Math.max(1f*d,top+shift),Math.min(w-1.3f*d,cx+wide),Math.min(h-1f*d,h-top+shift));
        if(lens.isEmpty())return;
        float radius=Math.min(lens.height(),lens.width())*.5f;
        // Two very soft contact shadows keep the lifted lens separate from
        // the carrier, without drawing an opaque ring around it.
        gleam.set(lens);gleam.offset(0,d*(1.2f+1.55f*depth));gleam.inset(-.5f*d,-.55f*d);
        fill(c,gleam,radius+d,night?0x24071622:0x10516c94,null);
        gleam.inset(-.95f*d,-.95f*d);gleam.offset(0,.7f*d);
        fill(c,gleam,radius+2*d,night?0x16071622:0x07516c94,null);
        refraction(c,lens,radius,1.13f+.18f*depth,247);
        fill(c,lens,radius,NativeUI.alpha(Color.WHITE,(int)(232-116*depth)),water);
        float light=.22f+(.10f+finger*.45f)*depth+.13f*flow;
        glint.setTranslate(lens.left+lens.width()*light,lens.top-3*d);caustic.setLocalMatrix(glint);
        fill(c,lens,radius,night?0x50ffffff:0x9effffff,caustic);
        lowerLight.setTranslate(lens.right-lens.width()*(light+.01f),lens.bottom+3*d);pool.setLocalMatrix(lowerLight);
        fill(c,lens,radius,night?0x56ffffff:0xacffffff,pool);
        paint.setShader(equator);paint.setStyle(Paint.Style.STROKE);
        paint.setAlpha(Math.min(255,(night?166:222)+(int)(depth*32)));
        paint.setStrokeWidth(d*(.91f+.36f*depth));
        c.drawRoundRect(lens,radius,radius,paint);paint.setShader(null);
    }
    void release(){
        released=true;removeCallbacks(refresh);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        removeCallbacks(afterTurn);removeCallbacks(rest);removeCallbacks(confirm);
        optics=crystal=null;ink.reset();shader=null;sample=null;recorder=null;
        mesh=null;pixels=buffer=null;
    }
}
