package app.guanke.campus;

import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read-only school summary. The bridge, never a local heuristic, decides
 * whether grade and credit snapshots are current for this term and user. */
final class SchoolPane extends CenterViews {
    SchoolPane(NativeUI ui,int available){super(ui,available,true);}
    static boolean supports(JSONArray rows){
        return find(rows,"school-overview")!=null;
    }
    void populate(LinearLayout page,JSONArray rows){
        LinearLayout[] lanes=sections(page);
        LinearLayout left=lanes[0],right=lanes[1];
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);if(row==null)continue;
            switch(row.optString("rowKey")){
                case "school-overview":ui.place(left,overview(row,find(rows,"school-plans")),6);break;
                case "school-plans":break;
                case "school-tasks":tasks(left,row);break;
                case "school-major":case "school-common":case "school-business":
                    group(right,row,true);break;
                default:fallback(left,row);
            }
        }
    }
    private View overview(JSONObject item,JSONObject plans){
        JSONArray metrics=item.optJSONArray("choices");
        LinearLayout panel=ui.column();ui.pad(panel,16,11);
        panel.setBackground(gradient(new int[]{0xff1465c6,0xff2553c0,0xff4846ad},
                new int[]{0xff144a87,0xff293f8e,0xff3e3674},24));
        LinearLayout top=ui.row();
        TextView heading=text(display(item,"title"),16,Color.WHITE,true);
        top.addView(heading,ui.flex(-2));
        if(plans!=null){
            TextView planning=ui.label(display(plans,"title"),13,Color.WHITE,true,Gravity.CENTER);
            planning.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",Color.WHITE,dp(14)),null);
            planning.setCompoundDrawablePadding(dp(4));planning.setMinHeight(dp(44));
            planning.setMaxWidth(Math.max(dp(102),width/2));ui.pad(planning,11,6);
            planning.setBackground(ui.round(0x27ffffff,22,0));
            planning.setContentDescription(join(display(plans,"title"),display(plans,"sub")));
            ui.tap(planning,display(plans,"action"));ui.addSpace(top,planning,9);
        }
        ui.place(panel,top,0);
        if(metrics!=null&&metrics.length()>=3){
            // Keep both measures at one type size and align the first baseline
            // of the numbers, even when a translated label occupies two lines.
            int half=(width-dp(54))/2;
            TextView probe=number("",30,Color.WHITE,Gravity.START);
            String left=display(metrics.optJSONObject(0),"value"),right=display(metrics.optJSONObject(1),"value");
            int size=30;
            while(size>22&&Math.max(probe.getPaint().measureText(left),probe.getPaint().measureText(right))>half){
                size-=2;probe.setTextSize(size);
            }
            boolean stack=width<dp(254*scale)||Math.max(probe.getPaint().measureText(left),probe.getPaint().measureText(right))>half;
            LinearLayout pair=stack?ui.column():ui.row();pair.setBaselineAligned(!stack);
            for(int i=0;i<2;i++){
                JSONObject measure=metrics.optJSONObject(i);if(measure==null)continue;
                if(!stack&&i==1){
                    View divider=new View(ui.host);divider.setBackgroundColor(0x38ffffff);
                    pair.addView(divider,ui.lp(Math.max(1,dp(.65f)),dp(44)));
                }
                View view=mark(measure,stack?26:size);
                // Measure both metrics at their text height. MATCH_PARENT here
                // lets the 44dp divider determine the height of the whole row.
                LinearLayout.LayoutParams p=stack?ui.lp(-1,-2):ui.flex(-2);
                if(!stack)p.gravity=Gravity.TOP;
                if(i>0){if(stack)p.topMargin=dp(8);else p.leftMargin=dp(16);}
                pair.addView(view,p);
            }
            ui.place(panel,pair,5);
            JSONObject credits=metrics.optJSONObject(2);
            if(credits!=null)ui.place(panel,credits(credits,item),8);
        }
        String sub=display(item,"sub");
        if(!sub.isEmpty()){
            TextView detail=text(sub,12,0xffecf3ff,false);
            detail.setPadding(0,0,0,dp(3));ui.place(panel,detail,5);
        }
        return panel;
    }
    private View mark(JSONObject metric,int size){
        LinearLayout group=ui.column();group.setMinimumHeight(dp(50));
        String title=display(metric,"title"),value=display(metric,"value"),action=display(metric,"action");
        TextView name=text(title,12.5f,0xffedf5ff,false);
        if(!action.isEmpty())name.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",0xffe6efff,dp(13)),null);
        name.setCompoundDrawablePadding(dp(4));group.addView(name,ui.lp(-2,-2));
        TextView count=number(value,size,Color.WHITE,Gravity.START);
        ui.place(group,count,3);
        group.setBaselineAlignedChildIndex(1);
        group.setContentDescription(join(title,spokenValue(value)));
        ui.tap(group,action);return group;
    }
    private View credits(JSONObject metric,JSONObject item){
        String title=display(metric,"title"),value=display(metric,"value"),action=display(metric,"action");
        if("学分进度".equals(title))title="已修 / 毕业要求（学分）";
        LinearLayout block=ui.column();block.setGravity(Gravity.CENTER_VERTICAL);block.setMinimumHeight(dp(48));
        TextView key=text(title,13,0xffeef6ff,false),count=number(value,15,Color.WHITE,Gravity.END);
        if(!action.isEmpty())count.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",0xffe6efff,dp(14)),null);
        count.setCompoundDrawablePadding(dp(3));
        if(key.getPaint().measureText(title)+count.getPaint().measureText(value)+dp(63)>width){
            ui.place(block,key,0);count.setGravity(Gravity.START);block.addView(count,ui.lp(-2,-2));
        }else{
            LinearLayout line=ui.row();line.setGravity(Gravity.TOP);line.addView(key,ui.flex(-2));ui.addSpace(line,count,7);ui.place(block,line,0);
        }
        double amount=item.optDouble("progress",Double.NaN);
        if(amount>=0&&!Double.isInfinite(amount)){
            LinearLayout track=ui.row();track.setBackground(ui.round(0x38ffffff,4,0));
            track.setWeightSum(1);
            View fill=new View(ui.host);fill.setBackground(ui.round(0xff93f4dc,4,0));
            track.addView(fill,new LinearLayout.LayoutParams(0,dp(6),(float)Math.min(1,amount)));
            ui.place(block,track,8);
        }
        block.setContentDescription(join(title,spokenValue(value)));
        ui.tap(block,action);return block;
    }
    static String spokenValue(String value){
        if(value.isEmpty()||value.equals("—")||value.equals("— / —"))return "待查询";
        return value.replace("—","待查询");
    }
    private void tasks(LinearLayout parent,JSONObject model){
        JSONArray items=model.optJSONArray("choices");
        if(items!=null&&items.length()>0){group(parent,model,false);return;}
        heading(parent,display(model,"title"));
        String message=display(model,"sub"),action=display(model,"action");
        LinearLayout line=ui.row();line.setBackground(ui.round(ui.card,18,0));
        ui.pad(line,14,12);line.setMinimumHeight(dp(52));
        icon(line,model.optString("glyph","calendar-days"),0,30);
        line.addView(text(message.isEmpty()?"暂无可显示的事项":message,13,ui.muted,false),ui.flex(-2));
        if(!action.isEmpty())ui.addSpace(line,Glyph.icon(ui,"chevron-right",ui.muted,15),6);
        ui.tap(line,action);ui.place(parent,line,8);
    }
}
