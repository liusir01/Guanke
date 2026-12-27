package app.guanke.campus;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.*;
import android.widget.*;
import org.json.*;

/** The header stays fixed when filters change. Only visible days enter,
 * and loading more keeps the top visible entry at the same pixel offset. */
final class AgendaPane extends LinearLayout {
    private final NativeUI ui;
    private final JSONArray rows;
    private final ListView list;
    private final int section;
    private final int previousSize;
    private final boolean append;
    private int dp(float n){return ui.dp(n);}
    AgendaPane(NativeUI ui,JSONObject model,int inset,int bottom,AgendaPane old){
        super(ui.host);this.ui=ui;
        setOrientation(VERTICAL);setPadding(inset,dp(4),inset,0);
        rows=model.optJSONArray("rows");
        JSONArray filters=rows.optJSONObject(0).optJSONArray("choices");
        int selected=0;
        for(int i=0;i<filters.length();i++)if(filters.optJSONObject(i).optBoolean("on"))selected=i;
        section=selected;
        boolean same=old!=null&&old.section==section;
        previousSize=same?old.rows.length():0;
        append=same&&rows.length()>previousSize;
        addView(header(filters,old),ui.lp(-1,-2));
        list=new ListView(ui.host);
        list.setDivider(null);list.setDividerHeight(0);list.setVerticalScrollBarEnabled(false);
        list.setSelector(new ColorDrawable(Color.TRANSPARENT));list.setItemsCanFocus(true);
        list.setPadding(0,dp(7),0,bottom);list.setClipToPadding(true);
        list.setOnScrollChangeListener((v,x,y,px,py)->ui.bar.requestSample());
        list.setAdapter(new Timeline());
        addView(list,new LayoutParams(-1,0,1));
        if(same&&old.list.getChildCount()>0){
            int at=old.list.getFirstVisiblePosition(),y=old.list.getChildAt(0).getTop()-old.list.getPaddingTop();
            list.setSelectionFromTop(Math.min(at,Math.max(0,rows.length()-2)),y);
        }
        if(ui.motion())list.post(()->{
            if(!list.isAttachedToWindow())return;
            int sign=old==null?0:Integer.compare(section,old.section),count=0;
            for(int i=0;i<list.getChildCount();i++){
                if(append&&list.getFirstVisiblePosition()+i<previousSize-3)continue;
                View row=list.getChildAt(i);
                row.setAlpha(.2f);row.setTranslationX(dp(sign*20));
                row.setTranslationY(dp(same&&!append?5:12));
                row.animate().alpha(1f).translationX(0).translationY(0)
                    .setStartDelay(Math.min(count++,6)*17L).setDuration(265).setInterpolator(ui.settle).start();
            }
        });
    }
    private View header(JSONArray filters,AgendaPane old){
        LinearLayout tray=ui.row();tray.setBaselineAligned(false);ui.pad(tray,4,4);
        tray.setBackground(new GlassMaterial.Shell(ui,26,false));
        for(int i=0;i<filters.length();i++){
            JSONObject f=filters.optJSONObject(i);
            boolean active=section==i;
            int color=active?ui.blue:ui.muted;
            FrameLayout slot=new FrameLayout(ui.host);
            LinearLayout column=ui.column();column.setGravity(Gravity.CENTER);ui.pad(column,1,6);
            if(active){
                View marker=new View(ui.host);
                marker.setBackground(ui.round(ui.night()?0xff324c69:Color.WHITE,22,0));
                slot.addView(marker,new FrameLayout.LayoutParams(-1,-1));
                if(ui.motion()&&old!=null&&old.section!=section){
                    int offset=(old.section-section)*Math.max(1,old.getWidth()-old.getPaddingLeft()-old.getPaddingRight()-dp(8))/filters.length();
                    marker.setTranslationX(offset);marker.setScaleX(1.12f);
                    marker.animate().translationX(0).scaleX(1f).setDuration(286).setInterpolator(ui.settle).start();
                }
            }
            column.addView(Glyph.icon(ui,f.optString("glyph"),color,17),ui.lp(dp(17),dp(17)));
            TextView name=ui.label(f.optString("title"),13,color,active,Gravity.CENTER);
            ui.place(column,name,3);
            slot.addView(column,new FrameLayout.LayoutParams(-1,-2));
            slot.setMinimumHeight(dp(48));slot.setSelected(active);slot.setClipChildren(false);
            slot.setContentDescription(f.optString("title"));ui.tap(slot,f.optString("action"));
            tray.addView(slot,ui.flex(dp(38+18*Math.min(1.65f,getResources().getConfiguration().fontScale))));
        }
        tray.setClipChildren(false);return tray;
    }
    private final class Timeline extends BaseAdapter {
        @Override public int getCount(){return rows.length()-1;}
        @Override public JSONObject getItem(int position){return rows.optJSONObject(position+1);}
        @Override public long getItemId(int position){return position;}
        @Override public int getViewTypeCount(){return 3;}
        @Override public int getItemViewType(int i){
            String kind=getItem(i).optString("type");
            return kind.equals("agendaSlot")?0:kind.equals("heading")?1:2;
        }
        @Override public boolean areAllItemsEnabled(){return false;}
        @Override public boolean isEnabled(int position){return getItemViewType(position)!=1;}
        @Override public View getView(int position,View reusable,ViewGroup parent){
            JSONObject data=getItem(position);
            LinearLayout wrap=reusable instanceof LinearLayout?(LinearLayout)reusable:ui.column();
            wrap.animate().cancel();wrap.setAlpha(1);wrap.setTranslationX(0);wrap.setTranslationY(0);
            wrap.setPadding(0,dp(getItemViewType(position)==1?11:4),0,dp(4));
            if(getItemViewType(position)==0){
                Item item=(Item)wrap.getTag();
                if(item==null){item=new Item();wrap.setTag(item);wrap.addView(item.line,ui.lp(-1,-2));}
                item.bind(data);
            }else{
                wrap.removeAllViews();
                View v=ui.makeRow(data);
                if(v!=null)wrap.addView(v,ui.lp(-1,-2));
            }
            return wrap;
        }
    }
    private final class Item {
        final LinearLayout line=ui.row();
        final TextView start=ui.label("",15,ui.ink,true,Gravity.CENTER);
        final TextView end=ui.label("",12,ui.muted,false,Gravity.CENTER);
        final TextView title=ui.bounded("",16,ui.ink,true,2);
        final TextView place=ui.bounded("",13,ui.muted,false,2);
        final TextView state=ui.bounded("",12,ui.blue,true,2);
        final View dot=new View(ui.host);
        Item(){
            line.setBackground(ui.round(ui.card,21,0));ui.pad(line,10,13);
            LinearLayout time=ui.column();time.setGravity(Gravity.CENTER);
            start.setFontFeatureSettings("tnum");end.setFontFeatureSettings("tnum");
            time.addView(start,ui.lp(-1,-2));ui.place(time,end,4);line.addView(time,ui.lp(dp(53),-2));
            LinearLayout.LayoutParams mark=ui.lp(dp(8),dp(8));mark.leftMargin=dp(6);mark.rightMargin=dp(11);line.addView(dot,mark);
            LinearLayout content=ui.column();content.addView(title,ui.lp(-1,-2));ui.place(content,place,5);
            line.addView(content,ui.flex(-2));state.setMaxWidth(dp(88));ui.pad(state,7,4);
            LinearLayout.LayoutParams tag=ui.lp(-2,-2);tag.leftMargin=dp(6);line.addView(state,tag);
        }
        void bind(JSONObject data){
            int tone=data.optInt("tone"),color=ui.statusInk(data,ui.front(tone));
            start.setText(data.optString("begin"));end.setText(data.optString("end"));
            String room=data.optString("place");title.setText(data.optString("title"));
            place.setText(room);place.setVisibility(room.isEmpty()?GONE:VISIBLE);
            dot.setBackground(ui.round(ui.tint(tone),4,0));
            String label=data.optString("value");
            if(data.optBoolean("live")&&data.optInt("signal",-1)<0){label="进行中";color=ui.blue;}
            state.setText(label);state.setTextColor(color);state.setVisibility(label.isEmpty()?GONE:VISIBLE);
            state.setBackground(ui.round(NativeUI.alpha(color,ui.night()?24:16),12,0));
            line.animate().cancel();line.setScaleX(1);line.setScaleY(1);
            ui.tap(line,data.optString("action"));
        }
    }
}
