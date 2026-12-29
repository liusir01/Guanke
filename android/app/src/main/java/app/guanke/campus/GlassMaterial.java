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
        private Bitmap backdrop, buttons;
        private boolean buttonsTried;

        final GridTheme paper;
        Sky(boolean night) { this(night,null); }
        Sky(boolean night,GridTheme paper) { this.night=night;this.paper=paper; }

        @Override protected void onBoundsChange(Rect r) {
            buttons = null;
            buttonsTried = false;
            int w = Math.max(2, r.width() / 5), h = Math.max(2, r.height() / 5);
            float unit = Math.min(w, h);
            backdrop = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(backdrop);
            if(paper!=null&&!r.isEmpty()){
                // Match the exact full-window crop behind buttons and the dock.
                c.scale(w/(float)r.width(),h/(float)r.height());
                paper.background(c,r.width(),r.height(),true);
                return;
            }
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
        // Share the sky's lightly blurred texture. A button never samples
        // itself or its siblings, including while the sheet is being captured.
        private Bitmap buttons(float density) {
            if (backdrop == null || getBounds().isEmpty()) return null;
            if (buttonsTried) return buttons == null ? backdrop : buttons;
            buttonsTried = true;
            int w = backdrop.getWidth(), h = backdrop.getHeight();
            try {
                Bitmap input = backdrop;
                if ((long)w*h > 176000) {
                    float scale = (float)Math.sqrt(176000d / ((long)w*h));
                    w = Math.max(2, (int)(w*scale));
                    h = Math.max(2, (int)(h*scale));
                    input = Bitmap.createScaledBitmap(backdrop, w, h, true);
                }
                buttons = buttonTexture(input, density * w / getBounds().width(),
                        night, new int[w*h], new int[w*h]);
            } catch (RuntimeException | OutOfMemoryError ignored) {
                // Fall back to the existing low resolution sky once per size.
            }
            return buttons == null ? backdrop : buttons;
        }
        @Override public void draw(Canvas c) {
            if(paper!=null){
                Rect b=getBounds();
                int saved=c.save();c.translate(b.left,b.top);
                paper.background(c,b.width(),b.height(),true);
                c.restoreToCount(saved);
            }else if(backdrop!=null)c.drawBitmap(backdrop,null,getBounds(),paint);
        }
        @Override public void setAlpha(int a) { paint.setAlpha(a); }
        @Override public void setColorFilter(ColorFilter f) { paint.setColorFilter(f); }
        @Override public int getOpacity() { return PixelFormat.OPAQUE; }
    }

    private static Bitmap buttonTexture(Bitmap original, float pixelsPerDp, boolean night,
                                        int[] rgb, int[] scratch) {
        int w = original.getWidth(), h = original.getHeight();
        original.getPixels(rgb, 0, w, 0, 0, w, h);
        GlassField.soften(rgb, scratch, w, h, Math.round(2f * pixelsPerDp), night);
        return Bitmap.createBitmap(rgb, w, h, Bitmap.Config.ARGB_8888);
    }

    // A sheet has a stationary underlay. Capture the current page once, before
    // adding the scrim, at a fixed pixel budget even in tablet landscape.
    static Bitmap capture(NativeUI ui) {
        ui.buttonImage = null;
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
            // Every sheet has a close button. Use the very same unblurred
            // frame and scratch arrays for the 2dp and 6dp variants.
            Bitmap buttons = null;
            try {
                buttons = buttonTexture(page, ui.density / step, ui.night(), rgb, scratch);
            } catch (RuntimeException | OutOfMemoryError ignored) {
                // The 6dp image remains usable on memory-constrained devices.
            }
            page.getPixels(rgb, 0, w, 0, 0, w, h);
            GlassField.soften(rgb, scratch, w, h, Math.round(6f * ui.density / step), ui.night());
            page.setPixels(rgb, 0, w, 0, 0, w, h);
            ui.buttonImage = buttons;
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

    static Bitmap backdrop(NativeUI ui, View view) {
        // A full-screen editor samples its own live page with PaperTray.
        // Never project a parked settings sheet or a previous photograph.
        if(ui.inPaperWindow(view))return null;
        if (!onMainPage(ui,view)) {
            if (ui.livePanelBlur()) return null;
            if (ui.sheetImage != null) return ui.sheetImage;
        }
        return ui.getBackground() instanceof Sky ? ((Sky)ui.getBackground()).backdrop : null;
    }

    /** Each thumb owns a shader. Moving one cannot shift the other controls. */
    static BitmapShader scene(NativeUI ui, View target) {
        Bitmap image = backdrop(ui, target);
        if (image == null || !target.isAttachedToWindow() || ui.getWidth() < 1 || ui.getHeight() < 1)
            return null;
        BitmapShader source = new BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        align(ui, target, image, source, new Matrix(), new int[2], null);
        return source;
    }

    private static boolean align(NativeUI owner, View view, Bitmap image,
                                 BitmapShader source, Matrix matrix, int[] at, Matrix previous) {
        owner.getLocationOnScreen(at);
        int x = at[0], y = at[1];
        view.getLocationOnScreen(at);
        matrix.setScale(owner.getWidth() / (float)image.getWidth(),
                        owner.getHeight() / (float)image.getHeight());
        matrix.postTranslate(x - at[0], y - at[1]);
        if (previous != null && matrix.equals(previous)) return false;
        source.setLocalMatrix(matrix);
        return true;
    }

    /**
     * Reintroduce the original sky as a scroll reaches the system controls.
     * There is no solid navigation strip, duplicate screenshot or touch target.
     * List padding still allows the final row to scroll clear of the dock.
     */
    static final class EdgeFade extends android.view.View {
        private final NativeUI ui;
        private final Paint finish=new Paint(Paint.FILTER_BITMAP_FLAG|Paint.DITHER_FLAG);
        private final Paint fade=new Paint();
        private final Matrix local=new Matrix();
        private Bitmap last;
        private int left,top,end;
        EdgeFade(NativeUI ui){
            super(ui.getContext());this.ui=ui;
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            setFocusable(false);setClickable(false);
            fade.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
        }
        void insets(int inset,boolean topDock){
            // Only the system gesture / three-key inset sits outside the
            // optical scene. Never paint over the content beneath the dock.
            int height=Math.max(0,inset);
            int falloff=height;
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
                    new int[]{0x00ffffff,0x6affffff,0xedffffff,0xffffffff,0xffffffff},
                    new float[]{0,.10f,.24f,.36f,1},Shader.TileMode.CLAMP);
                fade.setShader(mask);
                finish.setShader(new ComposeShader(scene,mask,PorterDuff.Mode.DST_IN));
            }
            if(sky.paper!=null){
                // Only the protective edge strip needs a mask. Keep the
                // original photo sharp all the way under the gesture area.
                int layer=c.saveLayer(0,0,getWidth(),getHeight(),null);
                c.translate(-left,-top);sky.draw(c);c.translate(left,top);
                c.drawRect(0,0,getWidth(),getHeight(),fade);
                c.restoreToCount(layer);
            }else c.drawRect(0,0,getWidth(),getHeight(),finish);
        }
    }
    /** A refracted underlay and a narrow, directional specular edge. */
    static final class Shell extends Drawable {
        private final NativeUI owner;
        private final float radius, d;
        private final boolean dense, night;
        private final RectF box = new RectF();
        private final Path contour = new Path();
        private boolean smooth,action,prominent,embedded,feedback;
        // A control already inside a refracting bar or a coloured hero must
        // transmit that surface, not a second projection of the page sky.
        static Shell embedded(NativeUI ui,float radius){
            Shell button=action(ui,radius,false);
            button.embedded=true;
            return button;
        }
        // Rows in a single pane share the carrier. Only the touched row
        // receives an additional, transparent specular response.
        static void response(NativeUI ui,View target){
            if(target.getBackground() instanceof Shell || target.getForeground()!=null)return;
            Shell light=embedded(ui,18);
            light.feedback=true;
            target.setForeground(light);
        }
        static Shell action(NativeUI ui,float radius,boolean primary){
            Shell button=new Shell(ui,radius,false);
            button.action=true;button.prominent=primary;
            return button;
        }
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private final int[] position = new int[2];
        private final Matrix transform = new Matrix();
        private Bitmap last;
        private BitmapShader source;
        private KyantLens lens;
        private KyantHighlight edge;
        private Matrix alignment;
        private Shader buttonGlass;
        private Shader rim, coat, spot;
        private ValueAnimator press;
        private boolean tried, held, compact;
        private int alpha = 255;
        private float flash, touchX, touchY;
        private float depth, glint;
        private ValueAnimator phase;
        void transition(View box,int direction) {
            if(phase!=null)phase.cancel();
            if(!owner.motion()){route(0,.5f);return;}
            phase=GlassRoute.animate(this,box,direction);
        }
        // The route drives only optical parameters. Never snapshot a screen
        // per frame, and never use a cache of the previous panel's text.
        void route(float lift,float x) {
            if(!dense)return;
            depth=lift;glint=x;
            invalidateSelf();
        }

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
            float nextX = Math.min(box.right, Math.max(box.left, x));
            float nextY = Math.min(box.bottom, Math.max(box.top, y));
            if (nextX == touchX && nextY == touchY) return;
            touchX = nextX;
            touchY = nextY;
            transform.setTranslate(touchX, touchY);
            spot.setLocalMatrix(transform);
            if (flash > 0) invalidateSelf();
        }

        @Override protected boolean onStateChange(int[] states) {
            boolean down = false;
            for (int state : states) if (state == android.R.attr.state_pressed || state == android.R.attr.state_focused || state == android.R.attr.state_hovered) down = true;
            if (held == down || dense) return false;
            held = down;
            if (press != null) press.cancel();
            float goal = down ? 1 : 0;
            if (!owner.motion() || !isVisible() || !(getCallback() instanceof View)
                    || !((View)getCallback()).isAttachedToWindow()) {
                flash = goal;
                invalidateSelf();
                return true;
            }
            if (press == null) {
                press = new ValueAnimator();
                press.addUpdateListener(a -> {
                    flash = (float)a.getAnimatedValue();
                    invalidateSelf();
                });
            }
            press.setFloatValues(down ? Math.max(.23f, flash) : flash, goal);
            press.setDuration(down ? 125 : 280);
            press.start();
            return true;
        }

        @Override public boolean setVisible(boolean visible, boolean restart) {
            if (!visible && press != null && press.isStarted()) press.end();
            return super.setVisible(visible, restart);
        }

        @Override public void jumpToCurrentState() {
            if (press != null && press.isStarted()) press.end();
            super.jumpToCurrentState();
        }

        @Override protected void onBoundsChange(Rect bounds) {
            buttonGlass = null;
            box.set(bounds);
            float w = Math.max(2, bounds.width()), h = Math.max(2, bounds.height());
            compact = !dense && (action || w <= owner.dp(164) && h <= owner.dp(55)) && getCallback() instanceof View
                    && ((View)getCallback()).isClickable();
            float margin = compact && Math.abs(w-h) < d && w >= 43*d ? 2*d : .48f*d;
            box.inset(margin, margin);
            smooth = !compact && SmoothSurface.trace(contour, box, radius);
            boolean selected = compact && h <= 40*d;
            int start, end;
            if (embedded) {
                start = night ? 0x22d7efff : 0x40ffffff;
                end = night ? 0x0e9adfff : 0x16d6edff;
            } else if (dense) {
                start = night ? 0xce1c293e : 0xbdf9fdff;
                end = night ? 0xbd162137 : 0xb1f5f9ff;
            } else if (prominent) {
                // Saturated glass keeps white primary labels legible over a
                // bright photograph, including at the peak of the press.
                start = night ? 0xec0644a7 : 0xe7024db5;
                end = night ? 0xe502318d : 0xe700349e;
            } else if (compact) {
                start = night ? (selected ? 0x57577495 : 0x372e405a) : (selected ? 0x91ffffff : 0x68ffffff);
                end = night ? (selected ? 0x504a6280 : 0x29203047) : (selected ? 0x65ffffff : 0x38fafbff);
            } else {
                start = night ? 0x882b3e56 : 0x83ffffff;
                end = night ? 0x6722334b : 0x5bf8faff;
            }
            coat = prominent ? new LinearGradient(0,0,w*.16f,h,
                    new int[]{start,night?0xe9084cba:0xee0757bf,end},new float[]{0,.43f,1},Shader.TileMode.CLAMP)
                    : new LinearGradient(0, 0, w*.18f, h, start, end, Shader.TileMode.CLAMP);
            rim = compact ? null : new LinearGradient(0, 0, w*.85f, h, night
                    ? new int[]{0x80e7f4ff,0x00486694,0x00352c46,0x48cddcff}
                    : new int[]{0xd9ffffff,0x00ffffff,0x007a88a5,0x6bffffff},
                    new float[]{0,.24f,.79f,1}, Shader.TileMode.CLAMP);
            if (dense) {
                spot = new RadialGradient(0,0,Math.min(164*d,w*.44f),
                        night ? 0x55ccedff : 0xb8ffffff,0x00ffffff,Shader.TileMode.CLAMP);
            } else {
                if (compact && edge == null) {
                    edge = new KyantHighlight(false);
                    alignment = new Matrix();
                }
                spot = compact ? new RadialGradient(0, 0, Math.max(24*d, Math.min(w,h)*.85f),
                        0x66ffffff, 0x00ffffff, Shader.TileMode.CLAMP)
                        : new RadialGradient(0, 0, Math.max(29*d, Math.min(w,h)),
                            night ? 0x57c1d9ff : 0xafffffff, 0x00ffffff, Shader.TileMode.CLAMP);
                touchX = touchY = Float.NaN;
                setHotspot(compact ? box.centerX() : .3f*w, compact ? box.centerY() : .2f*h);
            }
        }

        private float tilt(){
            return box.width()<=0 || !Float.isFinite(touchX) ? 0 : (touchX-box.centerX())/box.width()*flash;
        }

        private void surface(Canvas c,float curve) {
            if(smooth)c.drawPath(contour,p);
            else c.drawRoundRect(box,curve,curve,p);
        }

        private void underlay(Canvas c, float curve) {
            if (embedded || !c.isHardwareAccelerated() || !(getCallback() instanceof View)) return;
            View v = (View)getCallback();
            if (!v.isAttachedToWindow() || owner.inPaperWindow(v) || (!dense && !compact && flash <= .01f)) return;
            boolean top = !dense && onMainPage(owner, v);
            if (!top && owner.livePanelBlur()) return;
            Bitmap image;
            if (compact && !top && owner.sheetImage != null)
                image = owner.buttonImage != null ? owner.buttonImage : owner.sheetImage;
            else if (compact && owner.getBackground() instanceof Sky)
                image = ((Sky)owner.getBackground()).buttons(d);
            else image = backdrop(owner, v);
            if (image == null) {
                last=null;source=null;buttonGlass=null;
                return;
            }
            if (image != last) {
                last = image;
                buttonGlass = null;
                source = new BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            }
            // Pressure only changes the coat and hotspot. Do not rebind the
            // lens while its texture, bounds and position are unchanged.
            boolean changed = align(owner, v, image, source, transform, position,
                    compact && buttonGlass != null ? alignment : null);
            Shader glass = compact && !changed ? buttonGlass : source;
            if (!tried) { lens = KyantLens.create(); tried = true; }
            if (changed && lens != null) {
                try {
                    glass = compact ? lens.refract(source, box, curve, 12*d, 24*d, 0f)
                            : lens.refract(source, box, curve, d*(dense ? 18+9*depth : 6+4*flash),
                            d*(dense ? 21+11*depth : 8+7*flash), dense ? depth*.66f : flash*.75f);
                } catch (RuntimeException | LinkageError e) {
                    lens = null;
                }
            }
            if (compact && changed) {
                alignment.set(transform);
                buttonGlass = glass;
            }
            p.setShader(glass);
            p.setAlpha(Math.round(alpha*(dense ? .92f : prominent ? .9f : top ? .68f : compact ? .25f+.09f*flash : .34f*flash)));
            surface(c,curve);
        }

        @Override public void draw(Canvas c) {
            if (box.isEmpty() || coat == null || (feedback && flash <= .001f)) return;
            float curve = Math.max(1, Math.min(radius, Math.min(box.width(), box.height())*.5f));
            p.setStyle(Paint.Style.FILL);
            if (feedback) {
                // Do not blur the text, a timed event, or a custom course colour.
                p.setShader(spot);
                p.setAlpha(Math.round(alpha * flash * .24f));
                surface(c,curve);
                p.setShader(null);
                if (edge != null) edge.draw(c,box,curve,d,.70f*flash,tilt());
                return;
            }
            underlay(c, curve);
            p.setShader(coat);
            p.setAlpha(Math.round(alpha*(prominent ? 1f-.025f*flash : 1f-.37f*flash-.11f*depth)));
            surface(c,curve);
            if (dense && depth > .01f && spot != null) {
                transform.setTranslate(box.left+box.width()*glint,box.top+9*d);
                spot.setLocalMatrix(transform);
                p.setShader(spot);
                p.setAlpha(Math.round(alpha*.52f*depth));
                surface(c,curve);
            }
            if (flash > .01f && spot != null) {
                p.setShader(spot);
                p.setAlpha(Math.round(alpha*flash*(prominent ? .105f : compact ? (embedded ? .31f : .68f) : .42f)));
                surface(c,curve);
            }
            if (compact) {
                p.setShader(null);
                edge.draw(c, box, curve, d, (alpha / 255f)*(.78f+.22f*flash),tilt());
                return;
            }
            if (!dense) {
                transform.setTranslate((touchX-box.centerX())*.62f*flash, (touchY-box.centerY())*.66f*flash);
                rim.setLocalMatrix(transform);
            }
            p.setShader(rim);
            p.setAlpha(Math.round(alpha*(dense ? .50f+.45f*depth : .32f+.45f*flash)));
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1f,(.56f+.54f*depth)*d));
            surface(c,curve);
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
