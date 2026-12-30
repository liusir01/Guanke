package app.guanke.campus;

import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import org.json.*;

/** Shared by the settings sample and every week. Photo access stays native. */
final class GridTheme {
    static int stretched(int px,int value){
        return Math.round(px*(value==1?1.12f:value==2?1.25f:1f));
    }
    static int rgb(String value,int fallback){
        if(value.length()!=6)return fallback;
        int out=0xff000000;
        for(int i=0;i<6;i++){
            char c=value.charAt(i);
            int digit=c>='0'&&c<='9'?c-'0':c>='A'&&c<='F'?c-'A'+10:-1;
            if(digit<0)return fallback;
            out|=digit<<(20-i*4);
        }
        return out;
    }
    static int custom(NativeUI ui,JSONObject style,int tone){
        JSONArray colors=style.optJSONArray("colors");
        return colors==null?ui.tint(tone):rgb(colors.optString(tone),ui.tint(tone));
    }
    static boolean faded(JSONObject style,JSONObject course){
        return style.optInt("past")==1&&course.optBoolean("past");
    }
    static int ink(NativeUI ui,JSONObject style,int tone,boolean past){
        boolean night=ui.night(),custom="custom".equals(style.optString("palette"));
        int value=custom?NativeUI.mix(custom(ui,style,tone),night?Color.WHITE:0xff061529,night?.83f:.79f):ui.front(tone);
        if(past)value=NativeUI.mix(value,ui.muted,.65f);
        if(style.optInt("fill",100)<100||style.optInt("depth")==2)
            value=NativeUI.mix(value,night?Color.WHITE:0xff041022,night?.57f:.64f);
        return value;
    }
    static int baseColor(NativeUI ui,JSONObject style,int tone,boolean live,boolean past){
        boolean night=ui.night(),custom="custom".equals(style.optString("palette"));
        int accent=custom?custom(ui,style,tone):ui.tint(tone);
        int depth=style.optInt("depth",1),paper=night?0xff142037:Color.WHITE;
        int base;
        if(custom){
            float weight=depth==0?.105f:depth==2?.29f:.19f;
            base=NativeUI.mix(paper,accent,weight+(live?.03f:0));
        }else{
            base=ui.pale(tone);
            if(depth==0)base=NativeUI.mix(base,night?0xff1d2b40:Color.WHITE,.72f);
            if(depth==2)base=NativeUI.mix(base,accent,night?.26f:.22f);
            if(live)base=NativeUI.mix(base,accent,.10f);
        }
        if(past)base=NativeUI.mix(base,night?0xff26354b:0xffedf1f7,.74f);
        return base;
    }
    static GradientDrawable paint(NativeUI ui,JSONObject style,int tone,boolean live,boolean past,float maxRadius){
        int base=baseColor(ui,style,tone,live,past);
        int accent="custom".equals(style.optString("palette"))?custom(ui,style,tone):ui.tint(tone);
        int fill=Math.max(60,Math.min(100,style.optInt("fill",100)));
        return ui.round(NativeUI.alpha(base,Math.round(fill*2.55f)),Math.min(maxRadius,style.optInt("radius",10)),live?NativeUI.alpha(accent,116):0);
    }
    private static final int[][] SKIES={
        {0xff83c5fd,0xffc2e6ff,0xffc6c5fc},
        {0xff73d5bc,0xffc7f6dd,0xff87cbe1},
        {0xffb5a3ea,0xffffbba8,0xffffda99}
    };
    private static final int[][] NIGHTS={
        {0xff174d83,0xff244363,0xff47397a},
        {0xff145556,0xff125043,0xff184264},
        {0xff50396d,0xff853d58,0xff865134}
    };
    private final boolean horizontal,vertical,strong;
    private final int wall,paper,muted;
    private final float unit;
    private final Paint brush=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Rect crop=new Rect(),area=new Rect();
    private final Bitmap photo;
    private final int[] colors;
    private Shader sky,light,axisLight;
    private final boolean dark;
    private int intensity,cover;

    GridTheme(NativeUI ui,JSONObject style){
        this(ui,style,style.optInt("wall")==4?ui.wallpaper.current():null);
    }
    GridTheme(NativeUI ui,JSONObject style,Bitmap image){
        int axis=style.optInt("axis");
        boolean frame=style.optInt("frame",1)!=0;
        horizontal=frame&&axis!=2;vertical=frame&&axis!=1;strong=style.optInt("lines")==1;
        wall=style.optInt("wall");unit=ui.density;muted=ui.muted;dark=ui.night();
        paper=ui.night()?0xff101b2e:Color.WHITE;
        photo=wall==5?ui.wallpaper.lake():wall==4?image:null;
        colors=wall>=1&&wall<=3?(ui.night()?NIGHTS:SKIES)[wall-1]:null;
        setVeil(style.optInt("veil",50));
    }
    void setVeil(int amount){
        intensity=Math.max(0,Math.min(100,amount));
        float veil=intensity/100f;
        if(wall==4||wall==5)veil=dark?.24f+.76f*veil:.14f+.86f*veil;
        cover=NativeUI.alpha(paper,Math.round(255*veil));
    }
    boolean matches(int kind,int shade,Bitmap image){
        return kind==wall&&intensity==shade&&photo==image;
    }
    // Use the same fixed crop in the editor, the timetable and its style sample.
    void background(Canvas canvas,int width,int height,boolean window){
        if(width<1||height<1||colors==null&&photo==null)return;
        if(area.width()!=width||area.height()!=height){
            area.set(0,0,width,height);
            if(photo!=null){
                int w=photo.getWidth(),h=photo.getHeight();
                float scale=Math.min((float)w/width,(float)h/height);
                int x=Math.max(0,(w-Math.max(1,Math.round(width*scale)))/2);
                int y=Math.max(0,(h-Math.max(1,Math.round(height*scale)))/2);
                crop.set(x,y,w-x,h-y);
            }else sky=new LinearGradient(0,0,width*.6f,height,colors,null,Shader.TileMode.CLAMP);
            if(window){
                float top=Math.min(.38f,unit*145/height),end=Math.min(.33f,unit*114/height);
                int clear=NativeUI.alpha(paper,0);
                // Fade the edge of photographs gently through the time labels.
                // Keep the underlying texture continuous across the whole page.
                if(photo!=null)axisLight=new LinearGradient(0,0,Math.min(width*.33f,unit*108),0,
                    new int[]{NativeUI.alpha(paper,85),NativeUI.alpha(paper,68),clear},
                    new float[]{0,.35f,1},Shader.TileMode.CLAMP);
                light=new LinearGradient(0,0,0,height,
                    new int[]{NativeUI.alpha(paper,118),NativeUI.alpha(paper,84),clear,clear,NativeUI.alpha(paper,28)},
                    new float[]{0,.48f*top,top,1f-end,1f},Shader.TileMode.CLAMP);
            }
        }
        // The previous frame used this paint for translucent dividers.
        brush.setAlpha(255);
        if(photo!=null)canvas.drawBitmap(photo,crop,area,brush);
        else{brush.setShader(sky);canvas.drawRect(area,brush);brush.setShader(null);}
        brush.setColor(cover);
        canvas.drawRect(area,brush);
        if(window&&light!=null){
            brush.setAlpha(255);brush.setShader(light);
            canvas.drawRect(area,brush);brush.setShader(null);
            if(axisLight!=null){
                brush.setShader(axisLight);
                canvas.drawRect(0,0,Math.min(width*.33f,unit*108),height,brush);
                brush.setShader(null);
            }
        }
    }
    void divider(Canvas canvas,boolean across,float x,float y,float end,boolean cut){
        if(across?!horizontal:!vertical)return;
        int alpha=across?(strong?(cut?68:47):(cut?42:24)):(strong?52:30);
        brush.setColor(NativeUI.alpha(muted,alpha));brush.setStrokeWidth(Math.max(1,unit*(cut?.74f:.5f)));
        canvas.drawLine(x,y,across?end:x,across?y:end,brush);
    }
}
