package app.guanke.campus;

import android.content.Context;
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
}
