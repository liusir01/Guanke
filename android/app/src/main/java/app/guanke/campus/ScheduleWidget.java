package app.guanke.campus;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

public final class ScheduleWidget extends AppWidgetProvider {
    private static final String KEY="next",REFRESH="app.guanke.campus.REFRESH";
    private static SharedPreferences store(Context c){return c.getSharedPreferences("preview",Context.MODE_PRIVATE);}
    // A successful request opens the launcher's confirmation. It does not mean
    // that a widget was placed. Only the launcher can make that decision.
    static boolean requestPin(Context c){
        try{
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            return manager!=null&&manager.isRequestPinAppWidgetSupported()
                &&manager.requestPinAppWidget(new ComponentName(c,ScheduleWidget.class),null,null);
        }catch(RuntimeException unsupported){
            // Some OEM launchers advertise the feature but reject requests.
            return false;
        }
    }
    static void publish(Context c,String data){
        if(data==null||data.length()>900000)return;
        if(!data.equals(store(c).getString(KEY,""))){
            store(c).edit().putString(KEY,data).apply();
        }
        refresh(c);
    }
    private static void refresh(Context c){
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        if(m==null)return;
        int[] ids=m.getAppWidgetIds(new ComponentName(c,ScheduleWidget.class));
        if(ids.length>0)draw(c,m,ids);
    }
    @Override public void onReceive(Context c,Intent intent){
        super.onReceive(c,intent);
        if(REFRESH.equals(intent.getAction()))refresh(c);
    }
    @Override public void onUpdate(Context c, AppWidgetManager m,int[] ids){draw(c,m,ids);}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,android.os.Bundle options){
        draw(c,m,new int[]{id});
    }
    private static String date(String f,long millis){
        SimpleDateFormat df=new SimpleDateFormat(f,Locale.SIMPLIFIED_CHINESE);df.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
        return df.format(new Date(millis));
    }
    static String[] upcoming(String source,long now){
        String[] content={"莞课 · "+date("M月d日 E",now),"同步你的课表","轻点打开莞课，登录教务","常规作息","上午 08:30    下午 14:30    晚上 19:30"};
        if(source==null||source.length()<2)return content;
        try{
            JSONArray entries=new JSONArray(source);
            String date=date("yyyy-MM-dd",now),time=date("HH:mm",now);
            if(entries.length()==0)return content;
            content[1]="本学期已无后续安排";content[2]="轻点查看课表";
            boolean hasFirst=false;
            for(int i=0;i<entries.length();i++){
                JSONArray entry=entries.getJSONArray(i);
                String d=entry.getString(0),begin=entry.getString(1),end=entry.getString(2);
                if(date.compareTo(d)>0||date.equals(d)&&time.compareTo(end)>=0)continue;
                boolean live=d.equals(date)&&begin.compareTo(time)<=0;
                String when=d.equals(date)?"今天":d.equals(date("yyyy-MM-dd",now+86400000L))?"明天":Integer.parseInt(d.substring(5,7))+"月"+Integer.parseInt(d.substring(8,10))+"日";
                if(hasFirst){
                    content[3]=(live?"同时 · ":"接着 · ")+entry.getString(3);
                    content[4]=when+"  "+begin+"–"+end+"   "+entry.getString(4);
                    break;
                }
                content[0]="莞课 · "+(live?"正在进行":when)+"  周"+entry.getString(5);
                content[3]="";content[4]="";
                content[1]=entry.getString(3);
                content[2]=begin+"–"+end+"   "+entry.getString(4);
                hasFirst=true;
            }
        }catch(Exception e){content[1]="查看我的课表";content[2]="轻点打开莞课";}
        return content;
    }
    private static void draw(Context c,AppWidgetManager m,int[] ids){
        String[] text=upcoming(store(c).getString(KEY,""),System.currentTimeMillis());
        int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
        Intent open=new Intent(c,MainActivity.class).putExtra("showNext",true).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent update=new Intent(c,ScheduleWidget.class).setAction(REFRESH);
        for(int id:ids){
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.schedule_widget);
            v.setTextViewText(R.id.tag,text[0]);v.setTextViewText(R.id.course_title,text[1]);v.setTextViewText(R.id.lesson_time,text[2]);
            android.os.Bundle opt=m.getAppWidgetOptions(id);
            boolean landscape=c.getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE;
            int h=opt.getInt(landscape?AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT:AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            int w=opt.getInt(landscape?AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH:AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            float font=Math.max(1,c.getResources().getConfiguration().fontScale);
            boolean tall=h>=Math.max(174,68+106*font)&&!text[3].isEmpty();
            // Respect the system text scale until the time would fall outside
            // the launcher-provided height. The header always stays at the top.
            boolean compact=h<=0||h<58+58*font;
            float fit=Math.min(font,Math.max(1,(h-53f)/(compact?39:46)));
            int dip=android.util.TypedValue.COMPLEX_UNIT_DIP;
            if(w>0&&w<245*font)v.setTextViewText(R.id.tag,text[0].replace("莞课 · ",""));
            v.setTextViewTextSize(R.id.tag,dip,13*Math.min(1.35f,fit));
            v.setTextViewTextSize(R.id.course_title,dip,(compact?17:20)*fit);
            v.setTextViewTextSize(R.id.lesson_time,dip,(compact?12:14)*fit);
            v.setViewVisibility(R.id.after_group,tall?android.view.View.VISIBLE:android.view.View.GONE);
            if(tall){v.setTextViewText(R.id.after_title,text[3]);v.setTextViewText(R.id.after_time,text[4]);}
            v.setOnClickPendingIntent(R.id.tile,PendingIntent.getActivity(c,701,open,flags));
            v.setOnClickPendingIntent(R.id.refresh,PendingIntent.getBroadcast(c,702,update,flags));
            m.updateAppWidget(id,v);
        }
    }
}
