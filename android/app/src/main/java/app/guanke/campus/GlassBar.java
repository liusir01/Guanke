package app.guanke.campus;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.view.*;
import android.view.animation.*;
import android.widget.*;

/** The dock samples only our local views, never a school page. It reuses a
 * low resolution strip. Motion uses only cached shaders, geometry and view transforms. */
final class GlassBar extends FrameLayout {
    final NativeUI ui;
    final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    final RectF rim=new RectF(),lens=new RectF();
    final Matrix zoom=new Matrix();
    GlassMaterial.Optics optics,crystal;
    private final GlassInk ink;
    private final Matrix lowerLight=new Matrix();
    final RectF gleam=new RectF();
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
        int accent=night?0xffb9e3ff:0xff004cae,base=night?0xffeff4ff:0xff283d56;
        ink.palette(base,accent);
        for(int i=0;i<4;i++){
            boolean on=i==index;int color=on?accent:base;
            glyphs[i].ink(color);labels[i].setTextColor(color);slots[i].setSelected(on);
            // During a drag GlassInk magnifies the real glyphs in one optical field.
        }
        chosen=index;
        if(first||!ui.motion()){pos=index;invalidate();}
        else if(!drag)slide(index);
        requestSample();
    }
    float slotWidth(){return Math.max(1,(getWidth()-ui.dp(18))/4f);}
    void updatePosition(){invalidate();}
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
        if(!ui.motion()||Math.abs(pos-index)<.004f){pos=index;stretch=0;updatePosition();return;}
        final float from=pos,amount=Math.min(1,Math.abs(index-from));
        glide=ValueAnimator.ofFloat(0,1);glide.setDuration(360);
        glide.setInterpolator(new LinearInterpolator());
        glide.addUpdateListener(v->{
            float t=(float)v.getAnimatedValue();
            float damp=(float)(Math.exp(-7.3*t)*(Math.cos(6.6*t)+1.10*Math.sin(6.6*t)));
            pos=t>=1?index:from+(index-from)*(1-damp);
            stretch=amount*(float)Math.sin(t*Math.PI)*.39f*(1-t);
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
        previousPos=pos;pos=at(e.getX());
        finger=Math.max(.06f,Math.min(.94f,(e.getX()-9*ui.density-pos*slotWidth())/slotWidth()));
        stretch=Math.min(.26f,Math.abs(previousPos-pos)*1.2f);
        tilt=Math.max(-1,Math.min(1,(e.getY()/Math.max(1,getHeight())-.5f)*2));
        int target=Math.round(pos);
        if(hover!=target){hover=target;performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);}
        updatePosition();
    }
    @Override public boolean onInterceptTouchEvent(MotionEvent e){
        float x=e.getX();
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:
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
            drag=false;stretch=0;press(0);
            int to=act==MotionEvent.ACTION_UP?Math.round(pos):Math.max(0,chosen);
            slide(to);if(to!=chosen)slots[to].performClick();
        }
        return true;
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);ink.reset();invalidateOutline();materials();requestSample();
    }
    void materials(){
        float h=Math.max(getHeight(),1);
        float w=Math.max(getWidth(),1);
        veil=new LinearGradient(0,0,w*.06f,h,night?new int[]{0x8c3b5774,0x8f182a43,0x9223344c}:
            new int[]{0x9bffffff,0x66f5faff,0x6ff0f7ff},new float[]{0,.53f,1},Shader.TileMode.CLAMP);
        shine=new LinearGradient(w*.04f,0,w*.96f,h,new int[]{0xf5ffffff,0x47ffffff,0x97ffffff,0x24ffffff,0xecffffff},null,Shader.TileMode.CLAMP);
        water=new LinearGradient(0,h*.08f,h*.12f,h*.90f,night?new int[]{0x8581b4e8,0x652c649e,0x604584bf}:
            new int[]{0xfaffffff,0x82dfefff,0xaff4faff},new float[]{0,.58f,1},Shader.TileMode.CLAMP);
        lightRay=new LinearGradient(0,0,0,h,new int[]{0x88ffffff,0x01ffffff,0x0a34517a,0x53ffffff},new float[]{0,.32f,.78f,1},Shader.TileMode.CLAMP);
        caustic=new RadialGradient(0,0,h*.61f,night?0xae9edaff:0xe8ffffff,0x00ffffff,Shader.TileMode.CLAMP);
        pool=new RadialGradient(0,0,h*.56f,night?0x8161ddff:0xc6edffff,0x002090ef,Shader.TileMode.CLAMP);
        equator=new LinearGradient(0,h*.11f,0,h*.92f,new int[]{0xfffaffff,0x59e4f7ff,0x246bafe6,0xb1d2f7ff,0xf8ffffff},new float[]{0,.15f,.58f,.90f,1},Shader.TileMode.CLAMP);
        invalidate();
    }
    void requestSample(){
        if(!pending&&!released){pending=true;postOnAnimationDelayed(refresh,32);}
    }
    void resample(){
        pending=false;
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        int w=Math.max(2,getWidth()/4),h=Math.max(2,getHeight()/4);
        if(sample==null||sample.getWidth()!=w||sample.getHeight()!=h){
            sample=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            shader=new BitmapShader(sample,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        }
        sample.eraseColor(ui.canvasBg);Canvas c=new Canvas(sample);
        getLocationInWindow(origin);
        c.scale(w/(float)getWidth(),h/(float)getHeight());
        try{
            if(ui.getBackground()!=null){
                int save=c.save();ui.getLocationInWindow(dest);
                c.translate(dest[0]-origin[0],dest[1]-origin[1]);ui.getBackground().draw(c);c.restoreToCount(save);
            }
            ui.pageHost.getLocationInWindow(dest);
            c.translate(dest[0]-origin[0],dest[1]-origin[1]);ui.pageHost.draw(c);
        }catch(RuntimeException ignored){sample.eraseColor(ui.canvasBg);}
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
        if(shader==null)return;
        zoom.setScale(getWidth()/(float)sample.getWidth(),getHeight()/(float)sample.getHeight());
        zoom.postScale(factor,factor,box.centerX(),box.centerY());shader.setLocalMatrix(zoom);
        Shader effect=shader;
        GlassMaterial.Optics glass=box==lens?crystal:optics;
        if(glass!=null&&c.isHardwareAccelerated()){
            try{effect=glass.warp(shader,box,ui.density,box==lens?1.22f+pulse*.65f:.84f);}
            catch(RuntimeException unavailable){optics=crystal=null;effect=shader;}
        }
        fill(c,box,radius,NativeUI.alpha(Color.WHITE,alpha),effect);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        float d=ui.density,r=32*d,w=getWidth(),h=getHeight();
        rim.set(3*d,7*d,w-3*d,h-7*d);
        refraction(c,rim,r,1.035f,248);
        fill(c,rim,r,Color.WHITE,veil);fill(c,rim,r,Color.WHITE,lightRay);
        outline(c,rim,r,d*.94f,night?135:233);
        float a=slotWidth(),cx=9*d+(pos+.5f)*a;
        float wide=a*(.492f+stretch*.63f)+4.9f*d*pulse;
        float top=d*(11.5f-8.8f*pulse+6.5f*stretch);
        float shift=tilt*2.2f*d;
        lens.set(Math.max(1.3f*d,cx-wide),Math.max(.9f*d,top+shift),Math.min(w-1.3f*d,cx+wide),Math.min(h-.9f*d,h-top+shift));
        float radius=Math.min(lens.height(),lens.width())*.5f;
        gleam.set(lens);gleam.offset(0,d*(.9f+1.65f*pulse));
        fill(c,gleam,radius,night?0x31071622:0x16446988,null);
        refraction(c,lens,radius,1.12f+.18f*pulse,251);
        fill(c,lens,radius,NativeUI.alpha(Color.WHITE,(int)(251-76*pulse)),water);
        float light=0.22f+(.11f+finger*.46f)*pulse;
        glint.setTranslate(lens.left+lens.width()*light,lens.top-3*d);caustic.setLocalMatrix(glint);
        fill(c,lens,radius,night?0x66ffffff:0xacffffff,caustic);
        lowerLight.setTranslate(lens.right-lens.width()*(light+.04f),lens.bottom+8*d);pool.setLocalMatrix(lowerLight);
        fill(c,lens,radius,night?0x66ffffff:0xaaffffff,pool);
        paint.setShader(equator);paint.setStyle(Paint.Style.STROKE);
        paint.setAlpha(Math.min(255,(night?150:208)+(int)(pulse*42)));
        paint.setStrokeWidth(d*(1.18f+.74f*pulse));
        c.drawRoundRect(lens,radius,radius,paint);paint.setShader(null);
    }
    void release(){
        released=true;removeCallbacks(refresh);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        optics=crystal=null;ink.reset();shader=null;sample=null;
    }
}
