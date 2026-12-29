package app.guanke.campus;

/** Geometry in window dp. Interactive content avoids system bars. Wallpaper fills
 * the whole surface. The keyboard only shrinks modal content, never the grid. */
final class CampusBounds {
    private CampusBounds() {}
    static float nav(float bottom) {
        return Math.max(0f,bottom);
    }
    static float listLimit(float height,float margin) {
        return Math.max(0f,height-2*Math.max(0f,margin));
    }
    static float bodyWidth(float width,float margin,float cap,float gutter) {
        return Math.max(0f,Math.min(cap,Math.max(0f,width-2*margin))-2*gutter);
    }
    static boolean pair(float space,float first,float second) {
        return first>0&&second>0&&space>=2*Math.max(first,second)+10;
    }
    static String limit(String text,int length) {
        int end=Math.max(0,Math.min(1_000_000,length));
        if(text.length()<=end)return text;
        if(end>0&&Character.isHighSurrogate(text.charAt(end-1)))end--;
        return text.substring(0,end);
    }
}
