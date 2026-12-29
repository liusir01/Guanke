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
    private static final String RETRY="app.guanke.campus.WIDGET_RETRY";
    private static final int FLAGS=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    // The receiver and the foreground view run on the main thread. Use a
    // distinct callback per attempt, including a late result after a retry.
    private static long pinResponses;
    private static long pinAttempt;
    private static java.lang.ref.WeakReference<Runnable> pinObserver;
    static long pinResponses(){return pinResponses;}
    static long pinAttempt(){return pinAttempt;}
    static void watch(Runnable observer){pinObserver=new java.lang.ref.WeakReference<>(observer);}
    static void unwatch(Runnable observer){
        if(pinObserver!=null&&pinObserver.get()==observer)pinObserver=null;
    }
    private static void changed(){
        Runnable observer=pinObserver==null?null:pinObserver.get();
        if(observer!=null)observer.run();
    }
    private static void pinned(Intent intent){
        long id=intent.getLongExtra("pinAttempt",0);
        if(id>0&&id==pinAttempt)pinResponses=id;
        changed();
    }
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
    // Both the panel and the provider can see partial lists during binding.
    // Keep the original arrays immutable so a later read cannot alter a baseline.
    static int[] mergeIds(int[] known,int[] ids){
        if(known==null)return ids;
        if(ids==null||!added(known,ids))return known;
        if(!added(ids,known))return ids;
        int[] merged=Arrays.copyOf(known,known.length+ids.length);
        int count=known.length;
        for(int id:ids){
            boolean found=false;
            for(int old:known)if(old==id){found=true;break;}
            if(!found&&id>0)merged[count++]=id;
        }
        return Arrays.copyOf(merged,count);
    }
    enum Pin { SENT, UNSUPPORTED, REJECTED, RESTRICTED, LOCKED, UNAVAILABLE }
    // A capability probe is advisory. Always try the public API once on an
    // explicit foreground tap, even if the previous probe failed on this ROM.
    static Pin requestPin(Context c){return requestPin(c,false);}
    static Pin requestPin(Context c,boolean minimal){
        try{
            AppWidgetManager manager=AppWidgetManager.getInstance(c);
            if(manager==null)return Pin.UNAVAILABLE;
            // The callback does not need mutable extras. Read the authoritative
            // instance IDs from the system, including any added manually.
            pinAttempt=Math.max(pinAttempt+1,android.os.SystemClock.elapsedRealtime());
            PendingIntent result=PendingIntent.getBroadcast(c,703,new Intent(c,ScheduleWidget.class)
                    .setData(android.net.Uri.fromParts("widget-pin",Long.toString(pinAttempt),null))
                    .putExtra("pinAttempt",pinAttempt)
                    .setAction(PINNED),FLAGS);
            android.os.Bundle extras=null;
            if(!minimal){
                extras=new android.os.Bundle();
                extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW,
                        new RemoteViews(c.getPackageName(),R.layout.widget_preview));
            }
            if(manager.requestPinAppWidget(new ComponentName(c,ScheduleWidget.class),extras,result))return Pin.SENT;
            return supported(c)?Pin.REJECTED:Pin.UNSUPPORTED;
        }catch(SecurityException denied){return Pin.RESTRICTED;}
        catch(IllegalStateException notReady){return Pin.LOCKED;}
        catch(RuntimeException unavailable){return Pin.UNAVAILABLE;}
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
    static int refresh(Context c){return refresh(c,0,false,true);}
    // The provider can receive concrete bindings before the launcher lists them.
    // Only the first list refresh after delivery gets this extra retry.
    private static int[] pendingBindings;
    private static void retryRefresh(Context c){
        refresh(c,0,false,false);
        // The launcher may finally list an ID after the pin timeout. Notify
        // the still-open panel, never issue another system pin request.
        changed();
    }
    private static int refresh(Context c,int clicked,boolean expectWidget,boolean allowRetry){
        int[] ids=installed(c);
        boolean missing=added(ids,pendingBindings);
        pendingBindings=null;
        // The refresh button belongs to a particular copy, even if the
        // launcher's list has not caught up with a new binding yet.
        if(clicked>0&&(ids==null||added(ids,new int[]{clicked}))){
            ids=ids==null?new int[1]:Arrays.copyOf(ids,ids.length+1);
            ids[ids.length-1]=clicked;
        }
        if(ids==null||ids.length==0&&(expectWidget||missing)){
            if(allowRetry)retry(c,true);
            return -1;
        }
        // Only onDisabled confirms the last instance was removed. A transient
        // empty result must not cancel a boundary already scheduled by draw().
        if(ids.length==0)return 0;
        if(missing&&allowRetry)retry(c,true);
        return deliver(c,null,ids,allowRetry);
    }
    private static int deliver(Context c,AppWidgetManager m,int[] ids,boolean allowRetry){
        int result;
        try{result=draw(c,m==null?AppWidgetManager.getInstance(c):m,ids);}
        catch(RuntimeException unavailable){result=-1;}
        if(result<0&&allowRetry&&snapshot(c)!=null)retry(c,true);
        return result;
    }
    static String refreshMessage(int result){
        if(result<0)return "未能刷新全部组件，请打开 i莞大 检查本机课表";
        if(result==0)return "还没有桌面组件，请先添加";
        return "已向桌面发送 "+result+" 个组件的本机课表";
    }
    // A single coalesced, non-waking retry for transient service/binding
    // failures. It cannot reschedule itself or replace a class boundary.
    private static void retry(Context c,boolean schedule){
        try{
            AlarmManager alarms=c.getSystemService(AlarmManager.class);
            PendingIntent intent=PendingIntent.getBroadcast(c,705,new Intent(c,ScheduleWidget.class).setAction(RETRY),
                schedule?FLAGS:PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
            if(schedule)alarms.set(AlarmManager.RTC,System.currentTimeMillis()+15000,intent);
            else if(intent!=null)alarms.cancel(intent);
        }catch(RuntimeException unavailable){/* Periodic provider update remains enabled. */}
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
            try{
                if(android.os.Build.VERSION.SDK_INT<31||alarms.canScheduleExactAlarms()){
                    alarms.setExact(AlarmManager.RTC,at,next);return;
                }
            }catch(RuntimeException unavailable){/* The permission check can fail too. */}
            try{alarms.setWindow(AlarmManager.RTC,at,10*60_000L,next);return;}
            catch(RuntimeException unavailable){/* Use the system's default window. */}
            alarms.set(AlarmManager.RTC,at,next);
        }catch(RuntimeException unavailable){/* The provider's update interval is the fallback. */}
    }
    @Override public void onReceive(Context c,Intent intent){
        String action=intent.getAction();
        if(REFRESH.equals(action)){
            int id=intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,0);
            Toast.makeText(c,refreshMessage(refresh(c,id,true,true)),Toast.LENGTH_SHORT).show();
            return;
        }
        if(PINNED.equals(action))pinned(intent);
        if(RETRY.equals(action)){retryRefresh(c);return;}
        if(PINNED.equals(action)||TICK.equals(action)||Intent.ACTION_BOOT_COMPLETED.equals(action)
                ||Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)||Intent.ACTION_TIME_CHANGED.equals(action)
                ||Intent.ACTION_DATE_CHANGED.equals(action)||Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                ||"android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action)){
            refresh(c,0,PINNED.equals(action)||TICK.equals(action),true);return;
        }
        super.onReceive(c,intent);
    }
    @Override public void onDisabled(Context c){pendingBindings=null;clock(c,0);retry(c,false);}
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){
        if(ids!=null&&ids.length>0){
            pendingBindings=mergeIds(pendingBindings,ids);
            deliver(c,m,ids,true);
        }
        else refresh(c,0,true,true);
        changed();
    }
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,android.os.Bundle options){
        pendingBindings=mergeIds(pendingBindings,new int[]{id});
        deliver(c,m,new int[]{id},true);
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
        return new String[]{"i莞大 · "+date("M月d日 E",now),"课表未载入","轻点打开 i莞大 检查课表","",""};
    }
    private static String[] upcoming(String source,long now,Week week){
        if(source==null)return unreadable(now,week);
        String[] content={"i莞大 · "+date("M月d日 E",now),"同步你的课表","轻点打开 i莞大，登录教务","常规作息","上午 08:30    下午 14:30    晚上 19:30"};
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
                content[0]="i莞大 · "+(live?"正在进行":when)+"  周"+entry.getString(5);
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
        int sent=0;
        for(int id:ids)try{
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.schedule_widget);
            v.setTextViewText(R.id.tag,text[0]);v.setTextViewText(R.id.course_title,text[1]);v.setTextViewText(R.id.lesson_time,text[2]);
            android.os.Bundle opt;
            try{opt=m.getAppWidgetOptions(id);}
            catch(RuntimeException unavailable){opt=null;}
            if(opt==null)opt=new android.os.Bundle();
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
            if(w>0&&w<245*font)v.setTextViewText(R.id.tag,text[0].replace("i莞大 · ",""));
            v.setTextViewTextSize(R.id.tag,dip,13*Math.min(1.35f,fit));
            v.setTextViewTextSize(R.id.course_title,dip,(compact?17:strip&&!tall&&h>=214?23:20)*fit);
            v.setTextViewTextSize(R.id.lesson_time,dip,(compact?12:14)*fit);
            v.setViewVisibility(R.id.after_group,tall?android.view.View.VISIBLE:android.view.View.GONE);
            if(tall){v.setTextViewText(R.id.after_title,text[3]);v.setTextViewText(R.id.after_time,text[4]);}
            v.setOnClickPendingIntent(R.id.tile,PendingIntent.getActivity(c,701,open,flags));
            Intent update=new Intent(c,ScheduleWidget.class).setAction(REFRESH)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
            v.setOnClickPendingIntent(R.id.refresh,PendingIntent.getBroadcast(c,id,update,flags));
            m.updateAppWidget(id,v);sent++;
        }catch(RuntimeException removed){/* A disappearing instance must not stop other copies. */}
        return !week.unreadable&&sent==ids.length?sent:-1;
    }
}
