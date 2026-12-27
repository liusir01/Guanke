package app.guanke.campus;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.ViewParent;

/** Native page layers only. No screen capture, WebView or persistent images. */
final class GlassMaterial {
    private GlassMaterial() {}

    static final class Sky extends Drawable {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
        private final boolean night;
        private Bitmap backdrop;

        Sky(boolean night) { this.night = night; }

        @Override protected void onBoundsChange(Rect r) {
            int w = Math.max(2, r.width() / 5), h = Math.max(2, r.height() / 5);
            float unit = Math.min(w, h);
            backdrop = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(backdrop);
            c.drawColor(night ? 0xff101929 : 0xfff5f7fc);
            light(c, .09f*w, .09f*h, unit*.87f, night ? 0x82234365 : 0x7ebddcff);
            light(c, .98f*w, .24f*h, unit*.77f, night ? 0x464d3e75 : 0x65e2dbff);
            light(c, .04f*w, .98f*h, unit*.69f, night ? 0x81224d60 : 0x6b8ddfe4);
            light(c, .88f*w, .95f*h, unit*.72f, night ? 0x684a3f73 : 0x77e3c9fa);
            light(c, .44f*w, 1.08f*h, unit*.50f, night ? 0x73354281 : 0x5490b1f5);
            paint.setShader(null);
        }
        private void light(Canvas canvas, float x, float y, float size, int tint) {
            paint.setShader(new RadialGradient(x, y, size, tint, tint & 0xffffff, Shader.TileMode.CLAMP));
            canvas.drawPaint(paint);
        }
        @Override public void draw(Canvas c) {
            if (backdrop != null) c.drawBitmap(backdrop, null, getBounds(), paint);
        }
        @Override public void setAlpha(int a) { paint.setAlpha(a); }
        @Override public void setColorFilter(ColorFilter f) { paint.setColorFilter(f); }
        @Override public int getOpacity() { return PixelFormat.OPAQUE; }
    }

    // A sheet has a stationary underlay. Capture the current page once, before
    // adding the scrim, at a fixed pixel budget even in tablet landscape.
    static Bitmap capture(NativeUI ui) {
        int width = ui.getWidth(), height = ui.getHeight();
        if (width < 2 || height < 2 || ui.pageHost.getWidth() < 1) return null;
        float step = Math.max(Math.max(1f, ui.density * 1.65f),
                              (float)Math.sqrt((double)width * height / 176000));
        int w = Math.max(2, Math.round(width / step)), h = Math.max(2, Math.round(height / step));
        try {
            Bitmap page = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            page.eraseColor(ui.canvasBg);
            Canvas c = new Canvas(page);
            c.scale(w / (float)width, h / (float)height);
            if (ui.getBackground() != null) ui.getBackground().draw(c);
            c.translate(ui.pageHost.getLeft(), ui.pageHost.getTop());
            ui.pageHost.draw(c);
            int[] rgb = new int[w*h], scratch = new int[w*h];
            page.getPixels(rgb, 0, w, 0, 0, w, h);
            GlassField.soften(rgb, scratch, w, h, Math.round(6f * ui.density / step), ui.night());
            page.setPixels(rgb, 0, w, 0, 0, w, h);
            return page;
        } catch (RuntimeException | OutOfMemoryError e) {
            // A hardware-only drawable or a memory constrained device may
            // reject a software canvas. The material is optional.
            return null;
        }
    }

    private static boolean onMainPage(NativeUI ui, View view) {
        ViewParent p = view.getParent();
        while (p instanceof View && p != ui && p != ui.pageHost) p = p.getParent();
        return p == ui.pageHost;
    }

    private static Bitmap backdrop(NativeUI ui, View view) {
        if (ui.sheetImage != null && !onMainPage(ui, view)) return ui.sheetImage;
        return ui.getBackground() instanceof Sky ? ((Sky)ui.getBackground()).backdrop : null;
    }

    /** Each thumb owns a shader. Moving one cannot shift the other controls. */
    static BitmapShader scene(NativeUI ui, View target) {
        Bitmap image = backdrop(ui, target);
        if (image == null || !target.isAttachedToWindow() || ui.getWidth() < 1 || ui.getHeight() < 1)
            return null;
        BitmapShader source = new BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        align(ui, target, image, source, new Matrix(), new int[2]);
        return source;
    }

    private static void align(NativeUI owner, View view, Bitmap image,
                              BitmapShader source, Matrix matrix, int[] at) {
        owner.getLocationInWindow(at);
        int x = at[0], y = at[1];
        view.getLocationInWindow(at);
        matrix.setScale(owner.getWidth() / (float)image.getWidth(),
                        owner.getHeight() / (float)image.getHeight());
        matrix.postTranslate(x - at[0], y - at[1]);
        source.setLocalMatrix(matrix);
    }

    /**
     * Reintroduce the original sky as a scroll reaches the system controls.
     * There is no solid navigation strip, duplicate screenshot or touch target.
     * List padding still allows the final row to scroll clear of the dock.
     */
    static final class EdgeFade extends android.view.View {
        private final NativeUI ui;
        private final Paint finish=new Paint(Paint.FILTER_BITMAP_FLAG|Paint.DITHER_FLAG);
        private final Matrix local=new Matrix();
        private Bitmap last;
        private int left,top,end;
        EdgeFade(NativeUI ui){
            super(ui.getContext());this.ui=ui;
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            setFocusable(false);setClickable(false);
        }
        void insets(int inset,boolean topDock){
            int height=ui.dp(topDock?17:76)+Math.max(0,inset);
            int falloff=Math.max(1,height-inset-(topDock?0:ui.dp(10)));
            android.view.ViewGroup.LayoutParams lp=getLayoutParams();
            if(lp!=null&&lp.height!=height){lp.height=height;setLayoutParams(lp);}
            if(end!=falloff){last=null;end=falloff;invalidate();}
        }
        @Override protected void onDraw(Canvas c){
            if(end<=0||!(ui.getBackground() instanceof Sky))return;
            Sky sky=(Sky)ui.getBackground();
            if(sky.backdrop==null)return;
            if(last!=sky.backdrop||left!=getLeft()||top!=getTop()){
                last=sky.backdrop;left=getLeft();top=getTop();
                BitmapShader scene=new BitmapShader(last,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
                local.setScale(ui.getWidth()/(float)last.getWidth(),ui.getHeight()/(float)last.getHeight());
                local.postTranslate(-left,-top);scene.setLocalMatrix(local);
                Shader mask=new LinearGradient(0,0,0,end,
                    new int[]{0x00ffffff,0x03ffffff,0x20ffffff,0x8affffff,0xffffffff},
                    new float[]{0,.28f,.55f,.83f,1},Shader.TileMode.CLAMP);
                finish.setShader(new ComposeShader(scene,mask,PorterDuff.Mode.DST_IN));
            }
            c.drawRect(0,0,getWidth(),getHeight(),finish);
        }
    }
    /** A refracted underlay and a narrow, directional specular edge. */
    static final class Shell extends Drawable {
        private final NativeUI owner;
        private final float radius, d;
        private final boolean dense, night;
        private final RectF box = new RectF();
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private final int[] position = new int[2];
        private final Matrix transform = new Matrix();
        private Bitmap last;
        private BitmapShader source;
        private KyantLens lens;
        private Shader rim, coat, spot;
        private ValueAnimator press;
        private boolean tried, held, compact;
        private int alpha = 255;
        private float flash, touchX, touchY;

        Shell(NativeUI ui, float radius, boolean dense) {
            owner = ui;
            night = ui.night();
            d = ui.density;
            this.radius = d * radius;
            this.dense = dense;
        }

        @Override public boolean isStateful() { return !dense; }

        @Override public void setHotspot(float x, float y) {
            if (spot == null) return;
            touchX = Math.min(box.right, Math.max(box.left, x));
            touchY = Math.min(box.bottom, Math.max(box.top, y));
            transform.setTranslate(touchX, touchY);
            spot.setLocalMatrix(transform);
            if (flash > 0) invalidateSelf();
        }

        @Override protected boolean onStateChange(int[] states) {
            boolean down = false;
            for (int state : states) if (state == android.R.attr.state_pressed) down = true;
            if (held == down || dense) return false;
            held = down;
            if (press != null) press.cancel();
            float goal = down ? 1 : 0;
            if (!owner.motion() || getCallback() == null) {
                flash = goal;
                invalidateSelf();
                return true;
            }
            press = ValueAnimator.ofFloat(down ? Math.max(.23f, flash) : flash, goal);
            press.setDuration(down ? 125 : 280);
            press.addUpdateListener(a -> {
                flash = (float)a.getAnimatedValue();
                invalidateSelf();
            });
            press.start();
            return true;
        }

        @Override public void jumpToCurrentState() {
            if (press != null) press.end();
            super.jumpToCurrentState();
        }

        @Override protected void onBoundsChange(Rect bounds) {
            box.set(bounds);
            float w = Math.max(2, bounds.width()), h = Math.max(2, bounds.height());
            compact = !dense && w < 150*d && h < 59*d;
            float margin = compact && Math.abs(w-h) < d && w >= 43*d ? 2*d : .48f*d;
            box.inset(margin, margin);
            boolean selected = compact && h <= 40*d;
            int start, end;
            if (dense) {
                start = night ? 0xdf1d2a3f : 0xceffffff;
                end = night ? 0xd2182437 : 0xc1f8faff;
            } else if (compact) {
                start = night ? (selected ? 0x57577495 : 0x372e405a) : (selected ? 0x91ffffff : 0x68ffffff);
                end = night ? (selected ? 0x504a6280 : 0x29203047) : (selected ? 0x65ffffff : 0x38fafbff);
            } else {
                start = night ? 0x962b3e56 : 0x9effffff;
                end = night ? 0x8022334b : 0x70f8faff;
            }
            coat = new LinearGradient(0, 0, w*.18f, h, start, end, Shader.TileMode.CLAMP);
            rim = new LinearGradient(0, 0, w*.85f, h, night
                    ? new int[]{0x99ffffff,0x1acccfed,0x09352c46,0x75e5eeff}
                    : new int[]{0xffffffff,0x74ffffff,0x197a88a5,0xebffffff},
                    new float[]{0,.32f,.63f,1}, Shader.TileMode.CLAMP);
            if (!dense) {
                spot = new RadialGradient(0, 0, Math.max(29*d, Math.min(w,h)),
                    night ? 0x57c1d9ff : 0xafffffff, 0x00ffffff, Shader.TileMode.CLAMP);
                setHotspot(.3f*w, .2f*h);
            }
        }

        private void underlay(Canvas c, float curve) {
            if (!c.isHardwareAccelerated() || !(getCallback() instanceof View)) return;
            View v = (View)getCallback();
            if (!v.isAttachedToWindow() || (!dense && !compact && flash <= .01f)) return;
            boolean top = !dense && onMainPage(owner, v);
            // Don't replace a resting card with an image of a different layer.
            if (!dense && flash <= .01f) {
                if (!top) return;
                owner.getLocationInWindow(position);
                int limit = position[1] + owner.getPaddingTop() + owner.dp(70);
                v.getLocationInWindow(position);
                if (position[1] > limit) return;
            }
            Bitmap image = backdrop(owner, v);
            if (image == null) return;
            if (image != last) {
                last = image;
                source = new BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            }
            align(owner, v, image, source, transform, position);
            Shader glass = source;
            if (!tried) { lens = KyantLens.create(); tried = true; }
            if (lens != null) {
                try {
                    glass = lens.refract(source, box, curve, d*(dense ? 10 : 6+4*flash),
                            d*(dense ? 14 : 8+7*flash), flash*.75f);
                } catch (RuntimeException e) {
                    lens = null;
                }
            }
            p.setShader(glass);
            p.setAlpha(Math.round(alpha*(dense ? .92f : top ? .68f : .34f*flash)));
            c.drawRoundRect(box, curve, curve, p);
        }

        @Override public void draw(Canvas c) {
            if (box.isEmpty() || coat == null) return;
            float curve = Math.max(1, Math.min(radius, Math.min(box.width(), box.height())*.5f));
            p.setStyle(Paint.Style.FILL);
            underlay(c, curve);
            p.setShader(coat);
            p.setAlpha(Math.round(alpha*(1f-.37f*flash)));
            c.drawRoundRect(box, curve, curve, p);
            if (flash > .01f && spot != null) {
                p.setShader(spot);
                p.setAlpha(Math.round(alpha*flash*.5f));
                c.drawRoundRect(box, curve, curve, p);
            }
            if (!dense) {
                transform.setTranslate((touchX-box.centerX())*.62f*flash, (touchY-box.centerY())*.66f*flash);
                rim.setLocalMatrix(transform);
            }
            p.setShader(rim);
            p.setAlpha(Math.round(alpha*(dense ? .64f : compact ? 1f : .52f)));
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1f,(compact ? .78f+.27f*flash : .56f)*d));
            c.drawRoundRect(box, curve, curve, p);
            p.setShader(null);
        }

        @Override public void setAlpha(int a) { alpha = a; invalidateSelf(); }
        @Override public int getAlpha() { return alpha; }
        @Override public void setColorFilter(ColorFilter f) { p.setColorFilter(f); invalidateSelf(); }
        @Override public void getOutline(Outline out) {
            if (box.width() < 2 || box.height() < 2) { out.setEmpty(); return; }
            out.setRoundRect(Math.round(box.left), Math.round(box.top),
                             Math.round(box.right), Math.round(box.bottom), radius);
            out.setAlpha(dense ? .52f : .23f);
        }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
