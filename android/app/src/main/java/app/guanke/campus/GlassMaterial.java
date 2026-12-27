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
        private final Path bend=new Path();
        private final Matrix projection=new Matrix();
        private final Paint lensPaint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        private final int[] parentOrigin=new int[2],controlOrigin=new int[2];
        private BitmapShader source;
        private Optics lens;
        private boolean resolved;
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
            backdrop=Bitmap.createBitmap(x,y,Bitmap.Config.ARGB_8888);source=null;
            Canvas c=new Canvas(backdrop);
            c.scale(x/(float)w,y/(float)h);
            layer(c,base);layer(c,light);layer(c,upper);layer(c,blue);layer(c,warm);layer(c,glow);
            // A broad sweep in the backdrop makes a lens legible even over
            // the bottom padding of a short page. The strip is baked once.
            float unit=Math.min(radius,h*.62f);
            sweep(c,w,h,unit,false);
            sweep(c,w,0,unit*.78f,true);
            paint.setShader(null);paint.setFilterBitmap(true);paint.setDither(true);
        }
        // Header controls sit on this exact sky. Project one shared texture
        // into their local coordinates instead of capturing the view tree.
        // Secondary sheets and scrolling results retain their own material.
        void project(Canvas c,NativeUI owner,android.view.View target,RectF box,float radius,
                     float press,float touch,int alpha){
            if(backdrop==null||!c.isHardwareAccelerated()||!target.isAttachedToWindow())return;
            android.view.ViewParent parent=target.getParent();
            while(parent instanceof android.view.View&&parent!=owner.pageHost&&parent!=owner)parent=parent.getParent();
            if(parent!=owner.pageHost)return;
            owner.getLocationInWindow(parentOrigin);target.getLocationInWindow(controlOrigin);
            int x=controlOrigin[0]-parentOrigin[0],y=controlOrigin[1]-parentOrigin[1];
            if(y<owner.getPaddingTop()-owner.dp(5)||y>owner.getPaddingTop()+owner.dp(65))return;
            if(source==null)source=new BitmapShader(backdrop,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
            if(!resolved){lens=create();resolved=true;}
            projection.setScale(owner.getWidth()/(float)backdrop.getWidth(),owner.getHeight()/(float)backdrop.getHeight());
            projection.postTranslate(-x,-y);
            float magnification=1.08f+.32f*press;
            Shader projected=null;
            if(lens!=null)try{
                source.setLocalMatrix(projection);
                projected=lens.warp(source,box,owner.density,.70f+.66f*press,-.67f+press*(touch-.3f),magnification,night);
            }catch(RuntimeException unavailable){lens=null;}
            if(projected==null){
                projection.postScale(magnification,magnification,box.centerX(),box.centerY());
                source.setLocalMatrix(projection);projected=source;
            }
            lensPaint.setShader(projected);lensPaint.setAlpha(Math.round(alpha*(.48f+.29f*press)));
            c.drawRoundRect(box,radius,radius,lensPaint);
            lensPaint.setShader(null);
        }
        private void sweep(Canvas c,float w,float edge,float unit,boolean top){
            int save=c.save();
            c.translate(0,edge);
            if(top)c.scale(1,-1);
            final int[] tint=night?
                new int[]{0x0033b1f4,0x933693b2,0x825589c9,0x855d72cd,0x665057b7,0x006458d3}:
                new int[]{0x0076e9f6,0x704fc4de,0x755399ef,0x6a819dfc,0x718780ee,0x008780ee};
            float[] points={0,.12f,.32f,.63f,.86f,1};
            paint.setShader(new LinearGradient(0,0,w,0,tint,points,Shader.TileMode.CLAMP));
            bend.rewind();
            bend.moveTo(0,-unit*.16f);
            bend.cubicTo(w*.28f,-unit*.48f,w*.54f,unit*.05f,w,-unit*.32f);
            bend.cubicTo(w*.55f,unit*.17f,w*.23f,-unit*.31f,0,-unit*.03f);
            bend.close();
            paint.setMaskFilter(new BlurMaskFilter(Math.max(1,unit*(top?.021f:.011f)),BlurMaskFilter.Blur.NORMAL));
            paint.setAlpha(top?51:103);
            c.drawPath(bend,paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(Math.max(1,unit*.0065f));
            paint.setShader(new LinearGradient(0,0,w,0,
                new int[]{0x00ffffff,0xa2ffffff,0x12ffffff,0xbfffffff,0x00ffffff},null,Shader.TileMode.CLAMP));
            paint.setAlpha(top?34:night?37:89);
            c.drawPath(bend,paint);
            paint.setStyle(Paint.Style.FILL);paint.setAlpha(255);paint.setMaskFilter(null);
            c.restoreToCount(save);
        }
        void layer(Canvas c,Shader s){paint.setShader(s);c.drawRect(getBounds(),paint);}
        @Override public void draw(Canvas c){
            if(backdrop!=null)c.drawBitmap(backdrop,null,getBounds(),paint);
        }
        @Override public void setAlpha(int a){paint.setAlpha(a);}
        @Override public void setColorFilter(ColorFilter f){paint.setColorFilter(f);}
        @Override public int getOpacity(){return PixelFormat.OPAQUE;}
    }
    /**
     * Reintroduce the original sky as a scroll reaches the system controls.
     * There is no solid navigation strip, duplicate screenshot or touch target.
     * List padding still allows the final row to scroll clear of the dock.
     */
    static final class EdgeFade extends android.view.View {
        private final NativeUI ui;
        private final Paint finish=new Paint(Paint.FILTER_BITMAP_FLAG|Paint.DITHER_FLAG);
        private final Matrix local=new Matrix();
        private Bitmap last;
        private int left,top,end;
        EdgeFade(NativeUI ui){
            super(ui.getContext());this.ui=ui;
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            setFocusable(false);setClickable(false);
        }
        void insets(int inset,boolean topDock){
            int height=ui.dp(topDock?17:76)+Math.max(0,inset);
            int falloff=Math.max(1,height-inset-(topDock?0:ui.dp(10)));
            android.view.ViewGroup.LayoutParams lp=getLayoutParams();
            if(lp!=null&&lp.height!=height){lp.height=height;setLayoutParams(lp);}
            if(end!=falloff){last=null;end=falloff;invalidate();}
        }
        @Override protected void onDraw(Canvas c){
            if(end<=0||!(ui.getBackground() instanceof Sky))return;
            Sky sky=(Sky)ui.getBackground();
            if(sky.backdrop==null)return;
            if(last!=sky.backdrop||left!=getLeft()||top!=getTop()){
                last=sky.backdrop;left=getLeft();top=getTop();
                BitmapShader scene=new BitmapShader(last,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
                local.setScale(ui.getWidth()/(float)last.getWidth(),ui.getHeight()/(float)last.getHeight());
                local.postTranslate(-left,-top);scene.setLocalMatrix(local);
                Shader mask=new LinearGradient(0,0,0,end,
                    new int[]{0x00ffffff,0x29ffffff,0x77ffffff,0xeaffffff,0xffffffff},
                    new float[]{0,.32f,.58f,.86f,1},Shader.TileMode.CLAMP);
                finish.setShader(new ComposeShader(scene,mask,PorterDuff.Mode.DST_IN));
            }
            c.drawRect(0,0,getWidth(),getHeight(),finish);
        }
    }
    /** Bright crease on the lit edge, low-opacity inner shadow along the base. */
    static final class Shell extends Drawable {
        private final boolean night,dense;
        private final NativeUI owner;
        private final float radius,d;
        final RectF box=new RectF(),inside=new RectF();
        private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        private Shader coat,rim,insideLight,spark;
        private final Matrix move=new Matrix();
        private float flash;
        private final Matrix illum=new Matrix();
        private float touchX=.28f,touchY=.18f;
        private final RectF bevel=new RectF();
        private boolean held;
        private ValueAnimator press;
        @Override public boolean isStateful(){return !dense;}
        @Override public void setHotspot(float x,float y){
            if(!dense&&spark!=null){
                touchX=Math.min(1,Math.max(0,x/Math.max(1,getBounds().width())));
                touchY=Math.min(1,Math.max(0,y/Math.max(1,getBounds().height())));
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
            owner=ui;d=ui.density;night=ui.night();this.radius=d*radius;this.dense=dense;
        }
        @Override protected void onBoundsChange(Rect r){
            box.set(r);box.inset(.65f*d,.65f*d);inside.set(box);inside.inset(1.1f*d,1.1f*d);
            float w=Math.max(2,r.width()),h=Math.max(2,r.height());
            boolean cap=w<h*2.4f&&h<58*d;
            int[] colors=night?
                (dense?new int[]{0xe431445f,0xcc1d2b43,0xe21c2940}:new int[]{0x77587593,0x56283e57,0x643a4d6b}):
                (dense?new int[]{0xe4ffffff,0xc4f5f9ff,0xe2f8faff}:
                cap?new int[]{0x95ffffff,0x22fbfdff,0x52fcfcff}:new int[]{0xbfffffff,0x6bfafcff,0x8ff8faff});
            coat=new LinearGradient(0,0,w*.14f,h,colors,new float[]{0,.54f,1},Shader.TileMode.CLAMP);
            if(!dense){
                insideLight=new LinearGradient(0,0,w*.07f,h,night?new int[]{0x5fd2eaff,0x00ffffff,0x14203e5b,0x6170a8ed}:
                    new int[]{0xbbffffff,0x00ffffff,0x16274d84,0x7fffffff},new float[]{0,.18f,.78f,1},Shader.TileMode.CLAMP);
                spark=new RadialGradient(0,0,Math.max(28*d,Math.min(w,h)*1.06f),
                    night?0xa18ccfff:0xc6ffffff,0x00ffffff,Shader.TileMode.CLAMP);
                setHotspot(w*.28f,h*.18f);
            }
            rim=new LinearGradient(0,0,w*.95f,h,night?
                new int[]{0xbee5f6ff,0x344287ae,0x425782a8,0xafdbf7ff}:
                new int[]{0xffffffff,0x76ffffff,0x27a0b3d0,0xf5ffffff},new float[]{0,.32f,.64f,1},Shader.TileMode.CLAMP);
        }
        @Override public void draw(Canvas c){
            if(box.isEmpty())return;
            final int opacity=p.getAlpha();
            final float curve=Math.max(1,Math.min(radius,Math.min(box.width(),box.height())*.5f));
            if(!dense&&box.height()<57*d&&box.width()<148*d&&getCallback() instanceof android.view.View
                &&owner.getBackground() instanceof Sky){
                Sky sky=(Sky)owner.getBackground();
                sky.project(c,owner,(android.view.View)getCallback(),box,curve,flash,touchX,opacity);
            }
            p.setStyle(Paint.Style.FILL);p.setShader(coat);
            c.drawRoundRect(box,curve,curve,p);
            if(!dense&&insideLight!=null){
                // Shift the broad internal reflection towards the contact point,
                // keeping a fine directional highlight around the outer surface.
                float depth=(1.3f+flash*1.85f)*d;
                bevel.set(inside);bevel.inset(flash*d*.65f,flash*d*.65f);
                p.setShader(insideLight);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(depth);
                float inner=Math.max(1,curve-1.3f*d);
                c.drawRoundRect(bevel,inner,inner,p);
                if(flash>.01f){
                    p.setStyle(Paint.Style.FILL);p.setShader(spark);
                    p.setAlpha((int)(opacity*flash));c.drawRoundRect(box,curve,curve,p);
                    p.setAlpha(opacity);
                }
            }
            if(!dense&&rim!=null){
                illum.setTranslate((touchX-.5f)*box.width()*.65f*flash,(touchY-.5f)*box.height()*.68f*flash);
                rim.setLocalMatrix(illum);
            }
            p.setShader(rim);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth((dense?.65f:.83f+.28f*flash)*d);
            c.drawRoundRect(box,curve,curve,p);p.setShader(null);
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

    interface Optics {
        Shader warp(BitmapShader input,RectF r,float density,float power,float shineX,float zoom,boolean night);
    }
    static Optics create(){
        if(Build.VERSION.SDK_INT>=33)try{return new Lens33();}catch(RuntimeException unavailable){android.util.Log.w("GuankeGlass","Using bitmap on this GPU");return null;}
        return null;
    }
    @android.annotation.TargetApi(33)
    private static final class Lens33 implements Optics {
        // Use the capsule's distance field to bend only its bevel. The centre
        // remains calm and the two edges catch different colours as it moves.
        private static final String PROGRAM=
            "uniform shader scene; uniform float2 center; uniform float2 extent;"+
            "uniform float dp; uniform float power; uniform float shineX;"+
            "uniform float zoom; uniform float night;"+
            "half4 main(float2 xy){"+
            " float2 p=xy-center; float r=max(1.0,min(extent.x,extent.y));"+
            " float2 side=extent-r; float2 q=p-clamp(p,-side,side);"+
            " float dist=length(q); float2 n=q/max(dist,0.01);"+
            " float t=clamp(dist/r,0.0,1.0); float edge=smoothstep(.40,1.,t);"+
            " float sag=1.-sqrt(max(.001,1.-t*t));"+
            " float2 at=center+p/zoom-n*power*min(.48*r,12.7*dp)*sag;"+
            " float2 ray=n*power*dp*edge*1.45;"+
            " float3 rgb=float3(scene.eval(at+ray).r,scene.eval(at).g,scene.eval(at-ray).b);"+
            " float2 dir=normalize(float2(shineX,-1.));"+
            " float alignment=dot(n,dir);"+
            " float crescent=max(0.,1.-abs(t-.81)*5.15);"+
            " float shadow=crescent*(.036+.047*max(0.,-alignment));"+
            " float edgeLight=pow(t,16.)*(.012+.164*pow(abs(alignment),4.));"+
            " float body=pow(edge,4.)*.086*pow(max(0.,alignment),6.);"+
            " float bright=(edgeLight+body)*(1.-night*.25);"+
            " rgb=rgb*(1.-shadow)+float3(.86,.96,1.)*bright;"+
            " return half4(half3(clamp(rgb,0.,1.)),1.0);}";
        final RuntimeShader shader=new RuntimeShader(PROGRAM);
        @Override public Shader warp(BitmapShader input,RectF r,float density,float power,float shineX,float zoom,boolean night){
            input.setFilterMode(BitmapShader.FILTER_MODE_LINEAR);
            shader.setInputShader("scene",input);
            shader.setFloatUniform("center",r.centerX(),r.centerY());
            shader.setFloatUniform("extent",r.width()*.5f,r.height()*.5f);
            shader.setFloatUniform("dp",density);shader.setFloatUniform("power",power);
            shader.setFloatUniform("shineX",shineX);
            shader.setFloatUniform("zoom",zoom);shader.setFloatUniform("night",night?1f:0f);
            return shader;
        }
    }
}
