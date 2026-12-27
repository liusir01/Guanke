package app.guanke.campus;

import android.net.Uri;
import android.view.View;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;

/** Read-only public site. No portal bridge, scripting, form submission, cookie
 * forwarding or navigation to another host. All requests are handled here. */
final class OutlinePage extends OutlineSheet {
    interface FileLink { void open(Uri url); }
    private final String domain;
    private final FileLink attachment;
    private final WebView browser;
    private final ImageButton back;
    private final ProgressBar progress;
    private final String start;
    private volatile boolean closed;
    private static final String DOWNLOAD="/system/_content/download.jsp";
    OutlinePage(MainActivity owner,String source,String title,FileLink link){
        super(owner,title,Uri.parse(source).getHost());
        domain=Uri.parse(source).getHost();start=source;attachment=link;
        browser=new WebView(host);
        back=action(bar,"chevron-left","上一页",v->{if(browser.canGoBack())browser.goBack();});
        back.setEnabled(false);back.setAlpha(.40f);
        action(bar,"refresh-cw","重新加载",v->{
            if(browser.getUrl()==null)browser.loadUrl(start);else browser.reload();
        });
        progress=new ProgressBar(host,null,android.R.attr.progressBarStyleHorizontal);
        root.addView(progress,lp(-1,dp(3)));
        WebSettings cfg=browser.getSettings();
        cfg.setJavaScriptEnabled(false);cfg.setDomStorageEnabled(false);cfg.setDatabaseEnabled(false);
        cfg.setAllowFileAccess(false);cfg.setAllowContentAccess(false);
        cfg.setAllowFileAccessFromFileURLs(false);cfg.setAllowUniversalAccessFromFileURLs(false);
        cfg.setJavaScriptCanOpenWindowsAutomatically(false);cfg.setSupportMultipleWindows(false);
        cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        cfg.setUseWideViewPort(true);cfg.setLoadWithOverviewMode(true);
        cfg.setBuiltInZoomControls(true);cfg.setDisplayZoomControls(false);cfg.setSupportZoom(true);
        cfg.setCacheMode(WebSettings.LOAD_NO_CACHE);
        cfg.setSaveFormData(false);cfg.setGeolocationEnabled(false);
        browser.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser,false);
        browser.setDownloadListener((url,ua,cd,mime,len)->host.note("请在课程详情点「查看文件」。"));
        browser.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView v,int p){progress.setProgress(p);progress.setVisibility(p<100?View.VISIBLE:View.GONE);}
        });
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri url=req.getUrl();
                if(!allowed(url)||!"GET".equals(req.getMethod())){
                    if(req.isForMainFrame()&&req.hasGesture())host.note("这里只打开当前学院的 HTTPS 页面。");
                    return true;
                }
                if(DOWNLOAD.equals(url.getPath())){
                    if(req.isForMainFrame()&&req.hasGesture())attachment.open(url);
                    return true;
                }
                if(!page(url)){
                    if(req.hasGesture())host.note("请在课程详情点「查看文件」。");
                    return true;
                }
                return false;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                if(closed||!allowed(u)||!"GET".equals(req.getMethod())||DOWNLOAD.equals(u.getPath()))return denied();
                return load(u,req.isForMainFrame());
            }
            @Override public void onPageFinished(WebView v,String url){
                if(closed)return;
                back.setEnabled(v.canGoBack());back.setAlpha(v.canGoBack()?1f:.40f);
                progress.setVisibility(View.GONE);
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError error){
                if(req.isForMainFrame()&&!closed)host.note("学院页面暂时无法访问，请检查网络后刷新。");
            }
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){
                if(!closed){dismiss();host.note("阅读页面已关闭，请重新打开。");}
                return true;
            }
        });
        fill(browser);browser.loadUrl(source);
    }
    @Override protected void onStop(){
        closed=true;
        root.removeView(browser);browser.stopLoading();browser.setWebChromeClient(null);
        browser.setWebViewClient(new WebViewClient());browser.destroy();
        super.onStop();
    }
    private boolean allowed(Uri url){
        return BaseScreen.campus(url)&&domain.equalsIgnoreCase(url.getHost())&&url.toString().length()<=1500;
    }
    private boolean page(Uri url){
        String path=url.getPath();
        return path!=null&&(path.endsWith("/")||path.matches("/[a-zA-Z0-9_/-]+\\.html?"));
    }
    private WebResourceResponse denied(){
        return new WebResourceResponse("text/plain","utf-8",403,"Unavailable",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse load(Uri u,boolean main){
        HttpsURLConnection c=null;
        try{
            String path=u.getPath();
            if(main?!page(u):path==null||!path.toLowerCase(Locale.ROOT).matches("/[^?#]*\\.(?:css|png|gif|jpe?g|webp|ico|woff2?|ttf)"))return denied();
            URL target=new URL(u.toString());
            if(!"https".equals(target.getProtocol())||!domain.equalsIgnoreCase(target.getHost())||
                target.getUserInfo()!=null||target.getPort()!=-1&&target.getPort()!=443)return denied();
            c=(HttpsURLConnection)target.openConnection();
            c.setConnectTimeout(9000);c.setReadTimeout(10000);c.setUseCaches(false);c.setInstanceFollowRedirects(false);
            c.setRequestProperty("Accept-Encoding","identity");
            c.setRequestProperty("User-Agent","Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36");
            int limit=main?2097152:4194304;
            if(c.getResponseCode()!=200||c.getContentLengthLong()>limit)throw new IOException();
            String type=String.valueOf(c.getContentType()).toLowerCase(Locale.ROOT).split(";")[0].trim();
            if(main?!type.equals("text/html"):!type.matches("text/css|image/(?:gif|jpeg|png|webp|x-icon)|font/(?:woff2?|ttf)|application/font-woff"))return denied();
            byte[] body;
            try(InputStream in=c.getInputStream()){body=OutlineDocument.load(in,limit);}
            if(closed)return denied();
            HashMap<String,String> headers=new HashMap<>();
            headers.put("Cache-Control","no-store");
            headers.put("Content-Security-Policy","default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'self'; form-action 'none'");
            String charset=String.valueOf(c.getContentType()).toLowerCase(Locale.ROOT).contains("gb")?"GB18030":"UTF-8";
            return new WebResourceResponse(type,type.startsWith("text/")?charset:null,200,"OK",headers,new ByteArrayInputStream(body));
        }catch(Exception e){
            if(main&&!closed)host.runOnUiThread(()->{if(!closed)host.note("学院页面暂时无法访问，请检查网络后刷新。");});
            return denied();
        }finally{if(c!=null)c.disconnect();}
    }
}
