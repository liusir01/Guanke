package app.guanke.campus;

import android.graphics.*;
import android.os.Build;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;

/** Floating controls in the wallpaper editor. Only the sibling page belongs
 * in the lens. Children are drawn normally, after the optical layer. */
final class PaperTray extends FrameLayout {
    private final NativeUI ui;
    private final View source;
    private final RectF bounds=new RectF();
    private final Paint coat=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final KyantHighlight glint=new KyantHighlight(true);
    private float radius;
    private boolean pending=true,recording,disabled,dark,blurred;
    private Live live;

    PaperTray(NativeUI ui,View source){
        super(ui.getContext());
        this.ui=ui;this.source=source;
        setWillNotDraw(false);
        setOutlineProvider(new ViewOutlineProvider(){
            @Override public void getOutline(View view,Outline outline){
                if(bounds.isEmpty()){outline.setEmpty();return;}
                outline.setRoundRect(0,0,getWidth(),getHeight(),radius);
                outline.setAlpha(.36f);
            }
        });
        setClipToOutline(true);
        setElevation(ui.dp(6));
    }

    void refresh(){
        if(recording||pending)return;
        // On legacy renderers the translucent coat already shows the page.
        if((disabled||Build.VERSION.SDK_INT<31)&&dark==ui.night())return;
        pending=true;
        invalidate();
    }

    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
        super.onSizeChanged(w,h,oldW,oldH);
        bounds.set(0,0,w,h);
        radius=Math.min(ui.dp(28),Math.min(w,h)*.5f);
        invalidateOutline();
        coat.setShader(null);
        pending=true;
    }

    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        super.onLayout(changed,l,t,r,b);
        if(changed){pending=true;invalidate();}
    }

    private boolean backdrop(Canvas canvas){
        if(disabled||Build.VERSION.SDK_INT<31||!canvas.isHardwareAccelerated()||
                source==this||getParent()==null||source.getParent()!=getParent()||
                source.getVisibility()!=VISIBLE||source.getWidth()<1||source.getHeight()<1)return false;
        recording=true;
        try{
            if(live==null)live=new Live();
            live.draw(canvas,this,pending);
            return true;
        }catch(RuntimeException|LinkageError unavailable){
            disabled=true;live=null;
            android.util.Log.w("GuankeGlass","Using translucent wallpaper controls");
            return false;
        }finally{recording=false;}
    }

    @Override protected void onDraw(Canvas canvas){
        super.onDraw(canvas);
        if(recording||bounds.isEmpty())return;
        boolean glass=backdrop(canvas);
        pending=false;
        if(coat.getShader()==null||dark!=ui.night()||blurred!=glass){
            dark=ui.night();blurred=glass;
            int start=dark?(glass?0xc11c293e:0xe81c293e):(glass?0xb8f9fdff:0xe3f9fdff);
            int end=dark?(glass?0xb7162137:0xe0162137):(glass?0xaaf5f9ff:0xdbf5f9ff);
            coat.setShader(new LinearGradient(0,0,getWidth()*.18f,getHeight(),start,end,Shader.TileMode.CLAMP));
        }
        canvas.drawRoundRect(bounds,radius,radius,coat);
        glint.draw(canvas,bounds,radius,ui.density,dark?.62f:.86f);
    }

    @Override protected void onDetachedFromWindow(){
        if(live!=null){
            try{live.clear();}catch(RuntimeException|LinkageError ignored){}
            live=null;
        }
        pending=true;
        super.onDetachedFromWindow();
    }

    @android.annotation.TargetApi(31)
    private static final class Live {
        private final RenderNode field=new RenderNode("Guanke wallpaper controls");
        private KyantLens lens=KyantLens.create();
        private final RectF local=new RectF();
        private int width,height,pad,columns,rows;
        private float sx,sy;

        void clear(){field.discardDisplayList();}

        private void configure(PaperTray tray){
            width=tray.getWidth();height=tray.getHeight();
            float d=tray.ui.density;
            pad=tray.ui.dp(16);
            float step=Math.max(1f,d*1.45f);
            columns=Math.max(2,Math.round((width+2*pad)/step));
            rows=Math.max(2,Math.round((height+2*pad)/step));
            sx=columns/(float)(width+2*pad);sy=rows/(float)(height+2*pad);
            field.setPosition(0,0,columns,rows);
            ColorMatrix tone=new ColorMatrix();
            tone.setSaturation(1.5f);
            RenderEffect blur=RenderEffect.createBlurEffect(9*d*sx,9*d*sy,Shader.TileMode.CLAMP);
            RenderEffect effect=RenderEffect.createColorFilterEffect(new ColorMatrixColorFilter(tone),blur);
            if(Build.VERSION.SDK_INT>=33&&lens!=null){
                local.set(pad*sx,pad*sy,(pad+width)*sx,(pad+height)*sy);
                try{
                    RenderEffect rim=KyantLens.Filter.project(lens,local,tray.radius*sy,18*d*sy,21*d*sy,0f);
                    effect=RenderEffect.createChainEffect(rim,effect);
                }catch(RuntimeException|LinkageError unsupported){
                    lens=null; // Retain the blur if this driver rejects the shader.
                }
            }
            field.setRenderEffect(effect);
        }

        void draw(Canvas canvas,PaperTray tray,boolean dirty){
            if(width!=tray.getWidth()||height!=tray.getHeight()){
                configure(tray);
                dirty=true;
            }
            if(dirty||!field.hasDisplayList()){
                View source=tray.source;
                Canvas sample=field.beginRecording(columns,rows);
                try{
                    sample.drawColor(tray.ui.canvasBg);
                    sample.scale(sx,sy);
                    sample.translate(pad+source.getX()-tray.getX(),pad+source.getY()-tray.getY());
                    if(!(source instanceof GlassPage)||!((GlassPage)source).replayFrame(sample))source.draw(sample);
                }finally{field.endRecording();}
            }
            int save=canvas.save();
            try{
                canvas.translate(-pad,-pad);
                canvas.scale(1f/sx,1f/sy);
                canvas.drawRenderNode(field);
            }finally{canvas.restoreToCount(save);}
        }
    }
}
