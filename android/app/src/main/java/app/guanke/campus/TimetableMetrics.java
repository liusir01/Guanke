package app.guanke.campus;

/** Integer boundaries shared by measurement, drawing and empty-slot gestures. */
final class TimetableMetrics {
    private TimetableMetrics(){}
    static int edge(int width,int side,int days,int index){
        return side+Math.round((width-side)*(index/(float)days));
    }
    static int dayAt(float x,int width,int side,int days){
        if(x<side||x>=width)return 0;
        for(int day=1;day<=days;day++)if(x<edge(width,side,days,day))return day;
        return 0;
    }
    // Even a narrow split-screen day keeps one positive-width hit target.
    static int cardInset(int column,int requested){
        return Math.max(0,Math.min(requested,(column-1)/2));
    }
    static int columns(int width,int minimum,int gap){
        return Math.min(4,Math.max(1,(width+gap)/(minimum+gap)));
    }
    static int target(float offset,float speed,int width,int minSpeed,int slop,
                      boolean cancelled,boolean previous,boolean next){
        if(cancelled||width<1||offset==0)return 1;
        boolean fling=Math.abs(speed)>minSpeed;
        if(fling&&speed*offset<0)return 1;
        if(Math.abs(offset)<=width*.23f&&!(fling&&Math.abs(offset)>slop*2))return 1;
        return offset<0?(next?2:1):(previous?0:1);
    }
}
