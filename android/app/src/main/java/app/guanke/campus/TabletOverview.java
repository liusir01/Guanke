package app.guanke.campus;

import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONObject;

/** Landscape dashboard. Keep each action, label and progress control attached
 * as the sync state, school data and current class change. The containing
 * AgendaPane still owns scrolling, the filters and the recycled agenda. */
final class TabletOverview extends CenterViews {
    final LinearLayout header,summary,timeline;
    private final boolean compact,shortPane;
    private final int spacing;
    private final TextView greeting,sync,source,headline,stamp,timelineTitle;
    private final HomePane.CalendarLine calendar;
    private final LinearLayout notice,phase,details,schedule,empty;
    private final FrameLayout hero;
    private final ImageView dial,emptyIcon,emptyArrow;
    private final TextView badge,countdown,course,teacher,time,place,hint,emptyTitle,emptySub;
    private final Metric[] metrics=new Metric[4];
    private final ArrayList<Slot> slots=new ArrayList<>();
    private String previousNotice="",previousHero="",previousStats="",previousDay="";
    private Boolean busy,login,linked;

    static boolean shortPane(boolean topBar,float heightDp){
        return !topBar&&heightDp<700;
    }
    TabletOverview(NativeUI ui,JSONObject screen,JSONObject data,int width){
        super(ui,width,false);
        compact=width<dp(405)||scale>1.26f;
        // On mid-size tablets the navigation floats below both columns.
        // Reclaim vertical gaps without reducing type or limiting the rows.
        shortPane=shortPane(ui.landscapeTablet(),ui.safeHeight()/ui.density);
        spacing=shortPane?11:ui.safeHeight()>=dp(700)?20:14;
        header=ui.column();summary=ui.column();timeline=ui.column();
        LinearLayout line=ui.row(),intro=ui.column();
        line.setBaselineAligned(false);
        greeting=text("",27,ui.ink,true);
        calendar=new HomePane.CalendarLine(ui,true);
        ui.place(intro,greeting,0);ui.place(intro,calendar,2);
        line.addView(intro,ui.flex(-2));
        sync=ui.pill("","",false);sync.setMaxWidth(width*2/3);sync.setMinHeight(dp(48));
        ui.addSpace(line,sync,15);
        ui.addSpace(line,ui.roundControl("settings-2","settings","设置",20),12);
        CampusActions.trailing(ui,line,2);
        ui.place(header,line,0);

        notice=ui.row();notice.setBaselineAligned(false);
        ui.surface(notice,17);ui.pad(notice,16,9);notice.setMinimumHeight(dp(48));
        source=text("",14,ui.blue,true);Glyph.prefix(source,"bell",dp(18),dp(7));
        notice.addView(source,ui.lp(-2,-2));
        headline=ui.bounded("",15,ui.ink,false,2);
        LinearLayout.LayoutParams news=ui.flex(-2);news.leftMargin=dp(16);
        notice.addView(headline,news);
        stamp=text("",13,ui.muted,false);ui.addSpace(notice,stamp,14);
        ui.addSpace(notice,Glyph.icon(ui,"chevron-right",ui.muted,16),8);
        for(int i=0;i<notice.getChildCount();i++)
            notice.getChildAt(i).setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        ui.place(header,notice,spacing-5);

        hero=new FrameLayout(ui.host);
        hero.setBackground(gradient(new int[]{0xff1561ca,0xff2653c3,0xff5044b7},
                new int[]{0xff14498e,0xff273e93,0xff473580},26));
        hero.setClipToOutline(true);
        dial=new ImageView(ui.host);dial.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        int size=dp(compact||shortPane?146:182);
        FrameLayout.LayoutParams corner=new FrameLayout.LayoutParams(size,size,Gravity.BOTTOM|Gravity.END);
        corner.rightMargin=-dp(33);corner.bottomMargin=-dp(42);
        hero.addView(dial,corner);
        LinearLayout copy=ui.column();ui.pad(copy,compact?18:24,shortPane?11:spacing+2);
        phase=ui.row();phase.setBaselineAligned(false);
        badge=text("",14,Color.WHITE,true);ui.pad(badge,12,shortPane?4:6);
        badge.setBackground(ui.round(0x2effffff,18,0));
        phase.addView(badge,ui.lp(-2,-2));
        countdown=ui.label("",15,Color.WHITE,true,Gravity.END);
        countdown.setFontFeatureSettings("tnum");phase.addView(countdown,ui.flex(-2));
        ui.place(copy,phase,0);
        course=text("",compact?23:27,Color.WHITE,true);ui.place(copy,course,spacing-3);
        int metaGap=shortPane?7:12;
        teacher=meta("user-round");ui.place(copy,teacher,metaGap);
        details=ui.row();details.setBaselineAligned(false);
        time=meta("clock");place=meta("map-pin");
        details.addView(time,ui.lp(-2,-2));details.addView(place,ui.lp(-2,-2));
        ui.place(copy,details,metaGap);
        hint=text("",15,Color.WHITE,true);
        LinearLayout.LayoutParams note=ui.lp(-2,-2);note.topMargin=dp(metaGap);copy.addView(hint,note);
        hero.addView(copy,new FrameLayout.LayoutParams(-1,-2));
        ui.place(summary,hero,0);
        ui.place(summary,metricGrid(),spacing);

        LinearLayout card=ui.column();ui.surface(card,26);ui.pad(card,compact?16:22,spacing-8);
        LinearLayout title=ui.row();
        timelineTitle=text("",20,ui.ink,true);
        title.addView(timelineTitle,ui.flex(-2));
        TextView full=text("完整课表",14,ui.blue,true);
        full.setMinHeight(dp(48));full.setMaxWidth(width/2);
        full.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",ui.blue,dp(16)),null);
        full.setCompoundDrawablePadding(dp(5));ui.pad(full,11,4);
        full.setBackground(GlassMaterial.Shell.action(ui,24,false));ui.tap(full,"homeTable");ui.addSpace(title,full,10);
        ui.place(card,title,0);
        View rule=new View(ui.host);rule.setBackgroundColor(NativeUI.alpha(ui.muted,35));
        card.addView(rule,ui.lp(-1,Math.max(1,dp(.7f))));
        schedule=ui.column();ui.place(card,schedule,4);
        empty=ui.row();ui.pad(empty,0,spacing+8);
        emptyIcon=new ImageView(ui.host);emptyIcon.setBackground(ui.round(ui.pale(0),17,0));
        ui.pad(emptyIcon,11,11);empty.addView(emptyIcon,ui.lp(dp(48),dp(48)));
        LinearLayout message=ui.column();
        emptyTitle=text("",17,ui.ink,true);emptySub=text("",14,ui.muted,false);
        ui.place(message,emptyTitle,0);ui.place(message,emptySub,7);
        LinearLayout.LayoutParams words=ui.flex(-2);words.leftMargin=dp(15);empty.addView(message,words);
        emptyArrow=Glyph.icon(ui,"chevron-right",ui.blue,17);ui.addSpace(empty,emptyArrow,6);
        ui.place(card,empty,0);ui.place(timeline,card,0);
        ui.place(timeline,actions(screen,data.optBoolean("expanded")),spacing);
        timeline.setPadding(0,0,0,dp(16));
        refresh(data);
    }

    private TextView meta(String icon){
        TextView label=text("",15,0xfff4f8ff,false);
        Glyph.prefix(label,icon,dp(17),dp(7));label.setFontFeatureSettings("tnum");return label;
    }
    private static String combine(String a,String b){
        return a.isEmpty()?b:b.isEmpty()?a:a+" · "+b;
    }
    private static void write(TextView view,String value){
        if(!TextUtils.equals(view.getText(),value))view.setText(value);
        view.setVisibility(value.isEmpty()?View.GONE:View.VISIBLE);
    }
    private void action(View view,String code){
        if(code.equals(view.getTag()))return;
        view.setTag(code);
        if(code.isEmpty()){
            view.setOnClickListener(null);view.setOnTouchListener(null);
            view.setClickable(false);view.setFocusable(false);
        }else ui.tap(view,code);
    }
    private void fade(View view){
        if(ui.motion()&&view.isShown()){
            view.setAlpha(.7f);view.animate().alpha(1).setDuration(160).setInterpolator(ui.smooth).start();
        }
    }
    void refresh(JSONObject data){
        write(greeting,data.optString("greeting"));
        calendar.bind(data);
        String syncAction=data.optString("syncAction"),state=data.optString("sync");
        write(sync,state.isEmpty()&&!syncAction.isEmpty()?"同步课表":state);
        action(sync,syncAction);
        if(busy==null||busy!=data.optBoolean("busy")){
            busy=data.optBoolean("busy");Glyph.prefix(sync,busy?"hourglass":"refresh-cw",dp(17),dp(7));
        }
        String key=data.optString("notice");
        if(!key.equals(previousNotice)||previousNotice.isEmpty()){
            previousNotice=key;JSONObject item=data.optJSONObject("notice");
            String title=display(item,"title"),code=display(item,"action");
            if(code.isEmpty()||title.isEmpty())notice.setVisibility(View.GONE);
            else{
                write(source,display(item,"source"));write(stamp,display(item,"date"));write(headline,title);
                notice.setContentDescription(join(display(item,"source")+"通知",title,display(item,"date"),"查看全部通知"));
                action(notice,code);notice.setVisibility(View.VISIBLE);fade(notice);
            }
        }
        JSONObject info=data.optJSONObject("hero");
        key=data.optString("hero");
        if(!key.equals(previousHero)&&info!=null){previousHero=key;bindHero(info);}
        key=data.optString("metrics");
        if(!key.equals(previousStats)){
            previousStats=key;JSONArray values=data.optJSONArray("metrics");
            boolean hintsOnly=HomePane.hintsOnly(values);
            for(int i=0;i<metrics.length;i++)metrics[i].bind(values==null?null:values.optJSONObject(i),hintsOnly);
        }
        key=data.optBoolean("hasEvents")+"|"+data.optString("timeline")+"|"+data.optString("emptyTitle")+"|"+data.optString("emptySub")+"|"+data.optString("emptyAction");
        if(!key.equals(previousDay)){previousDay=key;bindDay(data);}
    }
    private void bindHero(JSONObject item){
        String label=display(item,"label"),left=display(item,"countdown");
        boolean changed=!TextUtils.equals(countdown.getText(),left);
        write(badge,label);write(countdown,left);
        int usable=width-dp(compact?36:48);
        boolean wrap=badge.getPaint().measureText(label)+countdown.getPaint().measureText(left)+dp(40)>usable;
        if(wrap!=(phase.getOrientation()==LinearLayout.VERTICAL)){
            phase.setOrientation(wrap?LinearLayout.VERTICAL:LinearLayout.HORIZONTAL);
            countdown.setLayoutParams(wrap?ui.lp(-1,-2):ui.flex(-2));
            countdown.setGravity(wrap?Gravity.START:Gravity.END);countdown.setPadding(0,wrap?dp(9):0,0,0);
        }
        if(changed)fade(countdown);
        write(course,display(item,"name"));write(teacher,display(item,"teacher"));
        String when=display(item,"time"),where=combine(display(item,"room"),display(item,"campus"));
        write(time,when);write(place,where);
        details.setVisibility(when.isEmpty()&&where.isEmpty()?View.GONE:View.VISIBLE);
        boolean both=!when.isEmpty()&&!where.isEmpty();
        boolean stacked=both&&time.getPaint().measureText(when)+place.getPaint().measureText(where)+dp(76)>usable;
        details.setOrientation(stacked?LinearLayout.VERTICAL:LinearLayout.HORIZONTAL);
        int x=both&&!stacked?dp(20):0,y=stacked?dp(11):0;
        LinearLayout.LayoutParams p=(LinearLayout.LayoutParams)place.getLayoutParams();
        if(p.leftMargin!=x||p.topMargin!=y){p.leftMargin=x;p.topMargin=y;place.setLayoutParams(p);}
        boolean signin="login".equals(display(item,"state"));
        if(login==null||login!=signin){
            login=signin;
            dial.setImageDrawable(Glyph.from(ui.host,signin?"graduation-cap":"clock-3",0x18ffffff,dp(182)));
            if(signin){
                hint.setBackground(ui.round(0x28ffffff,22,0));ui.pad(hint,12,9);
                Glyph.prefix(hint,"chevron-right",dp(17),dp(5));
            }else{
                hint.setBackground(null);ui.pad(hint,0,0);
                hint.setCompoundDrawablesRelative(null,null,null,null);
            }
        }
        write(hint,display(item,"hint"));action(hero,display(item,"action"));
    }

    private View metricGrid(){
        LinearLayout grid=ui.column();ui.surface(grid,25);ui.pad(grid,7,shortPane?5:7);
        int divider=NativeUI.alpha(ui.muted,ui.night()?42:27);
        int columns=width<dp(275*scale)?1:2;
        for(int i=0;i<metrics.length;i+=columns){
            if(i>0)rule(grid,13);
            LinearLayout row=ui.row();row.setBaselineAligned(false);
            for(int j=0;j<columns;j++){
                if(j!=0){
                    View dividerLine=new View(ui.host);dividerLine.setBackgroundColor(divider);
                    LinearLayout.LayoutParams p=ui.lp(Math.max(1,dp(.7f)),-1);
                    p.topMargin=p.bottomMargin=dp(14);row.addView(dividerLine,p);
                }
                Metric cell=new Metric();metrics[i+j]=cell;row.addView(cell.box,ui.flex(-1));
            }
            grid.addView(row,ui.lp(-1,-2));
        }
        return grid;
    }
    private final class Metric {
        final LinearLayout box=ui.column();
        final ImageView icon=new ImageView(ui.host);
        final TextView title=text("",14,ui.muted,true),value=text("",compact?21:24,ui.ink,true),
                detail=text("",13,ui.muted,false);
        final FrameLayout track=new FrameLayout(ui.host);
        final View fill=new View(ui.host);
        String symbol="";
        Metric(){
            box.setGravity(Gravity.TOP);ui.pad(box,compact?11:17,spacing-4);
            LinearLayout label=ui.row();int inset=shortPane?4:6;ui.pad(icon,inset,inset);
            icon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            int side=dp(18+inset*2);
            LinearLayout.LayoutParams lp=ui.lp(side,side);lp.rightMargin=dp(9);
            label.addView(icon,lp);label.addView(title,ui.flex(-2));ui.place(box,label,0);
            value.setFontFeatureSettings("tnum");ui.place(box,value,shortPane?4:8);ui.place(box,detail,shortPane?3:5);
            track.addView(fill,new FrameLayout.LayoutParams(-1,dp(5)));fill.setPivotX(0);
            ui.place(box,track,shortPane?5:8);
        }
        void bind(JSONObject info,boolean hintsOnly){
            box.setVisibility(info==null?View.GONE:View.VISIBLE);if(info==null)return;
            int tone=info.optInt("tone");String glyph=info.optString("glyph");
            if(!symbol.equals(glyph+tone)){
                symbol=glyph+tone;
                icon.setImageDrawable(Glyph.from(ui.host,glyph,ui.front(tone),dp(18)));
                icon.setBackground(ui.round(ui.pale(tone),11,0));
                track.setBackground(ui.round(ui.pale(tone),3,0));fill.setBackground(ui.round(ui.tint(tone),3,0));
            }
            String name=display(info,"title"),amount=display(info,"value"),note=display(info,"detail");
            if(amount.isEmpty())amount="—";
            boolean changed=!TextUtils.equals(value.getText(),amount);
            write(title,name);write(value,hintsOnly?"":amount);write(detail,note);
            if(changed&&!hintsOnly)fade(value);
            double ratio=info.optDouble("progress",-1);
            boolean show=!amount.equals("—")&&ratio>=0&&!Double.isInfinite(ratio);
            track.setVisibility(show?View.VISIBLE:View.GONE);
            if(show)fill.setScaleX((float)Math.min(1,ratio));
            box.setContentDescription(join(name,amount.equals("—")?"暂无数据":amount,note));
            action(box,display(info,"action"));
        }
    }

    private void bindDay(JSONObject data){
        write(timelineTitle,data.optBoolean("hasEvents")?"今日时间轴":"课程时间轴");
        JSONArray rows=data.optJSONArray("timeline");int count=rows==null?0:rows.length();
        schedule.setVisibility(count==0?View.GONE:View.VISIBLE);
        empty.setVisibility(count==0?View.VISIBLE:View.GONE);
        if(count==0){
            String open=display(data,"emptyAction");
            boolean hasAction=!open.isEmpty();
            if(linked==null||linked!=hasAction){
                linked=hasAction;
                emptyIcon.setImageDrawable(Glyph.from(ui.host,hasAction?"calendar-days":"coffee",ui.blue,dp(24)));
                emptyArrow.setVisibility(hasAction?View.VISIBLE:View.GONE);
            }
            write(emptyTitle,display(data,"emptyTitle"));write(emptySub,display(data,"emptySub"));action(empty,open);
        }
        while(slots.size()<count){
            Slot slot=new Slot();slots.add(slot);ui.place(schedule,slot.row,0);
        }
        for(int i=0;i<slots.size();i++){
            Slot slot=slots.get(i);
            JSONObject item=i<count?rows.optJSONObject(i):null;
            slot.row.setVisibility(item==null?View.GONE:View.VISIBLE);
            if(item!=null)slot.bind(item,i==0,i==count-1);
        }
    }
    private final class Slot {
        final LinearLayout row=ui.row();
        final TextView begin=text("",17,ui.ink,true),end=text("",14,ui.muted,false),
                name=text("",17,ui.ink,true),room=text("",14,ui.muted,false),status=text("",13,ui.muted,true);
        final View before=new View(ui.host),after=new View(ui.host);
        final GradientDrawable dot=ui.round(Color.TRANSPARENT,6,0),tag=ui.round(Color.TRANSPARENT,15,0);
        Slot(){
            row.setBaselineAligned(false);row.setMinimumHeight(dp(shortPane?60:spacing==20?84:74));
            LinearLayout hours=ui.column();hours.setGravity(Gravity.CENTER);
            begin.setFontFeatureSettings("tnum");end.setFontFeatureSettings("tnum");
            hours.addView(begin,ui.lp(-2,-2));
            LinearLayout.LayoutParams p=ui.lp(-2,-2);p.topMargin=dp(6);hours.addView(end,p);
            row.addView(hours,ui.lp(-2,-2));
            LinearLayout rail=ui.column();rail.setGravity(Gravity.CENTER_HORIZONTAL);
            int line=Math.max(1,dp(1));View point=new View(ui.host);point.setBackground(dot);
            rail.addView(before,new LinearLayout.LayoutParams(line,0,1));
            rail.addView(point,ui.lp(dp(10),dp(10)));
            rail.addView(after,new LinearLayout.LayoutParams(line,0,1));
            row.addView(rail,ui.lp(dp(compact?26:39),-1));
            LinearLayout copy=ui.column();ui.pad(copy,0,spacing-4);
            ui.place(copy,name,0);ui.place(copy,room,shortPane?4:6);row.addView(copy,ui.flex(-2));
            status.setBackground(tag);ui.pad(status,9,5);
            if(compact){p=ui.lp(-2,-2);p.topMargin=dp(7);copy.addView(status,p);}
            else{status.setMaxWidth(width/4);ui.addSpace(row,status,9);}
        }
        void bind(JSONObject item,boolean first,boolean last){
            String state=display(item,"state"),label=display(item,"label");
            boolean done=state.equals("ended"),live=state.equals("active"),next=state.equals("next");
            int color=live?ui.front(1):next?ui.blue:ui.muted;
            int line=NativeUI.alpha(ui.muted,52);
            before.setBackgroundColor(first?Color.TRANSPARENT:line);after.setBackgroundColor(last?Color.TRANSPARENT:line);
            dot.setColor(done?NativeUI.alpha(ui.muted,115):live?ui.tint(1):next?ui.tint(0):ui.tint(item.optInt("color")));
            tag.setColor(NativeUI.alpha(color,ui.night()?28:17));status.setTextColor(color);
            if(item.optBoolean("changed")&&!label.contains("调")&&!label.contains("补"))label=combine(label,"变动");
            begin.setTextColor(done?ui.muted:ui.ink);name.setTextColor(done?ui.muted:ui.ink);
            write(begin,display(item,"begin"));write(end,display(item,"end"));write(name,display(item,"name"));
            String where=combine(display(item,"room"),display(item,"campus"));
            if(item.optBoolean("event"))where=combine(display(item,"kind"),where);
            write(room,where);write(status,label);
            action(row,display(item,"action"));
        }
    }

    private View actions(JSONObject screen,boolean expanded){
        LinearLayout row=ui.row();row.setBaselineAligned(false);
        TextView all=ui.pill(expanded?"收起安排":"全部安排","homePlans",false);
        TextView add=ui.pill(expanded?screen.optString("actionLabel","添加安排"):"添加安排",
                expanded?screen.optString("action","homeAdd"):"homeAdd",true);
        Glyph.prefix(all,expanded?"chevron-up":"chevron-down",dp(18),dp(6));Glyph.prefix(add,"plus",dp(18),dp(6));
        for(TextView button:new TextView[]{all,add}){
            button.setMinHeight(dp(48));ui.pad(button,compact?8:18,10);
            button.setMaxLines(Integer.MAX_VALUE);button.setEllipsize(null);
        }
        if(width>=dp(320*scale)){
            row.addView(all,ui.lp(-2,-2));row.addView(new Space(ui.host),ui.flex(1));row.addView(add,ui.lp(-2,-2));
        }else{
            row.addView(all,ui.flex(-2));row.addView(new Space(ui.host),ui.lp(dp(10),1));row.addView(add,ui.flex(-2));
        }
        return row;
    }
}
