package app.guanke.campus;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.view.*;
import android.view.animation.*;
import android.widget.*;

/** The dock samples only our local views, never a school page. It reuses a
 * reduced resolution strip, and moves its tinted lens on the render thread. */
final class GlassBar extends FrameLayout {
    final NativeUI ui;
    final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    final RectF rim=new RectF(),lens=new RectF();
    final Matrix zoom=new Matrix();
    GlassMaterial.Optics optics;
    final RectF gleam=new RectF();
    LinearGradient water,lightRay;
    RadialGradient caustic;
    float stretch,previousPos,highlight;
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
            boolean on=i==index;int color=night?(on?0xfff4faff:0xffd4e7fe):(on?0xff063b82:0xff304660);
            glyphs[i].ink(color);labels[i].setTextColor(color);slots[i].setSelected(on);
            if(i==index&&chosen!=index&&!first&&ui.motion()){
                glyphs[i].animate().cancel();glyphs[i].setScaleX(.78f);glyphs[i].setScaleY(.78f);
                glyphs[i].animate().scaleX(1f).scaleY(1f).setInterpolator(new OvershootInterpolator(2)).setDuration(340).start();
            }
        }
        chosen=index;
        if(first||!ui.motion()){pos=index;invalidate();}
        else slide(index);
        requestSample();
    }
    float slotWidth(){return Math.max(1,(getWidth()-ui.dp(18))/4f);}
    void slide(int index){
        if(glide!=null)glide.cancel();
        if(!ui.motion()||Math.abs(pos-index)<.001f){pos=index;invalidate();return;}
        glide=ValueAnimator.ofFloat(pos,index);glide.setDuration(305);
        glide.setInterpolator(new OvershootInterpolator(.68f));
        glide.addUpdateListener(v->{pos=(float)v.getAnimatedValue();stretch=.34f*(float)Math.sin(v.getAnimatedFraction()*Math.PI);invalidate();});glide.start();
    }
    void press(float goal){
        if(!ui.motion())return;
        if(pressure!=null)pressure.cancel();
        pressure=ValueAnimator.ofFloat(pulse,goal);pressure.setDuration(goal==1?123:310);
        pressure.setInterpolator(goal==1?ui.settle:new OvershootInterpolator(1));
        pressure.addUpdateListener(v->{pulse=(float)v.getAnimatedValue();invalidate();});pressure.start();
    }
    @Override public boolean onInterceptTouchEvent(MotionEvent e){
        float x=e.getX();
        switch(e.getActionMasked()){
            case MotionEvent.ACTION_DOWN:down=x;drag=false;press(1);break;
            case MotionEvent.ACTION_MOVE:
                if(Math.abs(x-down)>ui.dp(9)){
                    if(glide!=null)glide.cancel();drag=true;return true;
                }break;
            case MotionEvent.ACTION_UP:case MotionEvent.ACTION_CANCEL:press(0);break;
        }
        return false;
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        if(!drag)return super.onTouchEvent(e);
        previousPos=pos;pos=Math.max(0,Math.min(3,(e.getX()-ui.dp(9))/slotWidth()-.5f));stretch=Math.min(.25f,Math.abs(previousPos-pos)*.95f);invalidate();
        int act=e.getActionMasked();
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
        veil=new LinearGradient(0,0,0,h,night?0xa6284265:0x8affffff,night?0xb811213d:0x68eaf6ff,Shader.TileMode.CLAMP);
        shine=new LinearGradient(0,0,Math.max(1,getWidth()),h,new int[]{0xffffffff,0x2c87bbeb,0xbaffffff,0x477493c5,0xeaffffff},null,Shader.TileMode.CLAMP);
        water=new LinearGradient(0,0,0,h,night?new int[]{0xbc83c9ff,0xba2154a3,0xad23568e,0xa283ddeb}:
          new int[]{0xe6ffffff,0xac96d3ff,0x9e72afff,0xe9d9fcff},new float[]{0,.31f,.76f,1},Shader.TileMode.CLAMP);
        lightRay=new LinearGradient(0,0,0,h,new int[]{0x9cffffff,0x12ffffff,0x05123464,0x39ffffff},new float[]{0,.37f,.74f,1},Shader.TileMode.CLAMP);
        caustic=new RadialGradient(0,0,h*.68f,night?0xa497ecff:0xeeffffff,0x01ffffff,Shader.TileMode.CLAMP);
        invalidate();
    }
    void requestSample(){
        if(!pending&&!released){pending=true;postOnAnimationDelayed(refresh,32);}
    }
    void resample(){
        pending=false;
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        int w=Math.max(2,getWidth()/9),h=Math.max(2,getHeight()/9);
        if(sample==null||sample.getWidth()!=w||sample.getHeight()!=h){
            sample=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            shader=new BitmapShader(sample,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        }
        sample.eraseColor(ui.canvasBg);Canvas c=new Canvas(sample);
        getLocationInWindow(origin);ui.pageHost.getLocationInWindow(dest);
        c.scale(w/(float)getWidth(),h/(float)getHeight());c.translate(dest[0]-origin[0],dest[1]-origin[1]);
        try{
            if(ui.getBackground()!=null)ui.getBackground().draw(c);
            ui.pageHost.draw(c);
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
        rim.set(2*d,10*d,w-2*d,h-2*d);
        fill(c,rim,r,night?0x30142135:0x14204172,null);
        rim.inset(1.3f*d,1.2f*d);fill(c,rim,r,night?0x4811223d:0x142d5e94,null);
        rim.set(3*d,7*d,w-3*d,h-7*d);
        refraction(c,rim,r,1.018f,246);
        fill(c,rim,r,Color.WHITE,veil);fill(c,rim,r,Color.WHITE,lightRay);
        outline(c,rim,r,d*1.55f,night?165:252);
        gleam.set(rim);gleam.inset(2*d,2*d);
        outline(c,gleam,r,d*.8f,night?44:138);
        float a=slotWidth(),cx=9*d+(pos+.5f)*a;
        float wide=a*(.47f+stretch*.44f)+3*d*pulse;
        float top=d*(12-5.6f*pulse+5*stretch);
        lens.set(Math.max(3*d,cx-wide),top,Math.min(w-3*d,cx+wide),h-top);
        gleam.set(lens);gleam.offset(0,1.65f*d);
        fill(c,gleam,r,night?0x51152b55:0x2b306497,null);
        refraction(c,lens,r,1.16f+.11f*pulse,246);
        fill(c,lens,r,Color.WHITE,water);
        glint.setTranslate(lens.left+14*d+pulse*8*d,lens.top-12*d);caustic.setLocalMatrix(glint);
        fill(c,lens,r,0xcaffffff,caustic);
        outline(c,lens,r,d*1.55f,night?190:254);
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeWidth(1.55f*d);paint.setColor(night?0xbeddefff:0xfaffffff);
        float arc=lens.height()-4*d;
        c.drawArc(lens.left+2*d,lens.top+2*d,lens.left+2*d+arc,lens.bottom-2*d,183,76,false,paint);
        paint.setColor(night?0x988ad1ff:0xe9f0fcff);
        c.drawArc(lens.right-arc-2*d,lens.top+2*d,lens.right-2*d,lens.bottom-2*d,15,61,false,paint);
    }
    void release(){
        released=true;removeCallbacks(refresh);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        optics=null;shader=null;sample=null;
    }
}
