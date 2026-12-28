package app.guanke.campus;

import android.animation.ValueAnimator;
import android.app.AlertDialog;
import android.graphics.*;
import android.graphics.drawable.*;
import android.view.*;
import android.view.animation.LinearInterpolator;

/** Standalone windows have no local page to sample. The lens sees only its
 * own opaque colour field, never a document, school page or login form. */
final class WindowGlass extends Drawable {
    private final float d,radius;
    private final boolean night;
    private final RectF box=new RectF();
    private final Paint glass=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Matrix drift=new Matrix();
    private final KyantHighlight edge=new KyantHighlight(true);
    private Shader field,gleam;
    private KyantLens lens;
    private ValueAnimator phase;
    private float depth,progress;
    private int alpha=255;
    private boolean tried;

    WindowGlass(View target,boolean dark,int corners){
        d=target.getResources().getDisplayMetrics().density;radius=corners*d;night=dark;
    }
    @Override protected void onBoundsChange(Rect area){
        box.set(area);if(box.isEmpty())return;
        field=new LinearGradient(box.left,box.top,box.right,box.bottom,
                night?new int[]{0xff304a6c,0xff1b2b44,0xff263d5d}:new int[]{0xffd8ecff,0xfffafcff,0xffe1e9ff},
                null,Shader.TileMode.CLAMP);
        gleam=new RadialGradient(0,0,Math.max(d,Math.min(158*d,box.width()*.46f)),
                night?0x50b4dcff:0xceffffff,0x00ffffff,Shader.TileMode.CLAMP);
    }
    @Override public void draw(Canvas canvas){
        if(box.isEmpty()||field==null)return;
        float curve=Math.min(radius,Math.min(box.width(),box.height())*.5f);
        Shader color=field;
        if(depth>.005f&&canvas.isHardwareAccelerated()){
            if(!tried){lens=KyantLens.create();tried=true;}
            if(lens!=null)try{color=lens.refract(field,box,curve,15*d,20*d*depth,.48f*depth);}
            catch(RuntimeException|LinkageError unsupported){lens=null;}
        }
        glass.setShader(color);glass.setAlpha(alpha);
        canvas.drawRoundRect(box,curve,curve,glass);
        if(depth>.005f){
            drift.setTranslate(box.left+box.width()*(.08f+.84f*progress),box.top+10*d);
            gleam.setLocalMatrix(drift);glass.setShader(gleam);glass.setAlpha(Math.round(alpha*depth));
            canvas.drawRoundRect(box,curve,curve,glass);
        }
        glass.setShader(null);edge.draw(canvas,box,curve,d,alpha/255f,progress-.5f);
    }
    @Override public void getOutline(Outline out){
        if(getBounds().isEmpty())out.setEmpty();else out.setRoundRect(getBounds(),radius);
    }
    @Override public void setColorFilter(ColorFilter filter){glass.setColorFilter(filter);invalidateSelf();}
    @Override public void setAlpha(int value){alpha=value;invalidateSelf();}
    @Override public int getAlpha(){return alpha;}
    @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}

    // Only the short toolbar or dialog frame moves. The document or browser
    // underneath retains its exact coordinates, focus and gesture ownership.
    static void enter(View surface,boolean motion){
        if(!surface.isAttachedToWindow()){
            surface.post(()->{if(surface.isAttachedToWindow())enter(surface,motion);});
            return;
        }
        Drawable bg=surface.getBackground();
        surface.animate().cancel();
        if(!motion||!ValueAnimator.areAnimatorsEnabled()){
            if(bg instanceof WindowGlass)((WindowGlass)bg).rest();
            surface.setScaleX(1);surface.setScaleY(1);surface.setTranslationY(0);
            return;
        }
        float density=surface.getResources().getDisplayMetrics().density;
        surface.setScaleX(.968f);surface.setScaleY(.946f);surface.setTranslationY(9*density);
        surface.animate().scaleX(1).scaleY(1).translationY(0).setDuration(286).setInterpolator(SheetHeader.OPEN).start();
        if(bg instanceof WindowGlass)((WindowGlass)bg).pulse(surface);
        else GlassRoute.move(surface,0);
    }
    private void rest(){
        if(phase!=null)phase.cancel();
        depth=0;progress=.5f;invalidateSelf();
    }
    private void pulse(View target){
        if(phase!=null)phase.cancel();
        phase=ValueAnimator.ofFloat(0,1);phase.setDuration(310);phase.setInterpolator(new LinearInterpolator());
        phase.addUpdateListener(a->{
            if(target.getBackground()!=this||!target.isAttachedToWindow()){
                a.cancel();depth=0;
            }else{
                progress=a.getAnimatedFraction();
                depth=progress>=1?0:(float)Math.sin(Math.PI*Math.pow(progress,.74));
            }
            invalidateSelf();
        });
        phase.start();
    }
    static void present(AlertDialog.Builder builder,boolean night,boolean motion){
        AlertDialog dialog=builder.create();Window window=dialog.getWindow();
        if(window!=null){
            float d=dialog.getContext().getResources().getDisplayMetrics().density;
            window.setBackgroundDrawable(new InsetDrawable(new ColorDrawable(Color.TRANSPARENT),Math.round(14*d)));
            window.setWindowAnimations(0);window.setDimAmount(.36f);
        }
        dialog.show();
        View body=dialog.findViewById(android.R.id.content);
        if(body==null||window==null)return;
        body.setBackground(new WindowGlass(body,night,26));
        body.setOutlineProvider(ViewOutlineProvider.BACKGROUND);body.setClipToOutline(true);
        enter(body,motion);
    }
}
