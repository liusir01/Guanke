package app.guanke.campus;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import org.json.JSONObject;
import java.util.HashMap;

/** Device-local presentation only. Never change the user's OS navigation mode. */
final class TimetableDisplay {
    private final NativeUI ui;
    private final GlassSwitch.Transition toggle=new GlassSwitch.Transition();
    private final SharedPreferences preferences;
    // "hidden" records our last request, not the system's current visibility.
    // Android may re-create the bar controller after a configuration change.
    private boolean requested,hidden,covered,trial;
    private int originalBehavior;

    TimetableDisplay(NativeUI root){
        ui=root;
        preferences=root.host.getSharedPreferences("timetable-display",Context.MODE_PRIVATE);
        requested=preferences.getBoolean("immersive",false);
    }
    void beginDraft(){trial=requested;}
    void finishDraft(boolean apply){
        if(apply&&trial!=requested){
            requested=trial;
            preferences.edit().putBoolean("immersive",requested).apply();
            if(requested)ui.notice("查看课表时从边缘滑入，可唤出系统栏");
            refresh();
        }
        trial=requested;
    }
    View setting(){
        HashMap<String,Object> values=new HashMap<>();
        values.put("title","沉浸显示");values.put("on",trial);values.put("glyph","monitor-smartphone");
        return new GlassSwitch(ui,new JSONObject(values),true,toggle,enabled->{
            if(!ui.applyingPaper())trial=enabled;
        });
    }
    void covered(boolean value){
        covered=value;
        refresh();
    }
    private final Runnable reapply=this::restoreWindow;
    private void restoreWindow(){
        if(!ui.isAttachedToWindow()||!ui.hasWindowFocus()||ui.host.isFinishing()||ui.host.isDestroyed())return;
        refresh(true);
        ui.getRootView().requestApplyInsets();
    }
    // Coalesce focus, resume and configuration events in the next frame.
    // Never hide from an insets listener: edge swipes must remain usable.
    void windowChanged(){
        cancelPending();
        if(requested||hidden)ui.postOnAnimation(reapply);
    }
    void cancelPending(){ui.removeCallbacks(reapply);}
    private void refresh(){refresh(false);}
    @SuppressWarnings("deprecation")
    private void refresh(boolean force){
        boolean hide=requested&&!covered&&ui.getBackground() instanceof GlassMaterial.Sky&&
                ((GlassMaterial.Sky)ui.getBackground()).paper!=null;
        if(hide==hidden&&(!force||!hide))return;
        if(hide&&!ui.hasWindowFocus())return;
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController bars=ui.host.getWindow().getInsetsController();
            if(bars==null)return;
            if(hide){
                if(!hidden)originalBehavior=bars.getSystemBarsBehavior();
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.navigationBars());
            }else{
                bars.show(WindowInsets.Type.navigationBars());
                bars.setSystemBarsBehavior(originalBehavior);
            }
        }else{
            View decor=ui.host.getWindow().getDecorView();
            int flags=decor.getSystemUiVisibility();
            int immersive=View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            decor.setSystemUiVisibility(hide?flags|immersive:flags&~immersive);
        }
        hidden=hide;
    }
    void changed(){refresh();}
}
