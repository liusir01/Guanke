package app.guanke.campus;

import android.app.Dialog;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.Build;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;

/** Full-window, inset-aware reading surface shared by the three native viewers. */
class OutlineSheet extends Dialog {
    final MainActivity host;
    final int paper,ink,secondary,blue,wash,accent;
    final boolean dark;
    final LinearLayout root,bar;
    final TextView subtitle;
    OutlineSheet(MainActivity activity,String title,String caption){
        super(activity,night(activity)?android.R.style.Theme_Material_NoActionBar:android.R.style.Theme_Material_Light_NoActionBar);
        host=activity;dark=night(activity);
        paper=dark?0xff11151e:0xfffafbfe;ink=dark?0xfff1f4ff:0xff14213a;
        secondary=dark?0xffabb8cf:0xff546782;blue=dark?0xffa5ccff:0xff154fc0;
        wash=dark?0xff1e2635:0xffeef2f8;accent=dark?0xff213858:0xffe0ecff;
        setTitle(title);setCanceledOnTouchOutside(false);
        Window window=getWindow();
        window.setWindowAnimations(0);
        window.setBackgroundDrawable(new ColorDrawable(paper));
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        if(Build.VERSION.SDK_INT>=30){
            window.setDecorFitsSystemWindows(false);
        }
        window.setStatusBarColor(paper);window.setNavigationBarColor(paper);
        root=column();root.setBackgroundColor(paper);
        if(Build.VERSION.SDK_INT>=30)root.setOnApplyWindowInsetsListener((v,insets)->{
            Insets safe=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
            return insets;
        });
        bar=row();bar.setPadding(dp(6),dp(7),dp(6),dp(7));
        bar.setBackground(WindowGlass.bar(bar,dark));
        root.addView(bar,lp(-1,-2));
        action(bar,"x","关闭阅读",v->dismiss());
        LinearLayout titles=column();titles.setPadding(dp(6),0,dp(2),0);
        TextView heading=line(title,16,ink,true);
        heading.setMaxLines(2);heading.setEllipsize(TextUtils.TruncateAt.END);
        subtitle=line(caption,11.5f,secondary,false);subtitle.setSingleLine(true);subtitle.setEllipsize(TextUtils.TruncateAt.END);
        titles.addView(heading);titles.addView(subtitle);
        bar.addView(titles,fr(-2));
        setContentView(root);
    }
    // PhoneWindow has no decor in the constructor. In particular Android 15
    // can throw while obtaining its insets controller before attachment.
    @Override public void onAttachedToWindow(){
        super.onAttachedToWindow();
        bar.post(()->{if(bar.isAttachedToWindow())WindowGlass.enter(bar,host.allowMotion());});
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController ctl=getWindow().getDecorView().getWindowInsetsController();
            int flags=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if(ctl!=null)ctl.setSystemBarsAppearance(dark?0:flags,flags);
            root.requestApplyInsets();
        }
    }
    @Override protected void onStart(){
        super.onStart();getWindow().setLayout(-1,-1);root.requestApplyInsets();
    }
    private static boolean night(MainActivity app){
        if(app.windowUI()!=null)return app.windowUI().night();
        Window w=app.getWindow();
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController ctl=w.getDecorView().getWindowInsetsController();
            if(ctl!=null)return (ctl.getSystemBarsAppearance()&WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS)==0;
            return (app.getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
        }
        return (w.getDecorView().getSystemUiVisibility()&View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR)==0;
    }
    int dp(float n){return Math.round(n*host.getResources().getDisplayMetrics().density);}
    LinearLayout column(){LinearLayout x=new LinearLayout(host);x.setOrientation(LinearLayout.VERTICAL);return x;}
    LinearLayout row(){LinearLayout x=new LinearLayout(host);x.setGravity(Gravity.CENTER_VERTICAL);return x;}
    LinearLayout.LayoutParams lp(int w,int h){return new LinearLayout.LayoutParams(w,h);}
    LinearLayout.LayoutParams fr(int h){return new LinearLayout.LayoutParams(0,h,1);}
    void fill(View v){root.addView(v,new LinearLayout.LayoutParams(-1,0,1));}
    TextView line(String text,float size,int color,boolean bold){
        TextView v=new TextView(host);
        v.setTextColor(color);v.setTextSize(size);v.setText(text);v.setIncludeFontPadding(false);
        v.setGravity(Gravity.CENTER_VERTICAL);
        if(bold)v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
    GradientDrawable surface(int color,int r){
        GradientDrawable shape=new GradientDrawable();shape.setColor(color);shape.setCornerRadius(dp(r));
        return shape;
    }
    ImageButton action(LinearLayout parent,String icon,String name,View.OnClickListener fn){
        ImageButton b=new ImageButton(host);
        b.setContentDescription(name);b.setTooltipText(name);b.setImageDrawable(Glyph.from(host,icon,blue,dp(20)));
        b.setPadding(dp(10),dp(10),dp(10),dp(10));b.setScaleType(ImageView.ScaleType.FIT_CENTER);
        b.setBackgroundTintList(null);
        b.setBackground(new WindowActionGlass(b,dark,false,host.allowMotion()));
        b.setOnClickListener(fn);
        host.windowUI().touchFeedback(b);
        LinearLayout.LayoutParams p=lp(dp(42),dp(42));p.setMargins(dp(2),dp(1),dp(2),dp(1));
        parent.addView(b,p);return b;
    }
}
