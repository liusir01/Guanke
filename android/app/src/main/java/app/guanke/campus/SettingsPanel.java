package app.guanke.campus;

import android.graphics.drawable.Drawable;
import android.graphics.drawable.LayerDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The two settings indexes share a text column, icon size and grouped surfaces. */
final class SettingsPanel {
    private final NativeUI ui;
    private final LinearLayout body;
    private final JSONArray rows;

    private SettingsPanel(NativeUI ui,LinearLayout body,JSONArray rows){
        this.ui=ui;this.body=body;this.rows=rows;
    }
    static boolean render(NativeUI ui,LinearLayout body,JSONObject panel){
        if(panel==null||body==null)return false;
        String key=panel.optString("key");
        JSONArray rows=panel.optJSONArray("rows");
        if(rows==null)return false;
        SettingsPanel page=new SettingsPanel(ui,body,rows);
        if(key.startsWith("globalSettings|"))return page.general();
        if(key.startsWith("gridStyle|课表样式|"))return page.grid();
        return false;
    }
    private JSONObject find(String key){
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);
            if(row!=null&&key.equals(row.optString("rowKey")))return row;
        }
        return null;
    }
    private static boolean command(JSONObject row){
        return row!=null&&!row.optString("title").isEmpty()&&!row.optString("action").isEmpty();
    }
    private static boolean switchRow(JSONObject row){
        return command(row)&&"styleSwitch".equals(row.optString("type"))&&row.has("on");
    }
    private static JSONObject menu(JSONObject row,String title){
        JSONArray choices=row==null?null:row.optJSONArray("choices");
        if(choices==null||choices.length()<2||title.isEmpty())return null;
        String current="";
        for(int i=0;i<choices.length();i++){
            JSONObject option=choices.optJSONObject(i);
            if(!command(option))return null;
            if(option.optBoolean("on"))current=option.optString("title");
        }
        if(current.isEmpty())return null;
        try{
            // caption enables the native selector's wide-text fallback.
            return new JSONObject().put("title",title).put("caption",title)
                    .put("choices",choices).put("value",current);
        }catch(JSONException invalid){return null;}
    }
    private boolean general(){
        JSONObject theme=menu(find("prefs-theme"),"显示模式");
        JSONObject start=menu(find("prefs-startAt"),"启动页面");
        JSONObject motion=find("prefs-motion"),news=find("prefs-bulletin");
        JSONObject style=find("prefs-style"),table=find("prefs-table");
        JSONArray fields=table==null?null:table.optJSONArray("choices");
        if(theme==null||start==null||!switchRow(motion)||!switchRow(news)||!command(style)
                ||fields==null||fields.length()!=2)return false;
        JSONObject days=fields.optJSONObject(0),launch=fields.optJSONObject(1);
        if(days==null||launch==null)return false;
        days=menu(days,days.optString("title"));launch=menu(launch,launch.optString("title"));
        if(days==null||launch==null)return false;

        LinearLayout appearance=group("外观与动效",6);
        add(appearance,link(theme,"monitor",0,false));
        add(appearance,toggle(motion,3));
        add(appearance,styleSwitch(ui.displayMode.setting(),"monitor-smartphone",2));
        LinearLayout home=group("启动与首页",20);
        add(home,link(start,"panels-top-left",1,false));
        add(home,toggle(news,2));
        LinearLayout timetable=group("课表",20);
        add(timetable,link(style,"palette",3,false));
        add(timetable,link(days,"calendar-days",0,false));
        add(timetable,link(launch,"panel-top-close",5,false));
        return true;
    }
    private boolean grid(){
        JSONObject preview=rows.optJSONObject(0),presets=find("grid-presets");
        if(preview==null||!"preview".equals(preview.optString("type"))||
                preview.optJSONObject("style")==null||preview.optJSONArray("choices")==null||
                preview.optJSONArray("choices").length()==0||presets==null||
                !"strip".equals(presets.optString("type")))return false;
        JSONArray lessons=preview.optJSONArray("choices");
        for(int i=0;i<lessons.length();i++)if(lessons.optJSONObject(i)==null)return false;
        JSONArray options=presets.optJSONArray("choices");
        if(options==null||options.length()!=4)return false;
        for(int i=0;i<options.length();i++)if(!command(options.optJSONObject(i)))return false;
        JSONObject[] entries={find("grid-entry-layout"),find("grid-entry-text"),
                find("grid-entry-paint"),find("grid-entry-wall")};
        for(JSONObject entry:entries)if(!command(entry))return false;
        View strip=ui.choices(presets);
        if(strip==null)return false;
        ui.place(body,ui.components.preview(preview),6);
        ui.place(body,strip,12);
        LinearLayout links=group("",18);
        int[] tones={0,1,3,5};
        for(int i=0;i<entries.length;i++)
            add(links,link(entries[i],entries[i].optString("glyph"),tones[i],true));
        return true;
    }
    private LinearLayout group(String name,int gap){
        if(!name.isEmpty()){
            TextView heading=ui.label(name,13,ui.muted,true,Gravity.START);
            heading.setPaddingRelative(ui.dp(13),0,0,0);
            if(android.os.Build.VERSION.SDK_INT>=28)heading.setAccessibilityHeading(true);
            ui.place(body,heading,gap);
        }
        LinearLayout card=ui.column();
        card.setBackground(new GlassMaterial.Shell(ui,22,false));
        ui.place(body,card,name.isEmpty()?gap:8);
        return card;
    }
    private void add(LinearLayout group,View row){
        if(group.getChildCount()>0){
            View rule=new View(ui.host);
            rule.setBackgroundColor(NativeUI.alpha(ui.muted,ui.night()?39:30));
            LinearLayout.LayoutParams p=ui.lp(-1,Math.max(1,ui.dp(.5f)));
            p.setMarginStart(ui.dp(58));p.setMarginEnd(ui.dp(14));group.addView(rule,p);
        }
        ui.place(group,row,0);
    }
    private Drawable icon(String glyph,int tone){
        Drawable mark=Glyph.from(ui.host,glyph,ui.night()?ui.front(tone):
                NativeUI.mix(ui.tint(tone),0xff071935,.24f),ui.dp(18));
        int size=ui.dp(32),pad=ui.dp(7);
        LayerDrawable tile=new LayerDrawable(new Drawable[]{ui.round(ui.pale(tone),10,0),mark});
        tile.setLayerInset(1,pad,pad,pad,pad);
        tile.setBounds(0,0,size,size);
        return tile;
    }
    private View toggle(JSONObject data,int tone){
        // Keep the switch's full-row touch handling, spring and accessibility role.
        return styleSwitch((TextView)ui.components.settingSwitch(data),data.optString("glyph"),tone);
    }
    private View styleSwitch(TextView row,String glyph,int tone){
        row.setBackground(null);row.setMinHeight(ui.dp(58));
        row.setMaxLines(Integer.MAX_VALUE);
        row.setCompoundDrawablesRelative(icon(glyph,tone),null,null,null);
        row.setCompoundDrawablePadding(ui.dp(12));
        return row;
    }
    private View link(JSONObject data,String glyph,int tone,boolean detail){
        boolean menu=data.has("choices");
        String title=data.optString("title"),value=data.optString("value"),sub=data.optString("sub");
        LinearLayout line=ui.row();line.setBaselineAligned(false);
        ui.pad(line,14,detail?12:9);line.setMinimumHeight(ui.dp(detail?72:58));
        ImageView tile=new ImageView(ui.host);tile.setImageDrawable(icon(glyph,tone));
        tile.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams left=ui.lp(ui.dp(32),ui.dp(32));
        left.setMarginEnd(ui.dp(12));line.addView(tile,left);
        LinearLayout copy=ui.column();
        TextView label=ui.label(title,15,ui.ink,true,Gravity.START);
        // In the style index the subtitle describes the full scope of the page.
        // Only show the selected value when it also fits on the first line.
        TextView current=ui.label(value,14,ui.muted,false,Gravity.START);
        int room=ui.components.available()-ui.dp(108);
        if(!value.isEmpty()&&(!detail||label.getPaint().measureText(title)+
                current.getPaint().measureText(value)<room)){
            ui.place(copy,new LabelPair(ui,label,current,10,-1),0);
        }else ui.place(copy,label,0);
        if(detail&&!sub.isEmpty())ui.place(copy,ui.label(sub,13,ui.muted,false,Gravity.START),5);
        copy.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        line.addView(copy,ui.flex(-2));
        ImageView arrow=Glyph.icon(ui,menu?"chevron-down":"chevron-right",ui.muted,16);
        LinearLayout.LayoutParams right=ui.lp(ui.dp(16),ui.dp(16));right.setMarginStart(ui.dp(8));
        line.addView(arrow,right);
        line.setContentDescription(title+(value.isEmpty()?"":"，"+value)+(detail?"，"+sub:""));
        if(menu){
            line.setOnClickListener(v->ui.components.select(v,data));
            ui.touchFeedback(line);
        }else ui.tap(line,data.optString("action"));
        return line;
    }
}
