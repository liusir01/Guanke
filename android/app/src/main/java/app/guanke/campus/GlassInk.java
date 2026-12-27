package app.guanke.campus;

import android.graphics.*;
import android.os.Build;
import android.view.View;

/**
 * Optical foreground of the dock. All hit targets and accessibility nodes
 * stay native. Cache only their glyph coverage at display resolution, never
 * the user's timetable. While the lens moves its shape controls the sampling
 * coordinates and edge dispersion, independently of the background blur.
 */
final class GlassInk {
    private static final int NX=44,NY=12;
    private final float[] vertices=new float[(NX+1)*(NY+1)*2];
    private final Paint neutral=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Paint active=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Paint fluid=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Path cut=new Path();
    private final float density;
    private Bitmap stamp;
    private BitmapShader source;
    private Filter optics;
    private int tint,base;

    GlassInk(float d){
        density=d;
        if(Build.VERSION.SDK_INT>=33){
            try{optics=new Dispersion();}
            catch(RuntimeException e){android.util.Log.w("GuankeGlass","Using mesh for dock symbols");}
        }
    }
    void palette(int ink,int selected){
        if(tint==selected&&base==ink)return;
        tint=selected;base=ink;
        neutral.setColorFilter(new PorterDuffColorFilter(ink,PorterDuff.Mode.SRC_IN));
        active.setColorFilter(new PorterDuffColorFilter(selected,PorterDuff.Mode.SRC_IN));
    }
    void reset(){stamp=null;source=null;fluid.setShader(null);}
    boolean ready(View[] buttons,int width,int height){
        if(width<8||height<8||buttons[0].getWidth()<1)return false;
        if(stamp!=null&&stamp.getWidth()==width&&stamp.getHeight()==height)return true;
        stamp=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);
        Canvas plane=new Canvas(stamp);
        for(View slot:buttons){
            if(!slot.isLaidOut()){reset();return false;}
            int s=plane.save();
            plane.translate(slot.getLeft(),slot.getTop());
            slot.draw(plane);
            plane.restoreToCount(s);
        }
        source=new BitmapShader(stamp,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        return true;
    }
    void draw(Canvas c,RectF lens,float press,float speed){
        float radius=.50f*Math.min(lens.width(),lens.height());
        cut.rewind();cut.addRoundRect(lens,radius,radius,Path.Direction.CW);
        int save=c.save();
        c.clipOutPath(cut);
        c.drawBitmap(stamp,0,0,neutral);
        c.restoreToCount(save);
        if(optics!=null&&c.isHardwareAccelerated()){
            try{
                fluid.setShader(optics.update(source,lens,density,stamp.getHeight()/2f,press,speed,tint));
                c.drawRoundRect(lens,radius,radius,fluid);return;
            }catch(RuntimeException noShader){
                optics=null;fluid.setShader(null);
                android.util.Log.w("GuankeGlass","Using mesh on this GPU");
            }
        }
        // Deform an existing texture on older devices. The field approaches
        // zero at the rim so letters do not jump when crossing the boundary.
        float cx=lens.centerX(),cy=lens.centerY(),w=lens.width()*.5f,h=lens.height()*.5f;
        int n=0;
        for(int y=0;y<=NY;y++){
            float v=stamp.getHeight()*y/(float)NY,dy=v-stamp.getHeight()*.5f;
            for(int x=0;x<=NX;x++){
                float u=stamp.getWidth()*x/(float)NX,dx=u-cx;
                float a=Math.max(0,1-(dx*dx/(w*w)+dy*dy/(h*h))*.88f);
                float bend=(.024f+.169f*press+.275f*speed)*a;
                vertices[n++]=u+dx*bend;
                vertices[n++]=v+(cy-stamp.getHeight()*.5f-press*density)*a+dy*bend;
            }
        }
        save=c.save();c.clipPath(cut);
        c.drawBitmapMesh(stamp,NX,NY,vertices,0,null,0,active);
        c.restoreToCount(save);
    }
    private interface Filter {
        Shader update(BitmapShader coverage,RectF r,float density,float cy,float press,float speed,int tint);
    }
    @android.annotation.TargetApi(33)
    private static final class Dispersion implements Filter {
        private static final String PROGRAM=
           "uniform shader glyph; uniform float2 center; uniform float2 extent;"+
           "uniform float dp; uniform float amount; uniform float level;"+
           "layout(color) uniform half4 pigment;"+
           "half4 main(float2 xy){"+
           " float2 p=xy-center; float r=min(extent.x,extent.y);"+
           " float2 straight=extent-float2(r);"+
           " float2 q=p-clamp(p,-straight,straight);"+
           " float t=length(q)/max(1.,r); float edge=smoothstep(0.58,1.,t);"+
           " float2 n=q/max(0.1,length(q));"+
           " float gain=amount*(1.-edge);"+
           " float2 sampleAt=xy+float2(0.,(level-center.y)*(1.-edge)+dp*gain*3.8)-p*gain;"+
           " float2 ray=n*dp*amount*8.9*edge*(1.-edge);"+
           " half a=glyph.eval(sampleAt).a; half b=glyph.eval(sampleAt+ray).a; half f=glyph.eval(sampleAt-ray).a;"+
           " half opacity=max(a,max(b,f)*0.76);"+
           " half3 ink=pigment.rgb*a+half3(max(b-a,0.)*.24,max(f-a,0.)*.38,max(f-a,0.)*.70);"+
           " return half4(min(half3(opacity),ink),opacity);"+
           "}";
        final RuntimeShader lens=new RuntimeShader(PROGRAM);
        @Override public Shader update(BitmapShader coverage,RectF r,float density,float cy,float press,float speed,int tint){
            coverage.setFilterMode(BitmapShader.FILTER_MODE_LINEAR);
            lens.setInputShader("glyph",coverage);
            lens.setFloatUniform("center",r.centerX(),r.centerY());
            lens.setFloatUniform("extent",r.width()*.5f,r.height()*.5f);
            lens.setFloatUniform("dp",density);
            lens.setFloatUniform("level",cy);
            lens.setFloatUniform("amount",Math.max(.0f,Math.min(.214f,.154f*press+speed*.295f)));
            lens.setColorUniform("pigment",tint);
            return lens;
        }
    }
}
