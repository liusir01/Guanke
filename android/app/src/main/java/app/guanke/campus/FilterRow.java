package app.guanke.campus;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;

/** Fit short native menus on one row. Widths come from the current Android
 * font and selected text, not a device class or a fixed character budget. */
final class FilterRow extends ViewGroup {
    private final int gap;
    private int[] left=new int[0],top=new int[0];

    FilterRow(Context context,int spacing){
        super(context);gap=spacing;
    }

    // Preserve week/day and start/end pairs when four controls need two rows.
    static int end(int[] widths,int start,int available,int gap){
        int next=start,used=0;
        while(next<widths.length){
            int n=widths[next]+(next>start?gap:0);
            if(next>start&&used+n>available)break;
            used+=n;next++;
        }
        if(start==0&&widths.length==4&&next==3&&widths[2]+widths[3]+gap<=available)return 2;
        return next;
    }

    @Override protected void onMeasure(int ws,int hs){
        int n=getChildCount(),natural=0;
        int[] widths=new int[n];
        if(left.length!=n){left=new int[n];top=new int[n];}
        int free=MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED);
        for(int i=0;i<n;i++){
            View v=getChildAt(i);v.measure(free,free);
            widths[i]=v.getMeasuredWidth();natural+=widths[i]+(i==0?0:gap);
        }
        int w=resolveSize(natural,ws),height=0;
        boolean rtl=getLayoutDirection()==LAYOUT_DIRECTION_RTL;
        for(int first=0;first<n;){
            int stop=end(widths,first,w,gap),extra=w-(stop-first-1)*gap;
            for(int i=first;i<stop;i++){
                widths[i]=Math.min(widths[i],w);extra-=widths[i];
            }
            int x=0,line=0;
            for(int i=first;i<stop;i++){
                int add=Math.max(0,extra)/(stop-i);
                widths[i]+=add;extra-=add;
                left[i]=rtl?w-x-widths[i]:x;top[i]=height;
                View v=getChildAt(i);
                v.measure(MeasureSpec.makeMeasureSpec(widths[i],MeasureSpec.EXACTLY),free);
                line=Math.max(line,v.getMeasuredHeight());x+=widths[i]+gap;
            }
            for(int i=first;i<stop;i++){
                View v=getChildAt(i);
                if(v.getMeasuredHeight()!=line)v.measure(MeasureSpec.makeMeasureSpec(widths[i],MeasureSpec.EXACTLY),
                    MeasureSpec.makeMeasureSpec(line,MeasureSpec.EXACTLY));
            }
            height+=line+(stop==n?0:gap);first=stop;
        }
        setMeasuredDimension(w,resolveSize(height,hs));
    }
    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        for(int i=0;i<getChildCount();i++){
            View child=getChildAt(i);
            child.layout(left[i],top[i],left[i]+child.getMeasuredWidth(),top[i]+child.getMeasuredHeight());
        }
    }
}
