package app.guanke.campus;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import android.widget.Toast;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

public final class ScheduleWidget extends AppWidgetProvider {
    private static final String KEY="next",REFRESH="app.guanke.campus.REFRESH";
    private static final String PINNED="app.guanke.campus.PINNED",TICK="app.guanke.campus.WIDGET_CLOCK";
    private static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    private static SharedPreferences store(Context c){return c.getSharedPreferences("preview",Context.MODE_PRIVATE);}
    // null means that the launcher could not be queried, not an empty desktop.
    static int[] installed(Context c){
        try{
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            return manager.getAppWidgetIds(new ComponentName(c,ScheduleWidget.class));
        }catch(RuntimeException unavailable){return null;}
    }
    static boolean supported(Context c){
        try{return AppWidgetManager.getInstance(c).isRequestPinAppWidgetSupported();}
        catch(RuntimeException unavailable){return false;}
    }
    static boolean added(int[] before,int[] after){
        if(before==null||after==null)return false;
        for(int id:after){
            boolean existing=false;
            for(int old:before)if(id==old){existing=true;break;}
            if(!existing&&id>0)return true;
        }
        return false;
    }
    // A successful request opens the launcher's confirmation. It does not mean
    // that a widget was placed. Only the launcher can make that decision.
    static boolean requestPin(Context c){
        try{
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            if(manager==null||!manager.isRequestPinAppWidgetSupported())return false;
            // The callback does not need mutable extras. Read the authoritative
            // instance IDs from the system, including any added manually.
            PendingIntent result=PendingIntent.getBroadcast(c,703,new Intent(c,ScheduleWidget.class)
                    .setAction(PINNED),FLAGS);
            return manager.requestPinAppWidget(new ComponentName(c,ScheduleWidget.class),null,result);
        }catch(RuntimeException unsupported){
            // Some OEM launchers advertise the feature but reject requests.
            return false;
        }
    }
    private static String snapshot(Context c){
        try{return store(c).getString(KEY,null);}
        catch(ClassCastException invalid){return null;}
    }
    static int publish(Context c,String data){
        // An absent preview means no readable snapshot. An explicit empty
        // string remains the guest preview, while [] is a real empty schedule.
        boolean invalid=data==null||data.length()>900000||"null".equals(data);
        if(invalid){
            store(c).edit().remove(KEY).apply();
        }else if(!data.equals(snapshot(c))){
            store(c).edit().putString(KEY,data).apply();
        }
        int result=refresh(c);
        return invalid?-1:result;
    }
    static int refresh(Context c){
        int[] ids=installed(c);
        if(ids==null)return -1;
        if(ids.length==0){clock(c,0);return 0;}
        try{return draw(c,AppWidgetManager.getInstance(c),ids);}
        catch(RuntimeException unavailable){return -1;}
    }
    static String refreshMessage(int result){
        if(result<0)return "暂时无法刷新，请打开莞课检查本机课表";
        if(result==0)return "还没有桌面组件，请先添加";
        return "已按本机课表刷新 "+result+" 个组件";
    }
    // A single non-waking alarm is shared by all sizes and copies. No new
    // exact-alarm or notification permission is requested for the widget.
    private static void clock(Context c,long at){
        try{
            AlarmManager alarms=c.getSystemService(AlarmManager.class);
            Intent tick=new Intent(c,ScheduleWidget.class).setAction(TICK);
            if(at<=0){
                PendingIntent old=PendingIntent.getBroadcast(c,704,tick,
                        PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
                if(old!=null)alarms.cancel(old);
                return;
            }
            PendingIntent next=PendingIntent.getBroadcast(c,704,tick,FLAGS);
            if(android.os.Build.VERSION.SDK_INT<31||alarms.canScheduleExactAlarms()){
                try{alarms.setExact(AlarmManager.RTC,at,next);return;}
                catch(SecurityException revoked){/* Permission changed since the check. */}
            }
            alarms.set(AlarmManager.RTC,at,next);
        }catch(RuntimeException unavailable){/* The provider's update interval is the fallback. */}
    }
    @Override public void onReceive(Context c,Intent intent){
        String action=intent.getAction();
        if(REFRESH.equals(action)){
            Toast.makeText(c,refreshMessage(refresh(c)),Toast.LENGTH_SHORT).show();
            return;
        }
        if(PINNED.equals(action)||TICK.equals(action)||Intent.ACTION_BOOT_COMPLETED.equals(action)
                ||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)||Intent.ACTION_TIME_CHANGED.equals(action)
                ||Intent.ACTION_DATE_CHANGED.equals(action)||Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                ||"android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action)){
            refresh(c);return;
        }
        super.onReceive(c,intent);
    }
    @Override public void onDisabled(Context c){clock(c,0);}
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){refresh(c);}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,android.os.Bundle options){
        refresh(c);
    }
    private static String date(String f,long millis){
        SimpleDateFormat df=new SimpleDateFormat(f,Locale.SIMPLIFIED_CHINESE);df.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
        return df.format(new Date(millis));
    }
    // Only consider the next seven calendar days in school time. The same
    // data pass feeds all widget instances, including those resized in place.
    private static final class Week {
        final String[] dates=new String[7],labels=new String[7];
        final int[] count=new int[7];
        String time="",place="";
        boolean unreadable;
        long nextChange;
        Week(long now){
            java.time.LocalDate day=java.time.Instant.ofEpochMilli(now)
                .atZone(java.time.ZoneId.of("Asia/Shanghai")).toLocalDate();
            nextChange=day.plusDays(1).atStartOfDay(java.time.ZoneId.of("Asia/Shanghai")).toInstant().toEpochMilli();
            for(int i=0;i<dates.length;i++,day=day.plusDays(1)){
                dates[i]=day.toString();
                labels[i]="一二三四五六日".substring(day.getDayOfWeek().getValue()-1,day.getDayOfWeek().getValue());
            }
        }
        void count(String d){
            for(int i=0;i<dates.length;i++)if(dates[i].equals(d)){count[i]++;return;}
        }
        void boundary(long now,String day,String time){
            if(!dates[0].equals(day))return;
            long at=java.time.LocalDate.parse(day).atTime(java.time.LocalTime.parse(time))
                    .atZone(java.time.ZoneId.of("Asia/Shanghai")).toInstant().toEpochMilli();
            if(at>now)nextChange=Math.min(nextChange,at);
        }
        void bind(Context c,RemoteViews v,float font){
            v.removeAllViews(R.id.date_strip);
            for(int i=0;i<dates.length;i++){
                RemoteViews cell=new RemoteViews(c.getPackageName(),R.layout.widget_day);
                String num=String.valueOf(Integer.parseInt(dates[i].substring(8,10)));
                cell.setTextViewText(R.id.day_label,labels[i]);
                cell.setTextViewText(R.id.day_num,num);
                cell.setTextViewTextSize(R.id.day_num,android.util.TypedValue.COMPLEX_UNIT_DIP,13*Math.min(font,1.16f));
                cell.setTextViewTextSize(R.id.day_label,android.util.TypedValue.COMPLEX_UNIT_DIP,11*Math.min(font,1.25f));
                if(i==0){
                    cell.setInt(R.id.day_num,"setBackgroundResource",R.drawable.widget_day_mark);
                    cell.setTextColor(R.id.day_num,c.getColor(R.color.widget_start));
                }
                cell.setViewVisibility(R.id.day_mark,count[i]>0?android.view.View.VISIBLE:android.view.View.INVISIBLE);
                String spoken=(i==0?"今天，":"")+Integer.parseInt(dates[i].substring(5,7))+"月"+num+"日，周"+labels[i];
                cell.setContentDescription(R.id.day_cell,spoken+(count[i]>0?"，"+count[i]+" 项安排":""));
                v.addView(R.id.date_strip,cell);
            }
        }
    }
    static String[] upcoming(String source,long now){return upcoming(source,now,new Week(now));}
    private static String[] unreadable(long now,Week week){
        // Do not retain a partial lesson or its location on a larger widget.
        week.unreadable=true;week.time=week.place="";
        Arrays.fill(week.count,0);
        return new String[]{"莞课 · "+date("M月d日 E",now),"课表未载入","轻点打开莞课检查课表","",""};
    }
    private static String[] upcoming(String source,long now,Week week){
        if(source==null)return unreadable(now,week);
        String[] content={"莞课 · "+date("M月d日 E",now),"同步你的课表","轻点打开莞课，登录教务","常规作息","上午 08:30    下午 14:30    晚上 19:30"};
        if("".equals(source))return content;
        try{
            JSONArray entries=new JSONArray(source);
            String date=date("yyyy-MM-dd",now),time=date("HH:mm",now);
            content[1]=entries.length()==0?"还没有安排":"暂无后续安排";content[2]="轻点查看课表";
            boolean hasFirst=false,hasSecond=false;
            for(int i=0;i<entries.length();i++){
                JSONArray entry=entries.getJSONArray(i);
                String d=entry.getString(0),begin=entry.getString(1),end=entry.getString(2);
                if(date.compareTo(d)>0||date.equals(d)&&time.compareTo(end)>=0)continue;
                if(hasSecond&&d.compareTo(week.dates[6])>0)break;
                week.boundary(now,d,begin);week.boundary(now,d,end);
                week.count(d);
                if(hasSecond)continue;
                boolean live=d.equals(date)&&begin.compareTo(time)<=0;
                String when=d.equals(date)?"今天":d.equals(week.dates[1])?"明天":Integer.parseInt(d.substring(5,7))+"月"+Integer.parseInt(d.substring(8,10))+"日";
                if(hasFirst){
                    content[3]=(live?"同时 · ":"接着 · ")+entry.getString(3);
                    content[4]=when+"  "+begin+"–"+end+"   "+entry.getString(4);
                    hasSecond=true;
                    continue;
                }
                content[0]="莞课 · "+(live?"正在进行":when)+"  周"+entry.getString(5);
                content[3]="";content[4]="";
                content[1]=entry.getString(3);
                week.time=begin+"–"+end;
                week.place=entry.getString(4).trim();
                content[2]=week.time+"   "+week.place;
                hasFirst=true;
            }
        }catch(Exception e){return unreadable(now,week);}
        return content;
    }
    private static int draw(Context c,AppWidgetManager m,int[] ids){
        long now=System.currentTimeMillis();
        Week week=new Week(now);
        String[] text=upcoming(snapshot(c),now,week);
        clock(c,week.nextChange);
        int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
        Intent open=new Intent(c,MainActivity.class).putExtra("showNext",true).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent update=new Intent(c,ScheduleWidget.class).setAction(REFRESH);
        int sent=0;
        for(int id:ids)try{
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.schedule_widget);
            v.setTextViewText(R.id.tag,text[0]);v.setTextViewText(R.id.course_title,text[1]);v.setTextViewText(R.id.lesson_time,text[2]);
            android.os.Bundle opt=m.getAppWidgetOptions(id);
            boolean landscape=c.getResources().getConfiguration().orientation==android.content.res.Configuration.ORIENTATION_LANDSCAPE;
            int h=opt.getInt(landscape?AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT:AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            int w=opt.getInt(landscape?AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH:AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            float font=Math.max(1,c.getResources().getConfiguration().fontScale);
            boolean tall=h>=Math.max(174,68+106*font)&&!text[3].isEmpty();
            boolean strip=w>=222&&h>=(tall?249:184)+(font-1)*(tall?114:62);
            v.setViewVisibility(R.id.date_group,strip?android.view.View.VISIBLE:android.view.View.GONE);
            if(strip)week.bind(c,v,font);
            boolean featured=!tall&&!week.time.isEmpty()&&h>=(strip?231:157)+(font-1)*76;
            v.setViewVisibility(R.id.featured_info,featured?android.view.View.VISIBLE:android.view.View.GONE);
            v.setViewVisibility(R.id.lesson_time,featured?android.view.View.GONE:android.view.View.VISIBLE);
            if(featured){
                v.setTextViewText(R.id.detail_time,week.time);
                v.setTextViewText(R.id.detail_place,week.place.isEmpty()?"地点待定":week.place);
            }
            // Respect the system text scale until the time would fall outside
            // the launcher-provided height. The header always stays at the top.
            boolean compact=h<=0||h<58+58*font;
            float fit=Math.min(font,Math.max(1,(h-53f)/(compact?39:46)));
            int dip=android.util.TypedValue.COMPLEX_UNIT_DIP;
            if(w>0&&w<245*font)v.setTextViewText(R.id.tag,text[0].replace("莞课 · ",""));
            v.setTextViewTextSize(R.id.tag,dip,13*Math.min(1.35f,fit));
            v.setTextViewTextSize(R.id.course_title,dip,(compact?17:strip&&!tall&&h>=214?23:20)*fit);
            v.setTextViewTextSize(R.id.lesson_time,dip,(compact?12:14)*fit);
            v.setViewVisibility(R.id.after_group,tall?android.view.View.VISIBLE:android.view.View.GONE);
            if(tall){v.setTextViewText(R.id.after_title,text[3]);v.setTextViewText(R.id.after_time,text[4]);}
            v.setOnClickPendingIntent(R.id.tile,PendingIntent.getActivity(c,701,open,flags));
            v.setOnClickPendingIntent(R.id.refresh,PendingIntent.getBroadcast(c,702,update,flags));
            m.updateAppWidget(id,v);sent++;
        }catch(RuntimeException removed){/* A disappearing instance must not stop other copies. */}
        return !week.unreadable&&sent==ids.length?sent:-1;
    }
}
