package app.guanke.campus;

import android.animation.ValueAnimator;
import android.app.AlertDialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.InsetDrawable;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.view.Window;
import android.view.animation.LinearInterpolator;

/** Animate a single refracting surface. Routing never records the old form,
 * its text fields, or the Android system picker. */
final class GlassRoute {
    private GlassRoute() {}

    static void move(View box,int direction){
        Drawable background=box.getBackground();
        if(!(background instanceof GlassMaterial.Shell))return;
        ((GlassMaterial.Shell)background).transition(box,direction);
    }

    static ValueAnimator animate(GlassMaterial.Shell glass,View box,int direction){
        boolean leaving=direction==2;
        ValueAnimator phase=ValueAnimator.ofFloat(0,1);
        phase.setDuration(leaving?175:direction==0?338:284);
        phase.setInterpolator(new LinearInterpolator());
        phase.addUpdateListener(a->{
            if(box.getBackground()!=glass||box.getWindowVisibility()==View.GONE){
                a.cancel();glass.route(0,.5f);return;
            }
            float t=(float)a.getAnimatedValue();
            float lift=t>=1f?0f:(float)Math.sin(Math.PI*Math.pow(t,.74));
            float offset=direction==0||leaving?.5f:direction<0?.08f+.84f*t:.92f-.84f*t;
            glass.route(lift,offset);
        });
        phase.start();
        return phase;
    }

    /** AlertDialog retains its native buttons, focus order, IME and cancellation. */
    static void present(NativeUI ui,AlertDialog dialog){
        Window window=dialog.getWindow();
        if(window!=null){
            window.setBackgroundDrawable(new InsetDrawable(new ColorDrawable(Color.TRANSPARENT),ui.dp(14)));
            window.setDimAmount(.32f);
            window.setWindowAnimations(0);
        }
        dialog.show();
        View content=dialog.findViewById(android.R.id.content);
        if(content==null||window==null)return;
        content.setBackground(new GlassMaterial.Shell(ui,26,true));
        content.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
        content.setClipToOutline(true);
        if(!ui.motion())return;
        content.setAlpha(.35f);content.setTranslationY(ui.dp(14));
        content.setScaleX(.946f);content.setScaleY(.946f);
        content.animate().scaleX(1).scaleY(1).alpha(1).translationY(0)
                .setInterpolator(SheetHeader.OPEN).setDuration(286).start();
        move(content,0);
    }
}
