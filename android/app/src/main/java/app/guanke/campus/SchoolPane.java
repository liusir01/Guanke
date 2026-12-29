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
    static boolean replacesSearch(JSONArray rows,String action){
        // A partial or older model must keep its toolbar fallback.
        return "allServices".equals(action)&&supports(rows)
                &&action.equals(display(find(rows,"school-services"),"action"));
    }
    void populate(LinearLayout page,JSONArray rows){
        LinearLayout[] lanes=sections(page);
        LinearLayout left=lanes[0],right=lanes[1];
        JSONObject services=find(rows,"school-services");
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);if(row==null)continue;
            switch(row.optString("rowKey")){
                case "school-overview":ui.place(left,overview(row),6);break;
                case "school-tasks":group(left,row,false);break;
                case "school-major":group(right,row,true);break;
                case "school-services":break;
                default:fallback(left,row);
            }
        }
        if(services!=null&&!display(services,"action").isEmpty()){
            LinearLayout panel=card();
            ui.place(panel,entry(services),0);ui.place(right,panel,12);
        }
    }
    private View overview(JSONObject item){
        JSONArray metrics=item.optJSONArray("choices");
        String sub=display(item,"sub");
        LinearLayout panel=ui.column();ui.pad(panel,16,15);
        panel.setBackground(gradient(new int[]{0xff1465c6,0xff2553c0,0xff4846ad},
                new int[]{0xff144a87,0xff293f8e,0xff3e3674},24));
        TextView heading=text(display(item,"title"),16,Color.WHITE,true);
        ui.place(panel,heading,0);
        if(metrics!=null&&metrics.length()>=3){
            boolean compact=queriesOnly(metrics,sub,item.optDouble("progress",-1));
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
                    LinearLayout.LayoutParams rule=ui.lp(Math.max(1,dp(.65f)),dp(compact?20:44));
                    rule.gravity=Gravity.CENTER_VERTICAL;pair.addView(divider,rule);
                }
                View view=compact?query(measure):mark(measure,stack?26:size);
                // Measure both metrics at their text height. MATCH_PARENT here
                // lets the 44dp divider determine the height of the whole row.
                LinearLayout.LayoutParams p=stack?ui.lp(-1,-2):ui.flex(-2);
                if(!stack)p.gravity=Gravity.TOP;
                if(i>0){if(stack)p.topMargin=dp(compact?0:8);else p.leftMargin=dp(16);}
                pair.addView(view,p);
            }
            ui.place(panel,pair,compact?4:13);
            JSONObject credits=metrics.optJSONObject(2);
            if(credits!=null)ui.place(panel,compact?query(credits):credits(credits,item),compact?0:10);
        }
        if(!sub.isEmpty()){
            TextView detail=text(sub,12,0xffecf3ff,false);
            detail.setPadding(0,0,0,dp(3));ui.place(panel,detail,5);
        }
        return panel;
    }
    static boolean queriesOnly(JSONArray metrics,String sub,double progress){
        if(sub.isEmpty()||progress>=0||metrics.length()!=3)return false;
        for(int i=0;i<metrics.length();i++){
            JSONObject metric=metrics.optJSONObject(i);
            if(metric==null||display(metric,"action").isEmpty())return false;
            String value=display(metric,"value");
            if(!value.isEmpty()&&!"—".equals(value)&&!"— / —".equals(value))return false;
        }
        return true;
    }
    private View query(JSONObject metric){
        String title=display(metric,"title");
        TextView link=text(title,13.5f,Color.WHITE,true);link.setMinHeight(dp(48));
        link.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",0xffe6efff,dp(14)),null);
        link.setCompoundDrawablePadding(dp(4));
        link.setContentDescription(join(title,"待查询"));
        ui.tap(link,display(metric,"action"));return link;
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
        int room=width-dp(32)-count.getCompoundPaddingLeft()-count.getCompoundPaddingRight();
        if(Math.ceil(key.getPaint().measureText(title))+Math.ceil(count.getPaint().measureText(count.getText().toString()))+dp(16)>room){
            ui.place(block,key,0);count.setGravity(Gravity.START);
            LinearLayout.LayoutParams p=ui.lp(-2,-2);p.topMargin=dp(4);block.addView(count,p);
        }else{
            LinearLayout line=ui.row();line.setGravity(Gravity.TOP);line.addView(key,ui.flex(-2));ui.addSpace(line,count,16);ui.place(block,line,0);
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
}
