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
    final GlassMaterial.EdgeFade edgeFade;
    final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    final RectF rim=new RectF(),lens=new RectF();
    final Matrix zoom=new Matrix();
    private KyantLens trackLens;
    private final GlassInk ink;
    private final Matrix tintMotion=new Matrix(),lowerLight=new Matrix();
    private boolean replay,captureWarning,liveTrack,capturing;
    private float depth,motion;
    final RectF gleam=new RectF();
    final Path cut=new Path();
    float[] mesh;
    int pad;
    private int[] pixels,buffer;
    private Canvas recorder;
    private long lastDrag,lastMove;
    private float flow,velocity;
    private final Runnable prepareInk=this::warmInk;
    private final Runnable rest=this::settleDrag;
    private final Runnable confirm=this::verifyChoice;
    LinearGradient water;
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
    LinearGradient veil,shine;
    GlassBar(NativeUI app){
        super(app.getContext());ui=app;setClipChildren(false);setWillNotDraw(false);
        edgeFade=new GlassMaterial.EdgeFade(ui);
        trackLens=KyantLens.create();ink=new GlassInk(ui.density);
        setOutlineProvider(new ViewOutlineProvider(){
            @Override public void getOutline(View v,Outline out){
                int d=ui.dp(3),y=ui.dp(7);
                if(v.getHeight()<=y*2||v.getWidth()<=d*2)out.setEmpty();
                else{out.setRoundRect(d,y,v.getWidth()-d,v.getHeight()-y,(v.getHeight()-y*2)/2f);out.setAlpha(.32f);}
            }
        });
        setElevation(ui.dp(6));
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
        int accent=night?0xffc6e8ff:0xff0054bb,base=night?0xffedf4ff:0xff303a48;
        removeCallbacks(confirm);
        ink.palette(base,accent);
        for(int i=0;i<4;i++){
            boolean on=i==index;int color=on?accent:base;
            glyphs[i].ink(color);labels[i].setTextColor(color);slots[i].setSelected(on);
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
        if(replay)ink.draw(canvas,lens,sample,shader,veil,water,depth,motion,liveTrack?ui.pageHost:null);
        else super.dispatchDraw(canvas);
        if(!lens.isEmpty()&&equator!=null)highlights(canvas);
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
            velocity=Math.min(1,Math.max(-1,(pos-previousPos)*slotWidth()*1000f/(step*ui.density*970f)));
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
                if(ui.motion()){
                    tilt=Math.max(-1,Math.min(1,e.getY()*2f/Math.max(1,getHeight())-1));
                    slide(hover);
                }
                break;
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
        float h=Math.max(getHeight(),1),w=Math.max(getWidth(),1);
        // A restrained neutral wash lets the hue of the real content pass.
        // Only the base has a permanent frost. The lifted selection clears.
        veil=new LinearGradient(0,0,0,h,
            night?new int[]{0x43223047,0x50121b2c,0x43142136}:
                  new int[]{0x51ffffff,0x42ffffff,0x3bffffff},
            new float[]{0,.52f,1},Shader.TileMode.CLAMP);
        water=new LinearGradient(0,0,0,h*2,
            night?new int[]{0x36f0f7ff,0x28e2f2ff,0x117cbcff,0x069cd9ff}:
                  new int[]{0x6dffffff,0x46ffffff,0x28ffffff,0x12ffffff},
            new float[]{0,.45f,.69f,1},Shader.TileMode.CLAMP);
        shine=new LinearGradient(w*.04f,0,w*.96f,h,
            new int[]{0xe5ffffff,0x25f6fbff,0x0affffff,0x31fbfeff,0xbaf6fbff},
            null,Shader.TileMode.CLAMP);
        equator=new LinearGradient(0,h*.02f,h*.17f,h*.93f,
            new int[]{0xe9ffffff,0x29effaff,0x06ffffff,0x32d6f0fe,0xdbffffff},
            new float[]{0,.18f,.50f,.78f,1},Shader.TileMode.CLAMP);
        caustic=new RadialGradient(0,0,h*.37f,0xeeffffff,0x00ffffff,Shader.TileMode.CLAMP);
        pool=new RadialGradient(0,0,h*.30f,0xebceefff,0x00bdecff,Shader.TileMode.CLAMP);
        invalidate();
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        super.onLayout(changed,l,t,r,b);
        if(changed){
            // Insets can move the dock without changing its width or height.
            pending=true;invalidate();
            removeCallbacks(prepareInk);
            if(ui.motion())post(prepareInk);
        }
    }
    @Override protected void onAttachedToWindow(){
        super.onAttachedToWindow();pending=true;invalidate();
    }
    private void warmInk(){
        if(!released&&isAttachedToWindow()&&ui.motion())ink.ready(slots,getWidth(),getHeight());
    }
    void requestSample(){
        // RenderNode references follow their children, even on RenderThread.
        // No animation callback or periodic invalidation is needed at rest.
        if(pending||capturing||released||ui.pageHost.linked())return;
        pending=true;invalidate();
    }
    private void resample(){
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        pad=ui.dp(19);
        int fullW=getWidth()+2*pad,fullH=getHeight()+2*pad;
        float step=Math.max(2f,ui.density*1.86f);
        int w=Math.max(2,Math.round(fullW/step)),h=Math.max(2,Math.round(fullH/step));
        if(sample==null||sample.getWidth()!=w||sample.getHeight()!=h){
            sample=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            recorder=new Canvas(sample);
            pixels=new int[w*h];buffer=new int[w*h];
            shader=new BitmapShader(sample,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
            GlassInk.filtered(shader);
        }
        sample.eraseColor(ui.canvasBg);
        // Match final dock coordinates even if a sheet is fading out.
        ui.getLocationInWindow(origin);origin[0]+=getLeft();origin[1]+=getTop();
        Canvas c=recorder;
        int restore=c.save();
        c.scale(w/(float)fullW,h/(float)fullH);
        c.translate(pad,pad);
        // Capture local content only. The system-edge fade belongs to the
        // final window composition. Capturing it again erases the lower lens.
        try{
            sky(c);
            ui.pageHost.getLocationInWindow(dest);
            c.translate(dest[0]-origin[0],dest[1]-origin[1]);ui.pageHost.draw(c);
        }catch(RuntimeException unavailable){
            sample.eraseColor(ui.canvasBg);
            if(!captureWarning){
                captureWarning=true;
                android.util.Log.w("GuankeGlass","Local scene unavailable for optical replay");
            }
        }
        finally{c.restoreToCount(restore);}
        sample.getPixels(pixels,0,w,0,0,w,h);
        GlassField.soften(pixels,buffer,w,h,4,night);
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
    private void highlight(Canvas c,RectF box,float radius,float width,Shader s,int alpha){
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(width);
        paint.setShader(s);paint.setAlpha(alpha);
        c.drawRoundRect(box,radius,radius,paint);paint.setShader(null);
    }
    private void drawTrack(Canvas c,float radius){
        liveTrack=ui.pageHost.drawTrack(c,this,rim,trackLens);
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
                Shader optic=trackLens.refract(shader,rim,radius,8f*ui.density,12f*ui.density,0f);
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
        final float d=ui.density;
        cut.rewind();cut.addRoundRect(lens,radius,radius,Path.Direction.CW);
        int save=c.save();c.clipOutPath(cut);
        for(int i=1;i<=4;i++){
            float spread=d*i*(.50f+.48f*depth);
            gleam.set(lens);gleam.inset(-spread,-spread);
            gleam.offset(-flow*d*.68f,d*(.42f+1.5f*depth));
            int alpha=(int)((5-i)*(night?3.1f:1.75f)*(1+depth));
            fill(c,gleam,radius+spread,NativeUI.alpha(night?0xff030817:0xff344569,alpha),null);
        }
        c.restoreToCount(save);
    }
    private void highlights(Canvas c){
        final float d=ui.density,radius=.5f*Math.min(lens.width(),lens.height());
        // Soft corner reflections replace the old pair of solid bevel lines.
        highlight(c,lens,radius,Math.max(1,d*.5f),equator,
            (int)((night?48:73)+depth*93));
        if(depth<.015f)return;
        float x=.18f+.42f*finger+.16f*flow;
        glint.setTranslate(lens.left+lens.width()*x,lens.top-3*d);
        caustic.setLocalMatrix(glint);
        lowerLight.setTranslate(lens.right-lens.width()*x,lens.bottom+4*d);
        pool.setLocalMatrix(lowerLight);
        highlight(c,lens,radius,d*(.6f+.45f*depth),caustic,(int)(depth*201));
        highlight(c,lens,radius,d*(.55f+.40f*depth),pool,(int)(depth*183));
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        replay=false;lens.setEmpty();
        if(released||veil==null||chosen<0)return;
        float d=ui.density,w=getWidth(),h=getHeight();
        depth=Math.min(1f,Math.max(0f,pulse));
        motion=Math.min(1f,Math.abs(flow));
        // The carrier responds to contact too, on a smaller scale than the
        // clear lens. Leave all accessibility bounds and hit boxes in place.
        float side=d*(3f-2.45f*depth),rise=d*(7f-1.85f*depth);
        float drift=.42f*d*flow;
        rim.set(side+drift,rise,w-side+drift,h-rise);
        if(rim.isEmpty())return;
        float r=.5f*rim.height();
        drawTrack(c,r);
        fill(c,rim,r,Color.WHITE,veil);
        highlight(c,rim,r,Math.max(1f,d*.52f),shine,night?88:146);

        float spacing=slotWidth(),cx=ui.dp(9)+(pos+.5f)*spacing;
        float halfWidth=Math.min(w*.49f,spacing*(.47f+stretch*.44f)+7.8f*d*depth);
        float halfHeight=Math.min(h*.48f,d*(27f+10.8f*depth-10f*stretch));
        float cy=h*.5f+depth*d*(tilt*.98f-1.04f);
        cx=Math.max(halfWidth+.55f*d,Math.min(w-halfWidth-.55f*d,cx));
        cy=Math.max(halfHeight+.55f*d,Math.min(h-halfHeight-.55f*d,cy));
        lens.set(cx-halfWidth,cy-halfHeight,cx+halfWidth,cy+halfHeight);
        if(lens.isEmpty())return;
        float radius=Math.min(halfWidth,halfHeight);
        boolean moving=depth>.006f||Math.abs(stretch)>.004f||drag||Math.abs(pos-chosen)>.009f;
        replay=moving&&ui.motion()&&(liveTrack||sample!=null&&shader!=null)&&ink.ready(slots,getWidth(),getHeight());
        tintMotion.setTranslate(0,-h*depth);
        water.setLocalMatrix(tintMotion);
        shadow(c,radius);
        if(!replay)fill(c,lens,radius,Color.WHITE,water);
    }
    void release(){
        released=true;removeCallbacks(prepareInk);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        removeCallbacks(rest);removeCallbacks(confirm);ui.pageHost.release();
        trackLens=null;ink.release();shader=null;sample=null;recorder=null;replay=false;
        mesh=null;pixels=buffer=null;
    }
}
