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
    private boolean requested,hidden,covered;
    private int originalBehavior;

    TimetableDisplay(NativeUI root){
        ui=root;
        preferences=root.host.getSharedPreferences("timetable-display",Context.MODE_PRIVATE);
        requested=preferences.getBoolean("immersive",false);
    }
    View setting(){
        HashMap<String,Object> values=new HashMap<>();
        values.put("title","沉浸显示");values.put("on",requested);values.put("glyph","monitor-smartphone");
        return new GlassSwitch(ui,new JSONObject(values),true,toggle,enabled->{
            requested=enabled;
            preferences.edit().putBoolean("immersive",enabled).apply();
            if(enabled)ui.notice("查看课表时从屏幕边缘滑入，可唤出系统栏");
            refresh();
        });
    }
    void covered(boolean value){
        covered=value;
        refresh();
    }
    @SuppressWarnings("deprecation")
    private void refresh(){
        boolean hide=requested&&!covered&&ui.getBackground() instanceof GlassMaterial.Sky&&
                ((GlassMaterial.Sky)ui.getBackground()).paper!=null;
        if(hide==hidden)return;
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController bars=ui.host.getWindow().getInsetsController();
            if(bars==null)return;
            if(hide){
                originalBehavior=bars.getSystemBarsBehavior();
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
