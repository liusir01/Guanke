package app.guanke.campus;

/** Wrap the measured intrinsic widths, keeping short pairs on the same line. */
final class FilterRow {
    private FilterRow() {}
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
}
