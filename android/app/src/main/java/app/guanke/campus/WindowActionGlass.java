package app.guanke.campus;

import android.animation.ValueAnimator;
import android.app.AlertDialog;
import android.graphics.Color;
import android.view.View;
import android.widget.Button;
import android.widget.ListView;

/** Use the window's own optical field. The platform still dispatches clicks,
 * keyboard focus, cancellation and the touch hotspot to the original view. */
final class WindowActionGlass extends WindowGlass {
    private final boolean primary,motion,destructive;
    private ValueAnimator press;
    private float goal;

    WindowActionGlass(View target,boolean night,boolean primary,boolean motion){
        this(target,night,primary,motion,false);
    }
    private WindowActionGlass(View target,boolean night,boolean primary,boolean motion,boolean destructive){
        super(target,night,24,true);
        this.primary=primary;this.motion=motion;this.destructive=destructive;
    }
    @Override int[] colors(){
        if(destructive)return new int[]{0xffa51c43,0xffb71739,0xff820f32};
        if(primary)return night?new int[]{0xff0949ae,0xff0751b5,0xff023489}
                :new int[]{0xff064cb8,0xff0754ba,0xff033899};
        return night?new int[]{0xff284467,0xff172c46,0xff243b5a}
                :new int[]{0xffdfedff,0xffffffff,0xffe1eaff};
    }
    // Keep white labels readable at peak pressure.
    @Override int light(){return primary?0x14ffffff:night?0x18dfffff:0xbaffffff;}
    @Override public boolean isStateful(){return true;}
    @Override protected boolean onStateChange(int[] state){
        boolean down=false,focus=false,hover=false;
        for(int s:state){
            if(s==android.R.attr.state_pressed)down=true;
            if(s==android.R.attr.state_focused)focus=true;
            if(s==android.R.attr.state_hovered)hover=true;
        }
        int ring=focus?(night||primary?Color.WHITE:0xff084ba8):0;
        boolean changed=focusColor!=ring;
        focusColor=ring;
        float next=down?1f:focus||hover?.42f:0f;
        if(goal==next)return changed;
        goal=next;
        if(press!=null)press.cancel();
        if(!motion||!ValueAnimator.areAnimatorsEnabled()||!isVisible()||
                !(getCallback() instanceof View)||!((View)getCallback()).isAttachedToWindow()){
            pressure=goal;invalidateSelf();return true;
        }
        if(press==null){
            press=new ValueAnimator();
            press.addUpdateListener(a->{
                if(!(getCallback() instanceof View)||!((View)getCallback()).isAttachedToWindow()){
                    a.cancel();pressure=goal;return;
                }
                pressure=(float)a.getAnimatedValue();invalidateSelf();
            });
        }
        press.setFloatValues(down?Math.max(.24f,pressure):pressure,goal);
        press.setDuration(down?105:245);press.start();
        return true;
    }
    @Override public void jumpToCurrentState(){
        if(press!=null&&press.isStarted())press.end();
        super.jumpToCurrentState();
    }
    @Override public boolean setVisible(boolean visible,boolean restart){
        if(!visible)jumpToCurrentState();
        return super.setVisible(visible,restart);
    }
    static void dialogButtons(AlertDialog dialog,boolean night,boolean motion,boolean destructive){
        ListView options=dialog.getListView();
        if(options!=null)options.setSelector(new WindowActionGlass(options,night,false,motion));
        for(int id:new int[]{AlertDialog.BUTTON_POSITIVE,AlertDialog.BUTTON_NEGATIVE,AlertDialog.BUTTON_NEUTRAL}){
            Button button=dialog.getButton(id);
            if(button==null||button.getVisibility()!=View.VISIBLE)continue;
            boolean main=id==AlertDialog.BUTTON_POSITIVE;
            button.setBackgroundTintList(null);
            button.setBackground(new WindowActionGlass(button,night,main,motion,main&&destructive));
            button.setTextColor(main?Color.WHITE:night?0xffabd1ff:0xff084ba8);
        }
    }
}
