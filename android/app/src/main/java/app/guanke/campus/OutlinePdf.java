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
    private final LinearLayout footer;
    private final Runnable failed;
    private int serial,index,pageCount;
    private boolean closed,loading;
    OutlinePdf(MainActivity app,File file,String title,ExecutorService work,Runnable original,Runnable failure){
        this(app,file,title,work,original,failure,null);
    }
    OutlinePdf(MainActivity app,File file,String title,ExecutorService work,Runnable original,Runnable failure,OutlineWord images){
        super(app,title,images==null?"左右滑动翻页 · 双指缩放":"左右滑动切换插图 · 双指缩放");
        gallery=images;
        queue=work;source=file;failed=failure;
        action(bar,"external-link","用其他应用打开文件",v->original.run());
        image=new Zoom();fill(image);
        footer=row();footer.setPadding(dp(10),dp(7),dp(10),dp(7));
        footer.setBackground(new GlassMaterial.Shell(host.windowUI(),20,true));
        progress=line("正在读取",14,secondary,true);progress.setGravity(Gravity.CENTER_VERTICAL|Gravity.START);
        progress.setPadding(dp(10),0,0,0);
        progress.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        footer.addView(progress,fr(-2));
        action(footer,"scan-line","适合宽度",v->image.reset());
        action(footer,"plus","放大",v->image.zoom(1.4f,image.getWidth()/2f,image.getHeight()/2f));
        root.addView(footer,lp(-1,-2));
    }
    @Override protected void onStart(){super.onStart();closed=false;page(index);}
    @Override protected void onStop(){
        closed=true;serial++;image.animate().cancel();image.bmp=null;super.onStop();
    }
    private boolean turn(int step){
        if(closed||loading||index+step<0||index+step>=pageCount)return false;
        page(index+step);return true;
    }
    private void page(int number){
        int ticket=++serial;loading=true;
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
                    int direction=Integer.compare(number,index);
                    index=number;pageCount=count;loading=false;
                    String label="第 "+(number+1)+" / "+count+(gallery==null?" 页":" 张");
                    progress.setText(label);image.setContentDescription(label);image.bmp=out;image.reset();
                    image.animate().cancel();
                    if(direction!=0&&host.allowMotion()){
                        GlassRoute.move(footer,direction);
                        image.setTranslationX(direction*dp(34));image.setAlpha(.78f);
                        image.animate().translationX(0).alpha(1).setDuration(170).start();
                    }else{
                        image.setTranslationX(0);image.setAlpha(1f);
                        if(direction==0&&host.allowMotion())GlassRoute.move(footer,0);
                    }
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
        private float downX,downY;
        private boolean swipe;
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
            int action=e.getActionMasked();
            if(action==MotionEvent.ACTION_DOWN){
                downX=e.getX();downY=e.getY();swipe=!loading&&factor<=1f;
            }
            if(e.getPointerCount()>1||action==MotionEvent.ACTION_CANCEL)swipe=false;
            pinch.onTouchEvent(e);touch.onTouchEvent(e);
            // A pinch or a pan while zoomed must never leak into a page turn.
            if(pinch.isInProgress()||factor>1f)swipe=false;
            if(action==MotionEvent.ACTION_UP&&swipe){
                float x=e.getX()-downX,y=e.getY()-downY;
                if(Math.abs(x)>=Math.max(dp(42),Math.min(dp(88),getWidth()*.14f))&&Math.abs(x)>1.6f*Math.abs(y))
                    turn(x<0?1:-1);
            }
            return true;
        }
        @Override public boolean onKeyDown(int key,KeyEvent event){
            if(key==KeyEvent.KEYCODE_DPAD_RIGHT||key==KeyEvent.KEYCODE_PAGE_DOWN)return turn(1);
            if(key==KeyEvent.KEYCODE_DPAD_LEFT||key==KeyEvent.KEYCODE_PAGE_UP)return turn(-1);
            return super.onKeyDown(key,event);
        }
        @Override public void onInitializeAccessibilityNodeInfo(android.view.accessibility.AccessibilityNodeInfo info){
            super.onInitializeAccessibilityNodeInfo(info);
            info.setScrollable(pageCount>1);
            if(index>0)info.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_BACKWARD);
            if(index+1<pageCount)info.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_SCROLL_FORWARD);
        }
        @Override public boolean performAccessibilityAction(int action,android.os.Bundle args){
            if(action==android.view.accessibility.AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)return turn(1);
            if(action==android.view.accessibility.AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)return turn(-1);
            return super.performAccessibilityAction(action,args);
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
