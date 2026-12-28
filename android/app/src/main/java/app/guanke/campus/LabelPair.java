package app.guanke.campus;

import android.text.Layout;
import android.view.ViewGroup;
import android.widget.TextView;

/** Share the first text baseline, or move the value onto its own line when
 * font scale, language or the actual column width require it. */
final class LabelPair extends ViewGroup {
    private final TextView label, value;
    private final int gap, rowGap, labelColumn;
    private int y1,y2,x2;

    LabelPair(NativeUI ui,TextView label,TextView value,int spacing,int labelWidth) {
        super(ui.host);
        this.label=label;
        this.value=value;
        gap=ui.dp(spacing);
        rowGap=ui.dp(5);
        labelColumn=ui.dp(labelWidth);
        addView(label,new LayoutParams(-2,-2));
        addView(value,new LayoutParams(-2,-2));
    }

    private static int preferred(TextView v){
        return (int)Math.ceil(Layout.getDesiredWidth(v.getText(),v.getPaint()))+
                v.getCompoundPaddingLeft()+v.getCompoundPaddingRight()+1;
    }

    @Override protected void onMeasure(int ws,int hs){
        int w=MeasureSpec.getSize(ws);
        int left=preferred(label),right=preferred(value);
        int mustRead=labelColumn>0 ? Math.min(right,(int)Math.ceil(8*value.getTextSize())) : right;
        boolean stack=left+gap+mustRead>w;
        int open=MeasureSpec.makeMeasureSpec(0,MeasureSpec.UNSPECIFIED);
        int labelArea=stack?w:Math.max(left,Math.min(labelColumn,w-gap-mustRead));
        int room=stack?w:Math.max(1,w-gap-labelArea);
        label.measure(MeasureSpec.makeMeasureSpec(labelArea,MeasureSpec.AT_MOST),open);
        value.measure(MeasureSpec.makeMeasureSpec(room,MeasureSpec.AT_MOST),open);
        int diff=value.getBaseline()-label.getBaseline();
        y1=stack?0:Math.max(0,diff);
        y2=stack?label.getMeasuredHeight()+rowGap:Math.max(0,-diff);
        x2=stack?0:labelColumn<0?w-value.getMeasuredWidth():labelArea+gap;
        int h=Math.max(y1+label.getMeasuredHeight(),y2+value.getMeasuredHeight());
        setMeasuredDimension(resolveSize(w,ws),resolveSize(h,hs));
    }

    @Override public int getBaseline(){return y1+label.getBaseline();}

    @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
        label.layout(0,y1,label.getMeasuredWidth(),y1+label.getMeasuredHeight());
        value.layout(x2,y2,x2+value.getMeasuredWidth(),y2+value.getMeasuredHeight());
    }
}
