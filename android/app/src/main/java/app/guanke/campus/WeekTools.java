package app.guanke.campus;

import android.app.Dialog;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import android.graphics.*;
import android.graphics.drawable.ColorDrawable;
import android.util.Base64;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import org.json.*;

/** Native availability map and an in-app preview of the exact timetable being saved. */
final class WeekTools {
    static void share(MainActivity host,String encoded,ExecutorService io){
        if(io.isShutdown())return;
        io.execute(()->{
            try{
                Uri uri=WeekImageFile.create(host.getApplicationContext(),encoded);
                host.runOnUiThread(()->{
                    if(host.isFinishing()||host.isDestroyed())return;
                    Intent send=new Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    send.setClipData(ClipData.newRawUri("分享图片",uri));
                    try{host.startActivity(Intent.createChooser(send,"分享图片"));}
                    catch(RuntimeException unavailable){host.note("无法打开分享菜单，可以先保存图片。");}
                });
            }catch(IOException|RuntimeException invalid){
                host.runOnUiThread(()->{
                    if(!host.isFinishing()&&!host.isDestroyed())host.note("暂时无法分享图片，请重新生成。");
                });
            }
        });
    }
    final NativeUI ui;
    WeekTools(NativeUI ui){this.ui=ui;}
    private int dp(float n){return ui.dp(n);}
    private TextView centered(String title,float size,int color,boolean bold){
        TextView t=ui.label(title,size,color,bold,Gravity.CENTER);
        t.setFontFeatureSettings("tnum");
        return t;
    }
    private View arrow(boolean next,String action){
        ImageView v=Glyph.icon(ui,next?"chevron-right":"chevron-left",ui.blue,19);
        v.setBackground(new GlassMaterial.Shell(ui,22,false));ui.pad(v,11,11);
        v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        v.setContentDescription(next?"下一周":"上一周");
        if(action.isEmpty()){v.setEnabled(false);v.setAlpha(.25f);}else ui.tap(v,action);
        return v;
    }
    private final class Bands extends View {
        final JSONArray cells;
        final boolean selected;
        final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        Bands(JSONArray values,boolean on){
            super(ui.host);cells=values;selected=on;
            p.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));p.setTextAlign(Paint.Align.CENTER);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        }
        @Override protected void onDraw(Canvas canvas){
            float w=(getWidth()-dp(10))/11f,mid=getHeight()*.5f;
            if(w<1)return;
            p.setTextSize(Math.min(dp(11),w*.83f));
            float y=mid-(p.ascent()+p.descent())/2f;
            for(int i=0;i<11;i++){
                float x=i*w+(i>=8?dp(10):i>=4?dp(5):0);
                if(cells==null){
                    p.setColor(ui.muted);
                    canvas.drawText(String.valueOf(i+1),x+w*.5f,y,p);
                }else{
                    boolean free=cells.optBoolean(i);
                    float height=dp(free?9:5);
                    int color=free?(ui.night()?0xff63dacc:0xff009b84):ui.muted;
                    p.setColor(NativeUI.alpha(color,free?(selected?255:178):48));
                    float inset=Math.min(dp(1.5f),w*.11f);
                    canvas.drawRoundRect(x+inset,mid-height,x+w-inset,mid+height,dp(4),dp(4),p);
                }
            }
        }
    }
    View chart(JSONObject data){
        LinearLayout box=ui.column();ui.surface(box,22);ui.pad(box,10,10);
        LinearLayout line=ui.row();
        line.addView(arrow(false,data.optString("prev")),ui.lp(dp(48),dp(48)));
        LinearLayout dates=ui.column();
        ui.place(dates,centered(data.optString("title"),17,ui.ink,true),0);
        ui.place(dates,centered(data.optString("sub"),12,ui.muted,false),2);
        line.addView(dates,ui.flex(-2));
        line.addView(arrow(true,data.optString("next")),ui.lp(dp(48),dp(48)));
        ui.place(box,line,0);
        LinearLayout heads=ui.row();ui.pad(heads,2,0);
        float scale=Math.max(1,ui.getResources().getConfiguration().fontScale);
        int dayWidth=dp(Math.min(68,46*scale)),totalWidth=dp(Math.min(38,26*scale));
        heads.addView(centered("节次",11,ui.muted,false),ui.lp(dayWidth,-2));
        heads.addView(new Bands(null,false),ui.flex(dp(20)));
        heads.addView(centered("空",11,ui.muted,false),ui.lp(totalWidth,-2));
        ui.place(box,heads,9);
        JSONArray choices=data.optJSONArray("choices");
        for(int i=0;choices!=null&&i<choices.length();i++){
            JSONObject day=choices.optJSONObject(i);if(day==null)continue;
            boolean active=day.optBoolean("on");
            LinearLayout choice=ui.row();ui.pad(choice,2,0);
            if(active)choice.setBackground(ui.round(NativeUI.alpha(ui.blue,ui.night()?35:22),13,0));
            LinearLayout name=ui.column();
            ui.pad(name,0,4);
            ui.place(name,centered(day.optString("title"),13,day.optBoolean("today")?ui.blue:ui.ink,true),0);
            ui.place(name,centered(day.optString("sub"),10.5f,ui.muted,false),1);
            choice.addView(name,ui.lp(dayWidth,-2));
            choice.addView(new Bands(day.optJSONArray("cells"),active),ui.flex(dp(48)));
            choice.addView(centered(day.optString("count"),13,ui.ink,true),ui.lp(totalWidth,-2));
            choice.setSelected(active);
            choice.setContentDescription(day.optString("title")+" "+day.optString("sub")+"，空闲 "+day.optString("count")+" 节");
            ui.tap(choice,day.optString("action"));ui.place(box,choice,1);
            if(active&&ui.motion()){
                choice.setAlpha(.72f);choice.animate().alpha(1).setDuration(180).setInterpolator(ui.smooth).start();
            }
        }
        LinearLayout foot=ui.row();ui.pad(foot,7,4);
        for(int j=0;j<2;j++){
            View mark=new View(ui.host);
            mark.setBackground(ui.round(j==0?ui.tint(1):NativeUI.alpha(ui.muted,48),3,0));
            foot.addView(mark,ui.lp(dp(11),dp(j==0?14:8)));
            TextView label=ui.label(j==0?"空闲":"已占用",11,ui.muted,false,Gravity.START);
            ui.pad(label,6,0);foot.addView(label,ui.lp(-2,-2));
        }
        foot.addView(ui.label("含课程和日程",11,ui.muted,false,Gravity.END),ui.flex(-2));
        ui.place(box,foot,7);return box;
    }
    View ranges(JSONObject data){
        LinearLayout stack=ui.column();JSONArray slots=data.optJSONArray("choices");
        if(slots==null)return stack;
        int width=ui.components.available();
        int count=TimetableMetrics.columns(width,dp(102*Math.max(1,ui.getResources().getConfiguration().fontScale)),dp(7));
        for(int start=0;start<slots.length();start+=count){
            LinearLayout row=ui.row();ui.place(stack,row,start==0?0:8);
            for(int i=start;i<start+count;i++){
                JSONObject slot=slots.optJSONObject(i);
                LinearLayout.LayoutParams p=ui.flex(-2);
                if(i>start)p.leftMargin=dp(7);
                if(slot==null){row.addView(new Space(ui.host),p);continue;}
                boolean active=slot.optBoolean("on");
                LinearLayout tile=ui.column();tile.setGravity(Gravity.CENTER);ui.pad(tile,5,4);
                tile.setMinimumHeight(dp(57));
                tile.setBackground(active?ui.round(ui.pale(1),17,0):new GlassMaterial.Shell(ui,17,false));
                TextView caption=centered(slot.optString("title"),13,active?ui.front(1):ui.ink,true);
                Glyph.prefix(caption,"clock",dp(14),dp(4));tile.addView(caption,ui.lp(-2,-2));
                ui.place(tile,centered(slot.optString("sub"),11.5f,active?ui.front(1):ui.muted,false),3);
                tile.setSelected(active);tile.setContentDescription(slot.optString("title")+" "+slot.optString("sub"));
                ui.tap(tile,slot.optString("action"));row.addView(tile,p);
            }
        }
        return stack;
    }
    View preview(JSONObject item){
        String raw=item.optString("png");
        Bitmap bitmap=null;
        try{
            if(raw.length()>810000)throw new IllegalArgumentException();
            byte[] bytes=Base64.decode(raw,Base64.NO_WRAP);
            BitmapFactory.Options opts=new BitmapFactory.Options();
            opts.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
            if(opts.outWidth<1||opts.outWidth>1050||opts.outHeight<1||opts.outHeight>2250)throw new IllegalArgumentException();
            opts.inJustDecodeBounds=false;opts.inScaled=false;
            bitmap=BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        }catch(IllegalArgumentException invalid){bitmap=null;}
        if(bitmap==null)return ui.label("图片预览不可用，请关闭后重试。",14,ui.muted,false,Gravity.CENTER);
        Bitmap ready=bitmap;ready.setDensity(Bitmap.DENSITY_NONE);
        FrameLayout card=new FrameLayout(ui.host);ui.surface(card,20);ui.pad(card,4,4);
        ImageView picture=new ImageView(ui.host);picture.setImageBitmap(ready);
        picture.setScaleType(ImageView.ScaleType.FIT_CENTER);
        picture.setContentDescription("放大"+item.optString("title"));
        int height=Math.max(dp(224),Math.min(dp(450),Math.round(ui.safeHeight()*.49f)));
        card.addView(picture,new FrameLayout.LayoutParams(-1,height));
        ImageView badge=Glyph.icon(ui,"search",ui.blue,18);
        badge.setBackground(new GlassMaterial.Shell(ui,20,false));ui.pad(badge,10,10);
        badge.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        FrameLayout.LayoutParams badgeSize=new FrameLayout.LayoutParams(dp(40),dp(40),Gravity.END|Gravity.BOTTOM);
        badgeSize.rightMargin=dp(9);badgeSize.bottomMargin=dp(9);card.addView(badge,badgeSize);
        picture.setOnClickListener(v->enlarge(ready));return card;
    }
    private void enlarge(Bitmap data){
        if(ui.host.isFinishing()||ui.host.isDestroyed())return;
        Dialog dialog=new Dialog(ui.host,android.R.style.Theme_Material_NoActionBar);
        Window w=dialog.getWindow();
        if(w!=null){w.setBackgroundDrawable(new ColorDrawable(0xff0e1421));w.setWindowAnimations(0);}
        FrameLayout root=new FrameLayout(ui.host);
        root.setBackgroundColor(0xff0e1421);
        root.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;
        });
        ZoomImage image=new ZoomImage(data);
        root.addView(image,new FrameLayout.LayoutParams(-1,-1));
        TextView done=ui.label("完成",15,Color.WHITE,true,Gravity.CENTER);
        done.setBackground(new WindowActionGlass(done,true,true,ui.motion()));done.setOnClickListener(v->dialog.dismiss());
        ui.touchFeedback(done);done.setMinWidth(dp(78));done.setMinHeight(dp(46));ui.pad(done,13,7);
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.END);
        p.topMargin=dp(14);p.rightMargin=dp(14);root.addView(done,p);
        dialog.setContentView(root);dialog.show();
        if(w!=null)w.setLayout(-1,-1);
        WindowGlass.enter(done,ui.motion());
        if(ui.motion()){
            image.setAlpha(.6f);
            image.animate().alpha(1f).setDuration(200).setInterpolator(SheetHeader.OPEN).start();
        }
    }
    private final class ZoomImage extends ImageView {
        final Bitmap data;
        final Matrix transform=new Matrix();
        final ScaleGestureDetector scale;
        final GestureDetector drag;
        float base=1,zoom=1,x=0,y=0;
        ZoomImage(Bitmap bmp){
            super(ui.host);data=bmp;setImageBitmap(bmp);setScaleType(ScaleType.MATRIX);
            setContentDescription("分享图片预览，双击或双指缩放");setClickable(true);
            scale=new ScaleGestureDetector(getContext(),new ScaleGestureDetector.SimpleOnScaleGestureListener(){
                @Override public boolean onScale(ScaleGestureDetector d){
                    change(zoom*d.getScaleFactor(),d.getFocusX(),d.getFocusY());return true;
                }
            });
            scale.setQuickScaleEnabled(false);
            drag=new GestureDetector(getContext(),new GestureDetector.SimpleOnGestureListener(){
                @Override public boolean onDown(MotionEvent e){return true;}
                @Override public boolean onDoubleTap(MotionEvent e){
                    change(zoom>1.05f?1:2.7f,e.getX(),e.getY());return true;
                }
                @Override public boolean onScroll(MotionEvent a,MotionEvent b,float dx,float dy){
                    if(!scale.isInProgress()){x-=dx;y-=dy;update();}return true;
                }
            });
        }
        @Override protected void onSizeChanged(int w,int h,int a,int b){
            super.onSizeChanged(w,h,a,b);
            if(w<1||h<1)return;
            base=Math.min((float)w/data.getWidth(),(float)h/data.getHeight());
            x=y=0;zoom=1;update();
        }
        void change(float target,float fx,float fy){
            float next=Math.min(5,Math.max(1,target)),ratio=next/zoom;
            x=fx-(fx-x)*ratio;y=fy-(fy-y)*ratio;zoom=next;update();
        }
        void update(){
            float s=base*zoom,rx=getWidth()-s*data.getWidth(),ry=getHeight()-s*data.getHeight();
            x=rx>=0?rx/2:Math.max(rx,Math.min(x,0));y=ry>=0?ry/2:Math.max(ry,Math.min(y,0));
            transform.setScale(s,s);transform.postTranslate(x,y);setImageMatrix(transform);
        }
        @Override public boolean onTouchEvent(MotionEvent e){
            scale.onTouchEvent(e);drag.onTouchEvent(e);return true;
        }
    }
}
