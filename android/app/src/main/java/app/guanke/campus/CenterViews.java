package app.guanke.campus;

import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Layout shared by the two centres. All counts, status and actions come
 * from the current display model, including when a query expires. */
class CenterViews {
    final NativeUI ui;
    final int width;
    final boolean wide;
    final float scale;
    CenterViews(NativeUI ui,int available,boolean allowSplit){
        this.ui=ui;
        scale=Math.max(1,ui.getResources().getConfiguration().fontScale);
        wide=allowSplit&&split(available/ui.density,scale);
        width=wide?(available-dp(18))/2:available;
    }
    static boolean split(float available,float scale){
        return available>=Math.max(628f,526f*scale);
    }
    int dp(float n){return ui.dp(n);}
    LinearLayout[] sections(LinearLayout page){
        if(!wide)return new LinearLayout[]{page,page};
        LinearLayout pair=ui.row();pair.setGravity(Gravity.TOP);pair.setBaselineAligned(false);
        LinearLayout left=ui.column(),right=ui.column();
        pair.addView(left,ui.flex(-2));LinearLayout.LayoutParams p=ui.flex(-2);p.leftMargin=dp(18);
        pair.addView(right,p);ui.place(page,pair,0);return new LinearLayout[]{left,right};
    }
    static JSONObject find(JSONArray rows,String key){
        for(int i=0;rows!=null&&i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);
            if(row!=null&&key.equals(row.optString("rowKey")))return row;
        }
        return null;
    }
    static String display(JSONObject row,String key){
        return row==null||row.isNull(key)?"":row.optString(key).trim();
    }
    static String join(String... parts){
        StringBuilder s=new StringBuilder();
        for(String p:parts)if(!p.isEmpty()){if(s.length()>0)s.append("，");s.append(p);}
        return s.toString();
    }
    TextView text(String value,float size,int color,boolean bold){
        return ui.label(value,size,color,bold,Gravity.START|Gravity.CENTER_VERTICAL);
    }
    TextView number(String value,float size,int color,int gravity){
        TextView count=ui.label(value.isEmpty()?"—":value,size,color,true,gravity);
        count.setFontFeatureSettings("tnum");return count;
    }
    LinearLayout card(){
        LinearLayout group=ui.column();group.setBackground(new GlassMaterial.Shell(ui,21,false));return group;
    }
    void heading(LinearLayout parent,String name){
        if(name.isEmpty())return;
        TextView title=text(name,16,ui.ink,true);ui.pad(title,4,1);
        if(Build.VERSION.SDK_INT>=28)title.setAccessibilityHeading(true);
        ui.place(parent,title,parent.getChildCount()==0?6:17);
    }
    void rule(LinearLayout parent,int inset){
        View line=new View(ui.host);line.setBackgroundColor(NativeUI.alpha(ui.muted,32));
        LinearLayout.LayoutParams p=ui.lp(-1,Math.max(1,dp(.55f)));
        p.leftMargin=dp(inset);p.rightMargin=dp(14);parent.addView(line,p);
    }
    void icon(LinearLayout parent,String glyph,int tone,int side){
        ImageView icon=Glyph.icon(ui,glyph,ui.front(tone),18);
        icon.setBackground(ui.round(ui.pale(tone),side*.34f,0));
        int inset=(side-18)/2;ui.pad(icon,inset,inset);
        LinearLayout.LayoutParams p=ui.lp(dp(side),dp(side));p.rightMargin=dp(10);
        parent.addView(icon,p);
    }
    GradientDrawable gradient(int[] light,int[] dark,int radius){
        GradientDrawable tint=new GradientDrawable(GradientDrawable.Orientation.TL_BR,ui.night()?dark:light);
        tint.setCornerRadius(dp(radius));return tint;
    }
    void progress(LinearLayout panel,JSONObject item,int tone,int gap){
        double value=item.optDouble("progress",Double.NaN);
        if(Double.isNaN(value)||Double.isInfinite(value)||value<0)return;
        View track=ui.meter(value,tone);
        track.setBackground(ui.round(NativeUI.alpha(ui.muted,38),5,0));
        track.setContentDescription("进度 "+Math.round(100*Math.min(1,value))+"%");
        ui.place(panel,track,gap);
    }
    void group(LinearLayout parent,JSONObject model,boolean shortcuts){
        JSONArray items=model.optJSONArray("choices");
        if(items==null||items.length()==0)return;
        String title=display(model,"title"),key=display(model,"rowKey");
        JSONObject first=items.optJSONObject(0);
        String sync=display(first,"sub");
        if("profile-tools".equals(key)&&"syncPanel".equals(display(first,"action"))&&!sync.isEmpty()
                &&!"同步课表和调停课".equals(sync)&&!"已同步".equals(sync)){
            LinearLayout line=ui.row();ui.pad(line,4,1);
            TextView label=text(title,16,ui.ink,true);
            if(Build.VERSION.SDK_INT>=28)label.setAccessibilityHeading(true);
            line.addView(label,ui.lp(-2,-2));
            TextView status=ui.label(sync,12,ui.muted,false,Gravity.END);
            LinearLayout.LayoutParams p=ui.flex(-2);p.leftMargin=dp(12);line.addView(status,p);
            ui.place(parent,line,17);
        }else heading(parent,title);
        LinearLayout content=card();
        ui.place(parent,content,9);
        if(shortcuts){
            ui.pad(content,3,4);
            int columns=Math.min(items.length(),ProfilePane.columns(width/(ui.density*scale),true));
            for(int i=0;i<items.length();i+=columns){
                LinearLayout row=ui.row();row.setBaselineAligned(false);
                for(int j=0;j<columns;j++){
                    JSONObject item=items.optJSONObject(i+j);
                    row.addView(item==null?new Space(ui.host):shortcut(item),ui.flex(-1));
                }
                ui.place(content,row,i==0?0:2);
            }
        }else{
            ui.pad(content,0,2);
            for(int i=0;i<items.length();i++){
                JSONObject item=items.optJSONObject(i);if(item==null)continue;
                if(i>0)rule(content,54);
                ui.place(content,entry(item,key.startsWith("profile-")),0);
            }
        }
    }
    private View shortcut(JSONObject item){
        LinearLayout cell=ui.column();cell.setGravity(Gravity.CENTER_HORIZONTAL);ui.pad(cell,2,9);
        String title=display(item,"title"),action=display(item,"action");
        String sub=display(item,"sub"),value=display(item,"value");
        int tone=item.optInt("tone");
        String glyph=action.equals("syncPanel")?"refresh-cw":item.optString("glyph","grid-2x2");
        ImageView icon=Glyph.icon(ui,glyph,ui.front(tone),21);
        icon.setBackground(ui.round(ui.pale(tone),13,0));ui.pad(icon,8,8);
        cell.addView(icon,ui.lp(dp(37),dp(37)));
        ui.place(cell,ui.label(title,12.5f,ui.ink,false,Gravity.CENTER),6);
        if(!value.isEmpty()&&!value.equals(sub))ui.place(cell,ui.label(value,11,ui.blue,true,Gravity.CENTER),3);
        cell.setContentDescription(join(title,sub,value));ui.tap(cell,action);return cell;
    }
    View entry(JSONObject item){return entry(item,false);}
    private View entry(JSONObject item,boolean inline){
        String title=display(item,"title"),sub=display(item,"sub"),value=display(item,"value");
        String action=display(item,"action");
        LinearLayout line=ui.row();line.setMinimumHeight(dp(51));ui.pad(line,13,9);
        icon(line,item.optString("glyph","book-open"),item.optInt("tone"),30);
        LinearLayout copy=ui.column();line.addView(copy,ui.flex(-2));
        TextView name=text(title,14.5f,ui.ink,true);
        ui.place(copy,name,0);
        if(inline&&value.isEmpty()){value=sub;sub="";}
        if(!sub.isEmpty())ui.place(copy,text(sub,12,ui.muted,false),4);
        if(!value.isEmpty()&&!value.equals(sub)){
            TextView detail=text(value,12.5f,ui.statusInk(item,ui.muted),false);
            float needed=name.getPaint().measureText(title)+detail.getPaint().measureText(value)+dp(103);
            if(needed<=width)ui.addSpace(line,detail,8);
            else ui.place(copy,detail,4);
        }
        if(!action.isEmpty())ui.addSpace(line,Glyph.icon(ui,"chevron-right",ui.muted,15),6);
        line.setContentDescription(join(title,sub,value));ui.tap(line,action);return line;
    }
    void fallback(LinearLayout parent,JSONObject row){
        View v=ui.makeRow(row);if(v!=null)ui.place(parent,v,8);
    }
}
