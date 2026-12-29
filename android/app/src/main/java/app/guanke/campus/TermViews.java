package app.guanke.campus;

import android.content.Context;
import android.graphics.Color;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.widget.*;
import org.json.*;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** Calendar chooser and the day pane used in a landscape tablet window. */
final class TermViews {
    private final NativeUI ui;
    private final Context ctx;
    TermViews(NativeUI ui){this.ui=ui;ctx=ui.getContext();}
    private int dp(float value){return ui.dp(value);}
    private LinearLayout.LayoutParams params(int w,int h){return ui.lp(w,h);}
    private TextView label(String value,float size,int color,boolean bold){
        return ui.label(value,size,color,bold,Gravity.CENTER_VERTICAL|Gravity.START);
    }
    private void separator(LinearLayout parent,int margin){
        View line=new View(ctx);line.setBackgroundColor(NativeUI.alpha(ui.muted,35));
        LinearLayout.LayoutParams p=params(MATCH_PARENT,Math.max(1,dp(.55f)));
        p.topMargin=p.bottomMargin=dp(margin);parent.addView(line,p);
    }
    private View loadMeter(JSONArray load,boolean selected,boolean compact){
        LinearLayout chart=ui.row();chart.setGravity(Gravity.BOTTOM);
        if(load==null||load.length()!=7)return chart;
        StringBuilder description=new StringBuilder();
        for(int i=0;i<7;i++){
            int amount=load.optInt(i);
            String name="一二三四五六日".substring(i,i+1);
            if(i>0)description.append("，");description.append("周").append(name).append(amount).append("节");
            LinearLayout bar=ui.column();bar.setGravity(Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
            if(!compact){
                TextView v=ui.label(String.valueOf(amount),12,ui.ink,true,Gravity.CENTER);
                v.setFontFeatureSettings("tnum");bar.addView(v,params(MATCH_PARENT,WRAP_CONTENT));
            }
            int shade=selected?(amount>0?Color.WHITE:0x55ffffff):amount==0?NativeUI.alpha(ui.muted,48):
                ui.night()?0xff86c6ff:NativeUI.mix(0xff629eed,0xff1751ae,Math.min(amount,10)/10f);
            View mark=new View(ctx);mark.setBackground(ui.round(shade,compact?2:5,0));
            int height=dp(compact?2+Math.min(8,amount):4+Math.min(11,amount)*4);
            bar.addView(mark,params(compact?MATCH_PARENT:dp(18),height));
            if(!compact)ui.place(bar,ui.label(name,12,ui.muted,false,Gravity.CENTER),6);
            LinearLayout.LayoutParams p=ui.flex(WRAP_CONTENT);
            if(i>0)p.leftMargin=dp(3);chart.addView(bar,p);
        }
        chart.setContentDescription(description.toString());
        return chart;
    }
    View figure(JSONObject data){
        LinearLayout box=ui.column();ui.surface(box,21);ui.pad(box,16,17);
        box.addView(ui.titleBlock(data.optString("title"),data.optString("sub"),16),params(MATCH_PARENT,WRAP_CONTENT));
        JSONArray choices=data.optJSONArray("choices");
        if("每天的上课节数".equals(data.optString("title"))&&choices!=null&&choices.length()==7){
            JSONArray load=new JSONArray();
            for(int i=0;i<7;i++){
                String units=choices.optJSONObject(i).optString("value").replace("节","").trim();
                try{load.put(Integer.parseInt(units));}catch(NumberFormatException e){break;}
            }
            if(load.length()==7){ui.place(box,loadMeter(load,false,false),13);return box;}
        }
        for(int i=0;choices!=null&&i<choices.length();i++){
            JSONObject metric=choices.optJSONObject(i);if(metric==null)continue;
            LinearLayout pair=ui.row();pair.setGravity(Gravity.TOP);pair.setBaselineAligned(true);
            String name=metric.optString("title"),extra=metric.optString("sub"),number=metric.optString("value");
            TextView title=label(name,14,ui.ink,!extra.isEmpty());
            title.setFontFeatureSettings("tnum");
            pair.addView(title,ui.flex(WRAP_CONTENT));
            TextView value=label(number,15,ui.front(metric.optInt("tone")),true);
            value.setFontFeatureSettings("tnum");value.setMaxWidth(ui.components.available()*2/5);value.setGravity(Gravity.END);
            TextView hint=label(extra,12,ui.muted,false);hint.setFontFeatureSettings("tnum");
            boolean inline=!extra.isEmpty()&&title.getPaint().measureText(name)+hint.getPaint().measureText(extra)
                    +value.getPaint().measureText(number)+dp(66)<=ui.components.available();
            if(inline)ui.addSpace(pair,hint,8);
            ui.addSpace(pair,value,11);
            ui.place(box,pair,14);
            if(!extra.isEmpty()&&!inline)ui.place(box,hint,3);
            ui.place(box,ui.meter(metric.optDouble("progress",0),metric.optInt("tone")),7);
        }
        return box;
    }
    /** Keep normal click, focus and scroll handling. Replace the generic
     * press with one small transform, drawing the tile toward the touch. */
    private void weekTouch(View tile){
        tile.setOnTouchListener((v,e)->{
            int kind=e.getActionMasked();
            if(kind==MotionEvent.ACTION_MOVE)return false;
            boolean down=kind==MotionEvent.ACTION_DOWN;
            if(!down&&kind!=MotionEvent.ACTION_UP&&kind!=MotionEvent.ACTION_CANCEL&&
                    kind!=MotionEvent.ACTION_POINTER_DOWN)return false;
            if(!ui.motion()){
                v.animate().cancel();v.setTranslationX(0);v.setTranslationY(0);
                v.setScaleX(1);v.setScaleY(1);return false;
            }
            float zoom=down?.95f:1f;
            float x=down?(e.getX()-v.getWidth()*.5f)*.04f:0;
            float y=down?(e.getY()-v.getHeight()*.5f)*.04f:0;
            android.view.ViewPropertyAnimator motion=v.animate().translationX(x).translationY(y)
                    .scaleX(zoom).scaleY(zoom).setDuration(down?82:205);
            if(down)motion.setInterpolator(ui.smooth);
            else motion.setInterpolator(WeekPager::returnProgress);
            motion.start();return false;
        });
    }
    View chooser(JSONObject data){
        JSONArray weeks=data.optJSONArray("choices");
        LinearLayout column=ui.column(),lead=ui.row();
        lead.setPadding(dp(4),0,dp(2),dp(7));
        int current=data.optInt("current");
        View term=ui.titleBlock(data.optString("title"),data.optString("sub")+" · 切换学期",15);
        int width=Math.min(ui.safeWidth()-dp(14),dp(632))-dp(30);
        float scale=Math.max(1,ctx.getResources().getConfiguration().fontScale);
        boolean stacked=width<dp(231*scale);
        if(stacked)lead.setOrientation(LinearLayout.VERTICAL);
        term.setMinimumHeight(dp(48));term.setContentDescription(data.optString("title")+"，"+data.optString("sub")+"，切换学期");
        ui.tap(term,"terms");lead.addView(term,stacked?ui.lp(-1,-2):ui.flex(WRAP_CONTENT));
        if(current>0){
            TextView today=ui.pill("回到本周","today",false);
            today.setMinHeight(dp(48));today.setContentDescription("回到本周，第"+current+"周");
            if(stacked)ui.place(lead,today,6);else ui.addSpace(lead,today,8);
        }
        column.addView(lead,params(MATCH_PARENT,WRAP_CONTENT));
        if(weeks==null)return column;
        TextView titleProbe=label("",15,ui.ink,true),dateProbe=label("",11.5f,ui.ink,false);
        TextView badgeProbe=label("",10,ui.ink,true);
        int minimum=dp(96),legendWidth=0;
        for(int i=0;i<weeks.length();i++){
            JSONObject week=weeks.optJSONObject(i);if(week==null)continue;
            float heading=titleProbe.getPaint().measureText(week.optString("title"));
            if(week.optBoolean("today"))heading+=badgeProbe.getPaint().measureText("本周")+dp(12);
            float dates=dateProbe.getPaint().measureText(week.optString("sub"));
            minimum=Math.max(minimum,(int)Math.ceil(Math.max(heading,dates))+dp(16));
            legendWidth=Math.max(legendWidth,(int)Math.ceil(dateProbe.getPaint().measureText(week.optString("value"))));
        }
        int cols=TimetableMetrics.columns(width,minimum,dp(8));
        int cellWidth=(width-(cols-1)*dp(8))/cols;
        int left=Math.min(dp(13),dp(7)+Math.max(0,(cellWidth-minimum)/3));
        boolean below=cellWidth-2*left<legendWidth+dp(43);
        int rows=(weeks.length()+cols-1)/cols;
        // Use the available sheet height for spacing only. A short window
        // or large type keeps natural line heights and the outer scroll view.
        boolean trim=dp(85+rows*(39+54*scale))>ui.getHeightLimit();
        LinearLayout group=null;
        for(int i=0;i<weeks.length();i++){
            JSONObject week=weeks.optJSONObject(i);if(week==null)continue;
            if(i%cols==0){group=ui.row();group.setBaselineAligned(false);group.setGravity(Gravity.TOP);ui.place(column,group,trim?8:9);}
            boolean selected=week.optBoolean("on"),today=week.optBoolean("today");
            int main=selected?Color.WHITE:today?ui.blue:ui.ink;
            int secondary=selected?0xffecf4ff:ui.muted;
            int tone=selected?(ui.night()?0xff225dc0:0xff2069df):today?ui.pale(0):ui.card;
            LinearLayout tile=ui.column();tile.setGravity(Gravity.CENTER_VERTICAL);
            tile.setBackground(today&&!selected?ui.round(tone,17,ui.blue):GlassMaterial.Shell.action(ui,17,selected));
            int pad=dp(trim?8:11);tile.setPadding(left,pad,left,pad);
            LinearLayout heading=ui.row();heading.setBaselineAligned(false);
            TextView name=label(week.optString("title"),15,main,true);
            name.setFontFeatureSettings("tnum");heading.addView(name,ui.flex(WRAP_CONTENT));
            if(today){
                TextView marker=label("本周",10,selected?0xff134f9f:Color.WHITE,true);
                marker.setGravity(Gravity.CENTER);marker.setBackground(ui.round(selected?Color.WHITE:0xff175ec8,9,0));
                ui.pad(marker,4,1);ui.addSpace(heading,marker,4);
            }
            tile.addView(heading,params(MATCH_PARENT,WRAP_CONTENT));
            TextView dates=label(week.optString("sub"),11.5f,secondary,false);
            dates.setFontFeatureSettings("tnum");
            ui.place(tile,dates,trim?4:6);
            TextView count=label(week.optString("value"),11.5f,selected?Color.WHITE:week.optInt("count")>0?ui.blue:ui.muted,false);
            LinearLayout legend=ui.row();ui.place(tile,legend,trim?4:5);
            count.setFontFeatureSettings("tnum");
            legend.addView(count,params(WRAP_CONTENT,WRAP_CONTENT));
            View chart=loadMeter(week.optJSONArray("load"),selected,true);
            if(below)ui.place(tile,chart,5);
            else{
                LinearLayout.LayoutParams graph=ui.flex(dp(13));graph.leftMargin=dp(6);
                legend.addView(chart,graph);
            }
            tile.setSelected(selected);tile.setContentDescription(week.optString("title")+"，"+week.optString("sub")+"，"+week.optString("value")+(today?"，本周":""));
            ui.tap(tile,week.optString("action"));weekTouch(tile);
            LinearLayout.LayoutParams p=ui.flex(WRAP_CONTENT);p.leftMargin=i%cols>0?dp(8):0;group.addView(tile,p);
            if(selected)tile.post(()->{
                if(!tile.isAttachedToWindow())return;
                android.view.ViewParent parent=tile.getParent();
                while(parent!=null&&!(parent instanceof ScrollView))parent=parent.getParent();
                if(!(parent instanceof ScrollView))return;
                ScrollView scroll=(ScrollView)parent;
                if(scroll.getScrollY()!=0||scroll.getHeight()<=0)return;
                android.graphics.Rect bounds=new android.graphics.Rect();
                tile.getDrawingRect(bounds);scroll.offsetDescendantRectToMyCoords(tile,bounds);
                if(bounds.bottom+dp(12)>scroll.getHeight())
                    scroll.scrollTo(0,Math.max(0,bounds.centerY()-scroll.getHeight()/2));
            });
        }
        if(group!=null)while(group.getChildCount()<cols){LinearLayout.LayoutParams p=ui.flex(1);p.leftMargin=dp(8);group.addView(new Space(ctx),p);}
        return column;
    }
    private void centeredAction(LinearLayout parent,String label,String action,String glyph,boolean primary){
        TextView control=ui.pill(label,action,primary);Glyph.prefix(control,glyph,dp(17),dp(6));
        LinearLayout.LayoutParams p=params(WRAP_CONTENT,WRAP_CONTENT);p.gravity=Gravity.CENTER_HORIZONTAL;p.topMargin=dp(15);
        parent.addView(control,p);
    }
    static boolean sidebarLogin(JSONObject model,boolean split){
        return split&&model.optBoolean("demo")&&!model.optBoolean("welcome")
                &&!model.optBoolean("problem")&&!model.optBoolean("busy");
    }
    View dayPane(JSONObject model,JSONObject board){
        ScrollView scroll=new ScrollView(ctx);scroll.setVerticalScrollBarEnabled(false);
        LinearLayout root=ui.column();root.setPadding(dp(1),dp(4),dp(16),dp(16));
        LinearLayout pane=ui.column();ui.surface(pane,25);ui.pad(pane,17,19);
        LinearLayout head=ui.row();
        head.addView(ui.titleBlock(board.optString("dayStamp"),model.optBoolean("demo")?"示例课表":model.optString("term"),20),ui.flex(WRAP_CONTENT));
        TextView add=ui.pill("＋","add",false);ui.pad(add,0,0);add.setTextSize(22);
        add.setContentDescription("添加安排");head.addView(add,params(dp(44),dp(44)));pane.addView(head);
        LinearLayout ribbon=ui.row();ribbon.setBackground(new GlassMaterial.Shell(ui,23,false));ui.pad(ribbon,4,4);
        String[] days={"一","二","三","四","五","六","日"};
        for(int i=0;i<7;i++){
            boolean selected=board.optInt("day")==i+1;
            TextView day=ui.label(days[i],14,selected?Color.WHITE:ui.muted,true,Gravity.CENTER);
            if(selected)day.setBackground(GlassMaterial.Shell.action(ui,18,true));
            day.setSelected(selected);day.setContentDescription("星期"+days[i]);ui.tap(day,"sideDay:"+(i+1));
            ribbon.addView(day,ui.flex(dp(36)));
        }
        ui.place(pane,ribbon,17);
        if(sidebarLogin(model,true))centeredAction(pane,"登录教务","syncMain","lock-keyhole",true);
        JSONArray events=board.optJSONArray("timeline");int count=events==null?0:events.length();
        ui.place(pane,label("当日安排  ·  "+count,14,ui.muted,true),19);
        if(count==0)ui.place(pane,label("这一天没有安排",16,ui.ink,false),15);
        for(int i=0;i<count;i++){
            JSONObject v=events.optJSONObject(i);if(v==null)continue;
            LinearLayout tile=ui.row();int tone=v.optInt("tone");
            tile.setBackground(ui.round(ui.pale(tone),17,0));ui.pad(tile,13,13);
            LinearLayout col=ui.column();
            TextView when=label(v.optString("sub"),14.5f,ui.front(tone),true);
            when.setFontFeatureSettings("tnum");col.addView(when);
            ui.place(col,label(v.optString("title"),16,ui.ink,true),6);
            if(!v.optString("place").isEmpty())ui.place(col,label(v.optString("place"),14,ui.front(tone),false),6);
            if(!v.optString("teacher").isEmpty())ui.place(col,label(v.optString("teacher"),13,ui.muted,false),5);
            tile.addView(col,ui.flex(WRAP_CONTENT));
            if(v.optString("editAction").isEmpty())tile.addView(label("›",22,ui.front(tone),false));
            else ui.addSpace(tile,ui.editEvent(v),6);
            ui.tap(tile,v.optString("action"));
            ui.place(pane,tile,11);
        }
        separator(pane,19);
        pane.addView(label("空闲节次",15,ui.ink,true));
        JSONArray available=board.optJSONArray("available");
        LinearLayout line=null;
        for(int i=0;i<12;i++){
            if(i%6==0){line=ui.row();ui.place(pane,line,7);}
            boolean free=false;
            for(int j=0;available!=null&&j<available.length();j++)if(available.optInt(j)==i+1)free=true;
            TextView cell=ui.label(""+(i+1),13,free?ui.front(1):ui.muted,free,Gravity.CENTER);
            cell.setBackground(ui.round(free?ui.pale(1):ui.fieldBg,10,0));
            cell.setContentDescription("第"+(i+1)+"节，"+(free?"空闲":"有安排"));
            if(i==11)cell.setVisibility(View.INVISIBLE);
            LinearLayout.LayoutParams p=ui.flex(dp(33));if(i%6!=0)p.leftMargin=dp(5);line.addView(cell,p);
        }
        centeredAction(pane,"找空闲教室","study:classroom","school",false);
        root.addView(pane,params(MATCH_PARENT,WRAP_CONTENT));
        LinearLayout graph=ui.column();ui.surface(graph,23);ui.pad(graph,17,17);
        graph.addView(label("本周每天的上课节数",16,ui.ink,true));
        ui.place(graph,loadMeter(board.optJSONArray("load"),false,false),12);
        ui.place(root,graph,14);
        scroll.addView(root);return scroll;
    }
}
