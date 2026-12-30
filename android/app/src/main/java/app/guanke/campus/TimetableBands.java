package app.guanke.campus;

/** Geometry for a single week. Each break has at most one (possibly grouped)
 * card per day. Days sharing a break share its height, not its occupied cells. */
final class TimetableBands {
    private static final int LAST=11;
    private final int days,header,line;
    final int gapHeight;
    private final int[] occupied=new int[LAST+1],top=new int[LAST+1],heights=new int[LAST+1];
    private int extra;

    TimetableBands(int days,int header,int line,int gapHeight){
        this.days=days;this.header=header;this.line=line;this.gapHeight=gapHeight;
        for(int i=0;i<=LAST;i++)top[i]=header+i*line;
    }
    private boolean valid(int day,int after){
        return day>=1&&day<=days&&after>=0&&after<=LAST;
    }
    boolean insert(int day,int after){
        if(!valid(day,after)||occupied(day,after))return false;
        reserve(after,gapHeight);
        occupied[after]|=1<<(day-1);
        return true;
    }
    // A minute interval may cross a break without occupying it as a
    // standalone card. Reserve the axis once before resolving any edges.
    void reserve(int after,int height){
        if(after<0||after>LAST||height<=heights[after])return;
        int delta=height-heights[after];
        for(int i=after+1;i<=LAST;i++)top[i]+=delta;
        extra+=delta;
        heights[after]=height;
    }
    boolean hasGap(int after){return heights[after]>0;}
    int gapSize(int after){return heights[after];}
    int position(double edge){
        if(edge<=0)return header;
        if(edge>=2*LAST+1)return bottom();
        int band=(int)edge,index=band/2;
        boolean lesson=band%2!=0;
        int y=lesson?periodTop(index+1):gapTop(index);
        return y+(int)Math.round((edge-band)*(lesson?line:heights[index]));
    }
    boolean occupied(int day,int after){
        return valid(day,after)&&(occupied[after]&(1<<(day-1)))!=0;
    }
    int extra(){return extra;}
    int bottom(){return header+line*LAST+extra;}
    int gapTop(int after){return top[after];}
    int periodTop(int period){return top[period]-line;}
    int height(int first,int last){return top[last]-periodTop(first);}
    int periodAt(float y){
        for(int period=1;period<=LAST;period++)
            if(y<top[period])return y>=periodTop(period)?period:0;
        return 0;
    }
    // A course keeps its full span on other weekdays. Only a card on its
    // own date may interrupt it, even when there are several breaks in a row.
    int segmentEnd(int day,int first,int last){
        for(int after=first;after<last;after++)if(occupied(day,after))return after;
        return last;
    }
}
