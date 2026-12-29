package app.guanke.campus;

import android.animation.ValueAnimator;
import android.app.AlertDialog;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.animation.LinearInterpolator;

/** Animate a single refracting surface. Routing never records the old form,
 * its text fields, or the Android system picker. */
final class GlassRoute {
    private GlassRoute() {}

    static void move(View box,int direction){
        Drawable background=box.getBackground();
        if(background instanceof WindowGlass){((WindowGlass)background).pulse(box);return;}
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
        WindowGlass.present(dialog,ui.night(),ui.motion(),false);
    }
}
