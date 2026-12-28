package app.guanke.campus;

import android.graphics.*;
import android.os.Build;
import android.view.View;

/**
 * One native tab layout, replayed in two colours during the spring. The
 * selected replay is merged with the blurred local scene BEFORE refraction.
 * The unselected replay stops at the lens. No second copy of a glyph can
 * show through from the original row underneath. At rest the actual Views
 * take over again, including accessibility focus and text rasterisation.
 */
final class GlassInk {
    private final Paint basePaint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint surface=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final Path cut=new Path();
    private final float density;
    private final Matrix lift=new Matrix();
    private final RectF sourceBounds=new RectF();
    private final KyantHighlight glint=new KyantHighlight(false);
    private Bitmap marks;
    private BitmapShader selected;
    private Shader oldScene,oldWash,oldTint,combined;
    private KyantLens lens=KyantLens.create();
    private int accent,base;
    private float contentRadius;

    // On API 26–30 deform the composited image. Android 12 keeps the GPU
    // blur under a moving ink mesh. Neither path redraws text during a drag.
    private Bitmap legacy;
    private Canvas meshRecorder;
    private int legacyVersion,legacyTint;
    private float[] mesh;

    GlassInk(float density){this.density=density;}

    // Keyboard switches can move the lens with no finger pressure. The
    // existing spring velocity supplies a smaller optical response then.
    static float opticalDepth(float depth,float motion){
        return depth+(1-depth)*.38f*motion;
    }
    void glints(Canvas c,RectF box,boolean dark,float depth,float motion,float flow,float tilt){
        float strength=opticalDepth(depth,motion);
        float lean=Math.signum(flow)*motion*.78f+tilt*depth*.22f;
        float light=dark?.38f+.48f*strength:.54f+.44f*strength;
        glint.draw(c,box,Math.min(box.width(),box.height())*.5f,density,light,lean);
    }

    void palette(int ink,int active){
        if(accent==active&&base==ink)return;
        reset();
        accent=active;base=ink;
        basePaint.setColorFilter(new PorterDuffColorFilter(base,PorterDuff.Mode.SRC_IN));
    }

    void reset(){
        marks=null;selected=null;
        combined=oldScene=oldWash=oldTint=null;
        legacy=null;meshRecorder=null;mesh=null;
        surface.setShader(null);
    }

    void release(){reset();lens=null;}

    static void filtered(BitmapShader s){
        if(Build.VERSION.SDK_INT>=33)Filter33.linear(s);
    }
    @android.annotation.TargetApi(33)
    private static final class Filter33 {
        static void linear(BitmapShader s){s.setFilterMode(BitmapShader.FILTER_MODE_LINEAR);}
    }

    boolean ready(View[] slots,int width,int height){
        if(width<8||height<8)return false;
        if(marks!=null&&marks.getWidth()==width&&marks.getHeight()==height)return true;
        for(View slot:slots)if(!slot.isLaidOut()||slot.getWidth()<1)return false;
        reset();
        marks=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(marks);
        float outer=0;
        for(View slot:slots){
            View parent=(View)slot.getParent();
            float x=parent.getLeft()+slot.getLeft(),y=parent.getTop()+slot.getTop();
            // Capture the two ink layers only. A pressed or focused tab may
            // carry a rectangular system foreground. Recolouring that with
            // SRC_IN would turn its entire bounds into an opaque blue tile.
            // The bell of the lens should not pick up a reflected copy of
            // a label when the system font or display size has been raised.
            android.view.ViewGroup group=(android.view.ViewGroup)slot;
            for(int i=0;i<group.getChildCount();i++){
                View v=group.getChildAt(i);
                int save=canvas.save();
                // ViewGroup normally translates a child's own scroll offset.
                // Calling draw() directly must do the same for centred labels.
                canvas.translate(x+v.getLeft()-v.getScrollX(),y+v.getTop()-v.getScrollY());
                v.draw(canvas);
                canvas.restoreToCount(save);
                outer=Math.max(outer,Math.max(height*.5f-y-v.getTop(),y+v.getBottom()-height*.5f));
            }
        }
        contentRadius=outer;
        canvas.drawColor(accent,PorterDuff.Mode.SRC_IN);
        selected=new BitmapShader(marks,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
        filtered(selected);
        sourceBounds.set(0,0,width,height);
        return true;
    }

    private Shader activeLayer(Shader scene,Shader wash,Shader tint){
        if(combined==null||scene!=oldScene||wash!=oldWash||tint!=oldTint){
            // ComposeShader takes the destination first. Both the carrier and
            // the moving colour wash stay under the glyph coverage.
            Shader carrier=new ComposeShader(scene,wash,PorterDuff.Mode.SRC_OVER);
            Shader chip=new ComposeShader(carrier,tint,PorterDuff.Mode.SRC_OVER);
            combined=new ComposeShader(chip,selected,PorterDuff.Mode.SRC_OVER);
            oldScene=scene;oldWash=wash;oldTint=tint;
        }
        return combined;
    }

    void draw(Canvas canvas,RectF box,Bitmap pixels,BitmapShader scene,
              Shader wash,Shader tint,float pressure,float motion,GlassPage live){
        final float radius=.5f*Math.min(box.width(),box.height());
        cut.rewind();cut.addRoundRect(box,radius,radius,Path.Direction.CW);
        int save=canvas.save();
        canvas.clipOutPath(cut);
        canvas.drawBitmap(marks,null,sourceBounds,basePaint);
        canvas.restoreToCount(save);

        // The carrier image has already been diffused. This second, moving
        // piece is clear. A little pressure also raises just its active ink.
        float depth=Math.min(1,Math.max(0,pressure));
        float bend=opticalDepth(depth,motion);
        if(lens!=null&&canvas.isHardwareAccelerated()){
            try{
                float expansion=1f+.2f*depth;
                lift.setScale(expansion,expansion,box.centerX(),marks.getHeight()*.5f);
                lift.postTranslate(0,box.centerY()-marks.getHeight()*.5f);
                float wall=10f*density*bend;
                float dispersion=Math.min(1,bend*(.72f+motion*.69f));
                // The two outer colour samples travel further than the
                // central ray. Reserve their extra displacement as well, or
                // a sliver of the selected caption repeats along the rim.
                float half=box.width()*.5f;
                float shoulder=Math.min(14f*density,Math.max(0,half-radius))/half;
                float clearance=Math.max(0,radius-contentRadius*expansion-.5f*density);
                float offset=Math.min(clearance/(1+dispersion*shoulder),14f*density*bend);
                if(live!=null){
                    if(live.drawChip(canvas,cut,box,marks,lift,wash,tint,lens,radius,wall,offset,dispersion))return;
                }else{
                    selected.setLocalMatrix(lift);
                    Shader joined=activeLayer(scene,wash,tint);
                    Shader projected=wall>.25f&&offset>.25f?
                        lens.refract(joined,box,radius,wall,offset,dispersion):joined;
                    if(projected!=null){
                        surface.setShader(projected);
                        canvas.drawRoundRect(box,radius,radius,surface);
                        surface.setShader(null);
                        return;
                    }
                }
            }catch(RuntimeException | LinkageError unsupported){
                surface.setShader(null);lens=null;combined=null;
                android.util.Log.w("GuankeGlass","Using mesh for the selected tab");
            }
        }
        if(live!=null){
            // RenderEffect blur exists on Android 12, RuntimeShader does not.
            // Keep the live underlay; bend only the accent glyphs on top of it.
            surface.setShader(tint);
            canvas.drawRoundRect(box,radius,radius,surface);
            surface.setShader(null);
            if(mesh==null)mesh=new float[2*(GlassField.COLS+1)*(GlassField.ROWS+1)];
            warp(canvas,marks,box,depth,motion);
        }else legacy(canvas,pixels,scene,wash,tint,box,depth,motion);
    }

    private void legacy(Canvas canvas,Bitmap pixels,BitmapShader scene,Shader wash,Shader tint,
                        RectF box,float depth,float motion){
        int width=marks.getWidth(),height=marks.getHeight(),version=pixels.getGenerationId();
        int tintStep=Math.round(depth*24);
        if(legacy==null||legacyVersion!=version||legacyTint!=tintStep||oldWash!=wash||oldTint!=tint){
            if(legacy==null){
                legacy=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);
                meshRecorder=new Canvas(legacy);
                mesh=new float[2*(GlassField.COLS+1)*(GlassField.ROWS+1)];
            }
            Canvas field=meshRecorder;
            surface.setShader(scene);field.drawRect(sourceBounds,surface);
            surface.setShader(wash);field.drawRect(sourceBounds,surface);
            surface.setShader(tint);field.drawRect(sourceBounds,surface);
            surface.setShader(null);field.drawBitmap(marks,null,sourceBounds,surface);
            oldWash=wash;oldTint=tint;legacyVersion=version;legacyTint=tintStep;
        }
        warp(canvas,legacy,box,depth,motion);
    }

    private void warp(Canvas canvas,Bitmap layer,RectF box,float depth,float motion){
        GlassField.warp(mesh,box.centerX(),box.centerY(),box.width()*.5f,box.height()*.5f,
            layer.getWidth(),layer.getHeight(),0,opticalDepth(depth,motion)*(.19f+.06f*motion),1f+depth*.2f);
        int save=canvas.save();canvas.clipPath(cut);
        canvas.drawBitmapMesh(layer,GlassField.COLS,GlassField.ROWS,mesh,0,null,0,surface);
        canvas.restoreToCount(save);
    }
}
