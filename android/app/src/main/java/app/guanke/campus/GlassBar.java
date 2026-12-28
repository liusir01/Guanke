package app.guanke.campus;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.os.SystemClock;
import android.view.*;
import android.view.animation.*;
import android.widget.*;

/** A shared live strip mirrors the local page. Older renderers refresh a
 * reusable CPU strip as the dock draws, never on a delayed screenshot timer. */
final class GlassBar extends FrameLayout {
    final NativeUI ui;
    private final GlassPage previewPage;
    private final KyantHighlight reflection=new KyantHighlight(false);
    final GlassMaterial.EdgeFade edgeFade;
    final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    final RectF rim=new RectF(),lens=new RectF();
    final Matrix zoom=new Matrix();
    private KyantLens trackLens;
    private final GlassInk ink;
    private final Matrix tintMotion=new Matrix();
    private boolean replay,captureWarning,liveTrack,capturing;
    private float depth,motion;
    final RectF gleam=new RectF();
    final Path cut=new Path();
    float[] mesh;
    int pad;
    private int[] pixels,buffer;
    private Canvas recorder;
    private long lastDrag,lastMove,pressedAt;
    private float flow,scaleX,scaleY,tilt;
    private final Runnable relax=()->press(0);
    private final Runnable prepareInk=this::warmInk;
    private final Runnable rest=this::settleDrag;
    private final Runnable confirm=this::verifyChoice;
    LinearGradient water;
    int glideTo=-1,hover=-1;
    final IconView[] glyphs=new IconView[4];
    final TextView[] labels=new TextView[4];
    final LinearLayout[] slots=new LinearLayout[4];
    final String[] titles={"首页","课表","教务","我的"};
    final int[] origin=new int[2],dest=new int[2];
    Bitmap sample; BitmapShader shader;
    int chosen=-1;boolean night,pending,released,drag;
    float pos,pulse,down,downY;
    private final int touchSlop;
    private boolean cancelled;
    private int dockOffset;
    ValueAnimator glide,pressure;
    LinearGradient veil;
    GlassBar(NativeUI app){this(app,null);}
    GlassBar(NativeUI app,GlassPage previewPage){
        super(app.getContext());ui=app;this.previewPage=previewPage;
        // NativeUI moves the dock while opening and closing sheets. Keep that
        // animator on the UI thread so both renderers see this frame's origin.
        if(previewPage==null)animate().setUpdateListener(a->followDock());
        setClipChildren(false);setWillNotDraw(false);
        touchSlop=ViewConfiguration.get(getContext()).getScaledTouchSlop();
        // Only the lens paints a pressed state. Never let a theme's default
        // ripple or keyboard focus rectangle become part of this glass layer.
        setBackground(null);setForeground(null);setDefaultFocusHighlightEnabled(false);
        edgeFade=new GlassMaterial.EdgeFade(ui);
        trackLens=KyantLens.create();ink=new GlassInk(ui.density);
        setOutlineProvider(new ViewOutlineProvider(){
            @Override public void getOutline(View v,Outline out){
                int d=ui.dp(9),y=ui.dp(8);
                if(v.getHeight()<=y*2||v.getWidth()<=d*2)out.setEmpty();
                else{out.setRoundRect(d,y,v.getWidth()-d,v.getHeight()-y,(v.getHeight()-y*2)/2f);out.setAlpha(.32f);}
            }
        });
        setElevation(ui.dp(6));
        if(android.os.Build.VERSION.SDK_INT>=28){
            setOutlineAmbientShadowColor(0xff375684);setOutlineSpotShadowColor(0xff1c3a68);
        }
        LinearLayout inner=ui.row();inner.setClipChildren(false);
        // Nine dp outside for the pressed carrier, nine inside for its content.
        inner.setPadding(slotInset(),0,slotInset(),0);
        for(int i=0;i<4;i++){
            LinearLayout slot=ui.column();slots[i]=slot;slot.setGravity(Gravity.CENTER);
            slot.setBackground(null);slot.setForeground(null);slot.setDefaultFocusHighlightEnabled(false);
            slot.setOnFocusChangeListener((view,focused)->invalidate());
            String code="tab:"+ui.tabs[i];
            glyphs[i]=new IconView(getContext(),code,ui.ink);
            labels[i]=ui.label(titles[i],11,ui.ink,true,Gravity.CENTER);
            // Keep the text inside the real slot instead of a scrollable
            // single-line layout, including while its ink is being sampled.
            labels[i].setMaxLines(1);
            labels[i].setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            glyphs[i].setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            int maxText=Math.max(ui.dp(10),Math.min(ui.dp(14),Math.round(labels[i].getTextSize())));
            labels[i].setAutoSizeTextTypeUniformWithConfiguration(ui.dp(9),maxText,1,android.util.TypedValue.COMPLEX_UNIT_PX);
            slot.addView(glyphs[i],ui.lp(ui.dp(24),ui.dp(24)));
            LinearLayout.LayoutParams text=ui.lp(-1,ui.dp(18));text.topMargin=ui.dp(1);
            slot.addView(labels[i],text);
            slot.setFocusable(true);slot.setContentDescription(titles[i]);slot.setOnClickListener(v->{
                if(previewPage==null)ui.send(code);
                else{removeCallbacks(confirm);postDelayed(confirm,280);}
            });
            inner.addView(slot,ui.flex(-1));
        }
        addView(inner,new LayoutParams(-1,-1));setClickable(true);
        // The four named children are the accessible actions.
        setImportantForAccessibility(previewPage==null?IMPORTANT_FOR_ACCESSIBILITY_NO:IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }
    void choose(int index,boolean dark){
        if(night!=dark||chosen<0){night=dark;materials();}
        boolean first=chosen<0;
        int accent=night?0xffd2f3ff:0xff003f94,base=night?0xffedf4ff:0xff283954;
        removeCallbacks(confirm);
        ink.palette(base,accent);
        for(int i=0;i<4;i++){
            boolean on=i==index;int color=on?accent:base;
            glyphs[i].ink(color);labels[i].setTextColor(color);slots[i].setSelected(on);
        }
        chosen=index;
        if(first||!ui.motion()){
            if(glide!=null)glide.cancel();
            pos=index;flow=0;invalidate();
        }
        else if(!drag)slide(index);
        requestSample();
    }
    private int slotInset(){return 2*ui.dp(9);}
    float slotWidth(){return Math.max(1,(getWidth()-2*slotInset())/4f);}
    void updatePosition(){invalidate();}
    private void verifyChoice(){
        if(!drag&&chosen>=0&&Math.abs(pos-chosen)>.02f)slide(chosen);
    }
    private void settleDrag(){
        if(!drag||released)return;
        long now=SystemClock.uptimeMillis();
        float damping=(float)Math.exp(-Math.max(0,now-lastMove)/56f);
        lastMove=now;
        flow*=damping;
        if(Math.abs(flow)<.005f)flow=0;
        else postOnAnimation(rest);
        updatePosition();
    }
    @Override protected void dispatchDraw(Canvas canvas){
        if(replay)ink.draw(canvas,lens,sample,shader,veil,water,depth,motion,liveTrack?scene():null);
        else super.dispatchDraw(canvas);
        if(!lens.isEmpty()){
            reflection.draw(canvas,rim,ui.density,.68f+.20f*depth);
            ink.glints(canvas,lens,night,depth,motion,flow,tilt);
        }
        if(!isInTouchMode())for(LinearLayout slot:slots)if(slot.isFocused()){
            float inset=ui.dp(2),radius=ui.dp(27);
            gleam.set(slot.getLeft()+inset,getHeight()*.5f-radius,slot.getRight()-inset,getHeight()*.5f+radius);
            paint.setColor(ui.blue);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(ui.dp(2));
            canvas.drawRoundRect(gleam,radius,radius,paint);
            paint.setStyle(Paint.Style.FILL);
        }
    }
    void slide(int index){
        if(glide!=null&&glide.isRunning()&&glideTo==index)return;
        if(glide!=null)glide.cancel();
        glideTo=index;
        final float from=pos,speed=flow;
        if(!ui.motion()||(Math.abs(pos-index)<.004f&&Math.abs(speed)<.005f)){
            pos=index;flow=0;updatePosition();return;
        }
        final float dist=Math.min(1,Math.abs(index-from));
        glide=ValueAnimator.ofFloat(0,1);glide.setDuration(300);
        glide.setInterpolator(new LinearInterpolator());
        glide.addUpdateListener(v->{
            float t=(float)v.getAnimatedValue();
            float seconds=.300f*t;
            pos=t>=1?index:from+(index-from)*KyantMotion.press(seconds);
            float response=KyantMotion.velocity(seconds);
            float travelling=response-KyantMotion.velocity(seconds-.052f);
            flow=t>=1?0:(1-t)*(speed*(1-response)+Math.signum(index-from)*dist*travelling);
            updatePosition();
        });
        glide.start();
    }
    void press(float goal){
        removeCallbacks(relax);
        if(pressure!=null)pressure.cancel();
        if(!ui.motion()){pulse=scaleX=scaleY=tilt=0;updatePosition();return;}
        final float lean=tilt,start=pulse,x=scaleX,y=scaleY;
        final int duration=goal==1?350:460;
        pressure=ValueAnimator.ofFloat(0,1);pressure.setDuration(duration);
        pressure.setInterpolator(new LinearInterpolator());
        pressure.addUpdateListener(v->{
            float t=(float)v.getAnimatedValue(),seconds=t*duration*.001f;
            pulse=t>=1?goal:start+(goal-start)*KyantMotion.press(seconds);
            scaleX=t>=1?goal:x+(goal-x)*KyantMotion.scaleX(seconds);
            scaleY=t>=1?goal:y+(goal-y)*KyantMotion.scaleY(seconds);
            if(goal==0)tilt=t>=1?0:lean*(1-KyantMotion.press(seconds));
            updatePosition();
        });pressure.start();
    }
    private void liftFinger(){
        // A tap may start and end between frames. Leave time for the spring
        // to rise without delaying either the click or the new page.
        removeCallbacks(relax);
        long delay=98-(SystemClock.uptimeMillis()-pressedAt);
        if(delay>0&&ui.motion())postDelayed(relax,delay);else press(0);
    }
    private float at(float x){return Math.max(0,Math.min(3,(x-slotInset())/slotWidth()-.5f));}
    private void follow(MotionEvent e){
        final long now=e.getEventTime();
        float step=Math.max(1,Math.min(55,now-lastDrag));
        float previousPos=pos;pos=at(e.getX());
        lastDrag=now;lastMove=SystemClock.uptimeMillis();
        if(ui.motion()){
            float velocity=Math.min(1,Math.max(-1,(pos-previousPos)*slotWidth()*1000f/(step*ui.density*970f)));
            flow+=.54f*(velocity-flow);
            tilt=Math.max(-1,Math.min(1,(e.getY()/Math.max(1,getHeight())-.5f)*2));
            removeCallbacks(rest);postOnAnimation(rest);
        }else{flow=tilt=0;}
        int target=Math.round(pos);
        if(hover!=target){hover=target;performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);}
        updatePosition();
    }
    // -1 cancels the rest of this stream, 0 leaves taps with the accessible
    // child, 1 claims a horizontal drag. The vertical bounds also apply on UP.
    static int gesture(float dx,float dy,float y,int height,int slop,int fingers,boolean dragging){
        if(fingers!=1||y<0||y>=height)return -1;
        if(dragging)return 1;
        float x=Math.abs(dx),vertical=Math.abs(dy);
        if(vertical>slop&&vertical>=x)return -1;
        return x>slop?1:0;
    }
    private boolean track(MotionEvent e){
        if(cancelled)return true;
        int action=e.getActionMasked();
        int mode=gesture(e.getX()-down,e.getY()-downY,e.getY(),getHeight(),touchSlop,e.getPointerCount(),drag);
        if(mode<0||action==MotionEvent.ACTION_CANCEL||action==MotionEvent.ACTION_POINTER_DOWN){
            cancelled=true;drag=false;removeCallbacks(rest);removeCallbacks(confirm);
            slide(Math.max(0,chosen));press(0);return true;
        }
        if(mode==0)return false;
        if(!drag&&glide!=null)glide.cancel();
        drag=true;follow(e);
        if(action==MotionEvent.ACTION_UP){
            drag=false;removeCallbacks(rest);liftFinger();
            int to=Math.round(pos);slide(to);
            if(to!=chosen){postDelayed(confirm,490);slots[to].performClick();}
        }
        return true;
    }
    @Override public boolean onInterceptTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            removeCallbacks(confirm);removeCallbacks(rest);
            lastDrag=e.getEventTime();down=e.getX();downY=e.getY();
            drag=cancelled=false;hover=Math.round(at(down));pressedAt=SystemClock.uptimeMillis();press(1);
            if(ui.motion()){
                tilt=Math.max(-1,Math.min(1,downY*2f/Math.max(1,getHeight())-1));
                slide(hover);
            }
        }else if(track(e))return true;
        else if(action==MotionEvent.ACTION_UP){postDelayed(confirm,490);liftFinger();}
        return false;
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN||track(e))return true;
        // The rounded ends outside the children belong to the edge tabs.
        if(action==MotionEvent.ACTION_UP){
            liftFinger();
            if(e.getX()>=0&&e.getX()<getWidth()){
                postDelayed(confirm,490);slots[hover].performClick();
            }else slide(Math.max(0,chosen));
        }
        return true;
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);ink.reset();invalidateOutline();materials();requestSample();
    }
    void materials(){
        // Light varies across the material instead of tracing two hard rims.
        veil=new LinearGradient(0,0,0,Math.max(1,getHeight()),
            night?new int[]{0x67233750,0x431d304a,0x57111c30}
                 :new int[]{0x4ff7fcff,0x29f1f9ff,0x38e1efff},
            new float[]{0,.43f,1},Shader.TileMode.CLAMP);
        // Move the light end of a translucent blue wash across the lens.
        // The same shader sits below both the real labels and their replay.
        water=new LinearGradient(0,0,0,Math.max(1,getHeight()),night
                ?new int[]{0x3a5bbcff,0x333f94f9,0x543664db}
                :new int[]{0x354eb5ff,0x2c378dff,0x49306ff7},
                new float[]{0,.54f,1},Shader.TileMode.CLAMP);
        invalidate();
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        super.onLayout(changed,l,t,r,b);
        if(changed){
            // Insets can move the dock without changing its width or height.
            pending=true;invalidate();
            removeCallbacks(prepareInk);
            if(previewPage==null&&ui.motion())post(prepareInk);
        }
    }
    @Override protected void onAttachedToWindow(){
        super.onAttachedToWindow();pending=true;invalidate();
    }
    private void followDock(){
        int next=Math.round(getTranslationY());
        if(released||next==dockOffset)return;
        dockOffset=next;
        // Unlike a page scroll, moving the lens changes even a linked field.
        pending=true;invalidate();
    }
    int sampleTop(){return getTop()+dockOffset;}
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused||released)return;
        // An interrupted gesture may lose its UP when a dialog takes focus.
        removeCallbacks(rest);removeCallbacks(confirm);removeCallbacks(relax);
        if(glide!=null)glide.cancel();
        if(pressure!=null)pressure.cancel();
        drag=false;cancelled=true;
        pos=Math.max(0,chosen);
        pulse=scaleX=scaleY=tilt=flow=0;
        invalidate();
    }
    private void warmInk(){
        if(!released&&isAttachedToWindow()&&ui.motion())ink.ready(slots,getWidth(),getHeight());
    }
    private GlassPage scene(){return previewPage==null?ui.pageHost:previewPage;}
    void requestSample(){
        // RenderNode references follow their children, even on RenderThread.
        // No animation callback or periodic invalidation is needed at rest.
        if(pending||capturing||released||scene().linked()&&liveTrack)return;
        pending=true;invalidate();
    }
    private void resample(){
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        pad=ui.dp(19);
        int fullW=getWidth()+2*pad,fullH=getHeight()+2*pad;
        float step=Math.max(1.4f,ui.density*1.30f);
        int w=Math.max(2,Math.round(fullW/step)),h=Math.max(2,Math.round(fullH/step));
        if(sample==null||sample.getWidth()!=w||sample.getHeight()!=h){
            sample=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            recorder=new Canvas(sample);
            pixels=new int[w*h];buffer=new int[w*h];
            shader=new BitmapShader(sample,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
            GlassInk.filtered(shader);
        }
        sample.eraseColor(ui.canvasBg);
        if(previewPage==null){ui.getLocationInWindow(origin);origin[0]+=getLeft();origin[1]+=sampleTop();}
        Canvas c=recorder;
        int restore=c.save();
        c.scale(w/(float)fullW,h/(float)fullH);
        c.translate(pad,pad);
        // Capture local content only. The system-edge fade belongs to the
        // final window composition. Capturing it again erases the lower lens.
        try{
            if(previewPage!=null){
                // The preview can be scaled or in another window. Only sample
                // the sibling below this bar, never the editor behind it.
                c.translate(previewPage.getLeft()-getLeft(),previewPage.getTop()-getTop());
                previewPage.draw(c);
            }else{
                sky(c);
                ui.pageHost.getLocationInWindow(dest);
                c.translate(dest[0]-origin[0],dest[1]-origin[1]);ui.pageHost.draw(c);
            }
        }catch(RuntimeException unavailable){
            sample.eraseColor(ui.canvasBg);
            if(!captureWarning){
                captureWarning=true;
                android.util.Log.w("GuankeGlass","Local scene unavailable for optical replay");
            }
        }
        finally{c.restoreToCount(restore);}
        sample.getPixels(pixels,0,w,0,0,w,h);
        GlassField.soften(pixels,buffer,w,h,3,night);
        sample.setPixels(pixels,0,w,0,0,w,h);
        zoom.setScale(fullW/(float)w,fullH/(float)h);
        zoom.postTranslate(-pad,-pad);
        shader.setLocalMatrix(zoom);
    }
    private void sky(Canvas c){
        if(ui.getBackground()==null)return;
        int save=c.save();
        ui.getLocationInWindow(dest);
        c.translate(dest[0]-origin[0],dest[1]-origin[1]);
        ui.getBackground().draw(c);
        c.restoreToCount(save);
    }
    private void fill(Canvas c,RectF box,float radius,int color,Shader s){
        paint.setStyle(Paint.Style.FILL);paint.setColor(color);paint.setShader(s);
        c.drawRoundRect(box,radius,radius,paint);paint.setShader(null);
    }
    private void drawTrack(Canvas c,float radius){
        liveTrack=previewPage==null&&ui.pageHost.drawTrack(c,this,rim,trackLens)
                ||previewPage!=null&&previewPage.drawTrack(c,this,rim,trackLens);
        if(liveTrack){pending=false;return;}
        if(pending||sample==null){
            pending=false;capturing=true;
            try{resample();}finally{capturing=false;}
        }
        if(shader==null){
            fill(c,rim,radius,night?0xe51a2a41:0xe6f3f7ff,null);
            return;
        }
        if(trackLens!=null&&c.isHardwareAccelerated()){
            try{
                Shader optic=trackLens.refract(shader,rim,radius,24f*ui.density,24f*ui.density,0f);
                if(optic!=null){fill(c,rim,radius,Color.WHITE,optic);return;}
            }catch(RuntimeException unsupported){
                trackLens=null;paint.setShader(null);
                android.util.Log.w("GuankeGlass","Using bitmap mesh for the navigation track");
            }
        }
        if(mesh==null)mesh=new float[2*(GlassField.COLS+1)*(GlassField.ROWS+1)];
        GlassField.warp(mesh,rim.centerX(),rim.centerY(),rim.width()*.5f,radius,
            getWidth(),getHeight(),pad,.33f,1f);
        cut.rewind();cut.addRoundRect(rim,radius,radius,Path.Direction.CW);
        int save=c.save();c.clipPath(cut);
        paint.setColor(Color.WHITE);paint.setShader(null);paint.setStyle(Paint.Style.FILL);
        c.drawBitmapMesh(sample,GlassField.COLS,GlassField.ROWS,mesh,0,null,0,paint);
        c.restoreToCount(save);
    }
    private void shadow(Canvas c,float radius){
        // Project the contact shadow outside the chip only. Its soft edge
        // lengthens as the chip lifts. Neither letters nor the centre dim.
        // At maximum lift just 1dp separates the lens from the view edge.
        // Fit both the penumbra and its offset into that space so the parent
        // cannot slice a square corner through a shadow on a long press.
        final float d=shadowUnit(ui.density,Math.min(lens.left,getWidth()-lens.right),
                Math.min(lens.top,getHeight()-lens.bottom));
        if(d<=0)return;
        cut.rewind();cut.addRoundRect(lens,radius,radius,Path.Direction.CW);
        int save=c.save();c.clipOutPath(cut);
        for(int i=1;i<=4;i++){
            float spread=d*i*(.50f+.48f*depth);
            gleam.set(lens);gleam.inset(-spread,-spread);
            gleam.offset(-flow*d*.68f,d*(.42f+1.5f*depth));
            int alpha=(int)((5-i)*(night?6.2f:3.5f)*depth);
            fill(c,gleam,radius+spread,NativeUI.alpha(night?0xff030817:0xff344569,alpha),null);
        }
        c.restoreToCount(save);
    }
    static float shadowUnit(float density,float horizontal,float vertical){
        // Peak spread is 3.92 units, with at most 0.68x / 1.92y offset.
        return Math.max(0f,Math.min(density,Math.min((horizontal-1f)/4.6f,(vertical-1f)/5.84f)));
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        replay=false;lens.setEmpty();
        if(released||veil==null||chosen<0)return;
        final float d=ui.density,w=getWidth(),h=getHeight();
        boolean animate=ui.motion();
        depth=animate?Math.min(1f,Math.max(0f,pulse)):0;
        motion=animate?Math.min(1f,Math.abs(flow)):0;
        float width=w-2*ui.dp(9);
        if(width<=0||h<=0)return;
        float scale=1f+16f*d*depth/width;
        float side=(w-width*scale)*.5f;
        float rise=(h-64f*d*scale)*.5f;
        float dx=animate?Math.min(4*d,Math.max(0,side))*Math.max(-1,Math.min(1,flow)):0;
        float dy=Math.min(4*d,Math.max(0,rise))*depth*tilt;
        rim.set(side+dx,rise+dy,w-side+dx,h-rise+dy);
        float r=.5f*rim.height();
        drawTrack(c,r);
        fill(c,rim,r,Color.WHITE,veil);

        float spacing=slotWidth(),cx=slotInset()+(pos+.5f)*spacing;
        float stretch=78f/56f-1f;
        float sx=animate?(1+stretch*scaleX)/(1-KyantMotion.clamp(flow*.75f)):1;
        float sy=animate?(1+stretch*scaleY)*(1-KyantMotion.clamp(flow*.25f)):1;
        // Preserve the icon centre. Only constrain the spring beyond the
        // drawable area, including on a fast swipe into the first/last slot.
        // Reserve the two-character label and the 24 dp glyph inside the
        // rounded cap, including the 1.2x selected replay. Never cover the
        // next label at peak horizontal velocity on a narrow device.
        float room=26.5f*d*(1+.2f*depth);
        float limit=Math.min(Math.min(cx,w-cx)-.35f*d,spacing-15*d);
        float halfWidth=Math.min(Math.max(room,.5f*spacing*sx),Math.max(1,limit));
        float halfHeight=Math.min(Math.max(room,28*d*sy),h*.5f-.35f*d);
        float cy=h*.5f;
        lens.set(cx-halfWidth,cy-halfHeight,cx+halfWidth,cy+halfHeight);
        if(lens.isEmpty())return;
        float radius=Math.min(halfWidth,halfHeight);
        boolean moving=depth>.003f||Math.abs(scaleX)+Math.abs(scaleY)>.006f||drag||Math.abs(pos-chosen)>.006f;
        replay=moving&&animate&&(liveTrack||sample!=null&&shader!=null)&&ink.ready(slots,getWidth(),getHeight());
        tintMotion.setTranslate(0,h*(.34f*depth+.10f*motion));
        water.setLocalMatrix(tintMotion);
        if(depth>.004f)shadow(c,radius);
        if(!replay)fill(c,lens,radius,Color.WHITE,water);
    }
    void release(){
        if(previewPage==null)animate().setUpdateListener(null);
        released=true;removeCallbacks(prepareInk);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        removeCallbacks(rest);removeCallbacks(confirm);removeCallbacks(relax);if(previewPage==null)ui.pageHost.release();
        trackLens=null;ink.release();shader=null;sample=null;recorder=null;replay=false;
        mesh=null;pixels=buffer=null;
    }
}
