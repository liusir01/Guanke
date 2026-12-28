package app.guanke.campus;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CheckBox;
import android.widget.TextView;
import org.json.JSONArray;

/**
 * A row of independent course buttons with shared text baselines. Font fallback
 * changes both ascent and descent (e.g. 86 and 良好). Use the laid-out text,
 * including wrapped lines, instead of estimating its height from sp.
 */
final class GradePair extends ViewGroup {
    static final int TITLE=0, TERM=1, SCORE=2, TAG=3, META=4;
    static final class Band {
        int above, below, baseline;
        void include(int height,int firstBaseline){
            above=Math.max(above,firstBaseline);
            below=Math.max(below,height-firstBaseline);
        }
        int place(int top,int spacing){
            if(above+below==0)return top;
            baseline=top+spacing+above;
            return baseline+below;
        }
    }
    final Band[] bands={new Band(),new Band(),new Band(),new Band(),new Band()};
    final int columns,gap,inset,pad,touchSize;
    final int[] spaces;
    GradePair(NativeUI ui,int columns){
        super(ui.host);
        this.columns=columns;gap=ui.dp(10);inset=ui.dp(12);pad=ui.dp(11);touchSize=ui.dp(48);
        spaces=new int[]{0,ui.dp(3),ui.dp(7),ui.dp(3),ui.dp(6)};
    }
    static final class Card extends ViewGroup {
        final TextView[] lines=new TextView[5];
        TextView badge;
        CheckBox pick;
        GradePair pair;
        Card(Context context){super(context);}
        void line(int slot,TextView text){lines[slot]=text;addView(text);}
        void prepare(GradePair parent,int width){
            pair=parent;
            int space=width-2*parent.inset;
            if(pick!=null){
                int spec=MeasureSpec.makeMeasureSpec(parent.touchSize,MeasureSpec.EXACTLY);
                pick.measure(spec,spec);
            }
            if(badge!=null)badge.measure(MeasureSpec.makeMeasureSpec(space,MeasureSpec.AT_MOST),0);
            for(int i=0;i<lines.length;i++){
                TextView text=lines[i];if(text==null)continue;
                int limit=space;
                if(i==SCORE&&pick!=null)limit-=pick.getMeasuredWidth();
                if(i==SCORE&&badge!=null)limit-=badge.getMeasuredWidth()+parent.gap/2;
                text.measure(MeasureSpec.makeMeasureSpec(Math.max(1,limit),i==TAG?MeasureSpec.AT_MOST:MeasureSpec.EXACTLY),0);
                Band band=parent.bands[i];
                int base=text.getBaseline(),height=text.getMeasuredHeight();
                band.include(height,base);
                if(i==SCORE&&(pick!=null||badge!=null)){
                    int h=(pick!=null?pick:badge).getMeasuredHeight();
                    int extra=Math.max(0,h-height);
                    band.include(height+extra,base+extra/2);
                }
            }
        }
        @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
            int left=pair.inset,right=r-l-left;
            for(int i=0;i<lines.length;i++){
                TextView text=lines[i];if(text==null)continue;
                int y=pair.bands[i].baseline-text.getBaseline();
                text.layout(left,y,left+text.getMeasuredWidth(),y+text.getMeasuredHeight());
            }
            View side=pick!=null?pick:badge;
            if(side!=null){
                int y=lines[SCORE].getTop()+(lines[SCORE].getHeight()-side.getMeasuredHeight())/2;
                side.layout(right-side.getMeasuredWidth(),y,right,y+side.getMeasuredHeight());
            }
        }
    }
    void alignBadges(){
        // A long category should not leave a hole under the neighbouring
        // score. Give both labels the same band if either needs a new line.
        boolean below=false;
        for(int i=0;i<getChildCount();i++){
            View v=getChildAt(i);
            if(v instanceof Card&&((Card)v).lines[TAG]!=null){below=true;break;}
        }
        if(!below)return;
        for(int i=0;i<getChildCount();i++){
            View v=getChildAt(i);
            if(!(v instanceof Card))continue;
            Card card=(Card)v;
            if(card.badge!=null){card.lines[TAG]=card.badge;card.badge=null;}
        }
    }
    void updateChecks(Panels panels,JSONArray rows,int start){
        for(int i=0;i<getChildCount();i++){
            if(!(getChildAt(i) instanceof Card))continue;
            CheckBox pick=((Card)getChildAt(i)).pick;
            if(pick!=null&&pick.isChecked()!=rows.optJSONObject(start+i).optBoolean("on"))
                panels.bindCheck(pick,rows.optJSONObject(start+i));
        }
    }
    @Override protected void onMeasure(int widthSpec,int heightSpec){
        int width=MeasureSpec.getSize(widthSpec),cell=(width-(columns-1)*gap)/columns;
        int exact=MeasureSpec.makeMeasureSpec(Math.max(1,cell),MeasureSpec.EXACTLY);
        for(Band band:bands)band.above=band.below=0;
        int minimum=0;
        for(int i=0;i<getChildCount();i++){
            View child=getChildAt(i);
            if(child instanceof Card)((Card)child).prepare(this,cell);
            else{child.measure(exact,0);minimum=Math.max(minimum,child.getMeasuredHeight());}
        }
        int bottom=pad;
        for(int i=0;i<bands.length;i++)bottom=bands[i].place(bottom,spaces[i]);
        int h=resolveSize(Math.max(minimum,bottom+pad),heightSpec);
        for(int i=0;i<getChildCount();i++)getChildAt(i).measure(exact,MeasureSpec.makeMeasureSpec(h,MeasureSpec.EXACTLY));
        setMeasuredDimension(width,h);
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        int x=0;
        for(int i=0;i<getChildCount();i++){
            View card=getChildAt(i);
            card.layout(x,0,x+card.getMeasuredWidth(),b-t);
            x+=card.getMeasuredWidth()+gap;
        }
    }
}
