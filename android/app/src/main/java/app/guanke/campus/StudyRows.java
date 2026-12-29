package app.guanke.campus;

import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;

/** Native school-query rows. The panel keeps a single scroll view while the
 * data changes, and only a changed row or a newly disclosed course is built. */
final class StudyRows {
    private final NativeUI ui;
    private final HashMap<String,Cell> cells=new HashMap<>();
    private static final class Cell {
        final View view;
        final String model;
        Cell(View v,String s){view=v;model=s;}
    }
    StudyRows(NativeUI ui){this.ui=ui;}
    int dp(float x){return ui.dp(x);}
    void clear(){cells.clear();}

    // Only the check mark is mutable in place. A changed field index, course,
    // or action still invalidates this pair and all its listeners.
    private static void gradeShape(StringBuilder key,JSONObject item){
        java.util.Iterator<String> keys=item.keys();
        while(keys.hasNext()){
            String name=keys.next();
            if(name.equals("on"))continue;
            String value=item.optString(name);
            key.append(name).append(':').append(value.length()).append(':').append(value);
        }
        key.append('\n');
    }
    // Fold the edit buttons into the choices they change. Only join exact,
    // ordered pairs so a new service action can never disappear by accident.
    private static JSONArray comparisonEdits(JSONObject facts,JSONObject strip){
        if(strip==null||!"strip".equals(strip.optString("type")))return null;
        JSONArray fields=facts.optJSONArray("choices"),edits=strip.optJSONArray("choices");
        if(fields==null||edits==null||fields.length()!=edits.length()||edits.length()<1||edits.length()>3)return null;
        for(int i=0;i<edits.length();i++){
            JSONObject edit=edits.optJSONObject(i);
            if(fields.optJSONObject(i)==null||edit==null||!("compareEdit:"+i).equals(edit.optString("action")))return null;
        }
        return edits;
    }
    void update(LinearLayout body,JSONArray rows,boolean initial){
        if(initial)clear();
        HashMap<String,Cell> next=new HashMap<>();
        ArrayList<View> order=new ArrayList<>();
        HashSet<View> keep=new HashSet<>();
        int count=rows==null?0:rows.length(),reveal=0;
        for(int i=0;i<count;i++){
            JSONObject item=rows.optJSONObject(i);
            if(item==null)continue;
            String type=item.optString("type"),id=item.optString("rowKey","row-"+i);
            boolean grades=type.equals("grade");
            int start=i;
            String model=grades?"":item.toString();
            int columns=grades?ui.components.gradeColumns():0;
            // The counts describe two different populations. Keep their
            // bridge text intact, and invalidate the summary if only counts
            // change (two filters can legitimately result in the same GPA).
            JSONArray edits="facts".equals(type)?comparisonEdits(item,rows.optJSONObject(i+1)):null;
            if(edits!=null){
                model+="\n"+edits;
                i++;
            }
            String meta=null;
            if(id.equals("analysis-summary")&&i+1<count){
                JSONObject following=rows.optJSONObject(i+1);
                if(following!=null&&"analysis-meta".equals(following.optString("rowKey"))){
                    meta=following.optString("title");
                    model+="\n"+following;
                    i++;
                }
            }
            if(grades){
                StringBuilder shape=new StringBuilder().append(columns);
                gradeShape(shape,item);
                while(i+1<count&&i+1<start+columns&&"grade".equals(rows.optJSONObject(i+1).optString("type"))){
                    gradeShape(shape,rows.optJSONObject(++i));
                }
                model=shape.toString();
            }
            Cell old=cells.get(id);
            View v=old==null?null:old.view;
            // The local editor may be ahead of an asynchronous JS echo.
            // Do not replace the native composing buffer or steal IME focus.
            boolean composing=false;
            if(v!=null&&"search".equals(item.optString("input"))){
                View edit=v.findViewWithTag(Integer.valueOf(item.optInt("id")));
                composing=edit instanceof EditText&&edit.hasFocus();
            }
            if(old==null||!composing&&!old.model.equals(model)){
                if(grades)v=ui.components.gradePair(rows,start,i+1,columns);
                else if(edits!=null)v=ui.facts(item,edits);
                else if(meta!=null)v=summary(item,meta);
                else if(id.startsWith("analysis-")&&item.optString("action").startsWith("nativeExpand:"))
                    v=disclosure(item);
                else v=ui.makeRow(item);
                if(v==null)continue;
                LinearLayout.LayoutParams params=ui.lp(-1,-2);
                params.topMargin=dp(grades?10:type.equals("heading")?18:item.optBoolean("course")?5:8);
                v.setLayoutParams(params);
                if(!initial&&old==null&&item.optBoolean("course")&&reveal++<6&&ui.motion()){
                    v.setAlpha(.45f);
                    v.animate().alpha(1).setDuration(155).setInterpolator(ui.smooth).start();
                }
            }else if(grades&&v instanceof GradePair)((GradePair)v).updateChecks(ui.components,rows,start);
            next.put(id,new Cell(v,model));keep.add(v);order.add(v);
        }
        for(int i=body.getChildCount()-1;i>=0;i--){
            if(!keep.contains(body.getChildAt(i)))body.removeViewAt(i);
        }
        for(int i=0;i<order.size();i++){
            View v=order.get(i);
            if(body.getChildAt(i)==v)continue;
            if(v.getParent()==body)body.removeView(v);
            body.addView(v,i);
        }
        clear();cells.putAll(next);
    }

    private View disclosure(JSONObject data){
        boolean open=data.optBoolean("open");
        String title=data.optString("title");
        LinearLayout row=ui.row();
        row.setBackground(ui.round(open?ui.pale(0):ui.card,16,0));
        ui.pad(row,14,12);row.setMinimumHeight(dp(52));
        row.addView(Glyph.icon(ui,data.optString("glyph","book-open"),ui.blue,19),ui.lp(dp(19),dp(19)));
        LinearLayout.LayoutParams heading=ui.flex(-2);heading.leftMargin=dp(10);
        row.addView(ui.label(title,14.5f,ui.ink,true,Gravity.START),heading);
        ui.addSpace(row,Glyph.icon(ui,open?"chevron-up":"chevron-down",ui.muted,17),7);
        row.setContentDescription(title+(open?"，收起":"，展开"));
        ui.tap(row,data.optString("action"));
        return row;
    }

    static boolean reading(String title,String sub){
        String body=sub.isEmpty()?title:sub;
        return body.length()>=44||body.indexOf('\n')>=0;
    }
    // Long extracts and release notes use the full column. Reserve the icon
    // gutter for short hints and alerts, not every line of a paragraph.
    private View passage(String title,String sub){
        LinearLayout block=ui.column();
        block.setBackground(ui.round(ui.card,18,0));
        ui.pad(block,16,15);
        boolean hasHeading=!title.isEmpty()&&!sub.isEmpty();
        if(hasHeading){
            TextView heading=ui.label(title,16,ui.ink,true,Gravity.START);
            heading.setLineSpacing(dp(2),1.05f);
            if(android.os.Build.VERSION.SDK_INT>=28)heading.setAccessibilityHeading(true);
            block.addView(heading,ui.lp(-1,-2));
        }
        TextView text=ui.label(sub.isEmpty()?title:sub,15,ui.ink,false,Gravity.START);
        text.setLineSpacing(dp(4),1.12f);
        text.setTextIsSelectable(true);
        ui.place(block,text,hasHeading?9:0);
        return block;
    }
    View note(JSONObject data){
        String title=data.optString("title"),sub=data.optString("sub");
        if(title.isEmpty()&&sub.isEmpty())return null;
        boolean warn="warning".equals(data.optString("type"));
        if(!warn&&reading(title,sub))return passage(title,sub);
        int color=ui.statusInk(data,warn?ui.front(2):ui.blue);
        LinearLayout row=ui.row();row.setGravity(Gravity.TOP);
        row.setBackground(ui.round(warn?ui.pale(2):NativeUI.alpha(color,ui.night()?20:12),16,0));
        ui.pad(row,13,11);
        String icon=data.optString("glyph",warn?"badge-info":"info");
        row.addView(Glyph.icon(ui,icon,color,18),ui.lp(dp(18),dp(18)));
        LinearLayout labels=ui.column();
        LinearLayout.LayoutParams p=ui.flex(-2);p.leftMargin=dp(9);row.addView(labels,p);
        if(!title.isEmpty()){
            TextView text=ui.label(title,sub.isEmpty()?13.5f:15,warn?color:sub.isEmpty()?ui.muted:ui.ink,!sub.isEmpty(),Gravity.START);
            text.setLineSpacing(dp(3),1.06f);labels.addView(text,ui.lp(-1,-2));
        }
        if(!sub.isEmpty()){
            TextView secondary=ui.label(sub,13.5f,ui.muted,false,Gravity.START);
            secondary.setLineSpacing(dp(3),1.06f);ui.place(labels,secondary,title.isEmpty()?0:6);
        }
        if(warn)row.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        return row;
    }

    // Keep the main GPA and its two supporting figures together. Label width
    // and value length can both grow when a term includes many courses.
    View summary(JSONObject data){
        return summary(data,null);
    }
    private View summary(JSONObject data,String meta){
        JSONArray items=data.optJSONArray("choices");
        if(items==null||items.length()!=3)return ui.choices(data);
        boolean lead=data.optBoolean("emphasis")||"analysis-summary".equals(data.optString("rowKey"));
        String firstKey=items.optJSONObject(0).optString("title");
        if(!lead&&!firstKey.equals("加权均分")&&!firstKey.equals("平均绩点")&&
                !firstKey.equals("学分绩点和")&&!firstKey.equals("学分"))return ui.choices(data);
        int width=ui.components.available();
        float scale=ui.getResources().getConfiguration().fontScale;
        boolean stacked=width<dp((lead?268:284)*scale);
        LinearLayout panel=ui.column();
        if(lead){
            GradientDrawable background=new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                ui.night()?new int[]{0xff213f62,0xff21344f}:new int[]{0xffdeecff,0xffeff5ff});
            background.setCornerRadius(dp(21));panel.setBackground(background);
        }else panel.setBackground(ui.round(ui.card,18,0));
        ui.pad(panel,14,14);
        if(!stacked&&lead){
            LinearLayout content=ui.row();
            LinearLayout main=ui.column();
            JSONObject first=items.optJSONObject(0);
            TextView key=ui.label(first.optString("title"),13,ui.blue,true,Gravity.START);
            main.addView(key,ui.lp(-1,-2));
            TextView value=ui.label(first.optString("value"),30,ui.blue,true,Gravity.START);
            value.setFontFeatureSettings("tnum");ui.place(main,value,2);
            main.setContentDescription(first.optString("title")+"，"+first.optString("value"));
            content.addView(main,new LinearLayout.LayoutParams(0,-2,.435f));
            View rule=new View(ui.host);rule.setBackgroundColor(NativeUI.alpha(ui.blue,42));
            content.addView(rule,ui.lp(Math.max(1,dp(1)),dp(44)));
            LinearLayout side=ui.column();side.setPadding(dp(11),0,0,0);
            content.addView(side,new LinearLayout.LayoutParams(0,-2,.565f));
            for(int i=1;i<3;i++)ui.place(side,metricLine(items.optJSONObject(i),false),i==1?0:8);
            panel.addView(content,ui.lp(-1,-2));
        }else if(stacked){
            for(int i=0;i<3;i++)ui.place(panel,metricLine(items.optJSONObject(i),i==0&&lead),i>0?7:0);
        }else{
            LinearLayout bar=ui.row();bar.setBaselineAligned(false);
            for(int i=0;i<3;i++){
                JSONObject item=items.optJSONObject(i);
                LinearLayout group=ui.column();
                TextView value=ui.label(item.optString("value"),18,ui.ink,true,Gravity.CENTER);
                value.setFontFeatureSettings("tnum");
                group.addView(value,ui.lp(-1,-2));
                ui.place(group,ui.label(item.optString("title"),12,ui.muted,false,Gravity.CENTER),4);
                bar.addView(group,ui.flex(-2));
            }
            panel.addView(bar,ui.lp(-1,-2));
        }
        if(meta!=null&&!meta.isEmpty()){
            View line=new View(ui.host);line.setBackgroundColor(NativeUI.alpha(ui.blue,35));
            LinearLayout.LayoutParams p=ui.lp(-1,Math.max(1,dp(.6f)));p.topMargin=dp(12);
            panel.addView(line,p);
            String[] labels=meta.split("　",2);
            TextView first=ui.label(labels[0],12,ui.muted,false,Gravity.START);
            boolean fit=labels.length==2&&first.getPaint().measureText(labels[0])
                    +first.getPaint().measureText(labels[1])+dp(39)<=width;
            if(fit){
                LinearLayout pair=ui.row();
                pair.addView(first,ui.lp(-2,-2));
                pair.addView(ui.label(labels[1],12,ui.muted,false,Gravity.END),ui.flex(-2));
                ui.place(panel,pair,10);
            }else{
                first.setText(meta.replace('　','\n'));first.setLineSpacing(dp(3),1);
                ui.place(panel,first,10);
            }
        }
        return panel;
    }
    private View metricLine(JSONObject item,boolean primary){
        LinearLayout line=ui.row();line.setGravity(Gravity.TOP);line.setBaselineAligned(true);
        String key=item.optString("title"),number=item.optString("value");
        TextView label=ui.label(key,primary?14:12.5f,primary?ui.blue:ui.muted,primary,Gravity.START);
        TextView value=ui.label(number,primary?23:16,primary?ui.blue:ui.ink,true,Gravity.END);
        if(label.getPaint().measureText(key)+value.getPaint().measureText(number)+dp(40)>ui.components.available()){
            line.setOrientation(LinearLayout.VERTICAL);
            line.addView(label,ui.lp(-1,-2));
            value.setGravity(Gravity.START);
        }else line.addView(label,ui.flex(-2));
        value.setFontFeatureSettings("tnum");ui.addSpace(line,value,5);line.setContentDescription(key+"，"+number);
        return line;
    }
    private TextView badge(JSONObject data,int ink){
        TextView text=ui.label(data.optString("value"),12,ink,true,Gravity.CENTER);
        text.setBackground(ui.round(NativeUI.alpha(ink,ui.night()?23:16),13,0));
        ui.pad(text,8,5);text.setMaxWidth(Math.min(dp(120),Math.max(dp(78),ui.components.available()/3)));
        return text;
    }
    View credit(JSONObject data){
        String title=data.optString("title"),sub=data.optString("sub"),action=data.optString("action");
        String state=data.optString("value");
        int color=ui.statusInk(data,ui.muted);
        boolean course=data.optBoolean("course"),open=data.optBoolean("open");
        LinearLayout card=ui.column();
        card.setBackground(ui.round(course?NativeUI.alpha(color,ui.night()?18:11):ui.card,course?16:20,0));
        ui.pad(card,course?12:14,course?11:14);
        LinearLayout top=ui.row();
        int size=course?20:23;
        top.addView(Glyph.icon(ui,data.optString("glyph","book-open"),course?color:ui.blue,size),ui.lp(dp(size),dp(size)));
        TextView name=ui.label(title,course?15:16,ui.ink,true,Gravity.START);
        name.setLineSpacing(dp(2),1);LinearLayout.LayoutParams nameBox=ui.flex(-2);nameBox.leftMargin=dp(8);
        top.addView(name,nameBox);
        if(!state.isEmpty())ui.addSpace(top,badge(data,color),7);
        card.addView(top,ui.lp(-1,-2));
        StringBuilder hint=new StringBuilder(title);
        if(!state.isEmpty())hint.append("，").append(state);
        if(!sub.isEmpty()||!action.isEmpty()){
            LinearLayout line=ui.row();
            TextView caption=ui.label(sub,12.5f,ui.muted,false,Gravity.START);
            caption.setLineSpacing(dp(3),1);line.addView(caption,ui.flex(-2));
            if(!sub.isEmpty())hint.append("，").append(sub);
            if(!action.isEmpty()){
                TextView disclosure=ui.label(open?"收起":"明细",12.5f,ui.blue,true,Gravity.CENTER);
                disclosure.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,open?"chevron-up":"chevron-down",ui.blue,dp(15)),null);
                disclosure.setCompoundDrawablePadding(dp(3));ui.addSpace(line,disclosure,5);
            }
            ui.place(card,line,7);
        }
        JSONArray values=data.optJSONArray("choices");
        if(values!=null&&values.length()>0){
            LinearLayout line=ui.row();line.setBaselineAligned(false);
            for(int i=0;i<values.length();i++){
                JSONObject value=values.optJSONObject(i);
                int ink=ui.statusInk(value,ui.muted);
                LinearLayout column=ui.column();column.setGravity(Gravity.CENTER);
                TextView label=ui.label(value.optString("title"),11.5f,ink,false,Gravity.CENTER);
                Glyph.prefix(label,value.optString("glyph","book-open"),dp(13),dp(3));
                column.addView(label,ui.lp(-1,-2));
                TextView count=ui.label(value.optString("value"),17,ink,true,Gravity.CENTER);
                count.setFontFeatureSettings("tnum");ui.place(column,count,3);
                hint.append("，").append(value.optString("title")).append(value.optString("value")).append(" 学分");
                line.addView(column,ui.flex(-2));
            }
            double progress=data.optDouble("progress",-1);
            if(progress>=0)ui.place(card,ui.meter(progress,1),12);
            ui.place(card,line,12);
        }
        if(!action.isEmpty()){
            hint.append(open?"，收起课程明细":"，展开课程明细");
            card.setFocusable(true);
            GlassMaterial.Shell.response(ui,card);
            card.setOnClickListener(v->ui.send(action));
        }
        card.setContentDescription(hint);
        card.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        return card;
    }
}
