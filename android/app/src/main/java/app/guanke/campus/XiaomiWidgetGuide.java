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
    // A system dialog is in a separate window. Reusing the page's glass
    // sampler here would show text from the wrong surface through the button.
    private static LinearLayout action(NativeUI ui,String icon,String label,boolean primary){
        int tint=primary?Color.WHITE:ui.blue;
        LinearLayout row=ui.row();
        row.setGravity(Gravity.CENTER);row.setMinimumHeight(ui.dp(48));
        ui.pad(row,7,9);row.setBaselineAligned(false);
        row.setBackground(new WindowActionGlass(row,ui.night(),primary,ui.motion()));
        row.addView(Glyph.icon(ui,icon,tint,17),ui.lp(ui.dp(17),ui.dp(17)));
        TextView title=ui.label(label,14,tint,true,Gravity.CENTER);
        LinearLayout.LayoutParams text=ui.lp(-2,-2);text.setMarginStart(ui.dp(6));row.addView(title,text);
        row.setContentDescription(label);title.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        ui.touchFeedback(row);
        return row;
    }
    static Dialog create(NativeUI ui,Runnable retry,Runnable home){
        Dialog dialog=new Dialog(ui.host);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setCanceledOnTouchOutside(true);
        ScrollView scroll=new ScrollView(ui.host);
        LinearLayout content=ui.column();
        ui.pad(content,18,19);
        ui.place(content,ui.label("小米桌面添加指引",19,ui.ink,true,Gravity.START),0);
        ui.place(content,ui.label("没看到确认框？可点「精简重试」重新请求，这次不附带预览。也可以回到桌面手动添加。",14,ui.muted,false,Gravity.START),8);
        ui.place(content,steps(ui),11);
        LinearLayout actions=ui.row();
        actions.setBaselineAligned(false);
        LinearLayout again=action(ui,"refresh-cw","精简重试",false);
        LinearLayout desktop=action(ui,"layout-grid","回到桌面",true);
        again.setOnClickListener(v->{retry.run();dialog.dismiss();});
        desktop.setOnClickListener(v->{dialog.dismiss();home.run();});
        actions.addView(again,ui.flex(-1));
        LinearLayout.LayoutParams p=ui.flex(-1);p.leftMargin=ui.dp(10);actions.addView(desktop,p);
        ui.place(content,actions,16);
        scroll.addView(content,new ScrollView.LayoutParams(-1,-2));
        scroll.setBackground(new WindowGlass(scroll,ui.night(),26));
        scroll.setClipToOutline(true);
        dialog.setContentView(scroll);
        Window window=dialog.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        window.setWindowAnimations(0);window.setDimAmount(.36f);
        window.setLayout(Math.min(ui.safeWidth()-ui.dp(28),ui.dp(390)),-2);
        dialog.setOnShowListener(d->{if(dialog.isShowing())WindowGlass.enter(scroll,ui.motion());});
        return dialog;
    }
}
