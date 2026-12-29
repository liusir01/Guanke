package app.guanke.campus;

import android.app.Dialog;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.Gravity;
import android.view.Window;
import android.widget.*;

/** A local fallback, deliberately separate from the launcher's pin confirmation. */
final class XiaomiWidgetGuide {
    private XiaomiWidgetGuide(){}

    static LinearLayout steps(NativeUI ui){
        LinearLayout list=ui.column();
        step(ui,list,"smartphone","1　双指捏合桌面，点「小部件」",false);
        step(ui,list,"search","2　点「搜索」，选「安卓小部件」",true);
        step(ui,list,"layout-grid","3　找到「i莞大 · 下一项」，拖到桌面",false);
        TextView hint=ui.label("旧版入口在「支持小部件应用」→「全部」→「安卓小部件」。请预留 4×2 空位，并检查桌面布局是否锁定。",13,ui.muted,false,Gravity.START);
        ui.place(list,hint,10);
        return list;
    }
    private static void step(NativeUI ui,LinearLayout list,String glyph,String text,boolean focus){
        TextView row=ui.label(text,14,focus?ui.blue:ui.ink,focus,Gravity.START|Gravity.CENTER_VERTICAL);
        Glyph.prefix(row,glyph,ui.dp(19),ui.dp(9));
        ui.pad(row,9,8);
        if(focus)row.setBackground(ui.round(ui.pale(0),13,0));
        ui.place(list,row,3);
    }
    static Dialog create(NativeUI ui,Runnable retry,Runnable home){
        Dialog dialog=new Dialog(ui.host);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setCanceledOnTouchOutside(true);
        ScrollView scroll=new ScrollView(ui.host);
        LinearLayout content=ui.column();
        ui.pad(content,18,19);
        ui.place(content,ui.label("小米桌面添加指引",19,ui.ink,true,Gravity.START),0);
        ui.place(content,steps(ui),11);
        LinearLayout actions=ui.row();
        TextView again=ui.pill("重新请求","",false),desktop=ui.pill("回到桌面","",true);
        for(TextView b:new TextView[]{again,desktop}){
            b.setMaxLines(Integer.MAX_VALUE);b.setEllipsize(null);
            b.setMinHeight(ui.dp(48));ui.pad(b,6,10);
        }
        again.setOnClickListener(v->{retry.run();dialog.dismiss();});
        desktop.setOnClickListener(v->{dialog.dismiss();home.run();});
        actions.addView(again,ui.flex(-2));
        LinearLayout.LayoutParams p=ui.flex(-2);p.leftMargin=ui.dp(10);actions.addView(desktop,p);
        ui.place(content,actions,16);
        scroll.addView(content,new ScrollView.LayoutParams(-1,-2));
        scroll.setBackground(ui.round(ui.card,24,0));
        dialog.setContentView(scroll);
        Window window=dialog.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        window.setLayout(Math.min(ui.safeWidth()-ui.dp(28),ui.dp(390)),-2);
        return dialog;
    }
}
