package app.guanke.campus;

import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import org.json.*;

/** The model owns all academic and clock decisions. No device-side timer. */
final class HomePane extends LinearLayout {
    final LinearLayout summary;
    private final NativeUI ui;
    private final int width;
    private final float scale;
    private final boolean narrow;
    private final LinearLayout intro,notice,focus,stats,day;
    private TextView countdown,phaseBadge;
    private LinearLayout statusLine;
    private String introKey,noticeKey,focusKey,statsKey,dayKey;

    HomePane(NativeUI ui,JSONObject screen,JSONObject data,int width,boolean split){
        super(ui.host);
        this.ui=ui;this.width=width;
        scale=getResources().getConfiguration().fontScale;
        narrow=width<dp(322)||scale>1.23f;
        setOrientation(VERTICAL);
        summary=ui.column();
        if(!split)addView(summary,ui.lp(-1,-2));
        intro=ui.column();notice=ui.column();focus=ui.column();stats=ui.column();day=ui.column();
        ui.place(summary,intro,split?0:5);
        ui.place(summary,notice,8);
        ui.place(summary,focus,split?14:12);
        ui.place(summary,stats,split?13:11);
        ui.place(this,day,split?0:8);
        ui.place(this,arrangements(screen,data.optBoolean("expanded")),split?14:10);
        setPadding(0,0,0,dp(12));
        refresh(data);
    }

    private int dp(float n){return ui.dp(n);}
    private static String join(String a,String b){
        return a.isEmpty()?b:b.isEmpty()?a:a+" · "+b;
    }
    private TextView text(String title,float size,int color,boolean bold){
        return ui.label(title,size,color,bold,Gravity.START|Gravity.CENTER_VERTICAL);
    }
    private void side(LinearLayout parent,View view,int gap){
        LinearLayout.LayoutParams lp=ui.lp(-2,-2);lp.leftMargin=dp(gap);parent.addView(view,lp);
    }
    private void replace(LinearLayout parent,View view){
        boolean update=parent.isShown()&&parent.getChildCount()>0&&ui.motion();
        parent.removeAllViews();
        parent.addView(view,ui.lp(-1,-2));
        if(update){
            view.setAlpha(.62f);
            view.animate().alpha(1f).setDuration(165).setInterpolator(ui.smooth).start();
        }
    }

    // Do not detach the hero (or any other controls) for the usual minute tick.
    void refresh(JSONObject data){
        String key=data.optString("greeting")+"|"+data.optString("dateLabel")+"|"+data.optString("term")+"|"
            +data.optString("weekLabel")+"|"+data.optString("sync")+"|"+data.optString("syncAction")+"|"+data.optBoolean("busy");
        if(!key.equals(introKey)){introKey=key;replace(intro,heading(data));}
        key=data.optString("notice");
        if(!key.equals(noticeKey)){
            noticeKey=key;
            JSONObject item=data.optJSONObject("notice");
            if(item==null||item.optString("title").trim().isEmpty()||item.optString("action").isEmpty()){
                notice.removeAllViews();notice.setVisibility(GONE);
            }else{
                replace(notice,noticeRow(item));notice.setVisibility(VISIBLE);
            }
        }
        JSONObject hero=data.optJSONObject("hero");
        if(hero==null)hero=new JSONObject();
        key=hero.optString("state")+"|"+hero.optString("label")+"|"+hero.optString("name")+"|"
            +hero.optString("teacher")+"|"+hero.optString("time")+"|"+hero.optString("room")+"|"
            +hero.optString("campus")+"|"+hero.optString("action")+"|"+hero.optString("hint");
        if(!key.equals(focusKey)){focusKey=key;replace(focus,heroCard(hero));}
        String remaining=hero.optString("countdown");
        boolean timeChanged=!TextUtils.equals(countdown.getText(),remaining);
        if(timeChanged){
            countdown.setText(remaining);
            if(countdown.isShown()&&ui.motion()){
                countdown.setAlpha(.68f);
                countdown.animate().alpha(1f).setDuration(150).start();
            }
        }
        countdown.setVisibility(remaining.isEmpty()?GONE:VISIBLE);
        if(timeChanged&&statusLine!=null&&phaseBadge!=null){
            float required=countdown.getPaint().measureText(remaining)+phaseBadge.getPaint().measureText(phaseBadge.getText().toString())+dp(44);
            boolean wrap=!remaining.isEmpty()&&required>width-dp(narrow?32:40);
            statusLine.setOrientation(wrap?VERTICAL:HORIZONTAL);
            int limit=width-dp(narrow?32:40);
            if(phaseBadge.getMaxWidth()!=limit)phaseBadge.setMaxWidth(limit);
            countdown.setGravity((wrap?Gravity.START:Gravity.END)|Gravity.CENTER_VERTICAL);
            countdown.setPadding(wrap?0:dp(7),wrap?dp(8):0,0,0);
            LinearLayout.LayoutParams lp=(LinearLayout.LayoutParams)countdown.getLayoutParams();
            if(lp.width!=(wrap?-1:0))countdown.setLayoutParams(wrap?ui.lp(-1,-2):ui.flex(-2));
        }
        key=data.optString("metrics");
        if(!key.equals(statsKey)){statsKey=key;replace(stats,metrics(data.optJSONArray("metrics")));}
        key=data.optBoolean("hasEvents")+"|"+data.optString("timeline")+"|"+data.optString("emptyTitle")+"|"+data.optString("emptySub")+"|"+data.optString("emptyAction");
        if(!key.equals(dayKey)){dayKey=key;replace(day,today(data));}
    }

    // The tablet heading shares space with its actions. Measure the space
    // actually granted by the parent, not the width of a dashboard column.
    static final class CalendarLine extends LinearLayout {
        private final LinearLayout day;
        private final TextView date,week,term;
        private final int gap,leading;
        CalendarLine(NativeUI ui,boolean tablet){
            super(ui.host);
            gap=ui.dp(tablet?11:8);leading=ui.dp(2);
            setGravity(Gravity.START|Gravity.CENTER_VERTICAL);setBaselineAligned(false);
            day=ui.row();day.setBaselineAligned(false);
            date=ui.label("",tablet?14:13,ui.ink,true,Gravity.START|Gravity.CENTER_VERTICAL);
            week=ui.label("",tablet?13:12,ui.blue,true,Gravity.CENTER);
            week.setBackground(ui.round(NativeUI.alpha(ui.blue,ui.night()?36:21),15,0));
            ui.pad(week,tablet?9:7,2);
            term=ui.label("",tablet?14:12.5f,ui.muted,false,Gravity.START|Gravity.CENTER_VERTICAL);
            term.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
            day.addView(date,ui.lp(-2,-2));day.addView(week,ui.lp(-2,-2));
            addView(day,ui.lp(-2,-2));addView(term,ui.lp(-2,-2));
        }
        private void bind(TextView label,String text){
            if(!TextUtils.equals(label.getText(),text))label.setText(text);
            label.setVisibility(text.isEmpty()?GONE:VISIBLE);
        }
        void bind(JSONObject data){
            bind(date,data.optString("dateLabel").trim());
            bind(week,data.optString("weekLabel").trim());
            bind(term,data.optString("term").trim());
            day.setVisibility(date.getVisibility()==GONE&&week.getVisibility()==GONE?GONE:VISIBLE);
            setVisibility(day.getVisibility()==GONE&&term.getVisibility()==GONE?GONE:VISIBLE);
        }
        private int natural(TextView label){
            if(label.getVisibility()==GONE)return 0;
            return (int)Math.ceil(label.getPaint().measureText(label.getText().toString()))
                    +label.getCompoundPaddingLeft()+label.getCompoundPaddingRight();
        }
        private void arrange(LinearLayout group,View last,int firstWidth,int lastWidth,int room){
            boolean both=firstWidth>0&&lastWidth>0;
            boolean wrap=both&&firstWidth+gap+lastWidth>room;
            group.setOrientation(wrap?VERTICAL:HORIZONTAL);
            LayoutParams p=(LayoutParams)last.getLayoutParams();
            p.setMarginStart(both&&!wrap?gap:0);p.resolveLayoutDirection(group.getLayoutDirection());
            p.topMargin=wrap?leading:0;
        }
        @Override protected void onMeasure(int ws,int hs){
            int room=MeasureSpec.getMode(ws)==MeasureSpec.UNSPECIFIED?Integer.MAX_VALUE:MeasureSpec.getSize(ws);
            int d=natural(date),w=natural(week);
            arrange(day,week,d,w,room);
            arrange(this,term,d+w+(d>0&&w>0?gap:0),natural(term),room);
            super.onMeasure(ws,hs);
        }
    }

    private View heading(JSONObject data){
        LinearLayout box=ui.column(),line=ui.row();
        TextView greeting=text(data.optString("greeting"),narrow?22:24,ui.ink,true);
        line.addView(greeting,ui.flex(-2));
        String sync=data.optString("sync"),action=data.optString("syncAction");
        String icon=data.optBoolean("busy")?"hourglass":"refresh-cw";
        ImageView settings=ui.roundControl("settings-2","settings","设置",19);
        boolean inline=false;
        if(!action.isEmpty()){
            if(!sync.isEmpty()){
                TextView link=ui.pill(sync,action,false);
                link.setTextSize(13);link.setMinHeight(dp(44));
                Glyph.prefix(link,icon,dp(16),dp(6));
                greeting.measure(0,0);link.measure(0,0);settings.measure(0,0);
                inline=greeting.getMeasuredWidth()+link.getMeasuredWidth()+settings.getMeasuredWidth()+dp(6)+dp(7)<=width;
                if(inline)side(line,link,6);
            }
            if(!inline)side(line,ui.roundControl(icon,action,sync.isEmpty()?"同步课表":sync,18),6);
        }
        side(line,settings,7);
        CampusActions.trailing(ui,line,line.getChildCount()-1);
        box.addView(line,ui.lp(-1,-2));
        CalendarLine calendar=new CalendarLine(ui,false);
        calendar.bind(data);ui.place(box,calendar,1);
        if(!sync.isEmpty()&&!inline){
            TextView state=text(sync,13,ui.blue,true);
            ui.place(box,state,5);
        }
        return box;
    }

    private View noticeRow(JSONObject item){
        String source=item.optString("source"),date=item.optString("date"),title=item.optString("title");
        LinearLayout row=ui.row();row.setBaselineAligned(false);
        ui.surface(row,16);ui.pad(row,narrow?9:12,6);row.setMinimumHeight(dp(44));
        TextView badge=ui.bounded(source,12,ui.blue,true,1);
        Glyph.prefix(badge,"bell",dp(16),dp(5));
        row.addView(badge,ui.lp(-2,-2));
        TextView headline=ui.bounded(title,14,ui.ink,false,1);
        LinearLayout.LayoutParams fill=ui.flex(-2);fill.leftMargin=dp(9);row.addView(headline,fill);
        if(!date.isEmpty()&&width>=dp(352*scale)){
            TextView stamp=ui.bounded(date,12,ui.muted,false,1);
            stamp.setFontFeatureSettings("tnum");side(row,stamp,8);
        }
        LinearLayout.LayoutParams arrow=ui.lp(dp(15),dp(15));arrow.leftMargin=dp(5);
        row.addView(Glyph.icon(ui,"chevron-right",ui.muted,15),arrow);
        row.setContentDescription(join(source+"通知",join(title,date))+"，查看全部通知");
        for(int i=0;i<row.getChildCount();i++)row.getChildAt(i).setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        ui.tap(row,item.optString("action"));
        return row;
    }

    private View heroCard(JSONObject hero){
        FrameLayout shell=new FrameLayout(ui.host);
        int[] colors=ui.night()?new int[]{0xff14498e,0xff273e93,0xff473580}:new int[]{0xff1561ca,0xff2653c3,0xff5044b7};
        GradientDrawable gradient=new GradientDrawable(GradientDrawable.Orientation.TL_BR,colors);
        gradient.setCornerRadius(dp(26));shell.setBackground(gradient);shell.setClipToOutline(true);
        boolean login="login".equals(hero.optString("state"));
        ImageView dial=Glyph.icon(ui,login?"graduation-cap":"clock-3",0x18ffffff,154);
        FrameLayout.LayoutParams edge=new FrameLayout.LayoutParams(dp(154),dp(154),Gravity.BOTTOM|Gravity.END);
        edge.rightMargin=-dp(33);edge.bottomMargin=-dp(41);shell.addView(dial,edge);
        LinearLayout copy=ui.column();ui.pad(copy,narrow?16:20,16);
        LinearLayout status=ui.row();status.setBaselineAligned(false);statusLine=status;phaseBadge=null;
        String label=hero.optString("label");
        if(!label.isEmpty()){
            TextView badge=text(label,13,Color.WHITE,true);
            badge.setBackground(ui.round(0x2effffff,16,0));ui.pad(badge,10,5);
            phaseBadge=badge;status.addView(badge,ui.lp(-2,-2));
        }
        countdown=ui.label("",14,Color.WHITE,true,Gravity.END|Gravity.CENTER_VERTICAL);
        countdown.setFontFeatureSettings("tnum");countdown.setPadding(dp(7),0,0,0);
        status.addView(countdown,ui.flex(-2));copy.addView(status,ui.lp(-1,-2));
        String title=hero.optString("name");
        if(!title.isEmpty())ui.place(copy,text(title,narrow?21:23,Color.WHITE,true),11);
        String teacher=hero.optString("teacher"),time=hero.optString("time");
        if(!teacher.isEmpty())heroLine(copy,"user-round",teacher,10);
        String where=join(hero.optString("room"),hero.optString("campus"));
        if(!time.isEmpty()&&!where.isEmpty()){
            TextView when=heroText("clock",time),place=heroText("map-pin",where);
            float space=when.getPaint().measureText(time)+place.getPaint().measureText(where)+dp(66);
            if(!narrow&&space<width-dp(40)){
                LinearLayout meta=ui.row();meta.setBaselineAligned(false);
                meta.addView(when,ui.lp(-2,-2));side(meta,place,16);ui.place(copy,meta,10);
            }else{
                ui.place(copy,when,8);ui.place(copy,place,8);
            }
        }else if(!time.isEmpty())heroLine(copy,"clock",time,8);
        else if(!where.isEmpty())heroLine(copy,"map-pin",where,8);
        String hint=hero.optString("hint");
        if(!hint.isEmpty()&&login){
            TextView call=text(hint,14,Color.WHITE,true);
            Glyph.prefix(call,"chevron-right",dp(16),dp(5));ui.pad(call,12,8);
            call.setBackground(GlassMaterial.Shell.embedded(ui,22));call.setDuplicateParentStateEnabled(true);
            LinearLayout.LayoutParams lp=ui.lp(-2,-2);lp.topMargin=dp(12);copy.addView(call,lp);
        }else if(!hint.isEmpty())ui.place(copy,text(hint,14,0xfff2f7ff,false),9);
        shell.addView(copy,new FrameLayout.LayoutParams(-1,-2));
        ui.tap(shell,hero.optString("action"));
        return shell;
    }
    private void heroLine(LinearLayout parent,String glyph,String value,int gap){
        ui.place(parent,heroText(glyph,value),gap);
    }
    private TextView heroText(String glyph,String value){
        TextView line=text(value,14,0xfff4f8ff,false);
        Glyph.prefix(line,glyph,dp(16),dp(7));line.setFontFeatureSettings("tnum");
        return line;
    }

    // A guest dashboard has an action hint in every cell. Four identical
    // placeholder rows add no information. Keep all value rows as soon as
    // one real figure arrives so mixed results stay aligned.
    static boolean hintsOnly(JSONArray items){
        if(items==null||items.length()==0)return false;
        for(int i=0;i<items.length();i++){
            JSONObject item=items.optJSONObject(i);
            if(item==null||item.optString("detail").trim().isEmpty())return false;
            String value=item.optString("value").trim();
            if(!value.isEmpty()&&!"—".equals(value))return false;
        }
        return true;
    }
    private View metrics(JSONArray items){
        LinearLayout grid=ui.column();
        if(items==null||items.length()==0)return grid;
        ui.surface(grid,24);ui.pad(grid,5,5);
        int divider=NativeUI.alpha(ui.muted,ui.night()?42:27);
        boolean stacked=scale>=1.55f||width<dp(275);
        boolean compact=hintsOnly(items);
        for(int i=0;i<items.length();i+=stacked?1:2){
            if(i>0){
                View rule=new View(ui.host);rule.setBackgroundColor(divider);
                LinearLayout.LayoutParams lp=ui.lp(-1,Math.max(1,dp(.8f)));lp.leftMargin=lp.rightMargin=dp(11);grid.addView(rule,lp);
            }
            LinearLayout row=ui.row();row.setBaselineAligned(false);row.setGravity(Gravity.TOP);
            row.addView(metric(items.optJSONObject(i),compact),ui.flex(-2));
            if(!stacked&&i+1<items.length()){
                View rule=new View(ui.host);rule.setBackgroundColor(divider);
                LinearLayout.LayoutParams lp=ui.lp(Math.max(1,dp(.8f)),-1);lp.topMargin=lp.bottomMargin=dp(10);row.addView(rule,lp);
                row.addView(metric(items.optJSONObject(i+1),compact),ui.flex(-2));
            }
            grid.addView(row,ui.lp(-1,-2));
        }
        return grid;
    }
    private View metric(JSONObject info,boolean compact){
        LinearLayout box=ui.column();if(info==null)return box;
        ui.pad(box,narrow?9:13,10);box.setGravity(Gravity.TOP);
        int tone=info.optInt("tone"),accent=ui.front(tone);
        LinearLayout label=ui.row();
        ImageView icon=Glyph.icon(ui,info.optString("glyph"),accent,16);
        icon.setBackground(ui.round(ui.pale(tone),9,0));ui.pad(icon,5,5);
        LinearLayout.LayoutParams lp=ui.lp(dp(26),dp(26));lp.rightMargin=dp(7);label.addView(icon,lp);
        label.addView(text(info.optString("title"),13,ui.muted,true),ui.flex(-2));box.addView(label,ui.lp(-1,-2));
        if(!compact){
            String amount=info.optString("value");
            TextView value=text(amount.isEmpty()?"—":amount,narrow?18:21,ui.ink,true);
            value.setFontFeatureSettings("tnum");ui.place(box,value,5);
        }
        String detail=info.optString("detail");
        if(!detail.isEmpty()){
            TextView hint=text(detail,compact?13:12,ui.muted,false);
            hint.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
            ui.place(box,hint,compact?7:3);
        }
        if(compact)box.setContentDescription(info.optString("title")+"，暂无数据，"+detail);
        double progress=info.optDouble("progress",-1);
        if(!compact&&progress>=0){
            float fraction=(float)Math.min(1,progress);
            LinearLayout track=ui.row();track.setWeightSum(1);track.setBackground(ui.round(ui.pale(tone),3,0));
            View fill=new View(ui.host);fill.setBackground(ui.round(ui.tint(tone),3,0));
            track.addView(fill,new LinearLayout.LayoutParams(0,dp(4),fraction));
            ui.place(box,track,7);
        }
        ui.tap(box,info.optString("action"));
        return box;
    }

    private View today(JSONObject data){
        LinearLayout box=ui.column(),heading=ui.row();
        heading.addView(text(data.optBoolean("hasEvents")?"今日时间轴":"课程时间轴",18,ui.ink,true),ui.flex(-2));
        TextView full=text("完整课表",14,ui.blue,true);
        full.setMinHeight(dp(44));full.setMaxWidth(width/2);
        full.setCompoundDrawablesRelative(null,null,Glyph.from(ui.host,"chevron-right",ui.blue,dp(16)),null);
        full.setCompoundDrawablePadding(dp(3));ui.pad(full,10,4);
        full.setBackground(GlassMaterial.Shell.action(ui,22,false));ui.tap(full,"homeTable");side(heading,full,8);
        box.addView(heading,ui.lp(-1,-2));
        LinearLayout schedule=ui.column();ui.surface(schedule,24);ui.pad(schedule,narrow?12:16,5);
        JSONArray timeline=data.optJSONArray("timeline");
        if(timeline==null||timeline.length()==0){
            LinearLayout empty=ui.row();ui.pad(empty,2,16);
            String action=data.optString("emptyAction");
            ImageView icon=Glyph.icon(ui,action.isEmpty()?"coffee":"calendar-days",ui.blue,23);
            ui.pad(icon,11,11);icon.setBackground(ui.round(ui.pale(0),16,0));
            LinearLayout.LayoutParams lp=ui.lp(dp(46),dp(46));lp.rightMargin=dp(13);empty.addView(icon,lp);
            empty.addView(ui.titleBlock(data.optString("emptyTitle"),data.optString("emptySub"),16),ui.flex(-2));
            if(!action.isEmpty()){
                side(empty,Glyph.icon(ui,"chevron-right",ui.blue,16),8);ui.tap(empty,action);
            }
            schedule.addView(empty,ui.lp(-1,-2));
        }else for(int i=0;i<timeline.length();i++){
            JSONObject course=timeline.optJSONObject(i);
            if(course!=null)schedule.addView(courseRow(course,i==0,i==timeline.length()-1),ui.lp(-1,-2));
        }
        ui.place(box,schedule,4);
        return box;
    }

    private View courseRow(JSONObject data,boolean first,boolean last){
        LinearLayout row=ui.row();row.setBaselineAligned(false);
        String state=data.optString("state");
        boolean ended=state.equals("ended"),active=state.equals("active"),next=state.equals("next");
        int color=active?ui.front(1):next?ui.blue:ui.muted;
        int dot=ended?NativeUI.alpha(ui.muted,115):active?ui.tint(1):next?ui.tint(0):ui.tint(data.optInt("color"));
        LinearLayout time=ui.column();time.setGravity(Gravity.CENTER);
        TextView begin=text(data.optString("begin"),15,ended?ui.muted:ui.ink,true);
        begin.setFontFeatureSettings("tnum");time.addView(begin,ui.lp(-2,-2));
        TextView end=text(data.optString("end"),12,ui.muted,false);
        end.setFontFeatureSettings("tnum");LinearLayout.LayoutParams when=ui.lp(-2,-2);when.topMargin=dp(4);time.addView(end,when);
        row.addView(time,ui.lp(-2,-2));
        LinearLayout rail=ui.column();rail.setGravity(Gravity.CENTER_HORIZONTAL);
        int line=NativeUI.alpha(ui.muted,52);
        View before=new View(ui.host),after=new View(ui.host),point=new View(ui.host);
        before.setBackgroundColor(first?Color.TRANSPARENT:line);after.setBackgroundColor(last?Color.TRANSPARENT:line);
        int stroke=Math.max(1,dp(1));
        rail.addView(before,new LinearLayout.LayoutParams(stroke,0,1));
        point.setBackground(ui.round(dot,6,0));rail.addView(point,ui.lp(dp(9),dp(9)));
        rail.addView(after,new LinearLayout.LayoutParams(stroke,0,1));row.addView(rail,ui.lp(dp(narrow?24:31),-1));
        LinearLayout copy=ui.column();ui.pad(copy,0,10);
        copy.addView(text(data.optString("name"),16,ended?ui.muted:ui.ink,true),ui.lp(-1,-2));
        String where=join(data.optString("room"),data.optString("campus"));
        if(data.optBoolean("event"))where=join(data.optString("kind"),where);
        if(!where.isEmpty())ui.place(copy,text(where,13,ui.muted,false),4);
        row.addView(copy,ui.flex(-2));
        String status=data.optString("label");
        if(data.optBoolean("changed")&&!status.contains("调")&&!status.contains("补"))status=join(status,"变动");
        if(!status.isEmpty()){
            TextView badge=text(status,12,color,true);
            ui.pad(badge,7,4);badge.setBackground(ui.round(NativeUI.alpha(color,ui.night()?28:17),12,0));
            if(narrow||status.length()>5){
                LinearLayout.LayoutParams lp=ui.lp(-2,-2);lp.topMargin=dp(5);copy.addView(badge,lp);
            }else side(row,badge,5);
        }
        ui.tap(row,data.optString("action"));return row;
    }

    private View arrangements(JSONObject screen,boolean expanded){
        LinearLayout group=ui.row();group.setBaselineAligned(false);
        TextView all=ui.pill(expanded?"收起安排":"全部安排","homePlans",false);
        Glyph.prefix(all,expanded?"chevron-up":"chevron-down",dp(17),dp(5));
        TextView add=ui.pill(expanded?screen.optString("actionLabel","添加安排"):"添加安排",
            expanded?screen.optString("action","homeAdd"):"homeAdd",true);
        Glyph.prefix(add,"plus",dp(17),dp(5));
        for(TextView button:new TextView[]{all,add}){
            button.setMinHeight(dp(46));ui.pad(button,narrow?5:10,9);
        }
        // Both buttons must contribute their own height when the ListView measures
        // its header with an unspecified height. MATCH_PARENT collapses to the spacer.
        if(width>=dp(290*scale)){
            ui.pad(all,16,9);ui.pad(add,16,9);
            group.addView(all,ui.lp(-2,-2));group.addView(new Space(ui.host),ui.flex(1));group.addView(add,ui.lp(-2,-2));
        }else{
            group.addView(all,ui.flex(-2));group.addView(new Space(ui.host),ui.lp(dp(10),1));group.addView(add,ui.flex(-2));
        }
        return group;
    }
}
