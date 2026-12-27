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
    GlassMaterial.Optics optics;
    final RectF gleam=new RectF();
    LinearGradient water,lightRay;
    RadialGradient caustic;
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
        optics=GlassMaterial.create();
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
        for(int i=0;i<4;i++){
            boolean on=i==index;int color=night?(on?0xffaadcff:0xffe0e8f5):(on?0xff005ac5:0xff354761);
            glyphs[i].ink(color);labels[i].setTextColor(color);slots[i].setSelected(on);
            if(i==index&&chosen!=index&&!first&&ui.motion()){
                glyphs[i].animate().cancel();glyphs[i].setScaleX(.78f);glyphs[i].setScaleY(.78f);
                glyphs[i].animate().scaleX(1f).scaleY(1f).setInterpolator(new OvershootInterpolator(2)).setDuration(340).start();
            }
        }
        chosen=index;
        if(first||!ui.motion()){pos=index;invalidate();}
        else if(!drag)slide(index);
        requestSample();
    }
    float slotWidth(){return Math.max(1,(getWidth()-ui.dp(18))/4f);}
    void updatePosition(){
        for(int i=0;i<4;i++){
            float near=Math.max(0,1-Math.abs(pos-i)*1.3f);
            float k=1+near*(.13f*pulse+.055f*stretch);
            slots[i].setScaleX(k);slots[i].setScaleY(k);
            slots[i].setTranslationY(-near*pulse*ui.density*1.6f);
        }
        invalidate();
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
                down=x;drag=false;hover=Math.round(at(x));press(1);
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
        super.onSizeChanged(w,h,ow,oh);materials();requestSample();
    }
    void materials(){
        float h=Math.max(getHeight(),1);
        veil=new LinearGradient(0,0,0,h,night?0xb7263851:0x8bffffff,night?0xac101e36:0x75f9faff,Shader.TileMode.CLAMP);
        shine=new LinearGradient(0,0,Math.max(1,getWidth()),h,new int[]{0xeaffffff,0x28ffffff,0x86ffffff,0x12ffffff,0xcdffffff},null,Shader.TileMode.CLAMP);
        water=new LinearGradient(0,0,0,h,night?new int[]{0x5a9bcdff,0x22283b58,0x4d789dd0}:
          new int[]{0xb9ffffff,0x70f3fbff,0x9fffffff},new float[]{0,.54f,1},Shader.TileMode.CLAMP);
        lightRay=new LinearGradient(0,0,0,h,new int[]{0x56ffffff,0x02ffffff,0x0b34517a,0x32ffffff},new float[]{0,.28f,.83f,1},Shader.TileMode.CLAMP);
        caustic=new RadialGradient(0,0,h*.67f,night?0x749fcdfc:0x8cffffff,0x00ffffff,Shader.TileMode.CLAMP);
        invalidate();
    }
    void requestSample(){
        if(!pending&&!released){pending=true;postOnAnimationDelayed(refresh,32);}
    }
    void resample(){
        pending=false;
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        int w=Math.max(2,getWidth()/6),h=Math.max(2,getHeight()/6);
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
        if(optics!=null&&c.isHardwareAccelerated()){
            try{effect=optics.warp(shader,box,ui.density,box==lens?1.35f+pulse*.4f:.9f);}
            catch(RuntimeException unsupported){optics=null;effect=shader;}
        }
        fill(c,box,radius,NativeUI.alpha(Color.WHITE,alpha),effect);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        float d=ui.density,r=32*d,w=getWidth(),h=getHeight();
        rim.set(3*d,7*d,w-3*d,h-7*d);
        gleam.set(rim);gleam.offset(0,2.3f*d);gleam.inset(-d,-d);
        fill(c,gleam,r+d,night?0x26101a30:0x0d263b67,null);
        refraction(c,rim,r,1.038f,245);
        fill(c,rim,r,Color.WHITE,veil);fill(c,rim,r,Color.WHITE,lightRay);
        outline(c,rim,r,d*.92f,night?105:202);
        float a=slotWidth(),cx=9*d+(pos+.5f)*a;
        float wide=a*(.478f+stretch*.64f)+4*d*pulse;
        float top=d*(11.8f-7.3f*pulse+6*stretch);
        float shift=tilt*3*d;
        lens.set(Math.max(1.6f*d,cx-wide),top+shift,Math.min(w-1.6f*d,cx+wide),h-top+shift);
        float radius=lens.height()*.5f;
        gleam.set(lens);gleam.offset(0,d*(1.1f+1.5f*pulse));
        fill(c,gleam,radius,night?0x1d071622:0x10456988,null);
        refraction(c,lens,radius,1.15f+.19f*pulse,244);
        fill(c,lens,radius,Color.WHITE,water);
        glint.setTranslate(lens.left+17*d+pulse*8*d,lens.top-8*d);caustic.setLocalMatrix(glint);
        fill(c,lens,radius,night?0x42ffffff:0x8affffff,caustic);
        outline(c,lens,radius,d*(.85f+.65f*pulse),night?130:228);
    }
    void release(){
        released=true;removeCallbacks(refresh);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        optics=null;shader=null;sample=null;
    }
}
