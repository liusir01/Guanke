package app.guanke.campus;
import androidx.activity.ComponentActivity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

abstract class BaseScreen extends ComponentActivity {
    static final String PORTAL = "https://jwx.dgut.edu.cn/framework/xsMainV.htmlx";
    static final String COURSE = "https://jwx.dgut.edu.cn/xskb/xskb_list.do";
    final android.graphics.Rect safe = new android.graphics.Rect();
    int keyboardHeight;
    // Draw the scene to every edge. Only the interactive children follow insets.
    void layoutSystemSpace(View root,int left,int top,int right,int bottom,int keyboard){
        safe.set(left,top,right,bottom);keyboardHeight=keyboard;
        root.setPadding(left,top,right,Math.max(bottom,keyboard));
    }
    void systemInk(boolean night){
        Window w=getWindow();
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController c=w.getInsetsController();
            final int both=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                       |WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if(c!=null)c.setSystemBarsAppearance(night?0:both,both);
        }else{
            int flags=View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    |View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            if(!night)flags|=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            flags|=w.getDecorView().getSystemUiVisibility()&
                    (View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            w.getDecorView().setSystemUiVisibility(flags);
        }
    }
    // Only shrink a hidden navigation strip. Visible controls, cutouts and
    // the keyboard keep their own insets. A three-button device keeps a small
    // buffer so the centre of a tab stays above the transient navigation row.
    int controlBottom(int stable,int visible){
        int inset=Math.max(0,stable-Math.round(36*getResources().getDisplayMetrics().density));
        return Math.max(visible,inset);
    }
    void attach(View root){
        // Both the local UI and the school portal may contain student data.
        // Opt out of task snapshots before attaching content. On older APIs
        // the window-level flag would also block normal screenshots, including
        // while a paused activity remains visible in split screen.
        if(Build.VERSION.SDK_INT>=33)setRecentsScreenshotEnabled(false);
        root.setBackgroundColor(0xfff4f7fc);
        Window w=getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(android.graphics.Color.TRANSPARENT);
        w.setNavigationBarColor(android.graphics.Color.TRANSPARENT);
        if(Build.VERSION.SDK_INT>=28){
            w.setNavigationBarDividerColor(android.graphics.Color.TRANSPARENT);
            WindowManager.LayoutParams a=w.getAttributes();
            a.layoutInDisplayCutoutMode=Build.VERSION.SDK_INT>=30?
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS:
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(a);
        }
        if(Build.VERSION.SDK_INT>=29){
            w.setNavigationBarContrastEnforced(false);w.setStatusBarContrastEnforced(false);
        }
        if(Build.VERSION.SDK_INT>=30)w.setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v,i)->{
            if(Build.VERSION.SDK_INT>=30){
                android.graphics.Insets m=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                // Transient three-button navigation can intercept taps without
                // changing visible insets. Protect controls, not the backdrop.
                android.graphics.Insets nav=i.getInsetsIgnoringVisibility(
                        WindowInsets.Type.navigationBars()|WindowInsets.Type.tappableElement());
                layoutSystemSpace(v,Math.max(m.left,nav.left),m.top,Math.max(m.right,nav.right),
                        controlBottom(Math.max(m.bottom,nav.bottom),m.bottom),i.getInsets(WindowInsets.Type.ime()).bottom);
                return WindowInsets.CONSUMED;
            }
            int bottom=i.getSystemWindowInsetBottom();
            int bar=i.getStableInsetBottom();
            int left=Math.max(i.getSystemWindowInsetLeft(),i.getStableInsetLeft());
            int right=Math.max(i.getSystemWindowInsetRight(),i.getStableInsetRight());
            int top=i.getSystemWindowInsetTop();
            if(Build.VERSION.SDK_INT>=28&&i.getDisplayCutout()!=null){
                DisplayCutout c=i.getDisplayCutout();
                left=Math.max(left,c.getSafeInsetLeft());top=Math.max(top,c.getSafeInsetTop());
                right=Math.max(right,c.getSafeInsetRight());bar=Math.max(bar,c.getSafeInsetBottom());
            }
            int cutout=Build.VERSION.SDK_INT>=28&&i.getDisplayCutout()!=null?i.getDisplayCutout().getSafeInsetBottom():0;
            int visible=Math.max(cutout,Math.min(bottom,bar));
            layoutSystemSpace(v,left,top,right,controlBottom(bar,visible),bottom>bar?bottom:0);
            return i.consumeSystemWindowInsets();
        });
        setContentView(root);
        systemInk(false);root.requestApplyInsets();
    }
    void registerBack(Runnable back){
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,back::run);
    }
    void note(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    static boolean campus(Uri u){
        if(u==null||u.getUserInfo()!=null||u.getHost()==null||!"https".equalsIgnoreCase(u.getScheme())||(u.getPort()!=443&&u.getPort()!=-1))return false;
        String h=u.getHost().toLowerCase(Locale.ROOT);
        return h.equals("dgut.edu.cn")||h.endsWith(".dgut.edu.cn");
    }
    // Only a main-frame GET to these exact student endpoints is eligible.
    // Preserve an SSO query in transit without extracting, storing or logging it.
    static String protectedReturn(Uri u,String method){
        if(!"GET".equals(method)||u==null)return null;
        if(!"http".equalsIgnoreCase(u.getScheme())||u.getUserInfo()!=null)return null;
        String authority=u.getEncodedAuthority(),path=u.getEncodedPath();
        if(!"jwx.dgut.edu.cn".equalsIgnoreCase(authority)&&!"jwx.dgut.edu.cn:80".equalsIgnoreCase(authority))return null;
        // http://jwx.dgut.edu.cn/framework/xsMainV.htmlx is the public SSO return.
        if(!"/framework/xsMainV.htmlx".equals(path)&&!"/xskb/xskb_list.do".equals(path))return null;
        return u.buildUpon().scheme("https").encodedAuthority("jwx.dgut.edu.cn").fragment(null).build().toString();
    }
    void external(Uri u){
        if(!campus(u))return;
        try{startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));}
        catch(ActivityNotFoundException e){note("请安装可用的网页浏览器。");}
    }
    String asset(String name){
        try(InputStream in=getAssets().open(name); ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];int n;while((n=in.read(buf))>0)out.write(buf,0,n);
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }catch(Exception ex){return "";}
    }
    void configure(WebView web,boolean local){
        WebSettings s=web.getSettings();
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setDomStorageEnabled(true);
        s.setJavaScriptEnabled(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setGeolocationEnabled(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSafeBrowsingEnabled(true);
        web.setImportantForAutofill(local?View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS:View.IMPORTANT_FOR_AUTOFILL_AUTO);
        web.setBackgroundColor(0xfff4f7fc);
    }
}
