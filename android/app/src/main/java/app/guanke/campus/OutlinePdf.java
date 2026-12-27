package app.guanke.campus;

import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.concurrent.ExecutorService;

/** One bounded page bitmap at a time. Pinch, double tap, pan and page locally. */
final class OutlinePdf extends OutlineSheet {
    private final ExecutorService queue;
    private final File source;
    private final OutlineWord gallery;
    private final Zoom image;
    private final TextView progress;
    private final ImageButton prev,next;
    private final Runnable failed;
    private int serial,index;
    private boolean closed;
    OutlinePdf(MainActivity app,File file,String title,ExecutorService work,Runnable original,Runnable failure){
        this(app,file,title,work,original,failure,null);
    }
    OutlinePdf(MainActivity app,File file,String title,ExecutorService work,Runnable original,Runnable failure,OutlineWord images){
        super(app,title,images==null?"PDF · 双指缩放":"文档插图 · 双指缩放");
        gallery=images;
        queue=work;source=file;failed=failure;
        action(bar,"external-link","用其他应用打开原件",v->original.run());
        image=new Zoom();fill(image);
        LinearLayout footer=row();footer.setPadding(dp(10),dp(7),dp(10),dp(7));
        prev=action(footer,"chevron-left","上一页",v->page(index-1));
        progress=line("正在读取",14,secondary,true);progress.setGravity(Gravity.CENTER);
        footer.addView(progress,fr(-2));
        next=action(footer,"chevron-right","下一页",v->page(index+1));
        action(footer,"scan-line","适合宽度",v->image.reset());
        action(footer,"plus","放大",v->image.zoom(1.4f,image.getWidth()/2f,image.getHeight()/2f));
        root.addView(footer,lp(-1,-2));
    }
    @Override protected void onStart(){super.onStart();closed=false;page(index);}
    @Override protected void onStop(){
        closed=true;serial++;image.bmp=null;super.onStop();
    }
    private void page(int number){
        int ticket=++serial;prev.setEnabled(false);next.setEnabled(false);
        progress.setText("正在读取");
        int width=Math.min(2100,Math.max(1500,(int)(host.getResources().getDisplayMetrics().widthPixels*1.8f)));
        queue.execute(()->{
            try{
                Bitmap out;
                int count;
                if(gallery!=null){
                    count=gallery.images.size();out=illustration(number);
                }else try(ParcelFileDescriptor fd=ParcelFileDescriptor.open(source,ParcelFileDescriptor.MODE_READ_ONLY);
                    PdfRenderer pdf=new PdfRenderer(fd);
                    PdfRenderer.Page page=pdf.openPage(number)){
                    count=pdf.getPageCount();
                    float scale=Math.min(width/(float)page.getWidth(),3000f/page.getHeight());
                    out=Bitmap.createBitmap(Math.max(1,(int)(page.getWidth()*scale)),
                        Math.max(1,(int)(page.getHeight()*scale)),Bitmap.Config.ARGB_8888);
                    out.eraseColor(Color.WHITE);
                    page.render(out,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                }
                host.runOnUiThread(()->{
                    if(closed||ticket!=serial||!isShowing()){out.recycle();return;}
                    index=number;
                    String label="第 "+(number+1)+" / "+count+(gallery==null?" 页":" 张");
                    progress.setText(label);image.setContentDescription(label);image.bmp=out;image.reset();
                    prev.setEnabled(number>0);next.setEnabled(number+1<count);
                    prev.setAlpha(number>0?1f:.38f);next.setAlpha(number+1<count?1f:.38f);
                });
            }catch(Exception e){
                host.runOnUiThread(()->{if(!closed&&isShowing()&&ticket==serial)failed.run();});
            }
        });
    }
    private Bitmap illustration(int n)throws Exception{
        byte[] b=gallery.image(source,n);
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(b,0,b.length,opts);
        int w=opts.outWidth,h=opts.outHeight;
        OutlineWord.check(w>0&&h>0&&w<=18000&&h<=18000&&(long)w*h<=80000000L);
        opts.inSampleSize=1;
        while(Math.max(w,h)/opts.inSampleSize>3000||(long)w*h/opts.inSampleSize/opts.inSampleSize>4800000L)opts.inSampleSize*=2;
        opts.inJustDecodeBounds=false;
        Bitmap bitmap=BitmapFactory.decodeByteArray(b,0,b.length,opts);
        OutlineWord.check(bitmap!=null);
        return bitmap;
    }
    private final class Zoom extends View {
        final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG|Paint.ANTI_ALIAS_FLAG);
        final RectF dest=new RectF();
        Bitmap bmp;
        float factor=1,dx,dy,initial;
        final ScaleGestureDetector pinch;
        final GestureDetector touch;
        Zoom(){
            super(host);setFocusable(true);setClickable(true);setBackgroundColor(wash);
            pinch=new ScaleGestureDetector(host,new ScaleGestureDetector.SimpleOnScaleGestureListener(){
                @Override public boolean onScale(ScaleGestureDetector d){
                    zoom(d.getScaleFactor(),d.getFocusX(),d.getFocusY());return true;
                }
            });
            touch=new GestureDetector(host,new GestureDetector.SimpleOnGestureListener(){
                @Override public boolean onDown(MotionEvent e){return true;}
                @Override public boolean onSingleTapConfirmed(MotionEvent e){return performClick();}
                @Override public boolean onDoubleTap(MotionEvent e){
                    if(factor>1)reset();else zoom(2.2f,e.getX(),e.getY());return true;
                }
                @Override public boolean onScroll(MotionEvent a,MotionEvent b,float x,float y){
                    if(!pinch.isInProgress()){dx-=x;dy-=y;clamp();}
                    return true;
                }
            });
        }
        @Override public boolean performClick(){super.performClick();return true;}
        @Override public boolean onTouchEvent(MotionEvent e){
            pinch.onTouchEvent(e);touch.onTouchEvent(e);return true;
        }
        void reset(){
            if(bmp==null||getWidth()==0)return;
            initial=getWidth()/(float)bmp.getWidth();
            if(gallery!=null)initial=Math.min(initial,getHeight()/(float)bmp.getHeight());
            factor=1;dx=dy=0;clamp();
        }
        void zoom(float delta,float x,float y){
            float k=Math.max(1,Math.min(factor*delta,5));
            dx=x-(x-dx)*k/factor;dy=y-(y-dy)*k/factor;factor=k;clamp();
        }
        void clamp(){
            if(bmp==null)return;
            float w=bmp.getWidth()*initial*factor,h=bmp.getHeight()*initial*factor;
            dx=w<getWidth()?(getWidth()-w)/2:Math.max(getWidth()-w,Math.min(dx,0));
            dy=h<getHeight()?(getHeight()-h)/2:Math.max(getHeight()-h,Math.min(dy,0));
            dest.set(dx,dy,dx+w,dy+h);
            invalidate();
        }
        @Override protected void onSizeChanged(int w,int h,int oldw,int oldh){reset();}
        @Override protected void onDraw(Canvas c){
            super.onDraw(c);if(bmp!=null){if(gallery!=null)c.drawColor(Color.WHITE);c.drawBitmap(bmp,null,dest,paint);}
        }
    }
}
