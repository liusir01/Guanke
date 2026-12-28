package app.guanke.campus;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Native semester charts. The report belongs to the selection in the
 * sheet, which can differ from the timetable currently shown in the app. */
final class ReportCharts extends CenterViews {
    ReportCharts(NativeUI ui){super(ui,ui.components.available(),false);}
    View figure(JSONObject model){
        JSONArray rows=model.optJSONArray("choices");
        String key=display(model,"rowKey");
        LinearLayout panel=card();ui.pad(panel,13,14);
        ui.place(panel,text(display(model,"title"),16,ui.ink,true),0);
        String subtitle=display(model,"sub");
        if(!subtitle.isEmpty())ui.place(panel,text(subtitle,12,ui.muted,false),5);
        if(rows==null||rows.length()==0)return panel;
        switch(key){
            case "report-heat":case "report-free":heat(panel,rows,key.equals("report-free"));break;
            case "report-weeks":case "report-days":bars(panel,rows,key.equals("report-weeks"));break;
            case "report-courses":case "report-history":
            case "academic-gpa":case "academic-average":comparison(panel,rows);break;
            default:return new TermViews(ui).figure(model);
        }
        return panel;
    }
    private void comparison(LinearLayout panel,JSONArray rows){
        for(int i=0;i<rows.length();i++){
            JSONObject item=rows.optJSONObject(i);if(item==null)continue;
            String label=display(item,"title"),number=display(item,"value"),extra=display(item,"sub");
            LinearLayout block=ui.column(),line=ui.row();
            line.addView(text(label,14,ui.ink,true),ui.flex(-2));
            TextView amount=number(number,14,ui.front(item.optInt("tone")),Gravity.END);
            amount.setMaxWidth(width*2/5);ui.addSpace(line,amount,8);ui.place(block,line,0);
            if(!number.isEmpty()&&!"—".equals(number))progress(block,item,item.optInt("tone"),6);
            if(!extra.isEmpty())ui.place(block,text(extra,12,ui.muted,false),4);
            block.setContentDescription(join(label,SchoolPane.spokenValue(number),extra));
            ui.tap(block,display(item,"action"));ui.place(panel,block,13);
        }
    }
    // Conserve column width at large accessibility sizes. The chart can
    // scroll within its own horizontal axis without scrolling the whole sheet.
    static int chartWidth(int viewport,int minimum,int count){
        // Start and end on complete columns, even when the text needs a
        // horizontal viewport. Never shrink a label below its measured width.
        int visible=Math.max(1,viewport/Math.max(1,minimum));
        if(visible>=count)return viewport;
        return Math.max(minimum*count,(int)Math.ceil(viewport*(double)count/visible));
    }
    private void scrollable(LinearLayout panel,View canvas,int naturalWidth){
        if(naturalWidth<=width-2*dp(13)){ui.place(panel,canvas,10);return;}
        HorizontalScrollView scroll=new HorizontalScrollView(ui.host);
        scroll.setHorizontalScrollBarEnabled(true);scroll.setScrollbarFadingEnabled(false);
        scroll.setPadding(0,0,0,dp(7));
        // HorizontalScrollView gives its child an unspecified width. Let a
        // wrapper pass an exact width down to weighted bars and the heat map.
        FrameLayout content=new FrameLayout(ui.host);
        content.addView(canvas,new FrameLayout.LayoutParams(naturalWidth,-2));
        scroll.addView(content,new FrameLayout.LayoutParams(-2,-2));ui.place(panel,scroll,10);
    }
    private void bars(LinearLayout panel,JSONArray rows,boolean weeks){
        LinearLayout barRow=ui.row();barRow.setGravity(Gravity.BOTTOM);barRow.setBaselineAligned(false);
        TextView detail=text("",13,ui.blue,true);
        detail.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        int viewport=width-2*dp(13);
        boolean dense=weeks&&viewport<rows.length()*dp(24*scale);
        int widthNeeded=dp((weeks?dense?16:23:34)*scale);
        View[] selected=new View[1];
        for(int i=0;i<rows.length();i++){
            JSONObject item=rows.optJSONObject(i);if(item==null)continue;
            String label=display(item,"title"),amount=display(item,"value"),extra=display(item,"sub");
            String axis=weeks?label.replaceFirst("^第\\s*([0-9]+)\\s*周$","$1"):label;
            String count=display(item,"count");
            String report=join(label,amount,extra);
            LinearLayout column=ui.column();column.setGravity(Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
            column.setMinimumHeight(dp(48));
            ui.pad(column,1,5);
            TextView number=number(count,dense?11:12,ui.ink,Gravity.CENTER);
            TextView name=ui.label(axis,dense?11:11.5f,ui.muted,false,Gravity.CENTER);
            widthNeeded=Math.max(widthNeeded,(dense?2*dp(1)+1:dp(7))+(int)Math.ceil(Math.max(
                    number.getPaint().measureText(count),name.getPaint().measureText(axis))));
            ui.place(column,number,0);
            double fraction=item.optDouble("progress",Double.NaN);
            int height=barHeight(fraction,dp(90));
            View bar=new View(ui.host);
            bar.setBackground(ui.round(ui.tint(item.optInt("tone")),4,0));
            LinearLayout.LayoutParams p=ui.lp(dp(dense?10:15),height);p.topMargin=p.bottomMargin=dp(5);
            column.addView(bar,p);ui.place(column,name,0);
            column.setContentDescription(report);
            column.setOnClickListener(v->{
                if(selected[0]!=null){selected[0].setBackground(null);selected[0].setSelected(false);}
                selected[0]=v;v.setSelected(true);v.setBackground(ui.round(ui.pale(0),12,0));
                detail.setText(report);
            });
            ui.touchFeedback(column);
            barRow.addView(column,ui.flex(-1));
        }
        if(barRow.getChildCount()==0)return;
        View first=barRow.getChildAt(0);
        detail.setText(first.getContentDescription());
        first.setSelected(true);first.setBackground(ui.round(ui.pale(0),12,0));selected[0]=first;
        scrollable(panel,barRow,chartWidth(viewport,widthNeeded,barRow.getChildCount()));
        ui.place(panel,detail,7);
    }
    static int barHeight(double share,int range){
        if(!(share>0)||Double.isInfinite(share))return 0;
        return Math.max(1,(int)Math.round(Math.min(1,share)*range));
    }
    static int load(double value){
        if(!(value>=0)||value>Integer.MAX_VALUE||value!=Math.floor(value))return -1;
        return (int)value;
    }
    private void heat(LinearLayout panel,JSONArray rows,boolean free){
        int peak=0;
        int[][] values=new int[rows.length()][7];
        int axis=dp(38*scale);
        Paint type=new Paint(Paint.ANTI_ALIAS_FLAG);
        type.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,
                11.5f,ui.getResources().getDisplayMetrics()));
        for(int i=0;i<rows.length();i++){
            JSONObject item=rows.optJSONObject(i);
            axis=Math.max(axis,dp(8)+(int)Math.ceil(type.measureText(display(item,"title"))));
            JSONArray data=item==null?null:item.optJSONArray("load");
            for(int j=0;j<7;j++){
                int n=data==null?-1:load(data.optDouble(j,Double.NaN));
                values[i][j]=n;peak=Math.max(peak,n);
            }
        }
        LinearLayout table=ui.column();
        int step=Math.max(dp(26*scale),dp(10)+(int)Math.ceil(type.measureText(Integer.toString(peak))));
        int height=(int)Math.ceil(type.getFontSpacing())+dp(12);
        table.addView(new HeatRow("周",null,axis,type.getTextSize(),peak,free),ui.lp(-1,height));
        for(int i=0;i<values.length;i++){
            JSONObject item=rows.optJSONObject(i);
            String label=display(item,"title");
            HeatRow row=new HeatRow(label,values[i],axis,type.getTextSize(),peak,free);
            table.addView(row,ui.lp(-1,height));
        }
        scrollable(panel,table,axis+7*step);
    }
    private static final String DAYS="一二三四五六日";
    private final class HeatRow extends View {
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int axis;
        private final String label;
        private final String[] counts=new String[7];
        private final int[] fill=new int[7],ink=new int[7];
        HeatRow(String label,int[] values,int axis,float size,int peak,boolean free){
            super(ui.host);this.axis=axis;this.label=label;
            paint.setTextSize(size);paint.setTypeface(Typeface.create("sans-serif",Typeface.NORMAL));
            StringBuilder description=new StringBuilder(label);
            int tint=ui.night()?(free?0xff59dbc1:0xff80bcff):(free?0xff00715e:0xff1a56ac);
            for(int i=0;i<7;i++){
                int n=values==null?-1:values[i];
                counts[i]=values==null?DAYS.substring(i,i+1):n<0?"—":Integer.toString(n);
                float ratio=n<=0||peak==0?0:n/(float)peak;
                fill[i]=n<0?0:NativeUI.mix(ui.night()?0xff2b4059:0xffedf2fa,tint,ratio);
                // The two ramps cross the contrast threshold at different
                // counts. Use the actual cell colour, including in dark mode.
                float luminance=Color.luminance(fill[i]);
                ink[i]=n<0?ui.muted:luminance<.179f?Color.WHITE:luminance<.27f?Color.BLACK:0xff10243d;
                if(values!=null)description.append("，周").append(DAYS.charAt(i)).append(" ").append(counts[i]);
            }
            if(values==null)setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            else{setContentDescription(description);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);}
        }
        @Override protected void onDraw(Canvas c){
            float height=getHeight(),step=(getWidth()-axis)/7f;
            float baseline=(height-paint.ascent()-paint.descent())*.5f;
            paint.setColor(ui.muted);paint.setTextAlign(Paint.Align.LEFT);c.drawText(label,0,baseline,paint);
            paint.setTextAlign(Paint.Align.CENTER);
            float gap=ui.density*1.3f,corner=dp(6);
            for(int i=0;i<7;i++){
                float x=axis+step*i;
                paint.setColor(fill[i]);
                c.drawRoundRect(x+gap,gap,x+step-gap,height-gap,corner,corner,paint);
                paint.setColor(ink[i]);c.drawText(counts[i],x+step*.5f,baseline,paint);
            }
        }
    }
}
