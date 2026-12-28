package app.guanke.campus;

import android.app.AlertDialog;
import android.content.res.ColorStateList;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import java.util.Locale;
import org.json.JSONObject;

/** All changes leave this editor as a tone + RGB, or a wallpaper mode. */
final class GridEditor {
    private final NativeUI ui;
    private final JSONObject style;
    GridEditor(NativeUI ui,JSONObject row){
        this.ui=ui;
        style=row.optJSONObject("style")!=null?row.optJSONObject("style"):new JSONObject();
    }
    private AlertDialog.Builder dialog(){
        return new AlertDialog.Builder(ui.host,ui.night()?android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert)
                .setNegativeButton("取消",null);
    }
    private static String hex(int color){return String.format(Locale.ROOT,"%06X",color&0xffffff);}
    View colors(){
        LinearLayout group=ui.column(),row=null;
        int columns=ui.components.available()>=ui.dp(384)?8:4;
        for(int i=0;i<8;i++){
            if(i%columns==0){row=ui.row();ui.place(group,row,i==0?0:2);}
            final int index=i,color=GridTheme.custom(ui,style,index);
            FrameLayout cell=new FrameLayout(ui.host);
            TextView sample=ui.label(Integer.toString(i+1),13,Color.luminance(color)>.18f?Color.BLACK:Color.WHITE,true,Gravity.CENTER);
            sample.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,14);
            sample.setBackground(ui.round(color,14,NativeUI.alpha(ui.ink,55)));
            sample.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            cell.addView(sample,new FrameLayout.LayoutParams(ui.dp(40),ui.dp(40),Gravity.CENTER));
            cell.setContentDescription("编辑第 "+(index+1)+" 种课程颜色，#"+hex(color));
            cell.setOnClickListener(v->edit(index,color));ui.touchFeedback(cell);
            row.addView(cell,ui.flex(ui.dp(48)));
        }
        return group;
    }
    private void edit(int index,int original){
        LinearLayout box=ui.column();ui.pad(box,20,10);
        ScrollView scroll=new ScrollView(ui.host);scroll.addView(box);
        TextView sample=ui.label("",17,ui.ink,true,Gravity.CENTER);sample.setMinimumHeight(ui.dp(64));ui.place(box,sample,0);
        String[] names={"红","绿","蓝"};
        int[] channels={Color.red(original),Color.green(original),Color.blue(original)};
        GradientDrawable[] tracks=new GradientDrawable[3];
        Runnable repaint=()->{
            int rgb=Color.rgb(channels[0],channels[1],channels[2]);
            sample.setBackground(ui.round(rgb,16,NativeUI.alpha(ui.ink,55)));
            sample.setText("#"+hex(rgb));sample.setTextColor(Color.luminance(rgb)>.18f?Color.BLACK:Color.WHITE);
            for(int i=0;i<3;i++){
                int mask=255<<(16-8*i);
                tracks[i].setColors(new int[]{rgb&~mask,rgb|mask});
            }
        };
        for(int i=0;i<3;i++){
            final int channel=i;
            LinearLayout line=ui.row();
            TextView label=ui.label(names[i],15,ui.ink,true,Gravity.START);
            line.addView(label,ui.lp(-2,-2));
            TextView value=ui.label("255",14,ui.ink,false,Gravity.END);
            value.measure(0,0);int width=value.getMeasuredWidth()+ui.dp(5);
            value.setText(Integer.toString(channels[i]));
            SeekBar bar=new SeekBar(ui.host);
            bar.setContentDescription(names[i]+"色");bar.setMax(255);bar.setProgress(channels[i]);
            GradientDrawable track=tracks[i]=new GradientDrawable();
            track.setOrientation(GradientDrawable.Orientation.LEFT_RIGHT);track.setCornerRadius(ui.dp(8));
            track.setSize(ui.dp(96),ui.dp(14));track.setStroke(Math.max(1,ui.dp(.7f)),NativeUI.alpha(ui.ink,48));
            bar.setProgressTintList(null);bar.setProgressBackgroundTintList(null);
            bar.setProgressDrawable(track);bar.setThumbTintList(ColorStateList.valueOf(ui.blue));
            bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
                public void onStartTrackingTouch(SeekBar v){}
                public void onStopTrackingTouch(SeekBar v){}
                public void onProgressChanged(SeekBar v,int n,boolean user){
                    channels[channel]=n;value.setText(Integer.toString(n));repaint.run();
                }
            });
            line.addView(bar,ui.flex(ui.dp(48)));line.addView(value,ui.lp(width,-2));ui.place(box,line,6);
        }
        repaint.run();
        dialog().setTitle("课程颜色 "+(index+1)).setView(scroll)
                .setPositiveButton("使用",(d,w)->ui.send("grid:color:"+index+":"+hex(Color.rgb(channels[0],channels[1],channels[2])))).show();
    }
    private void button(LinearLayout row,String title,int color,Runnable click){
        TextView button=ui.label(title,14,color,true,Gravity.CENTER);
        button.setMinimumHeight(ui.dp(48));ui.pad(button,3,7);
        button.setBackground(ui.round(ui.fieldBg,15,0));
        button.setOnClickListener(v->click.run());ui.touchFeedback(button);
        LinearLayout.LayoutParams p=ui.flex(-2);if(row.getChildCount()>0)p.leftMargin=ui.dp(6);
        row.addView(button,p);
    }
    View wallpaper(){
        LinearLayout group=ui.column(),row=ui.row();
        Bitmap photo=ui.wallpaper.current();
        boolean using=style.optInt("wall")==4;
        if(photo!=null){
            ImageView image=new ImageView(ui.host);image.setImageBitmap(photo);image.setScaleType(ImageView.ScaleType.CENTER_CROP);
            image.setBackground(ui.round(ui.fieldBg,13,0));image.setClipToOutline(true);
            image.setContentDescription(using?"当前课表壁纸":"已保存的本机壁纸");
            row.addView(image,ui.lp(ui.dp(46),ui.dp(46)));
        }
        button(row,photo==null?"选择本机照片":"更换照片",ui.blue,ui.wallpaper::pick);
        ui.place(group,row,0);
        if(photo!=null){
            if(ui.components.available()<ui.dp(315*Math.max(1f,ui.getResources().getConfiguration().fontScale))){
                row=ui.row();ui.place(group,row,6);
            }
            if(!using)button(row,"使用",ui.blue,()->ui.send("grid:wall:4"));
            button(row,"移除",ui.night()?0xffffadb8:0xffaa1535,()->dialog().setTitle("移除本机壁纸？")
                    .setMessage("将删除莞课保存的壁纸并恢复默认背景。相册原图会保留。")
                    .setPositiveButton("移除",(d,w)->ui.wallpaper.remove()).show());
        }
        return group;
    }
}
