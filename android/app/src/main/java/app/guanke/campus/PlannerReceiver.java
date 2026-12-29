package app.guanke.campus;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import android.net.Uri;
import org.json.*;
import java.util.concurrent.*;

/** Only the next class needs a system alarm. Rebuild the queue on replace,
 * reboot or clock changes. The queue is private and has no login credentials. */
public final class PlannerReceiver extends BroadcastReceiver {
    private static final String CHANNEL="class-start-v1",PREFS="class-clock",ROWS="pending";
    private static final String RING="app.guanke.campus.CLASS_TIME";
    private static final int ACCESS=917;
    private static final ExecutorService serial=Executors.newSingleThreadExecutor();
    private static NotificationManager manager(Context c){return c.getSystemService(NotificationManager.class);}
    private static boolean permitted(Context c){
        if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED)return false;
        NotificationChannel channel=manager(c).getNotificationChannel(CHANNEL);
        return manager(c).areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    private static void channel(Context c){
        NotificationChannel type=new NotificationChannel(CHANNEL,"上课与考试提醒",NotificationManager.IMPORTANCE_HIGH);
        type.setDescription("当前学期的课程时间和教室");
        type.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager(c).createNotificationChannel(type);
    }
    private static boolean precise(Context c){
        return Build.VERSION.SDK_INT<31||c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    private static PendingIntent ring(Context c){
        return PendingIntent.getBroadcast(c,709,new Intent(c,PlannerReceiver.class).setAction(RING),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private static boolean notify(Context c,String title,String body,int id,long start){
        if(!permitted(c))return false;
        channel(c);
        try{
            Intent launch=new Intent(c,MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent open=PendingIntent.getActivity(c,714,launch,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification visible=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.gk_bell)
                .setContentTitle("i莞大").setContentText("有一条日程提醒").build();
            Notification.Builder n=new Notification.Builder(c,CHANNEL).setContentTitle(title).setContentText(body)
                .setSmallIcon(R.drawable.gk_bell).setContentIntent(open).setAutoCancel(true)
                .setColor(0xff145cbe).setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(visible)
                .setStyle(new Notification.BigTextStyle().bigText(body));
            if(start>0)n.setTimeoutAfter(Math.max(60000,start-System.currentTimeMillis()+600000));
            manager(c).notify(id,n.build());return true;
        }catch(RuntimeException denied){return false;}
    }
    private static JSONObject result(String type){
        JSONObject out=new JSONObject();try{out.put("type",type);}catch(JSONException impossible){}
        return out;
    }
    static void permissions(MainActivity host,boolean request){
        JSONObject v=result("permission");
        boolean ok=permitted(host);
        boolean rejected=host.getSharedPreferences(PREFS,0).getBoolean("asked",false);
        try{v.put("request",request).put("enabled",ok).put("denied",!ok&&rejected).put("precise",precise(host));}
        catch(JSONException impossible){}
        host.plannerResult(v);
    }
    static void permissionResult(MainActivity host,int requestCode){
        if(requestCode==ACCESS)permissions(host,true);
    }
    static void command(MainActivity host,JSONObject cmd){
        String op=cmd.optString("op");
        switch(op){
            case "holidays":HolidaySource.read(host,cmd.optInt("year"),cmd.optInt("ticket"));break;
            case "status":permissions(host,false);break;
            case "request":
                channel(host);
                host.getSharedPreferences(PREFS,0).edit().putBoolean("asked",true).apply();
                if(Build.VERSION.SDK_INT>=33&&host.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED){
                    try{host.requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},ACCESS);return;}
                    catch(RuntimeException ignored){}
                }
                permissions(host,true);break;
            case "settings":case "exact":
                try{
                    Intent page;
                    if(op.equals("exact")&&Build.VERSION.SDK_INT>=31)
                        page=new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+host.getPackageName()));
                    else page=new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,host.getPackageName());
                    host.startActivity(page);
                }catch(RuntimeException ignored){
                    try{host.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+host.getPackageName())));}
                    catch(RuntimeException unavailable){host.note("请在系统设置中打开i莞大的通知权限。");}
                }
                break;
            case "preview":
                JSONObject v=result("preview");
                try{v.put("ok",notify(host,"i莞大 · 测试提醒","可以收到本机通知。这条通知不会修改课表。",700,0));}
                catch(JSONException ignored){}host.plannerResult(v);
                break;
            case "replace":case "cancel":
                JSONArray rows=op.equals("cancel")?new JSONArray():cmd.optJSONArray("rows");
                if(rows==null||rows.length()>900)return;
                int id=cmd.optInt("id");
                Context context=host.getApplicationContext();
                serial.execute(()->{
                    JSONObject reply=schedule(context,rows,false);
                    try{reply.put("id",id);}catch(JSONException impossible){}
                    host.plannerResult(reply);
                });break;
        }
    }
    private static JSONObject schedule(Context c,JSONArray input,boolean fire){
        JSONObject reply=result("scheduled");
        try{
            SharedPreferences store=c.getSharedPreferences(PREFS,0);
            JSONArray source=input==null?new JSONArray(store.getString(ROWS,"[]")):input;
            JSONArray future=new JSONArray();
            long now=System.currentTimeMillis(),next=0,previous=0;
            boolean enabled=permitted(c);
            if(enabled)for(int i=0;i<source.length();i++){
                JSONObject r=source.optJSONObject(i);if(r==null)continue;
                long at=r.optLong("at"),start=r.optLong("start");
                String title=r.optString("title"),description=r.optString("body");
                if(at<=previous||start<at||start-at>86400000L||at>now+3660L*86400000||title.isEmpty()||title.length()>180||description.length()>336)continue;
                previous=at;
                if(at>now){
                    if(next==0)next=at;
                    future.put(new JSONObject().put("at",at).put("start",start).put("title",title).put("body",description));
                }else if(fire&&now<=start+120000){
                    notify(c,title,description,(int)(at/60000),start);
                }
            }
            AlarmManager alarms=c.getSystemService(AlarmManager.class);
            PendingIntent intent=ring(c);
            alarms.cancel(intent);
            boolean written=future.length()==0?store.edit().remove(ROWS).commit():store.edit().putString(ROWS,future.toString()).commit();
            boolean exact=precise(c);
            if(next>0&&written){
                if(exact){
                    try{alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,intent);}
                    catch(SecurityException revoked){exact=false;}
                }
                if(!exact)alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,intent);
            }
            reply.put("count",future.length()).put("next",next).put("precise",exact).put("error",!written||(!enabled&&source.length()>0));
        }catch(Exception e){try{reply.put("error",true);}catch(JSONException ignored){}}
        return reply;
    }
    @Override public void onReceive(Context context,Intent intent){
        String action=intent.getAction();
        if(!RING.equals(action)&&!Intent.ACTION_BOOT_COMPLETED.equals(action)&&!Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)&&
            !Intent.ACTION_TIME_CHANGED.equals(action)&&!Intent.ACTION_TIMEZONE_CHANGED.equals(action)&&
            !"android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action))return;
        if(!RING.equals(action)&&!context.getSharedPreferences(PREFS,0).contains(ROWS))return;
        PendingResult finish=goAsync();Context app=context.getApplicationContext();
        serial.execute(()->{try{schedule(app,null,true);}finally{finish.finish();}});
    }
}
