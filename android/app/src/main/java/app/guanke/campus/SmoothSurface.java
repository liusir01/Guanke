package app.guanke.campus;

import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;

/** Shared contour for native surfaces. Real circles and capsules keep the
 * platform fast path. Other shapes are built once when their bounds change. */
final class SmoothSurface extends GradientDrawable {
    private final RectF area = new RectF();
    private final float radius;
    private final int edge, weight;
    private Path shape;
    private Paint paint;
    private boolean custom;

    SmoothSurface(int color, float radius, int edge, int weight) {
        this.radius=radius;
        this.edge=edge;
        this.weight=edge==0 ? 0 : weight;
        setColor(color);
        setCornerRadius(radius);
        if (edge!=0) setStroke(weight,edge);
    }

    // Two mirrored cubic arcs per corner. The controls nearest the straight
    // edges are collinear, so curvature eases to zero at those joins.
    static boolean trace(Path path, RectF area, float radius) {
        path.rewind();
        float half=Math.min(area.width(),area.height())*.5f;
        if (radius<2 || radius>=half*.94f) return false;
        float l=area.left, r=area.right, t=area.top, b=area.bottom;
        float span=Math.min(half,1.33f*radius);
        float m=span*.199f, n=m*2, a=span*.642f;
        path.moveTo(l+span,t);
        path.lineTo(r-span,t);
        path.cubicTo(r-a,t,r-n,t,r-m,t+m);
        path.cubicTo(r,t+n,r,t+a,r,t+span);
        path.lineTo(r,b-span);
        path.cubicTo(r,b-a,r,b-n,r-m,b-m);
        path.cubicTo(r-n,b,r-a,b,r-span,b);
        path.lineTo(l+span,b);
        path.cubicTo(l+a,b,l+n,b,l+m,b-m);
        path.cubicTo(l,b-n,l,b-a,l,b-span);
        path.lineTo(l,t+span);
        path.cubicTo(l,t+a,l,t+n,l+m,t+m);
        path.cubicTo(l+n,t,l+a,t,l+span,t);
        path.close();
        return true;
    }

    @Override protected void onBoundsChange(Rect r) {
        super.onBoundsChange(r);
        custom=false;
        if (r.isEmpty() || radius<2 || radius>=Math.min(r.width(),r.height())*.47f) return;
        area.set(r);
        float inset=weight*.5f;
        area.inset(inset,inset);
        if (shape==null) {
            shape=new Path();
            paint=new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setStrokeWidth(weight);
        }
        custom=trace(shape,area,radius);
    }

    @Override public void draw(Canvas canvas) {
        ColorStateList colors=getColor();
        if (!custom || colors==null) { super.draw(canvas); return; }
        int color=colors.getColorForState(getState(),colors.getDefaultColor());
        int a=getAlpha();
        paint.setColorFilter(getColorFilter());
        paint.setColor(color);
        paint.setAlpha(((color>>>24)*a+127)/255);
        paint.setStyle(Paint.Style.FILL);
        canvas.drawPath(shape,paint);
        if (edge!=0) {
            paint.setColor(edge);
            paint.setAlpha(((edge>>>24)*a+127)/255);
            paint.setStyle(Paint.Style.STROKE);
            canvas.drawPath(shape,paint);
        }
    }
}
