package app.guanke.campus;

import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;
import android.widget.FrameLayout;

/**
 * The page and the dock consume the same child display lists. A scroll, a
 * translated week or a fading tab changes their common source in the same
 * frame. Only the small padded strip has a compositing layer. The page itself
 * is recorded once, not flattened into a screen-sized texture.
 */
final class GlassPage extends FrameLayout {
    private final NativeUI ui;
    private Live live;
    private GlassBar localDock;
    private boolean disabled,recording;

    GlassPage(NativeUI owner) {
        super(owner.getContext());
        ui=owner;
    }

    void bindDock(GlassBar dock){localDock=dock;}
    // A second consumer (the editor tray) replays, never re-records,
    // the hierarchy currently published to the real window.
    boolean replayFrame(Canvas c){
        if(!linked()||!c.isHardwareAccelerated())return false;
        try{live.publish(c);return true;}
        catch(RuntimeException|LinkageError unavailable){disable();return false;}
    }
    boolean canStream() { return !disabled && Build.VERSION.SDK_INT>=31 && isHardwareAccelerated(); }
    boolean linked() { return live!=null && !recording; }

    @Override protected void dispatchDraw(Canvas canvas) {
        // The software canvas is also used for a stationary sheet underlay.
        // Never draw the dock, that sheet or the system-edge fade into it.
        if(disabled || !canvas.isHardwareAccelerated() || Build.VERSION.SDK_INT<31 ||
                getWidth()<=0 || getHeight()<=0) {
            super.dispatchDraw(canvas);
            return;
        }
        Canvas page;
        try {
            if(live==null)live=new Live();
            page=live.begin(getWidth(),getHeight());
        } catch(RuntimeException | LinkageError unavailable) {
            disable();
            super.dispatchDraw(canvas);
            return;
        }
        recording=true;
        try {
            // Preserve ViewGroup's drawing order, display-list invalidations
            // and disappearing children. Never run the child traversal twice.
            super.dispatchDraw(page);
        } finally {
            recording=false;
            try { live.end(); }
            catch(RuntimeException | LinkageError unavailable) { disable(); }
        }
        if(live!=null) {
            try {
                live.publish(canvas);
                return;
            } catch(RuntimeException | LinkageError unavailable) { disable(); }
        }
        // Only a broken recorder can require a direct redraw.
        super.dispatchDraw(canvas);
    }

    @Override public void onDescendantInvalidated(View child,View target) {
        super.onDescendantInvalidated(child,target);
        // On older devices ViewPropertyAnimator, row changes and scrolls must
        // reach the dock too. Coalesce them until the dock is actually drawn.
        if(live==null&&ui!=null){
            GlassBar dock=localDock!=null?localDock:ui.bar;
            if(dock!=null)dock.requestSample();
        }
    }

    boolean drawTrack(Canvas c,GlassBar bar,RectF rim,KyantLens optics) {
        if(!linked() || !c.isHardwareAccelerated())return false;
        try {
            return live.track(c,this,bar,rim,optics);
        } catch(RuntimeException | LinkageError unavailable) {
            disable();
            return false;
        }
    }

    boolean drawChip(Canvas c,Path mask,RectF box,Bitmap marks,Matrix lift,Shader wash,
                     Shader tint,KyantLens optics,float radius,float wall,float offset,float dispersion) {
        if(!linked() || !c.isHardwareAccelerated() || Build.VERSION.SDK_INT<33 || optics==null)return false;
        try {
            return live.chip(c,mask,box,marks,lift,wash,tint,optics,radius,wall,offset,dispersion);
        } catch(RuntimeException | LinkageError unavailable) {
            live.noChip=true;
            return false;
        }
    }

    private void disable() {
        disabled=true;
        // The current frame may already reference the page. Keep its display
        // list intact until the next traversal replaces it with direct drawing.
        live=null;
        invalidate();
        GlassBar dock=localDock!=null?localDock:ui.bar;
        if(dock!=null)dock.requestSample();
        android.util.Log.w("GuankeGlass","Live backdrop unavailable, using the local strip");
    }

    void release() {
        if(live!=null) {
            try { live.clear(); } catch(RuntimeException | LinkageError ignored) {}
            live=null;
        }
    }

    @Override protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();
        release();
    }

    @android.annotation.TargetApi(31)
    private static final class Live {
        private final RenderNode page=new RenderNode("Guanke local page");
        private final RenderNode field=new RenderNode("Guanke dock blur");
        private final RenderNode carrier=new RenderNode("Guanke dock refraction");
        private final RenderNode chip=new RenderNode("Guanke lifted tab");
        private final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG|Paint.ANTI_ALIAS_FLAG);
        private final Path mask=new Path();
        private final RectF local=new RectF(),last=new RectF();
        private int w,h,pad,left,top,pageLeft,pageTop,screenW,screenH;
        private float scaleX,scaleY,density;
        private boolean dark,noTrack,noChip;
        private Drawable sky;

        Canvas begin(int width,int height) {
            page.setPosition(0,0,width,height);
            return page.beginRecording(width,height);
        }
        void end() { page.endRecording(); }
        void publish(Canvas c) { c.drawRenderNode(page); }

        private void prepare(GlassPage host,GlassBar bar) {
            NativeUI ui=host.ui;
            final int width=bar.getWidth(),height=bar.getHeight();
            final int dockTop=bar.sampleTop();
            // The full-screen editor already paints its own background.
            // It must never sample the hidden parent timetable.
            Drawable backdrop=host==ui.pageHost?ui.getBackground():null;
            boolean reusable=width==w && height==h && ui.density==density &&
                    field.hasDisplayList() && carrier.hasDisplayList();
            if(reusable && bar.getLeft()==left && dockTop==top &&
                    host.getLeft()==pageLeft && host.getTop()==pageTop && ui.getWidth()==screenW &&
                    ui.getHeight()==screenH && sky==backdrop && dark==ui.night())return;

            w=width;h=height;left=bar.getLeft();top=dockTop;
            pageLeft=host.getLeft();pageTop=host.getTop();
            screenW=ui.getWidth();screenH=ui.getHeight();
            sky=backdrop;density=ui.density;dark=ui.night();
            pad=ui.dp(19);
            float step=Math.max(1f,1.0f*density);
            int columns=Math.max(2,Math.round((w+2*pad)/step));
            int rows=Math.max(2,Math.round((h+2*pad)/step));
            scaleX=columns/(float)(w+2*pad);
            scaleY=rows/(float)(h+2*pad);

            // Keep an opaque sky under transparent cards. Translate in page
            // coordinates before downsampling, including cutout and tablet insets.
            field.setPosition(0,0,columns,rows);
            Canvas sample=field.beginRecording(columns,rows);
            try {
                sample.drawColor(ui.canvasBg);
                sample.scale(scaleX,scaleY);
                sample.translate(pad-left,pad-top);
                if(sky!=null)sky.draw(sample);
                sample.translate(pageLeft,pageTop);
                sample.drawRenderNode(page);
            } finally { field.endRecording(); }

            // A moving dock needs a new source transform, but the same blur
            // and carrier. track() still updates refraction when the rim moves.
            if(reusable)return;
            ColorMatrix colour=new ColorMatrix();
            colour.setSaturation(1.5f);
            RenderEffect blur=RenderEffect.createBlurEffect(3.6f*density*scaleX,3.6f*density*scaleY,Shader.TileMode.CLAMP);
            field.setRenderEffect(RenderEffect.createColorFilterEffect(new ColorMatrixColorFilter(colour),blur));
            // Keep the two low-resolution layers independent. The moving
            // selection reads the same blur, without reapplying the outer rim.
            carrier.setPosition(0,0,columns,rows);
            Canvas track=carrier.beginRecording(columns,rows);
            try { track.drawRenderNode(field); } finally { carrier.endRecording(); }
            last.setEmpty();
        }

        private void replay(Canvas c,RenderNode node) {
            int saved=c.save();
            try {
                c.translate(-pad,-pad);
                c.scale(1f/scaleX,1f/scaleY);
                c.drawRenderNode(node);
            } finally { c.restoreToCount(saved); }
        }

        boolean track(Canvas c,GlassPage host,GlassBar bar,RectF rim,KyantLens optics) {
            if(!page.hasDisplayList())return false;
            prepare(host,bar);
            boolean refract=!noTrack && optics!=null && Build.VERSION.SDK_INT>=33;
            if(refract && !last.equals(rim)) {
                local.set((rim.left+pad)*scaleX,(rim.top+pad)*scaleY,
                          (rim.right+pad)*scaleX,(rim.bottom+pad)*scaleY);
                try {
                    carrier.setRenderEffect(KyantLens.Filter.project(optics,local,local.height()*.5f,
                            24f*density*scaleY,24f*density*scaleY,0));
                    last.set(rim);
                } catch(RuntimeException | LinkageError unsupported) { noTrack=true;refract=false; }
            }
            float radius=rim.height()*.5f;
            mask.rewind();
            mask.addRoundRect(rim,radius,radius,Path.Direction.CW);
            int saved=c.save();
            try {
                c.clipPath(mask);
                replay(c,refract?carrier:field);
            } finally { c.restoreToCount(saved); }
            return true;
        }

        boolean chip(Canvas c,Path shape,RectF box,Bitmap marks,Matrix lift,Shader wash,
                     Shader tint,KyantLens optics,float radius,float wall,float offset,float dispersion) {
            if(noChip || !field.hasDisplayList())return false;
            // Bound the full-resolution layer to one tab. Position it with
            // an integer translation so unwarped type stays pixel aligned.
            int extent=Math.min(w,Math.max((w+2)/3+Math.round(14*density),(int)Math.ceil(box.width())+4));
            int x=Math.max(0,Math.min(w-extent,Math.round(box.centerX()-extent*.5f)));
            chip.setPosition(0,0,extent,h);
            Canvas layer=chip.beginRecording(extent,h);
            try {
                layer.translate(-x,0);
                replay(layer,field);
                paint.setShader(wash);
                layer.drawRect(x,0,x+extent,h,paint);
                paint.setShader(tint);
                layer.drawRect(x,0,x+extent,h,paint);
                paint.setShader(null);
                layer.drawBitmap(marks,lift,paint);
            } finally { paint.setShader(null);chip.endRecording(); }
            local.set(box);local.offset(-x,0);
            chip.setRenderEffect(wall>.25f && offset>.25f ?
                    KyantLens.Filter.project(optics,local,radius,wall,offset,dispersion):null);
            int saved=c.save();
            try {
                c.clipPath(shape);
                c.translate(x,0);
                c.drawRenderNode(chip);
            } finally { c.restoreToCount(saved); }
            return true;
        }

        void clear() {
            chip.discardDisplayList();
            carrier.discardDisplayList();
            field.discardDisplayList();
            page.discardDisplayList();
            sky=null;
        }
    }
}
