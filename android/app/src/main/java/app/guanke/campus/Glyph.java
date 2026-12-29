package app.guanke.campus;

import android.content.Context;
import android.graphics.drawable.Drawable;
import android.widget.ImageView;
import android.widget.TextView;
import android.view.View;
import org.json.JSONObject;
import java.util.HashMap;

/** Native vectors compiled from the bundled Lucide set. Cache resource IDs,
 * never a mutable tinted drawable or a reference to an activity. */
final class Glyph {
    private static final HashMap<String,Integer> ids=new HashMap<>();
    static int id(Context c,String glyph){
        String name="gk_"+glyph.replace('-','_');
        Integer id=ids.get(name);
        if(id==null){
            id=c.getResources().getIdentifier(name,"drawable",c.getPackageName());
            if(id==0)id=R.drawable.gk_grid_2x2;
            ids.put(name,id);
        }
        return id;
    }
    static Drawable from(Context c,String glyph,int tint,int pixels){
        Drawable icon=c.getDrawable(id(c,glyph)).mutate();
        icon.setTint(tint);icon.setBounds(0,0,pixels,pixels);return icon;
    }
    static void prefix(TextView label,String glyph,int pixels,int gap){
        Drawable d=from(label.getContext(),glyph,label.getCurrentTextColor(),pixels);
        label.setCompoundDrawablesRelative(d,null,null,null);
        label.setCompoundDrawablePadding(gap);
    }
    static ImageView icon(NativeUI ui,String glyph,int ink,float size){
        ImageView v=new ImageView(ui.host);
        v.setImageDrawable(from(ui.host,glyph,ink,ui.dp(size)));
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        return v;
    }
    static ImageView tile(NativeUI ui,JSONObject row,int tone,int side){
        ImageView v=icon(ui,row.optString("glyph","grid-2x2"),ui.front(tone),21);
        int inset=ui.dp((side-21)/2f);
        v.setPadding(inset,inset,inset,inset);v.setBackground(ui.round(ui.pale(tone),side*.33f,0));return v;
    }
}
