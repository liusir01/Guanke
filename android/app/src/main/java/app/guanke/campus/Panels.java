package app.guanke.campus;

import android.app.AlertDialog;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.Build;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.*;

/** Compact controls, grade cards, and a preview shared with the live grid. */
final class Panels {
    final NativeUI ui;
    final MainActivity host;
    Panels(NativeUI model){ui=model;host=ui.host;}
    int dp(float n){return ui.dp(n);}
    int available(){return Math.min(dp(565),ui.safeWidth()-dp(14))-dp(30);}
    TextView button(JSONObject r,String label){
        TextView t=ui.pill(label,r.optString("action"),false);
        t.setTextSize(13);ui.pad(t,12,7);
        Glyph.prefix(t,r.optString("glyph","grid-2x2"),dp(17),dp(6));
        t.setContentDescription(label);return t;
    }
    View inline(JSONObject r){
        String name=r.optString("title"),action=r.optString("action");
        LinearLayout line=ui.row();ui.pad(line,3,1);
        TextView key=ui.bounded(name,action.equals("allServices")?16:13,action.equals("allServices")?ui.ink:ui.muted,action.equals("allServices"),2);
        line.addView(key,ui.flex(-2));
        TextView t=button(r,r.optString("value"));t.setMaxWidth(Math.round(available()*.52f));
        ui.addSpace(line,t,7);
        return line;
    }
    View filters(JSONObject data){
        LinearLayout group=ui.row();group.setBaselineAligned(false);
        JSONArray fields=data.optJSONArray("choices");
        if(fields==null)return group;
        for(int i=0;i<fields.length();i++){
            JSONObject f=fields.optJSONObject(i);
            String title=f.optString("title");JSONArray opts=f.optJSONArray("choices");
            String value=f.optString("value");
            if(opts==null)continue;
            for(int j=0;j<opts.length();j++)if(opts.optJSONObject(j).optBoolean("on"))value=opts.optJSONObject(j).optString("title");
            LinearLayout cell=ui.column();cell.setGravity(Gravity.CENTER);ui.pad(cell,4,9);
            cell.setBackground(new GlassMaterial.Shell(ui,18,false));
            TextView heading=ui.bounded(title,11.5f,ui.muted,false,1);
            Glyph.prefix(heading,f.optString("glyph","list-filter"),dp(14),dp(4));
            cell.addView(heading,ui.lp(-2,-2));
            String brief=value.replace("成绩从高到低","按成绩").replace("绩点从高到低","按绩点").replace("学分从高到低","按学分");
            TextView selected=ui.bounded(brief,13,ui.ink,true,1);selected.setGravity(Gravity.CENTER);
            selected.setAutoSizeTextTypeUniformWithConfiguration(dp(10),dp(13),1,android.util.TypedValue.COMPLEX_UNIT_PX);
            LinearLayout.LayoutParams lp=ui.lp(-1,dp(20));lp.topMargin=dp(3);cell.addView(selected,lp);
            cell.setContentDescription(title+"，"+value);cell.setFocusable(true);
            cell.setOnClickListener(v->select(v,f));
            LinearLayout.LayoutParams metric=ui.flex(-2);
            if(i>0)metric.leftMargin=dp(7);
            group.addView(cell,metric);
        }
        return group;
    }
    void select(View trigger,JSONObject f){
        JSONArray items=f.optJSONArray("choices");if(items==null||items.length()==0)return;
        int mode=ui.night()?android.R.style.Theme_Material:android.R.style.Theme_Material_Light;
        if(Build.VERSION.SDK_INT>=29&&items.length()<=24){
            PopupMenu menu=new PopupMenu(new ContextThemeWrapper(host,mode),trigger);
            menu.setForceShowIcon(true);
            for(int i=0;i<items.length();i++){
                JSONObject row=items.optJSONObject(i);boolean picked=row.optBoolean("on");
                MenuItem item=menu.getMenu().add(0,i+1,i,row.optString("title"));
                item.setIcon(Glyph.from(host,picked?"check":row.optString("glyph","list"),picked?ui.blue:ui.muted,dp(20)));
            }
            menu.setOnMenuItemClickListener(item->{choose(f,items.optJSONObject(item.getItemId()-1));return true;});
            menu.show();
        }else{
            ListView list=new ListView(host);
            list.setAdapter(new BaseAdapter(){
                public int getCount(){return items.length();}
                public long getItemId(int position){return position;}
                public JSONObject getItem(int position){return items.optJSONObject(position);}
                public View getView(int position,View old,ViewGroup parent){
                    JSONObject r=getItem(position);boolean on=r.optBoolean("on");
                    TextView text=ui.label(r.optString("title"),15,on?ui.blue:ui.ink,on,Gravity.CENTER_VERTICAL);
                    ui.pad(text,18,14);text.setMinHeight(dp(48));
                    Glyph.prefix(text,on?"check":r.optString("glyph","list"),dp(20),dp(10));return text;
                }
            });
            AlertDialog sheet=new AlertDialog.Builder(host,ui.night()?android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert)
                .setTitle(f.optString("title")).setView(list).create();
            list.setOnItemClickListener((parent,v,index,id)->{choose(f,items.optJSONObject(index));sheet.dismiss();});
            sheet.show();
        }
    }
    void choose(JSONObject field,JSONObject item){
        if(item==null||item.optBoolean("on"))return;
        if(!item.optString("action").isEmpty())ui.send(item.optString("action"));
        else ui.field(field.optInt("id"),item.optString("value"));
    }
    /** The checkbox only changes the local metric; opening a score never changes it. */
    View grade(JSONObject r){
        String name=r.optString("title"),score=r.optString("value"),credit=r.optString("credit"),point=r.optString("point");
        int tone=r.optInt("tone",0),signal=ui.statusInk(r,ui.ink);
        LinearLayout card=ui.column();
        card.setBackground(ui.round(ui.night()?0xe624354c:0xefffffff,21,ui.edge));ui.pad(card,12,10);
        LinearLayout top=ui.row();
        TextView value=ui.bounded(score,score.length()<=4?27:18,signal,true,1);
        value.setFontFeatureSettings("tnum");
        top.addView(value,ui.flex(-2));
        CheckBox pick=new CheckBox(host);pick.setContentDescription("绩点试算计入"+name);pick.setChecked(r.optBoolean("on"));
        pick.setButtonTintList(android.content.res.ColorStateList.valueOf(r.optBoolean("on")?ui.blue:ui.muted));
        pick.setOnCheckedChangeListener((v,on)->ui.field(r.optInt("id"),on?"1":"0"));
        top.addView(pick,ui.lp(dp(36),dp(38)));card.addView(top,ui.lp(-1,-2));
        TextView title=ui.bounded(name,14.5f,ui.ink,true,2);title.setMinLines(2);title.setGravity(Gravity.TOP);
        title.setLineSpacing(dp(1),1.04f);ui.place(card,title,4);
        String remark=r.optString("flag");
        if(!remark.isEmpty()&&!remark.equals(score))ui.place(card,ui.bounded(remark,11,signal,true,1),2);
        String detail=(credit.isEmpty()?"":credit+" 学分")+((point.isEmpty()||credit.isEmpty())?"":"   ")+(point.isEmpty()?"":"绩点 "+point);
        if(detail.isEmpty())detail=r.optString("attribute","");
        ui.place(card,ui.bounded(detail,11.5f,ui.muted,false,1),3);
        TextView parts=ui.bounded("分项得分",12,ui.front(tone),true,1);
        Glyph.prefix(parts,"chart-column",dp(15),dp(5));parts.setBackground(ui.round(ui.pale(tone),16,0));
        ui.pad(parts,9,6);ui.place(card,parts,10);
        ui.tap(card,r.optString("action"));return card;
    }
    void grades(LinearLayout parent,JSONArray rows,int start,int end){
        int columns=available()<dp(295)||host.getResources().getConfiguration().fontScale>1.30f?1:2;
        for(int i=start;i<end;i+=columns){
            LinearLayout row=ui.row();row.setBaselineAligned(false);ui.place(parent,row,10);
            for(int col=0;col<columns;col++){
                LinearLayout.LayoutParams p=ui.flex(-1);if(col>0)p.leftMargin=dp(10);
                row.addView(i+col<end?grade(rows.optJSONObject(i+col)):new Space(host),p);
            }
        }
    }
    static GradientDrawable paint(NativeUI ui,JSONObject style,int tone,boolean live,float maxRadius){
        int accent=ui.tint(tone),base=ui.pale(tone),depth=style.optInt("depth",1);
        if(depth==0)base=NativeUI.mix(base,ui.night()?0xff1d2b40:Color.WHITE,.72f);
        if(depth==2)base=NativeUI.mix(base,accent,ui.night()?.26f:.22f);
        if(live)base=NativeUI.mix(base,accent,.10f);
        GradientDrawable bg=new GradientDrawable();bg.setColor(base);
        bg.setCornerRadius(ui.dp(Math.min(maxRadius,style.optInt("radius",10))));
        return bg;
    }
    View slider(JSONObject data){
        int min=data.optInt("min"),max=data.optInt("max"),value=data.optInt("value");
        String label=data.optString("title");
        LinearLayout tray=ui.row();ui.pad(tray,6,0);
        TextView title=ui.bounded(label,13,ui.ink,true,1);
        Glyph.prefix(title,data.optString("glyph"),dp(16),dp(6));
        tray.addView(title,ui.lp(dp(93),-2));
        TextView result=ui.label(Integer.toString(value),14,ui.blue,true,Gravity.CENTER);
        SeekBar slider=new SeekBar(host);slider.setMin(min);slider.setMax(max);slider.setProgress(value);slider.setContentDescription(label);
        android.content.res.ColorStateList tint=android.content.res.ColorStateList.valueOf(ui.blue);
        slider.setThumbTintList(tint);slider.setProgressTintList(tint);
        slider.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(NativeUI.alpha(ui.muted,60)));
        slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            boolean dragging;
            public void onProgressChanged(SeekBar bar,int n,boolean touch){
                result.setText(Integer.toString(n));
                if(touch&&!dragging)ui.send(data.optString("action")+n);
            }
            public void onStartTrackingTouch(SeekBar bar){dragging=true;}
            public void onStopTrackingTouch(SeekBar bar){
                dragging=false;if(bar.getProgress()!=value)ui.send(data.optString("action")+bar.getProgress());
            }
        });
        tray.addView(slider,ui.flex(dp(44)));tray.addView(result,ui.lp(dp(25),dp(36)));return tray;
    }

    // The sample and the live board use the same layout. Reserve one line
    // for each requested detail before measuring a long course title.
    LinearLayout course(JSONObject c,JSONObject style,boolean wide,boolean thin,
                        boolean compact,int cellWidth,int cellHeight,int span){
        int tone=c.optInt("tone"),ink=ui.front(tone);
        String title=c.optString("title"),room=c.optString("sub"),teacher=c.optString("teacher"),flag=c.optString("flag");
        boolean single=span==1;
        int align=style.optInt("align"),anchor=style.optInt("anchor");
        int horizontal=align==1?Gravity.CENTER_HORIZONTAL:align==2?Gravity.END:Gravity.START;
        int vertical=anchor==2?Gravity.CENTER_VERTICAL:anchor==3?Gravity.BOTTOM:Gravity.TOP;
        LinearLayout card=ui.column();card.setGravity(horizontal|vertical);
        card.setBackground(paint(ui,style,tone,c.optBoolean("live"),Math.min(cellHeight,cellWidth)/ui.density*.5f));
        int inset=style.optInt("inset",5);
        int px=Math.max(0,Math.min(dp(wide?inset*1.6f:thin?inset*.65f:inset),Math.max(0,(cellWidth-dp(23))/2)));
        int py=dp(single?Math.min(2,inset):Math.min(wide?13:10,inset+(wide?4:2)));
        card.setPadding(px,py,px,py);
        boolean showRoom=style.optInt("room",1)!=0&&!room.isEmpty();
        boolean showTeacher=!teacher.isEmpty()&&(style.optInt("teacher")==1||
                style.optInt("teacher")==0&&(span>=3||wide&&span>=2&&!compact));
        boolean showTime=style.optInt("time")!=0&&!c.optString("time").isEmpty();
        boolean showFlag=!flag.isEmpty()&&!single;
        int secondary=(showRoom?1:0)+(showTeacher?1:0)+(showTime?1:0);
        float font=(wide?15:thin?11.6f:12.8f)+style.optInt("font");
        float caption=single?10:wide?12:thin?10:10.8f;
        int reserved=2*py+dp(secondary*(caption*1.3f+(single?0:2))+(showFlag?17:0));
        int lines=Math.max(1,Math.min(6,(int)((cellHeight-reserved)/(ui.density*(font*1.23f+1)))));
        if(showFlag){
            int signal=ui.statusInk(c,ink);
            TextView tag=courseText(flag,wide?11:10,signal,true,1,Gravity.CENTER_HORIZONTAL);
            tag.setBackground(ui.round(NativeUI.mix(ui.card,signal,ui.night()?.11f:.07f),9,0));
            ui.pad(tag,4,0);tag.setMaxWidth(Math.max(1,cellWidth-2*px));
            tag.setAutoSizeTextTypeUniformWithConfiguration(dp(8),dp(wide?11:10),1,android.util.TypedValue.COMPLEX_UNIT_PX);
            card.addView(tag,ui.lp(-2,dp(16)));
        }
        int color=single&&!flag.isEmpty()?ui.statusInk(c,ink):NativeUI.mix(ink,ui.ink,ui.night()?.46f:.42f);
        TextView heading=courseText(single&&!flag.isEmpty()?flag+" · "+title:title,font,color,style.optBoolean("bold",style.optInt("bold",1)>0),lines,horizontal);
        heading.setLineSpacing(ui.dp(.7f),1.0f);
        heading.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        heading.setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE);
        if(!wide&&!(single&&!flag.isEmpty())){
            JSONArray balanced=c.optJSONArray("balanced");
            int limit=(int)((cellWidth-2*px)/heading.getPaint().measureText("课"));
            if(balanced!=null&&limit>=2&&limit<=5)heading.setText(balanced.optString(limit-2,title));
        }
        card.addView(heading,anchor==0?new LinearLayout.LayoutParams(-1,0,1):ui.lp(-1,-2));
        if(showTime){
            String time=c.optString("time").split(" ",2)[0];
            ui.place(card,courseText(time,caption,ink,false,1,horizontal),single?0:2);
        }
        if(showTeacher)ui.place(card,courseText(teacher,caption,ink,false,1,horizontal),single?0:2);
        if(showRoom){
            TextView place=courseText(room,caption,ink,wide,1,horizontal);
            place.setFontFeatureSettings("tnum");
            if(wide&&!single&&align==0&&cellWidth>dp(91))Glyph.prefix(place,"map-pin",dp(13),dp(3));
            ui.place(card,place,single?0:2);
        }
        card.setContentDescription(title+" "+flag+" "+c.optString("time")+(showRoom?" "+room:"")+(showTeacher?" "+teacher:""));
        ui.tap(card,c.optString("action"));return card;
    }
    TextView courseText(String value,float font,int ink,boolean bold,int lines,int align){
        TextView v=ui.bounded(value,font,ink,bold,lines);
        v.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,font);v.setGravity(align|Gravity.TOP);
        v.setLineSpacing(0,1f);return v;
    }
    View settingSwitch(JSONObject data){
        Switch control=new Switch(host);
        boolean on=data.optBoolean("on");control.setShowText(false);
        control.setText(data.optString("title"));control.setTextSize(15);
        control.setTypeface(Typeface.DEFAULT_BOLD);control.setTextColor(ui.ink);
        control.setGravity(Gravity.CENTER_VERTICAL);control.setMinHeight(dp(52));
        control.setBackground(ui.round(ui.card,18,0));ui.pad(control,14,8);
        Glyph.prefix(control,data.optString("glyph"),dp(20),dp(10));
        control.setChecked(on);
        int[][] states={{android.R.attr.state_checked},{}};
        control.setTrackTintList(new android.content.res.ColorStateList(states,new int[]{ui.night()?0xff4b8add:0xff1370dc,ui.night()?0xff53637b:0xffb7c6d9}));
        control.setThumbTintList(android.content.res.ColorStateList.valueOf(Color.WHITE));
        control.setOnCheckedChangeListener((v,checked)->{if(checked!=on)ui.send(data.optString("action"));});
        return control;
    }
    View preview(JSONObject data){
        JSONObject style=data.optJSONObject("style");JSONArray rows=data.optJSONArray("choices");
        LinearLayout box=ui.column();ui.surface(box,22);ui.pad(box,9,9);
        if(style==null||rows==null)return box;
        if(style.optInt("frame",1)!=0)box.setBackground(ui.round(ui.card,22,NativeUI.alpha(ui.muted,64)));
        int gap=dp(style.optInt("gap",5)),gapV=dp(style.optInt("vertical",5));
        int width=(available()-dp(18)-3*gap)/4,height=dp(99)-gapV/2;
        LinearLayout strip=ui.row();box.addView(strip,ui.lp(-1,height));
        for(int i=0;i<rows.length();i++){
            LinearLayout.LayoutParams param=ui.flex(height);if(i>0)param.leftMargin=gap;
            strip.addView(course(rows.optJSONObject(i),style,false,false,false,width,height,2),param);
        }
        LinearLayout markers=ui.row();
        for(int i=0;i<rows.length();i++){
            View hint=new View(host);hint.setBackground(paint(ui,style,rows.optJSONObject((i+2)%4).optInt("tone"),false,5));
            LinearLayout.LayoutParams param=ui.flex(dp(9));if(i>0)param.leftMargin=gap;markers.addView(hint,param);
        }
        LinearLayout.LayoutParams params=ui.lp(-1,dp(9));params.topMargin=gapV;box.addView(markers,params);
        box.setContentDescription("课表格子预览");return box;
    }
}
