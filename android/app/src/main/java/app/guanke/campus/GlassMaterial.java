package app.guanke.campus;

import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.os.Build;

/**
 * The backdrop belongs to the app. No screenshot APIs, school WebViews or
 * device wallpaper are sampled. The lens maps a small blurred local texture
 * through a curved edge. Text and icons are drawn afterwards at full contrast.
 */
final class GlassMaterial {
    static final class Sky extends Drawable {
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final boolean night;
        private Shader base,light,blue,warm;
        Sky(boolean night){this.night=night;}
        @Override protected void onBoundsChange(Rect r){
            int w=Math.max(1,r.width()),h=Math.max(1,r.height());float radius=Math.min(w,h);
            base=new LinearGradient(0,0,w*.84f,h,night?0xff0e1728:0xffeff6fe,night?0xff101c32:0xfff1f6fc,Shader.TileMode.CLAMP);
            light=new RadialGradient(w*.25f,0,radius*.8f,night?0x87204768:0x7ab4dafe,0x0050b5fa,Shader.TileMode.CLAMP);
            blue=new RadialGradient(w*.19f,h,radius*.60f,night?0xaa214a68:0x893ecae7,0x0048b1f0,Shader.TileMode.CLAMP);
            warm=new RadialGradient(w*.78f,h*.98f,radius*.65f,night?0x99543e79:0x86cfb3ff,0x00737af8,Shader.TileMode.CLAMP);
        }
        void layer(Canvas c,Shader s){paint.setShader(s);c.drawRect(getBounds(),paint);}
        @Override public void draw(Canvas c){layer(c,base);layer(c,light);layer(c,blue);layer(c,warm);}
        @Override public void setAlpha(int a){paint.setAlpha(a);}
        @Override public void setColorFilter(ColorFilter f){paint.setColorFilter(f);}
        @Override public int getOpacity(){return PixelFormat.OPAQUE;}
    }
    /** Bright crease on the lit edge, low-opacity inner shadow along the base. */
    static final class Shell extends Drawable {
        private final boolean night,dense;
        private final float radius,d;
        final RectF box=new RectF(),inside=new RectF();
        private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        private Shader coat,rim;
        Shell(NativeUI ui,float radius,boolean dense){
            d=ui.density;night=ui.night();this.radius=d*radius;this.dense=dense;
        }
        @Override protected void onBoundsChange(Rect r){
            box.set(r);box.inset(.8f*d,.8f*d);inside.set(box);inside.inset(1.5f*d,1.5f*d);
            float w=Math.max(2,r.width()),h=Math.max(2,r.height());
            int[] colors=night?(dense?new int[]{0xf22a425e,0xf1202e47,0xf21b2b40}:new int[]{0x9f52677e,0x80334968,0xae293e58}):
             (dense?new int[]{0xeeffffff,0xeaf1f8ff,0xebf6faff}:new int[]{0xd0ffffff,0x76fcfdff,0x92f2f7ff});
            coat=new LinearGradient(0,0,0,h,colors,new float[]{0,.44f,1},Shader.TileMode.CLAMP);
            rim=new LinearGradient(0,0,w,h,night?new int[]{0xc0c8e4ff,0x275781ad,0x667599c5,0x8cb5e5ff}:
              new int[]{0xffffffff,0xf0ffffff,0x5683a9d9,0xffffffff},new float[]{0,.37f,.76f,1},Shader.TileMode.CLAMP);
        }
        @Override public void draw(Canvas c){
            p.setStyle(Paint.Style.FILL);p.setShader(coat);c.drawRoundRect(box,radius,radius,p);
            p.setShader(rim);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(.85f*d);
            c.drawRoundRect(box,radius,radius,p);p.setShader(null);
            p.setColor(Color.WHITE);
        }
        @Override public void setAlpha(int a){p.setAlpha(a);}
        @Override public void setColorFilter(ColorFilter f){p.setColorFilter(f);}
        @Override public void getOutline(Outline out){
            int inset=Math.round(.8f*d);
            Rect r=getBounds();
            if(r.width()<=inset*2||r.height()<=inset*2){out.setEmpty();return;}
            out.setRoundRect(r.left+inset,r.top+inset,r.right-inset,r.bottom-inset,radius);
            out.setAlpha(dense?.54f:.26f);
        }
        @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}
    }

    interface Optics {Shader warp(BitmapShader input,RectF r,float density,float power);}
    static Optics create(){
        if(Build.VERSION.SDK_INT>=33)try{return new Lens33();}catch(RuntimeException unavailable){return null;}
        return null;
    }
    @android.annotation.TargetApi(33)
    private static final class Lens33 implements Optics {
        private static final String PROGRAM=
            "uniform shader scene; uniform float2 center; uniform float2 extent;"+
            "uniform float dp; uniform float power;"+
            "half4 main(float2 xy){"+
            " float2 p=xy-center; float r=extent.y;"+
            " float2 axis=float2(clamp(p.x,-extent.x+r,extent.x-r),0.0);"+
            " float2 q=p-axis; float mag=length(q); float2 normal=q/max(mag,0.01);"+
            " float edge=clamp(mag/r,0.0,1.0); float f=smoothstep(0.48,1.0,edge);"+
            " float2 warped=xy-normal*dp*power*(0.96*edge+8.4*f*f);"+
            " float2 offset=normal*dp*power*1.35*f;"+
            " half4 a=scene.eval(warped-offset); half4 b=scene.eval(warped); half4 z=scene.eval(warped+offset);"+
            " float light=pow(edge,9.0)*abs(dot(normal,float2(0.62,0.78)));"+
            " float3 rgb=float3(a.r,b.g,z.b)*(1.0-0.08*f)+float3(light*0.28);"+
            " return half4(half3(clamp(rgb,0.0,1.0)),1.0);}";
        final RuntimeShader shader=new RuntimeShader(PROGRAM);
        @Override public Shader warp(BitmapShader input,RectF r,float density,float power){
            input.setFilterMode(BitmapShader.FILTER_MODE_LINEAR);
            shader.setInputShader("scene",input);
            shader.setFloatUniform("center",r.centerX(),r.centerY());
            shader.setFloatUniform("extent",Math.max(r.width(),r.height())*.5f,r.height()*.5f);
            shader.setFloatUniform("dp",density);shader.setFloatUniform("power",power);
            return shader;
        }
    }
}
