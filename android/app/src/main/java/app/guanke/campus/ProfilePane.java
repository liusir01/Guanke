package app.guanke.campus;

import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Display only the current snapshot. The term progress and its course
 * counts refer to scheduled classes. The attendance query stays separate. */
final class ProfilePane extends CenterViews {
    ProfilePane(NativeUI ui,int available){super(ui,available,true);}
    private ProfilePane(NativeUI ui){super(ui,ui.components.available(),false);}
    static boolean supports(JSONArray rows){
        return find(rows,"profile-account")!=null&&find(rows,"profile-term")!=null;
    }
    static int columns(float dp,boolean quick){
        return dp>=(quick?282:660)?4:dp>=(quick?158:260)?2:1;
    }
    void populate(LinearLayout page,JSONArray rows){
        LinearLayout[] lanes=sections(page);
        LinearLayout left=lanes[0],right=lanes[1];
        JSONObject stats=find(rows,"profile-stats"),brand=find(rows,"profile-brand"),report=find(rows,"profile-report");
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);if(row==null)continue;
            switch(row.optString("rowKey")){
                case "profile-account":ui.place(left,account(row),6);break;
                case "profile-term":{
                    ui.place(left,term(row,stats),12);
                    // Keep one named report action next to the figures. Older
                    // snapshots may have the term link without a report row.
                    String fallback=display(row,"reportAction");
                    if(!display(report,"action").isEmpty()){
                        LinearLayout panel=card();
                        panel.setBackground(gradient(new int[]{0xffe0ecff,0xfff5f1ff},
                                new int[]{0xff233d5a,0xff343050},18));
                        ui.place(panel,entry(report),0);ui.place(left,panel,8);
                    }else if(!fallback.isEmpty())ui.place(left,ui.pill("学期报告",fallback,false),8);
                    break;
                }
                case "profile-stats":case "profile-brand":case "profile-report":break;
                case "profile-tools":group(left,row,true);break;
                case "profile-settings":case "profile-links":group(right,row,false);break;
                default:fallback(left,row);
            }
        }
        if(brand!=null){
            TextView footer=ui.label(display(brand,"title"),12,ui.muted,false,Gravity.CENTER);
            ui.pad(footer,8,9);ui.place(page,footer,11);
        }
    }
    void aboutBrand(LinearLayout parent,JSONObject row){
        LinearLayout identity=ui.row();
        identity.setGravity(Gravity.CENTER_VERTICAL);
        identity.setBackground(gradient(new int[]{0xff1463c6,0xff354cb5},
                new int[]{0xff183d68,0xff333361},21));
        ui.pad(identity,16,16);
        LinearLayout.LayoutParams logo=ui.lp(dp(54),dp(54));
        logo.setMarginEnd(dp(14));
        ImageView icon=portrait("",0,false);
        icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        identity.addView(icon,logo);
        LinearLayout content=ui.column();
        String version=display(row,"value");
        ui.place(content,text(display(row,"title")+(version.isEmpty()?"":"  "+version),20,Color.WHITE,true),0);
        ui.place(content,text(display(row,"sub"),13,0xffe7efff,false),4);
        identity.addView(content,ui.flex(-2));
        ui.place(parent,identity,6);
    }
    private ImageView portrait(String glyph,int tone,boolean custom){
        ImageView icon;
        if(custom&&!glyph.isEmpty()){
            icon=Glyph.icon(ui,glyph,ui.front(tone),32);
            icon.setBackground(ui.round(ui.pale(tone),28,0));ui.pad(icon,12,12);
        }else{
            icon=new ImageView(ui.host);
            icon.setImageResource(R.mipmap.ic_launcher);
            icon.setScaleType(ImageView.ScaleType.CENTER_CROP);
            icon.setBackground(ui.round(Color.WHITE,28,0));icon.setClipToOutline(true);
        }
        return icon;
    }
    private View avatar(JSONObject item){
        String edit=display(item,"editAction");
        FrameLayout control=new FrameLayout(ui.host);
        ImageView icon=portrait(display(item,"glyph"),item.optInt("tone"),item.optBoolean("customAvatar"));
        control.addView(icon,new FrameLayout.LayoutParams(dp(50),dp(50),Gravity.TOP|Gravity.START));
        if(!edit.isEmpty()){
            ImageView editIcon=Glyph.icon(ui,"pencil",0xff1655af,12);
            editIcon.setBackground(ui.round(0xfff3f8ff,12,0));ui.pad(editIcon,5,5);
            control.addView(editIcon,new FrameLayout.LayoutParams(dp(22),dp(22),Gravity.BOTTOM|Gravity.END));
            control.setContentDescription(item.optBoolean("guest")?"自定义头像":"编辑头像和个人信息");ui.tap(control,edit);
        }
        return control;
    }
    static boolean accountStack(int room,int state,int gap,int link){
        return state>0&&link>0&&state>room-gap-link;
    }
    private static int naturalWidth(TextView text){
        return (int)Math.ceil(text.getPaint().measureText(text.getText().toString()))
                +text.getCompoundPaddingLeft()+text.getCompoundPaddingRight();
    }
    // Keep each field intact. Align the start of a second column between
    // rows when possible, and make room for a longer class name when needed.
    static int firstColumn(int room,int gap,int first,int second){
        if(first<=0||second<=0||first+gap+second>room)return 0;
        int width=room-gap;
        return Math.max(first,Math.min(width/2,width-second));
    }
    private LinearLayout field(String label,String value){
        if(value.isEmpty())return null;
        LinearLayout line=ui.row();line.setGravity(Gravity.TOP);
        TextView key=text(label,12.5f,0xffd7e7ff,false),detail=text(value,13.5f,Color.WHITE,false);
        detail.setFontFeatureSettings("tnum");
        detail.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        line.addView(key,ui.lp(-2,-2));
        LinearLayout.LayoutParams p=ui.flex(-2);p.setMarginStart(dp(9));
        line.addView(detail,p);
        line.setContentDescription(label+"，"+value);
        line.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        key.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        detail.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        return line;
    }
    private int fieldWidth(LinearLayout field){
        if(field==null)return 0;
        return naturalWidth((TextView)field.getChildAt(0))+naturalWidth((TextView)field.getChildAt(1))+dp(12);
    }
    private void fieldPair(LinearLayout box,int available,LinearLayout left,LinearLayout right){
        int gap=dp(18),w=firstColumn(available,gap,fieldWidth(left),fieldWidth(right));
        int top=box.getChildCount()==0?0:6;
        if(w>0){
            LinearLayout pair=ui.row();pair.setGravity(Gravity.TOP);pair.setBaselineAligned(false);
            pair.addView(left,ui.lp(w,-2));
            LinearLayout.LayoutParams p=ui.flex(-2);p.setMarginStart(gap);
            pair.addView(right,p);
            ui.place(box,pair,top);
        }else{
            if(left!=null)ui.place(box,left,top);
            if(right!=null)ui.place(box,right,left==null?top:6);
        }
    }
    private void schoolFields(LinearLayout content,JSONObject item,int available){
        LinearLayout box=ui.column();
        fieldPair(box,available,field("学院",display(item,"college")),field("专业",display(item,"major")));
        fieldPair(box,available,field("年级",display(item,"yearLabel")),field("班级",display(item,"classLabel")));
        if(box.getChildCount()==0)return;
        View line=new View(ui.host);line.setBackgroundColor(0x36ffffff);
        LinearLayout.LayoutParams edge=ui.lp(-1,Math.max(1,dp(.6f)));edge.topMargin=dp(10);
        content.addView(line,edge);ui.place(content,box,9);
    }
    private void accountState(LinearLayout copy,JSONObject item,int width){
        String status=display(item,"status"),tail=display(item,"accountTail");
        if(!tail.matches("•••• [0-9]{4}"))tail="";
        TextView state=text(status,12.5f,0xffeef6ff,false),number=text(tail,12.5f,0xffeef6ff,false);
        number.setFontFeatureSettings("tnum");
        if(!tail.isEmpty())number.setContentDescription("教务账号尾号 "+tail.replace("•••• ",""));
        if(status.isEmpty()&&tail.isEmpty())return;
        if(!tail.isEmpty()&&!status.isEmpty()&&naturalWidth(state)+dp(19)+naturalWidth(number)<=width){
            LinearLayout row=ui.row();row.setBaselineAligned(false);
            row.addView(state,ui.lp(-2,-2));
            View rule=new View(ui.host);rule.setBackgroundColor(0x5fffffff);
            LinearLayout.LayoutParams p=ui.lp(Math.max(1,dp(.7f)),dp(11));
            p.leftMargin=p.rightMargin=dp(8);p.gravity=Gravity.CENTER_VERTICAL;row.addView(rule,p);
            row.addView(number,ui.lp(-2,-2));ui.place(copy,row,3);
        }else{
            if(!status.isEmpty())ui.place(copy,state,3);
            if(!tail.isEmpty())ui.place(copy,number,2);
        }
    }
    private View account(JSONObject item){
        boolean guest=item.optBoolean("guest");
        FrameLayout shell=new FrameLayout(ui.host);
        shell.setBackground(gradient(new int[]{0xff1164c8,0xff2455c5,0xff5144af},
                new int[]{0xff154889,0xff293f91,0xff42346d},25));
        shell.setClipToOutline(true);
        ImageView emblem=Glyph.icon(ui,"graduation-cap",0x18ffffff,160);
        FrameLayout.LayoutParams corner=new FrameLayout.LayoutParams(dp(160),dp(160),Gravity.TOP|Gravity.END);
        corner.rightMargin=-dp(29);corner.topMargin=-dp(46);shell.addView(emblem,corner);
        LinearLayout content=ui.column();ui.pad(content,16,14);
        String name=display(item,"title"),sub=display(item,"sub"),action=display(item,"action");
        String caption=display(item,"value");
        int available=Math.max(1,width-dp(32));
        TextView title=text(name,20,Color.WHITE,true),link=null;
        if(!action.isEmpty()&&!caption.isEmpty()){
            link=ui.label(caption,13,guest?0xff124da6:Color.WHITE,true,Gravity.CENTER);
            link.setBackground(guest?GlassMaterial.Shell.action(ui,22,false):GlassMaterial.Shell.embedded(ui,22));ui.pad(link,11,8);
            link.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",link.getCurrentTextColor(),dp(14)),null);
            link.setCompoundDrawablePadding(dp(3));link.setMinHeight(dp(44));
            link.setMaxWidth(Math.max(1,available-dp(65)));ui.tap(link,action);
        }
        title.measure(0,0);
        if(link!=null)link.measure(0,0);
        int side=available-dp(64),button=link==null?0:link.getMeasuredWidth();
        int titleWidth=Math.max(naturalWidth(title),title.getMeasuredWidth())+dp(4);
        View manage=link;
        // Free the label width first, then wrap an unusually long name.
        if(!guest&&link!=null&&(accountStack(side,titleWidth,dp(8),button)
                ||side-button-dp(8)<dp(106*scale))){
            ImageView compact=ui.roundControl("user-round",action,caption,20);
            compact.setBackground(GlassMaterial.Shell.embedded(ui,22));compact.setColorFilter(Color.WHITE);
            manage=compact;button=dp(44);
        }
        int room=side-(button>0?button+dp(8):0);
        boolean below=room<dp(62*scale)||titleWidth>room;
        LinearLayout top=ui.row(),copy=ui.column();
        top.setBaselineAligned(false);top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(avatar(item),ui.lp(dp(53),dp(53)));
        ui.place(copy,title,0);
        accountState(copy,item,below?available:room);
        if(!sub.isEmpty())ui.place(copy,text(sub,12.5f,0xffe3efff,false),3);
        if(below)top.addView(new Space(ui.host),ui.flex(1));
        else{
            LinearLayout.LayoutParams p=ui.flex(-2);p.setMarginStart(dp(11));
            top.addView(copy,p);
        }
        if(manage!=null)ui.addSpace(top,manage,8);
        ui.place(content,top,0);
        if(below)ui.place(content,copy,8);
        if(!guest)schoolFields(content,item,available);
        shell.addView(content,new FrameLayout.LayoutParams(-1,-2));return shell;
    }
    private View term(JSONObject item,JSONObject stats){
        LinearLayout panel=card();ui.pad(panel,15,13);
        String title=display(item,"title"),sub=display(item,"sub"),change=display(item,"value");
        LinearLayout line=ui.row(),copy=ui.column();
        TextView semesterTitle=text(title,16,ui.ink,true);
        semesterTitle.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        ui.place(copy,semesterTitle,0);
        if(!sub.isEmpty())ui.place(copy,text(sub,12,ui.muted,false),5);
        line.addView(copy,ui.flex(-2));
        if(!display(item,"action").isEmpty()){
            TextView choose=text(change,13,ui.blue,true);
            choose.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-down",ui.blue,dp(15)),null);
            choose.setCompoundDrawablePadding(dp(4));
            choose.setBackground(GlassMaterial.Shell.embedded(ui,18));choose.setDuplicateParentStateEnabled(true);
            ui.pad(choose,5,7);
            choose.setMaxWidth(Math.max(dp(70),width/3));ui.addSpace(line,choose,8);
            line.setMinimumHeight(dp(48));line.setContentDescription(join(title,sub,change));
            ui.tap(line,item.optString("action"));
        }
        ui.place(panel,line,0);
        String week=display(item,"week"),remaining=display(item,"remaining");
        if(!week.isEmpty()||!remaining.isEmpty()){
            TextView lead=text(week,14,ui.blue,true),end=text(remaining,12.5f,ui.muted,false);
            if(lead.getPaint().measureText(week)+end.getPaint().measureText(remaining)+dp(42)>width){
                if(!week.isEmpty())ui.place(panel,lead,11);
                if(!remaining.isEmpty())ui.place(panel,end,4);
            }else{
                LinearLayout calendar=ui.row();
                calendar.addView(lead,ui.flex(-2));calendar.addView(end,ui.lp(-2,-2));ui.place(panel,calendar,11);
            }
        }
        progress(panel,item,0,8);
        if(stats!=null)totals(panel,stats,display(item,"reportAction"));
        return panel;
    }
    private void totals(LinearLayout panel,JSONObject model,String report){
        JSONArray items=model.optJSONArray("choices");if(items==null||items.length()==0)return;
        int cols=Math.min(items.length(),width>=dp(253*scale)?4:width>=dp(145*scale)?2:1);
        for(int i=0;i<items.length();i+=cols){
            LinearLayout line=ui.row();line.setBaselineAligned(false);
            for(int j=0;j<cols;j++){
                JSONObject metric=items.optJSONObject(i+j);
                if(metric==null){line.addView(new Space(ui.host),ui.flex(-1));continue;}
                LinearLayout cell=ui.column();cell.setGravity(Gravity.CENTER);
                String key=display(metric,"title"),value=display(metric,"value");
                TextView count=number(value,19,ui.ink,Gravity.CENTER);ui.place(cell,count,0);
                TextView label=ui.label(key,12,ui.muted,false,Gravity.CENTER);ui.place(cell,label,4);
                count.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                label.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                cell.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
                cell.setMinimumHeight(dp(52));cell.setContentDescription(join(key,value));
                line.addView(cell,ui.flex(-1));
            }
            ui.place(panel,line,i==0?10:5);
        }
        String note=display(model,"sub");
        if(!report.isEmpty()||!note.isEmpty())
            ui.place(panel,ui.label(note.isEmpty()?"按课表计划统计，不代表实际出勤":note,11.5f,ui.muted,false,Gravity.CENTER),5);
    }
    static View reportSummary(NativeUI ui,JSONObject item,JSONObject stats){
        return new ProfilePane(ui).term(item,stats);
    }
    static View avatarPicker(NativeUI ui,JSONObject icons,JSONObject colors){
        return new ProfilePane(ui).picker(icons,colors);
    }
    private static JSONObject selected(JSONObject field){
        JSONArray options=field.optJSONArray("choices");
        for(int i=0;options!=null&&i<options.length();i++){
            JSONObject option=options.optJSONObject(i);
            if(option!=null&&(option.optBoolean("on")||display(field,"value").equals(display(option,"value"))))
                return option;
        }
        return null;
    }
    private View picker(JSONObject icons,JSONObject colors){
        JSONObject shape=selected(icons),color=selected(colors);
        LinearLayout panel=card();ui.pad(panel,12,13);
        if(shape==null||color==null){
            ui.place(panel,ui.input(icons),0);ui.place(panel,ui.input(colors),8);return panel;
        }
        int tone=color.optInt("tone");
        boolean custom=!"0".equals(display(shape,"value"))||!"0".equals(display(color,"value"));
        LinearLayout row=ui.row();
        row.addView(portrait(display(shape,"glyph"),tone,custom),ui.lp(dp(56),dp(56)));
        LinearLayout copy=ui.column();
        ui.place(copy,text("头像预览",15,ui.ink,true),0);
        String caption=custom?display(shape,"title")+" · "+display(color,"title"):"i莞大徽标";
        ui.place(copy,text(caption,13,ui.muted,false),4);
        LinearLayout.LayoutParams p=ui.flex(-2);p.leftMargin=dp(12);row.addView(copy,p);
        ui.place(panel,row,0);
        options(panel,icons,shape,tone,true);options(panel,colors,color,tone,false);
        return panel;
    }
    private void options(LinearLayout panel,JSONObject field,JSONObject active,int tone,boolean icons){
        JSONArray options=field.optJSONArray("choices");
        ui.place(panel,text(display(field,"title"),13,ui.muted,true),12);
        float available=(width-dp(24))/(ui.density*scale);
        int cols=icons?(available>=224?4:2):(available>=310?6:available>=160?3:2);
        for(int start=0;start<options.length();start+=cols){
            LinearLayout line=ui.row();line.setBaselineAligned(false);
            for(int j=0;j<cols;j++){
                JSONObject option=options.optJSONObject(start+j);
                LinearLayout.LayoutParams slot=ui.flex(-1);if(j>0)slot.leftMargin=dp(4);
                if(option==null){line.addView(new Space(ui.host),slot);continue;}
                boolean on=option==active;int tint=icons?tone:option.optInt("tone");
                LinearLayout cell=ui.column();cell.setGravity(Gravity.CENTER);
                cell.setBackground(ui.round(on?ui.pale(tint):ui.fieldBg,14,on?ui.blue:0));
                cell.setMinimumHeight(dp(51));ui.pad(cell,2,7);
                ImageView icon;
                if(icons&&tone==0&&"0".equals(display(option,"value")))icon=portrait("",0,false);
                else if(icons)icon=Glyph.icon(ui,display(option,"glyph"),ui.front(tint),20);
                else{
                    icon=new ImageView(ui.host);icon.setBackground(ui.round(ui.tint(tint),10,0));
                    if(on){icon.setImageDrawable(Glyph.from(ui.host,"check",Color.WHITE,dp(15)));ui.pad(icon,2,2);}
                }
                cell.addView(icon,ui.lp(dp(20),dp(20)));
                String name=display(option,"title");
                ui.place(cell,ui.label(name,11.5f,on?ui.blue:ui.ink,on,Gravity.CENTER),4);
                cell.setSelected(on);cell.setContentDescription(name);
                cell.setOnClickListener(v->{if(!on)ui.field(field.optInt("id"),display(option,"value"));});
                ui.touchFeedback(cell);line.addView(cell,slot);
            }
            ui.place(panel,line,5);
        }
    }
}
