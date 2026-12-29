package app.guanke.campus;

import android.text.Layout;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** An event may start anywhere inside a period. Its actual clock takes
 * precedence over course metadata and the optional lesson-time setting. */
final class EventTile {
    private EventTile(){}
    static boolean matches(JSONObject item){
        return item.optBoolean("event")||item.optBoolean("hasEvent");
    }
    private static int measure(TextView view,int width){
        if(view.getLayoutParams()==null)view.setLayoutParams(new LinearLayout.LayoutParams(-1,-2));
        view.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
        return view.getMeasuredHeight();
    }
    private static void fit(TextView text,String value,int width){
        text.setText(value);
        float natural=text.getPaint().measureText(value);
        if(natural>width)text.setTextScaleX(Math.max(.58f,(width-1f)/natural));
    }
    static LinearLayout create(NativeUI ui,JSONObject item,JSONObject style,
                               boolean wide,boolean thin,int width,int height){
        int tone=item.optInt("tone"),count=Math.max(1,item.optInt("count",1));
        boolean past=GridTheme.faded(style,item),multiple=count>1;
        int ink=GridTheme.ink(ui,style,tone,past);
        String title=item.optString("title"),kind=item.optString("kind"),flag=item.optString("flag");
        String time=item.optString("time"),room=item.optString("sub");
        String[] range=time.split(" – ",2);
        String begin=item.optString("begin",range[0]),end=item.optString("end",range.length>1?range[1]:"");
        String full=end.isEmpty()?begin:begin+"–"+end;
        int align=style.optInt("align"),anchor=style.optInt("anchor");
        int horizontal=align==1?Gravity.CENTER_HORIZONTAL:align==2?Gravity.END:Gravity.START;
        LinearLayout card=ui.column();
        card.setGravity(horizontal|(anchor==2?Gravity.CENTER_VERTICAL:anchor==3?Gravity.BOTTOM:Gravity.TOP));
        card.setBackground(GridTheme.paint(ui,style,tone,item.optBoolean("live"),past,
                Math.min(width,height)/ui.density*.5f));
        int emphasis=flag.contains("冲突")?ui.statusInk(item,ui.front(4)):ink;
        float labelSize=Math.max(10f,(wide?14f:thin?11.5f:12.5f)+style.optInt("font"));
        float metaSize=Math.max(9.5f,(wide?11f:10f)+style.optInt("meta"));
        Panels panels=ui.components;
        TextView clock=panels.courseText(begin,metaSize,emphasis,true,1,Gravity.CENTER_HORIZONTAL);
        clock.setFontFeatureSettings("tnum");
        clock.setBackground(ui.round(NativeUI.alpha(emphasis,ui.night()?33:19),6,0));
        TextView name=panels.courseText(title,labelSize,NativeUI.mix(ink,ui.ink,.42f),true,6,horizontal);
        name.setBreakStrategy(Layout.BREAK_STRATEGY_SIMPLE);
        name.setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE);
        float two=name.getPaint().measureText("日程");
        int minimum=(int)Math.ceil(Math.max(clock.getPaint().measureText(begin),two));
        int inset=Math.min(ui.dp(style.optInt("inset",5)),Math.max(0,(width-minimum-2)/2));
        int inner=Math.max(1,width-2*inset);
        if(two>inner)name.setTextScaleX(Math.max(.65f,(inner-1f)/two));
        int clockHeight=measure(clock,inner);
        measure(name,inner);
        Layout text=name.getLayout();
        int first=text.getLineBottom(0),lines=Math.min(6,text.getLineCount());
        int gap=ui.dp(1.5f);
        if(first+clockHeight+gap>height)gap=0;
        int roomForText=height-clockHeight-gap;
        // A count distinguishes a group from a single event even on a
        // seven-day grid. A long category never consumes the name line.
        String summary=multiple?count+"项"+(flag.contains("冲突")?"冲突":""):kind;
        TextView detail=null;
        if(!summary.isEmpty()||!room.isEmpty()){
            String info=summary;
            if(!multiple&&style.optInt("room",1)!=0&&!room.isEmpty())
                info=info.isEmpty()?room:info+" · "+room;
            if(!info.isEmpty()){
                TextView label=panels.courseText(info,Math.min(11,metaSize),emphasis,multiple,1,horizontal);
                if(multiple&&label.getPaint().measureText(info)>inner)fit(label,count+"项",inner);
                int cost=measure(label,inner)+gap;
                int reserve=multiple?first:text.getLineBottom(Math.min(lines,2)-1);
                if(roomForText>=reserve+cost){
                    detail=label;roomForText-=cost;
                }
            }
        }
        String suffix=multiple&&detail==null?"×"+count:"";
        String shown=clock.getPaint().measureText(full+suffix)<=inner?full:begin;
        fit(clock,shown+suffix,inner);
        while(lines>1&&text.getLineBottom(lines-1)>roomForText)lines--;
        int top=Math.min(ui.dp(4),Math.max(0,(roomForText-text.getLineBottom(lines-1))/2));
        name.setMaxLines(lines);
        card.setPadding(inset,top,inset,top);
        card.addView(clock,ui.lp(-1,-2));
        LinearLayout.LayoutParams main=anchor==0?new LinearLayout.LayoutParams(-1,0,1):ui.lp(-1,-2);
        main.topMargin=gap;card.addView(name,main);
        if(detail!=null){
            LinearLayout.LayoutParams params=ui.lp(-1,-2);params.topMargin=gap;card.addView(detail,params);
        }
        String where=style.optInt("room",1)==0?"":item.optString("place",room);
        String description=(multiple?"含日程，"+(flag.isEmpty()?count+"项安排":flag):kind.isEmpty()?"日程":kind)
                +"，"+title+"，"+full+(where.isEmpty()?"":"，"+where);
        card.setContentDescription(description);
        String action=item.optString("action");
        if(!action.isEmpty()){
            ui.tap(card,action);
            card.setTooltipText(description);
        }
        return card;
    }
}
