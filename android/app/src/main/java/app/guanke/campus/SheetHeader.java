package app.guanke.campus;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.animation.Interpolator;
import android.widget.LinearLayout;

/** The handle and title share a hit area. Buttons, form input and the
 * content's own scrolling are deliberately outside the drag gesture. */
final class SheetHeader extends LinearLayout {
    // Finite, normalized damped responses. No frame loop survives a release.
    // Only translation / scale can overshoot, never opacity or a progress bar.
    static final Interpolator RETURN = t -> {
        if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
        return (float)(1 - Math.exp(-7.8*t)*(Math.cos(5.5*t)+7.8/5.5*Math.sin(5.5*t)));
    };
    static final Interpolator OPEN = t -> {
        if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
        return (float)((1 - (1+6.5*t)*Math.exp(-6.5*t))/(1 - 7.5*Math.exp(-6.5)));
    };
    private final NativeUI ui;
    private final View box;
    private final Paint grip;
    private final int slop;
    private final boolean swipe;
    private float x, y, previous, velocity, origin;
    private long last;
    private boolean dragging, tracking;

    SheetHeader(NativeUI ui, View box, boolean swipe, boolean tablet) {
        super(ui.host);
        this.ui = ui;
        this.box = box;
        this.swipe = swipe;
        slop = ViewConfiguration.get(ui.host).getScaledTouchSlop();
        setGravity(Gravity.CENTER_VERTICAL);
        if (swipe && !tablet) {
            grip = new Paint(Paint.ANTI_ALIAS_FLAG);
            grip.setColor(NativeUI.alpha(ui.muted,ui.night()?119:90));
            setWillNotDraw(false);
        } else grip = null;
    }
    @Override protected void onDraw(Canvas c) {
        super.onDraw(c);
        if (grip == null) return;
        float cx = getWidth()*.5f, cy = 8*ui.density, r = 1.75f*ui.density;
        c.drawRoundRect(cx-17*ui.density,cy-r,cx+17*ui.density,cy+r,r,r,grip);
    }
    private void restore() {
        if (!dragging) return;
        dragging=false;
        if (ui.motion()) box.animate().translationY(0).setInterpolator(RETURN).setDuration(310).start();
        else box.setTranslationY(0);
    }
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!swipe) return super.onTouchEvent(e);
        int action=e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            x=e.getRawX();
            previous=y=e.getRawY();
            last=e.getEventTime();
            velocity=0;
            tracking=true;
            dragging=false;
            return true;
        }
        if (!tracking) return true;
        if (action == MotionEvent.ACTION_CANCEL || e.getPointerCount()!=1) {
            tracking=false;
            restore();
            return true;
        }
        float dy=e.getRawY()-y;
        if (!dragging) {
            if (Math.abs(e.getRawX()-x) > Math.max(dy,slop) || dy < -slop) tracking=false;
            if (!tracking || dy<=slop || action!=MotionEvent.ACTION_MOVE) return true;
            dragging=true;
            // A drag can catch the tail of the entrance or a preceding spring.
            origin=Math.max(0,box.getTranslationY());
            box.animate().cancel();
            box.setAlpha(1f);box.setScaleX(1f);box.setScaleY(1f);
        }
        long now=e.getEventTime();
        if (now>last) {
            float speed=(e.getRawY()-previous)*1000/(now-last);
            velocity=now-last>95?0:.42f*velocity+.58f*speed;
            previous=e.getRawY();last=now;
        }
        float travel=Math.max(0,dy-slop);
        if (action==MotionEvent.ACTION_MOVE) {
            // Rubber-band the excess only. The first 84dp tracks the finger.
            float k=84*ui.density;
            float drag=travel<k?travel:k+k*(travel-k)/travel;
            box.setTranslationY(dy<0?0:origin+drag);
        } else if (action==MotionEvent.ACTION_UP) {
            tracking=false;
            boolean leave = travel>84*ui.density || (travel>32*ui.density && velocity>870*ui.density);
            restore();
            if (leave && !ui.applyingPaper()) ui.host.event("back","","");
        }
        return true;
    }
    @Override protected void onDetachedFromWindow() {
        tracking=false;
        // If a response replaces the header mid-gesture, the same parent can
        // be reused for another level. Never leave it half-way off the screen.
        if (dragging) {
            dragging=false;
            box.setTranslationY(0);
        }
        super.onDetachedFromWindow();
    }
}
