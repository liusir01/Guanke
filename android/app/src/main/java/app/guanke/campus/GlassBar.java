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
    final Path contour=new Path();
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
            boolean on=i==index;int color=on?ui.blue:ui.muted;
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
        glide.addUpdateListener(v->{pos=(float)v.getAnimatedValue();invalidate();});glide.start();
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
        pos=Math.max(0,Math.min(3,(e.getX()-ui.dp(9))/slotWidth()-.5f));invalidate();
        int act=e.getActionMasked();
        if(act==MotionEvent.ACTION_UP||act==MotionEvent.ACTION_CANCEL){
            drag=false;press(0);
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
        veil=new LinearGradient(0,0,0,h,night?0xe725344b:0xdcffffff,night?0xcc142038:0xbbeaf1ff,Shader.TileMode.CLAMP);
        shine=new LinearGradient(0,0,getWidth(),h,new int[]{0xffffffff,0x44c5daff,0xeaffffff,0x7fb7ddff},null,Shader.TileMode.CLAMP);
        invalidate();
    }
    void requestSample(){
        if(!pending&&!released){pending=true;postOnAnimationDelayed(refresh,52);}
    }
    void resample(){
        pending=false;
        if(released||!isAttachedToWindow()||getWidth()<6||getHeight()<6)return;
        int w=Math.max(2,getWidth()/14),h=Math.max(2,getHeight()/14);
        if(sample==null||sample.getWidth()!=w||sample.getHeight()!=h){
            sample=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            shader=new BitmapShader(sample,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        }
        sample.eraseColor(ui.canvasBg);Canvas c=new Canvas(sample);
        getLocationInWindow(origin);ui.pageHost.getLocationInWindow(dest);
        c.scale(w/(float)getWidth(),h/(float)getHeight());c.translate(dest[0]-origin[0],dest[1]-origin[1]);
        try{ui.pageHost.draw(c);}catch(RuntimeException ignored){sample.eraseColor(ui.canvasBg);}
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
        fill(c,box,radius,NativeUI.alpha(Color.WHITE,alpha),shader);
    }
    @Override protected void onDraw(Canvas c){
        super.onDraw(c);
        float d=ui.density,r=32*d,w=getWidth(),h=getHeight();
        rim.set(2*d,10*d,w-2*d,h-4*d);
        fill(c,rim,r,0x0d274878,null);
        rim.set(3*d,7*d,w-3*d,h-7*d);
        refraction(c,rim,r,253/250f,231);
        fill(c,rim,r,Color.WHITE,veil);outline(c,rim,r,d*1.2f,night?99:242);
        float a=slotWidth(),cx=9*d+(pos+.5f)*a;
        float wide=a*.495f+2.5f*d*pulse;
        float top=d*(12-4*pulse);
        lens.set(Math.max(4*d,cx-wide),top,Math.min(w-4*d,cx+wide),h-top);
        refraction(c,lens,r,1.19f+.1f*pulse,105);
        fill(c,lens,r,night?0xbb385b84:0xbccee6ff,null);
        outline(c,lens,r,d*1.2f,night?145:249);
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.5f*d);paint.setColor(night?0x7cdeefff:0xefeffbff);
        c.drawArc(lens.left+2*d,lens.top+2*d,lens.left+52*d,lens.bottom-2*d,195,67,false,paint);
    }
    void release(){
        released=true;removeCallbacks(refresh);if(glide!=null)glide.cancel();if(pressure!=null)pressure.cancel();
        shader=null;sample=null;
    }
}
