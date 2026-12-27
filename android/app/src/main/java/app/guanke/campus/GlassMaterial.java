package app.guanke.campus;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.os.Build;

/**
 * The backdrop belongs to the app. No screenshot APIs, school WebViews or
 * device wallpaper are sampled. The lens maps a small blurred local texture
 * through a curved edge. GlassInk handles the independent foreground pass.
 */
final class GlassMaterial {
    static final class Sky extends Drawable {
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final boolean night;
        private Shader base,light,blue,warm,glow,upper;
        private Bitmap backdrop;
        Sky(boolean night){this.night=night;}
        @Override protected void onBoundsChange(Rect r){
            int w=Math.max(1,r.width()),h=Math.max(1,r.height());float radius=Math.min(w,h);
            base=new LinearGradient(0,0,w*.84f,h,night?0xff0e1728:0xffedf5ff,night?0xff101c32:0xfff1f6fc,Shader.TileMode.CLAMP);
            light=new RadialGradient(w*.25f,0,radius*.8f,night?0x87204768:0x74b1d6ff,0x0050b5fa,Shader.TileMode.CLAMP);
            blue=new RadialGradient(w*.19f,h,radius*.60f,night?0xaa214a68:0x6d71dce7,0x0048b1f0,Shader.TileMode.CLAMP);
            upper=new RadialGradient(w*.99f,h*.22f,radius*.82f,night?0x4c4c4286:0x62e8d9ff,0x0098b7ff,Shader.TileMode.CLAMP);
            glow=new RadialGradient(w*.49f,h*1.08f,radius*.45f,night?0x854661b3:0x475996fb,0x00518cfa,Shader.TileMode.CLAMP);
            warm=new RadialGradient(w*.78f,h*.98f,radius*.65f,night?0x99543e79:0x6eccbbf9,0x00737af8,Shader.TileMode.CLAMP);
            // All six light sources are smooth and static between layout passes.
            // Composite once so an animation never shades the entire screen six times.
            int x=Math.max(2,w/5),y=Math.max(2,h/5);
            backdrop=Bitmap.createBitmap(x,y,Bitmap.Config.ARGB_8888);
            Canvas c=new Canvas(backdrop);
            c.scale(x/(float)w,y/(float)h);
            layer(c,base);layer(c,light);layer(c,upper);layer(c,blue);layer(c,warm);layer(c,glow);
            paint.setShader(null);paint.setFilterBitmap(true);paint.setDither(true);
        }
        void layer(Canvas c,Shader s){paint.setShader(s);c.drawRect(getBounds(),paint);}
        @Override public void draw(Canvas c){
            if(backdrop!=null)c.drawBitmap(backdrop,null,getBounds(),paint);
        }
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
        private Shader coat,rim,insideLight,spark;
        private final Matrix move=new Matrix();
        private float flash;
        private boolean held;
        private ValueAnimator press;
        @Override public boolean isStateful(){return !dense;}
        @Override public void setHotspot(float x,float y){
            if(!dense&&spark!=null){
                move.setTranslate(x,y);spark.setLocalMatrix(move);
                if(flash>0)invalidateSelf();
            }
        }
        @Override protected boolean onStateChange(int[] states){
            boolean down=false;
            for(int s:states)if(s==android.R.attr.state_pressed)down=true;
            if(held==down||dense)return false;
            held=down;
            if(press!=null)press.cancel();
            float goal=down?1:0;
            if(!ValueAnimator.areAnimatorsEnabled()||getCallback()==null){
                flash=goal;invalidateSelf();return true;
            }
            if(down&&flash<.30f)flash=.30f;
            press=ValueAnimator.ofFloat(flash,goal);
            press.setDuration(down?120:260);
            press.addUpdateListener(a->{flash=(float)a.getAnimatedValue();invalidateSelf();});
            press.start();return true;
        }
        @Override public void jumpToCurrentState(){
            if(press!=null)press.end();
            super.jumpToCurrentState();
        }
        Shell(NativeUI ui,float radius,boolean dense){
            d=ui.density;night=ui.night();this.radius=d*radius;this.dense=dense;
        }
        @Override protected void onBoundsChange(Rect r){
            box.set(r);box.inset(.8f*d,.8f*d);inside.set(box);inside.inset(1.5f*d,1.5f*d);
            float w=Math.max(2,r.width()),h=Math.max(2,r.height());
            int[] colors=night?(dense?new int[]{0xf22a425e,0xf1202e47,0xf21b2b40}:new int[]{0xb956708d,0x88334b67,0xb1304967}):
             (dense?new int[]{0xeeffffff,0xeaf1f8ff,0xebf6faff}:new int[]{0xe8ffffff,0x79f9fcff,0xa9eaf3ff});
            coat=new LinearGradient(0,0,0,h,colors,new float[]{0,.44f,1},Shader.TileMode.CLAMP);
            if(!dense){
                insideLight=new LinearGradient(0,0,w*.06f,h,night?new int[]{0x41d2eaff,0x00ffffff,0x15152c4a,0x40a2c5fa}:
                    new int[]{0xafffffff,0x00ffffff,0x112c76cc,0x6bffffff},new float[]{0,.15f,.83f,1},Shader.TileMode.CLAMP);
                spark=new RadialGradient(0,0,Math.max(30*d,Math.min(w,h)*1.25f),night?0x9d86cbff:0xe1ffffff,0x00ffffff,Shader.TileMode.CLAMP);
                setHotspot(w*.34f,h*.24f);
            }
            rim=new LinearGradient(0,0,w,h,night?new int[]{0xc0c8e4ff,0x275781ad,0x667599c5,0x8cb5e5ff}:
              new int[]{0xffffffff,0xf0ffffff,0x5683a9d9,0xffffffff},new float[]{0,.37f,.76f,1},Shader.TileMode.CLAMP);
        }
        @Override public void draw(Canvas c){
            p.setStyle(Paint.Style.FILL);p.setShader(coat);c.drawRoundRect(box,radius,radius,p);
            if(!dense&&insideLight!=null){
                p.setShader(insideLight);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(2.05f*d);
                float inner=Math.max(1,radius-1.5f*d);
                c.drawRoundRect(inside,inner,inner,p);
                if(flash>.01f){
                    int prior=p.getAlpha();
                    p.setStyle(Paint.Style.FILL);p.setShader(spark);p.setAlpha((int)(prior*flash));
                    c.drawRoundRect(box,radius,radius,p);p.setAlpha(prior);
                }
            }
            p.setShader(rim);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth((dense?.8f:1f+.45f*flash)*d);
            c.drawRoundRect(box,radius,radius,p);p.setShader(null);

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
        if(Build.VERSION.SDK_INT>=33)try{return new Lens33();}catch(RuntimeException unavailable){android.util.Log.w("GuankeGlass","Using bitmap on this GPU");return null;}
        return null;
    }
    @android.annotation.TargetApi(33)
    private static final class Lens33 implements Optics {
        private static final String PROGRAM=
            "uniform shader scene; uniform float2 center; uniform float2 extent;"+
            "uniform float dp; uniform float power;"+
            "half4 main(float2 xy){"+
            " float2 p=xy-center; float r=max(1.0,min(extent.x,extent.y));"+
            " float2 side=extent-r; float2 q=p-clamp(p,-side,side);"+
            " float dist=length(q); float2 normal=q/max(dist,0.01);"+
            " float edge=clamp(dist/r,0.0,1.0); float f=smoothstep(.51,1.0,edge);"+
            " float2 warped=xy-normal*dp*power*(1.1*edge+7.2*f*f);"+
            " float2 offset=normal*dp*power*1.65*f;"+
            " float2 blur=float2(2.0*dp,0.);"+
            " half4 a=scene.eval(warped-offset); half4 b=scene.eval(warped); half4 z=scene.eval(warped+offset);"+
            " float3 coarse=float3(a.r,b.g,z.b);"+
            " float3 soft=(float3(scene.eval(warped+blur).rgb)+float3(scene.eval(warped-blur).rgb)+"+
            " float3(scene.eval(warped+blur.yx).rgb)+float3(scene.eval(warped-blur.yx).rgb))*.25;"+
            " float sweep=dot(normal,float2(-.54,-.84));"+
            " float light=pow(edge,8.0)*(.06+.25*abs(sweep)+.24*pow(max(0.,sweep),9.));"+
            " float3 rgb=mix(soft,coarse,.40+.45*f)*(1.0-.093*f)+float3(light);"+
            " return half4(half3(clamp(rgb,0.0,1.0)),1.0);}";
        final RuntimeShader shader=new RuntimeShader(PROGRAM);
        @Override public Shader warp(BitmapShader input,RectF r,float density,float power){
            input.setFilterMode(BitmapShader.FILTER_MODE_LINEAR);
            shader.setInputShader("scene",input);
            shader.setFloatUniform("center",r.centerX(),r.centerY());
            shader.setFloatUniform("extent",r.width()*.5f,r.height()*.5f);
            shader.setFloatUniform("dp",density);shader.setFloatUniform("power",power);
            return shader;
        }
    }
}
