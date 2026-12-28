package app.guanke.campus;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import org.json.*;

/** One scroll surface for today's overview and the optional, recycled agenda.
 * Landscape tablets keep the summary in a separately scrollable left column. */
final class AgendaPane extends LinearLayout {
    private final NativeUI ui;
    private final JSONArray rows;
    private final ListView list;
    private final int section;
    private final int previousSize;
    private final boolean append;
    private final boolean expanded,compact;
    private final int columnWidth;
    private final HomePane home;
    private final TabletOverview tablet;
    private ScrollView summary;
    private int dp(float n){return ui.dp(n);}
    private static boolean splitColumns(NativeUI ui){
        return ui.safeWidth()>=ui.dp(760)&&ui.safeWidth()>ui.safeHeight();
    }
    static int pageWidth(NativeUI ui){
        return Math.min(ui.dp(splitColumns(ui)?1230:820),ui.safeWidth());
    }
    static boolean wideHeader(boolean split,int smallestDp,float heightDp){
        return split&&(smallestDp>=600||heightDp>=500);
    }
    void refresh(JSONObject model){
        if(tablet!=null)tablet.refresh(model);else home.refresh(model);
    }
    AgendaPane(NativeUI ui,JSONObject model,int inset,int bottom,AgendaPane old){
        super(ui.host);this.ui=ui;
        boolean split=splitColumns(ui),topBar=ui.landscapeTablet();
        boolean wide=wideHeader(split,getResources().getConfiguration().smallestScreenWidthDp,
                ui.safeHeight()/ui.density);
        int top=dp(topBar?wide?92:80:wide?15:0);
        setOrientation(wide?VERTICAL:HORIZONTAL);setPadding(inset,top,inset,0);
        int available=pageWidth(ui)-2*inset;
        int gutter=dp(wide?available>=dp(980)?32:24:22);
        columnWidth=split?(available-gutter)/2:available;
        compact=columnWidth<dp(278+64*getResources().getConfiguration().fontScale)||getResources().getConfiguration().fontScale>1.25f;
        JSONObject data=model.optJSONObject("home");
        if(data==null)data=new JSONObject();
        expanded=data.optBoolean("expanded");
        rows=model.optJSONArray("rows")==null?new JSONArray():model.optJSONArray("rows");
        JSONObject filterRow=rows.optJSONObject(0);
        JSONArray filters=filterRow==null?null:filterRow.optJSONArray("choices");
        int selected=0;
        if(filters!=null)for(int i=0;i<filters.length();i++)if(filters.optJSONObject(i).optBoolean("on"))selected=i;
        section=selected;
        boolean same=old!=null&&old.expanded==expanded&&old.section==section;
        previousSize=same?old.rows.length():0;
        append=same&&expanded&&rows.length()>previousSize;
        LinearLayout columns=wide?ui.row():this;
        home=wide?null:new HomePane(ui,model,data,columnWidth,split);
        tablet=wide?new TabletOverview(ui,model,data,columnWidth):null;
        final View lead=wide?tablet.timeline:home;
        if(wide){
            columns.setGravity(Gravity.TOP);columns.setBaselineAligned(false);
            int room=ui.safeHeight()-top-dp(topBar?16:96);
            // A very long term name or large text should not force the
            // dashboard below the fold with no way to reach its controls.
            ScrollView masthead=new ScrollView(ui.host){
                @Override protected void onMeasure(int ws,int hs){
                    int max=Math.max(dp(92),Math.round(room*.43f));
                    super.onMeasure(ws,MeasureSpec.makeMeasureSpec(Math.min(max,MeasureSpec.getSize(hs)),MeasureSpec.AT_MOST));
                }
            };
            masthead.setOverScrollMode(OVER_SCROLL_IF_CONTENT_SCROLLS);
            masthead.addView(tablet.header,new ScrollView.LayoutParams(-1,-2));
            addView(masthead,ui.lp(-1,-2));
            LinearLayout.LayoutParams area=ui.lp(-1,0);area.weight=1;
            area.topMargin=dp(room>dp(550)?19:12);addView(columns,area);
        }
        if(split){
            summary=new ScrollView(ui.host);summary.setVerticalScrollBarEnabled(false);
            summary.setPadding(0,0,0,bottom);summary.setClipToPadding(false);
            if(!topBar)summary.setOnScrollChangeListener((v,x,y,px,py)->ui.bar.requestSample());
            summary.addView(wide?tablet.summary:home.summary,new ScrollView.LayoutParams(-1,-2));
            if(old!=null&&old.summary!=null){
                int offset=old.summary.getScrollY();
                summary.addOnLayoutChangeListener(new OnLayoutChangeListener(){
                    @Override public void onLayoutChange(View v,int l,int t,int r,int b,int ol,int ot,int or,int ob){
                        v.removeOnLayoutChangeListener(this);v.scrollTo(0,offset);
                    }
                });
            }
            columns.addView(summary,ui.lp(columnWidth,-1));
            columns.addView(new Space(ui.host),ui.lp(gutter,1));
        }
        list=new ListView(ui.host);
        list.setDivider(null);list.setDividerHeight(0);list.setVerticalScrollBarEnabled(false);
        list.setSelector(new ColorDrawable(Color.TRANSPARENT));list.setItemsCanFocus(true);
        list.setPadding(0,wide?0:dp(2),0,bottom);list.setClipToPadding(false);
        list.setOnScrollListener(new AbsListView.OnScrollListener(){
            public void onScrollStateChanged(AbsListView v,int state){}
            public void onScroll(AbsListView v,int first,int count,int total){if(!topBar)ui.bar.requestSample();}
        });
        list.addHeaderView(lead,null,false);
        if(expanded&&filters!=null&&filters.length()>0)
            list.addHeaderView(header(filters,old==null?section:old.section),null,false);
        list.setAdapter(new Timeline());
        columns.addView(list,ui.flex(-1));
        if(old!=null&&old.list.getChildCount()>0){
            int at=old.list.getFirstVisiblePosition(),y=old.list.getChildAt(0).getTop()-old.list.getPaddingTop();
            if(!same&&at>0){at=expanded?1:0;y=0;}
            list.setSelectionFromTop(Math.min(at,list.getCount()-1),y);
        }
        // Only an explicit expansion may move the viewport. Keep the two
        // actions in reach while bringing the filters and first day into view.
        if(expanded&&old!=null&&!old.expanded)list.post(()->{
            if(!list.isAttachedToWindow()||list.getFirstVisiblePosition()!=0)return;
            int target=Math.max(dp(84),(list.getHeight()-bottom)/3);
            int delta=lead.getBottom()-target;
            if(delta>0){
                if(ui.motion())list.smoothScrollBy(delta,260);
                else list.scrollListBy(delta);
            }
        });
        int sign=old==null?0:Integer.compare(section,old.section);
        if(expanded&&ui.motion()&&(!same||append))list.post(()->{
            if(!list.isAttachedToWindow())return;
            int count=0;
            for(int i=0;i<list.getChildCount();i++){
                int index=list.getFirstVisiblePosition()+i-list.getHeaderViewsCount();
                if(index<0||append&&index<previousSize-2)continue;
                View row=list.getChildAt(i);
                row.setAlpha(.2f);row.setTranslationX(dp(sign*20));
                row.setTranslationY(dp(12));
                row.animate().alpha(1f).translationX(0).translationY(0)
                    .setStartDelay(Math.min(count++,6)*17L).setDuration(265).setInterpolator(ui.settle).start();
            }
        });
    }
    private View header(JSONArray filters,int previous){
        final int amount=Math.max(1,filters.length());
        final float scale=getResources().getConfiguration().fontScale;
        final int inner=columnWidth-dp(6);
        final boolean inline=inner/amount>=dp(34+40*scale);
        final int itemHeight=inline?dp(48):dp(36+17*Math.min(1.9f,scale));
        // A single highlight travels below all four labels. It never paints over a neighbour.
        final View marker=new View(ui.host);
        marker.setBackground(new GlassMaterial.Shell(ui,23,false));
        final FrameLayout tray=new FrameLayout(ui.host){
            boolean moved;
            @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
                super.onLayout(changed,l,t,r,b);
                float width=(getWidth()-getPaddingLeft()-getPaddingRight())/(float)amount;
                int x=getPaddingLeft()+Math.round(section*width);
                marker.layout(x,getPaddingTop(),x+Math.round(width),getHeight()-getPaddingBottom());
                if(!moved&&ui.motion()&&previous!=section){
                    moved=true;
                    marker.setTranslationX((previous-section)*width);
                    marker.setScaleX(1.09f);
                    marker.animate().translationX(0).scaleX(1f).setDuration(286).setInterpolator(ui.settle).start();
                }
            }
        };
        tray.setBackground(ui.round(ui.night()?0x72344258:0x6ac5dbef,27,0));
        ui.pad(tray,3,3);
        tray.addView(marker,new FrameLayout.LayoutParams(Math.max(1,inner/amount),itemHeight));
        LinearLayout strip=ui.row();strip.setBaselineAligned(false);
        for(int i=0;i<filters.length();i++){
            JSONObject f=filters.optJSONObject(i);
            boolean active=section==i;
            int color=active?ui.blue:ui.muted;
            LinearLayout slot=inline?ui.row():ui.column();
            slot.setGravity(Gravity.CENTER);
            slot.addView(Glyph.icon(ui,f.optString("glyph"),color,17),ui.lp(dp(17),dp(17)));
            TextView name=ui.label(f.optString("title"),13,color,active,Gravity.CENTER);
            name.setSingleLine(true);name.setEllipsize(android.text.TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams label=ui.lp(-2,-2);
            if(inline)label.leftMargin=dp(5);else label.topMargin=dp(2);
            slot.addView(name,label);
            slot.setSelected(active);slot.setContentDescription(f.optString("title"));ui.tap(slot,f.optString("action"));
            strip.addView(slot,ui.flex(itemHeight));
        }
        tray.addView(strip,new FrameLayout.LayoutParams(-1,itemHeight));
        return tray;
    }
    private final class Timeline extends BaseAdapter {
        @Override public int getCount(){return expanded?Math.max(0,rows.length()-1):0;}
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
            wrap.setPadding(0,dp(position==0?1:getItemViewType(position)==1?10:4),0,dp(4));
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
        final ImageView edit;
        final GradientDrawable dotStyle=ui.round(Color.TRANSPARENT,4,0);
        final GradientDrawable tagStyle=ui.round(Color.TRANSPARENT,12,0);
        private String detailAction="",editAction="";
        Item(){
            line.setBaselineAligned(false);
            dot.setBackground(dotStyle);state.setBackground(tagStyle);
            line.setBackground(ui.round(ui.card,21,0));ui.pad(line,10,13);
            LinearLayout time=ui.column();time.setGravity(Gravity.CENTER);
            start.setFontFeatureSettings("tnum");end.setFontFeatureSettings("tnum");
            time.addView(start,ui.lp(-1,-2));ui.place(time,end,4);
            line.addView(time,ui.lp(Math.max(dp(53),(int)Math.ceil(start.getPaint().measureText("00:00"))+dp(3)),-2));
            LinearLayout.LayoutParams mark=ui.lp(dp(8),dp(8));mark.leftMargin=dp(6);mark.rightMargin=dp(11);line.addView(dot,mark);
            LinearLayout content=ui.column();content.addView(title,ui.lp(-1,-2));ui.place(content,place,5);
            line.addView(content,ui.flex(-2));state.setMaxWidth(dp(88));ui.pad(state,7,4);
            LinearLayout.LayoutParams tag=ui.lp(-2,-2);
            if(compact){tag.topMargin=dp(5);state.setMaxWidth(Integer.MAX_VALUE);content.addView(state,tag);}
            else{tag.leftMargin=dp(6);line.addView(state,tag);}
            edit=ui.editEvent(new JSONObject());ui.addSpace(line,edit,5);
            line.setOnClickListener(v->ui.send(detailAction));ui.touchFeedback(line);
            edit.setOnClickListener(v->ui.send(editAction));ui.touchFeedback(edit);
        }
        void bind(JSONObject data){
            int tone=data.optInt("tone"),color=ui.statusInk(data,ui.front(tone));
            start.setText(data.optString("begin"));end.setText(data.optString("end"));
            String room=data.optString("place");title.setText(data.optString("title"));
            place.setText(room);place.setVisibility(room.isEmpty()?GONE:VISIBLE);
            dotStyle.setColor(ui.tint(tone));
            String label=data.optString("value");
            if(data.optBoolean("live")&&data.optInt("signal",-1)<0){label="进行中";color=ui.blue;}
            state.setText(label);state.setTextColor(color);state.setVisibility(label.isEmpty()?GONE:VISIBLE);
            tagStyle.setColor(NativeUI.alpha(color,ui.night()?24:16));
            detailAction=data.optString("action");editAction=data.optString("editAction");
            edit.setVisibility(editAction.isEmpty()?GONE:VISIBLE);
            if(!editAction.isEmpty())edit.setContentDescription("编辑日程，"+data.optString("title"));
            edit.animate().cancel();edit.setScaleX(1);edit.setScaleY(1);
            line.animate().cancel();line.setScaleX(1);line.setScaleY(1);
        }
    }
}
