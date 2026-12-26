package app.guanke.campus;

import android.animation.ValueAnimator;
import android.app.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.Build;
import android.text.*;
import android.util.TypedValue;
import android.view.*;
import android.view.inputmethod.*;
import android.view.animation.*;
import android.view.animation.Interpolator;
import android.widget.*;
import org.json.*;
import java.util.*;
import static android.view.ViewGroup.LayoutParams.*;

/** Native Android views for the timetable, navigation, queries and editors.
 * Only typed data and allowlisted actions cross the local model boundary. */
final class NativeUI extends FrameLayout {
    final MainActivity host;
    final float density;
    final int[] accents={0xff367bf5,0xff079d83,0xffed793a,0xff8763e9,0xffe35580,0xff008cb1,0xff599124,0xffae7511};
    final int[] washes={0xffdfebff,0xffdaf5ec,0xffffead7,0xffece5ff,0xffffe2ec,0xffd9f3ff,0xffe5f4d4,0xffffefc6};
    final String[] tabs={"table","agenda","school","me"};
    final Interpolator settle=new PathInterpolator(.18f,.82f,.22f,1);
    final Interpolator smooth=new PathInterpolator(.2f,.8f,.25f,1);
    final GlassBar bar;
    final FrameLayout pageHost;
    private JSONObject last;
    private View content,mask,sheet;
    private LinearLayout body;
    private ScrollView mainScroll,sheetScroll;
    private String active="",signature="",panelKey="",panelSignature="";
    private boolean dark=false,destroyed=false;
    private View waiting,toaster;
    int ink,muted,blue,card,edge,fieldBg,canvasBg;
    private long stamp;
    NativeUI(MainActivity activity){
        super(activity);host=activity;density=getResources().getDisplayMetrics().density;
        colors((getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES);
        setClipChildren(true);setFocusable(true);setFocusableInTouchMode(true);
        pageHost=new FrameLayout(host);addView(pageHost,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout loading=column();loading.setGravity(Gravity.CENTER);
        ImageView image=new ImageView(host);image.setImageResource(R.mipmap.ic_launcher);
        loading.addView(image,new LinearLayout.LayoutParams(dp(70),dp(70)));
        loading.addView(label("莞课",22,ink,true,Gravity.CENTER),lp(-1,dp(64)));
        waiting=loading;addView(loading,new FrameLayout.LayoutParams(-1,-1));
        bar=new GlassBar(this);bar.setVisibility(GONE);
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(-1,dp(80),Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        p.setMargins(dp(9),0,dp(9),dp(3));addView(bar,p);
        postDelayed(()->{if(last==null&&!destroyed){
            TextView retry=label("重新载入本机课表",16,blue,true,Gravity.CENTER);
            retry.setOnClickListener(v->host.reloadLocal());loading.addView(retry,lp(-1,dp(50)));
        }},10000);
    }
    void colors(boolean night){
        dark=night;ink=night?0xffeff4ff:0xff1d3048;muted=night?0xffabbdd7:0xff66758b;
        card=night?0xcf20324b:0xbfffffff;edge=night?0x32ffffff:0xe3ffffff;
        fieldBg=night?0xaa293c58:0x99edf4ff;blue=night?0xff8bbcff:0xff136bf3;
        canvasBg=night?0xff0c1526:0xfff1f6fe;
        setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,night?
          new int[]{0xff112a42,0xff1c1935,0xff0b2731,0xff111426}:
          new int[]{0xffe0f0ff,0xfff0ecff,0xffe1f6f6,0xfff7eff9}));
    }
    int tint(int i){return accents[Math.floorMod(i,8)];}
    int pale(int i){return dark?mix(0xff192840,tint(i),.27f):washes[Math.floorMod(i,8)];}
    int front(int i){return dark?mix(tint(i),Color.WHITE,.6f):mix(tint(i),0xff091b35,.38f);}
    static int mix(int a,int b,float t){
        return Color.rgb(Math.round(Color.red(a)*(1-t)+Color.red(b)*t),Math.round(Color.green(a)*(1-t)+Color.green(b)*t),Math.round(Color.blue(a)*(1-t)+Color.blue(b)*t));
    }
    static int alpha(int color,int a){return(color&0xffffff)|(a<<24);}
    int dp(float v){return Math.round(density*v);}
    GradientDrawable round(int color,float radius,int stroke){
        GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));
        if(stroke!=0)g.setStroke(Math.max(1,dp(.7f)),stroke);return g;
    }
    void surface(View v,float radius){v.setBackground(round(card,radius,edge));}
    TextView label(String s,float size,int color,boolean bold,int gravity){
        TextView v=new TextView(host);v.setText(s);v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP,size);v.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));
        v.setIncludeFontPadding(false);v.setGravity(gravity);v.setLineSpacing(0,1.09f);return v;
    }
    TextView bounded(String s,float size,int color,boolean bold,int lines){
        TextView t=label(s,size,color,bold,Gravity.START|Gravity.CENTER_VERTICAL);
        t.setMaxLines(lines);t.setEllipsize(TextUtils.TruncateAt.END);return t;
    }
    LinearLayout column(){LinearLayout v=new LinearLayout(host);v.setOrientation(LinearLayout.VERTICAL);return v;}
    LinearLayout row(){LinearLayout v=new LinearLayout(host);v.setOrientation(LinearLayout.HORIZONTAL);v.setGravity(Gravity.CENTER_VERTICAL);return v;}
    LinearLayout.LayoutParams lp(int width,int height){return new LinearLayout.LayoutParams(width,height);}
    LinearLayout.LayoutParams flex(int h){return new LinearLayout.LayoutParams(0,h,1);}
    void place(LinearLayout parent,View v,int top){
        LinearLayout.LayoutParams p=lp(-1,-2);p.topMargin=dp(top);parent.addView(v,p);
    }
    void pad(View v,int h,int vertical){v.setPadding(dp(h),dp(vertical),dp(h),dp(vertical));}
    boolean night(){return dark;}
    boolean motion(){return ValueAnimator.areAnimatorsEnabled();}
    void send(String action){if(!destroyed&&action!=null&&!action.isEmpty())host.event("do",action,"");}
    void field(int id,String value){if(!destroyed)host.event("field",Integer.toString(id),value);}
    void tap(View v,String action){
        if(action==null||action.isEmpty())return;
        v.setOnClickListener(view->send(action));
        v.setFocusable(true);
        v.setOnTouchListener((view,e)->{
            int type=e.getActionMasked();
            if(motion()&&(type==MotionEvent.ACTION_DOWN||type==MotionEvent.ACTION_UP||type==MotionEvent.ACTION_CANCEL)){
                boolean down=type==MotionEvent.ACTION_DOWN;
                float scale=down?.962f:1f;
                view.animate().scaleX(scale).scaleY(scale).setDuration(down?84:235).setInterpolator(down?smooth:new OvershootInterpolator(.85f)).start();
            }
            return false;
        });
    }
    TextView pill(String title,String code,boolean primary){
        TextView b=label(title,14,primary?Color.WHITE:blue,true,Gravity.CENTER);
        b.setMaxLines(2);b.setEllipsize(TextUtils.TruncateAt.END);b.setMinHeight(dp(42));pad(b,13,8);
        b.setBackground(round(primary?0xff1e73f8:card,23,primary?0:edge));tap(b,code);return b;
    }
    View titleBlock(String title,String note,float size){
        LinearLayout v=column();v.setGravity(Gravity.CENTER_VERTICAL);
        v.addView(bounded(title,size,ink,true,2),lp(-1,-2));
        if(!note.isEmpty()){TextView sub=bounded(note,12,muted,false,3);place(v,sub,5);}
        return v;
    }
    private void animateIn(View v,int dx,int dy,float scale,int duration){
        if(!motion())return;
        v.setTranslationX(dp(dx));v.setTranslationY(dp(dy));v.setAlpha(.24f);
        v.setScaleX(scale);v.setScaleY(scale);
        v.animate().translationX(0).translationY(0).scaleX(1f).scaleY(1f).alpha(1f).setDuration(duration).setInterpolator(settle).start();
    }
    void apply(JSONObject model){
        if(destroyed)return;
        last=model;
        if(getWidth()==0){post(()->{if(last==model&&getWidth()>0)apply(model);});return;}
        if(waiting!=null){removeView(waiting);waiting=null;}
        boolean changedTheme=dark!=model.optBoolean("dark");
        if(changedTheme)colors(!dark);
        String tab=model.optString("tab","table");
        JSONObject modal=model.optJSONObject("modal");
        String id=tab+"|"+model.optString("title")+"|"+model.optString("sub")+"|"+model.optString("week")+"|"+model.optString("rows");
        if(!id.equals(signature)||changedTheme){
            int prev=Arrays.asList(tabs).indexOf(active),now=Arrays.asList(tabs).indexOf(tab);
            boolean turn=!active.isEmpty()&&!active.equals(tab);
            int y=mainScroll!=null&&!turn?mainScroll.getScrollY():0;
            View old=content;active=tab;signature=id;
            content=mainPage(model);bar.choose(Math.max(now,0),dark);
            if(old!=null){
                old.animate().cancel();
                if(turn&&motion()){
                    old.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
                    old.animate().alpha(0).translationX(dp(prev<now?-25:25)).setInterpolator(smooth).setDuration(145)
                         .withEndAction(()->pageHost.removeView(old)).start();
                }else pageHost.removeView(old);
            }
            FrameLayout.LayoutParams param=new FrameLayout.LayoutParams(Math.min(getWidth(),dp(1030)),-1,Gravity.TOP|Gravity.CENTER_HORIZONTAL);
            pageHost.addView(content,param);
            if(y>0){ScrollView saved=mainScroll;saved.post(()->saved.scrollTo(0,y));}
            if(turn||old==null)animateIn(content,turn?(prev<now?38:-38):0,turn?0:13,.989f,300);
            bar.requestSample();
        }
        pageHost.setImportantForAccessibility(modal==null?IMPORTANT_FOR_ACCESSIBILITY_AUTO:IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        if(modal==null)hidePanel();else showPanel(modal,changedTheme);
        String notice=model.optString("toast");
        if(!notice.isEmpty())notice(notice);
    }
    private View mainPage(JSONObject model){
        LinearLayout outer=column();String tab=model.optString("tab");int inset=dp(getWidth()>dp(680)?22:15);
        JSONObject wk=model.optJSONObject("week");
        LinearLayout top=row();top.setPadding(inset,dp(8),inset,dp(4));
        String title=model.optString("title");
        View lead=titleBlock(title+(wk==null?"":"  ⌄"),model.optString("sub"),wk==null?25:21);
        if(wk!=null)tap(lead,"weeks");
        top.addView(lead,flex(dp(54)));
        if(wk!=null){
            if(wk.optBoolean("canToday")&&getWidth()>dp(365)){TextView today=pill("今","today",false);today.setContentDescription("回到今天");top.addView(today,lp(dp(41),dp(42)));}
            LinearLayout mode=row();surface(mode,24);mode.setPadding(dp(3),dp(3),dp(3),dp(3));
            for(String v:new String[]{"周","日"}){
                boolean daily="日".equals(v),chosen=wk.optBoolean("daily")==daily;
                TextView b=label(v,14,chosen?blue:muted,chosen,Gravity.CENTER);
                if(chosen)b.setBackground(round(dark?0xff3c506d:0xffffffff,20,edge));
                b.setSelected(chosen);b.setContentDescription(daily?"日课表":"周课表");
                tap(b,daily?"view:day":"view:week");mode.addView(b,lp(dp(38),dp(36)));
            }
            addSpace(top,mode,7);
            TextView sync=pill(wk.optBoolean("busy")?"同步中":"同步","syncMain",false);
            sync.setContentDescription(wk.optBoolean("busy")?"查看同步进度":"手动同步课表和调停课");
            addSpace(top,sync,6);
            TextView more=pill("•••","tableMenu",false);pad(more,8,8);more.setMinWidth(dp(41));more.setContentDescription("更多课表操作");addSpace(top,more,6);
        }else{
            TextView b=pill(tab.equals("school")?"学校原站":tab.equals("agenda")?"＋ 添加":"外观",model.optString("action"),false);top.addView(b);
        }
        outer.addView(top,lp(-1,-2));
        mainScroll=new ScrollView(host);mainScroll.setOverScrollMode(OVER_SCROLL_IF_CONTENT_SCROLLS);mainScroll.setVerticalScrollBarEnabled(false);
        mainScroll.setClipToPadding(false);mainScroll.setOnScrollChangeListener((v,x,y,px,py)->bar.requestSample());
        LinearLayout page=column();int gutter=wk!=null?dp(7):inset;
        page.setPadding(gutter,dp(3),gutter,dp(112));
        if(wk!=null){
            JSONObject cur=wk.optJSONArray("boards").optJSONObject(1);
            if(wk.optBoolean("demo")||wk.optBoolean("problem")||wk.optBoolean("busy")){
                LinearLayout intro=row();surface(intro,18);pad(intro,12,9);
                boolean demo=wk.optBoolean("demo");
                String summary=demo?"示例课表":wk.optBoolean("busy")?"正在同步":"查看同步状态";
                intro.addView(titleBlock(summary,demo?"登录后点同步获取课程":wk.optString("stamp"),14),flex(-2));
                intro.addView(pill(demo&&!wk.optBoolean("busy")?"登录教务":"查看",demo?"syncMain":"syncPanel",true));
                place(page,intro,4);
            }
            if(wk.optBoolean("overview")&&wk.optJSONObject("next")!=null)place(page,makeRow(wk.optJSONObject("next")),5);
            if(!cur.optString("change").isEmpty()){
                TextView b=bounded("  "+cur.optString("change")+"   ›",13,front(2),true,1);pad(b,8,8);
                b.setBackground(round(pale(2),17,edge));tap(b,"changes");place(page,b,5);
            }
            WeekPager pager=new WeekPager(this,wk);place(page,pager,4);
        }
        addRows(page,model.optJSONArray("rows"));
        mainScroll.addView(page,new ScrollView.LayoutParams(-1,-2));outer.addView(mainScroll,new LinearLayout.LayoutParams(-1,0,1));
        return outer;
    }
    void addSpace(LinearLayout parent,View child,int space){
        LinearLayout.LayoutParams p=lp(-2,-2);p.leftMargin=dp(space);parent.addView(child,p);
    }

    void addRows(LinearLayout layout,JSONArray rows){
        if(rows==null)return;
        for(int i=0;i<rows.length();i++){
            JSONObject r=rows.optJSONObject(i);if(r==null)continue;
            View v=makeRow(r);if(v==null)continue;
            place(layout,v,r.optString("type").equals("heading")?18:8);
        }
    }
    View makeRow(JSONObject data){
        String type=data.optString("type"),title=data.optString("title"),sub=data.optString("sub"),action=data.optString("action"),value=data.optString("value");
        int tone=data.optInt("tone",0);
        switch(type){
            case "field":return input(data);
            case "tiles":case "tools":case "picks":case "stats":case "strip":return choices(data);
            case "primary":{TextView b=pill(title,action,true);b.setMinHeight(dp(49));return b;}
            case "danger":{TextView b=pill(title,action,false);b.setTextColor(dark?0xffffa19c:0xffc22d42);return b;}
            case "heading":{TextView h=bounded(title,16,ink,true,3);pad(h,5,3);return h;}
            case "warning":case "note":{
                if(title.isEmpty()&&sub.isEmpty())return null;
                boolean alarm=type.equals("warning");boolean small=title.length()>41;
                TextView t=label(title+(sub.isEmpty()?"":"\n"+sub),small?13:14,alarm?front(2):small?muted:ink,false,Gravity.START);
                t.setLineSpacing(dp(3),1);pad(t,10,7);if(alarm)t.setBackground(round(pale(2),14,0));
                return t;
            }
            case "loading":{
                LinearLayout l=row();pad(l,10,14);l.addView(new ProgressBar(host),lp(dp(26),dp(26)));
                TextView text=label(title,14,blue,false,Gravity.START);pad(text,12,3);l.addView(text,flex(-2));return l;
            }
            case "meter":return meter(data.optDouble("progress"),tone);
            default:break;
        }
        LinearLayout wrapper=column();surface(wrapper,19);pad(wrapper,15,13);
        LinearLayout line=row();wrapper.addView(line,lp(-1,-2));
        boolean grade=type.equals("grade"),part=type.equals("part"),metric=type.equals("metric");
        if(grade){
            CheckBox b=new CheckBox(host);b.setChecked(data.optBoolean("on"));b.setContentDescription("绩点试算计入"+title);
            b.setButtonTintList(android.content.res.ColorStateList.valueOf(blue));
            b.setOnCheckedChangeListener((v,c)->field(data.optInt("id"),c?"1":"0"));line.addView(b,lp(dp(39),dp(44)));
        }else if(!part&&!metric){
            View stripe=new View(host);stripe.setBackground(round(tint(tone),4,0));
            LinearLayout.LayoutParams p=lp(dp(4),dp(sub.isEmpty()?15:31));p.rightMargin=dp(12);line.addView(stripe,p);
        }
        line.addView(titleBlock(title,sub,metric?17:15),flex(-2));
        if(!value.isEmpty()){
            TextView t=bounded(value,grade||metric||part?19:13,blue,true,2);t.setMaxWidth(dp(106));addSpace(line,t,6);
        }
        if(!action.isEmpty()&&!part){
            TextView arrow=label("›",22,muted,false,Gravity.CENTER);
            addSpace(line,arrow,8);
        }
        if(part&&data.optDouble("progress",-1)>=0)place(wrapper,meter(data.optDouble("progress"),3),11);
        wrapper.setMinimumHeight(dp(49));tap(wrapper,action);return wrapper;
    }
    View meter(double progress,int tone){
        FrameLayout l=new FrameLayout(host);l.setBackground(round(fieldBg,5,0));
        View fill=new View(host);fill.setBackground(round(tint(tone),5,0));
        l.addView(fill,new FrameLayout.LayoutParams(-1,dp(6)));fill.setPivotX(0f);
        float to=(float)Math.max(0,Math.min(1,progress));
        if(motion()){fill.setScaleX(0);fill.animate().scaleX(to).setDuration(340).setInterpolator(settle).start();}else fill.setScaleX(to);
        return l;
    }
    View choices(JSONObject data){
        JSONArray choices=data.optJSONArray("choices");if(choices==null||choices.length()==0)return null;
        String type=data.optString("type");boolean large=type.equals("tiles"),tiny=type.equals("tools"),stats=type.equals("stats"),picks=type.equals("picks");
        int width=getWidth();
        int columns=large?(width>=dp(720)?4:2):tiny?4:picks?5:Math.min(choices.length(),4);
        LinearLayout box=column();
        if(!large){surface(box,picks||tiny||stats?20:25);pad(box,tiny?6:4,tiny||stats?7:4);}
        LinearLayout group=null;
        for(int i=0;i<choices.length();i++){
            JSONObject r=choices.optJSONObject(i);if(r==null)continue;
            if(i%columns==0){group=row();place(box,group,i==0?0:large?10:4);}
            String title=r.optString("title"),code=r.optString("action"),sub=r.optString("sub");
            boolean on=r.optBoolean("on");int tone=r.optInt("tone");
            LinearLayout cell=column();cell.setGravity(large?Gravity.START|Gravity.CENTER_VERTICAL:Gravity.CENTER);
            if(large||tiny){
                if(large){surface(cell,22);pad(cell,15,14);}
                else pad(cell,2,9);
                IconView icon=new IconView(host,code,front(tone));icon.setBackground(round(pale(tone),12,0));int size=large?39:35;
                cell.addView(icon,lp(dp(size),dp(size)));
                TextView label=bounded(title,large?16:12,ink,large,1);
                if(!large)label.setGravity(Gravity.CENTER);place(cell,label,large?10:6);
                if(large)place(cell,bounded(sub,12,muted,false,1),5);
            }else if(stats){
                cell.addView(label(r.optString("value"),20,blue,true,Gravity.CENTER));
                TextView name=label(title,11,muted,false,Gravity.CENTER);place(cell,name,5);pad(cell,3,7);
            }else{
                if(on)cell.setBackground(round(dark?0xff39506b:Color.WHITE,22,edge));
                boolean dot=code.startsWith("color:");
                TextView t=label(title,dot?24:picks?13:13,dot?tint(tone):on?blue:muted,on,Gravity.CENTER);t.setMaxLines(2);
                cell.addView(t,lp(-1,-2));cell.setSelected(on);cell.setMinimumHeight(dp(40));
            }
            tap(cell,code);
            LinearLayout.LayoutParams param=flex(-2);
            if(large&&i%columns>0)param.leftMargin=dp(10);
            group.addView(cell,param);
        }
        if(group!=null)while(group.getChildCount()<columns)group.addView(new Space(host),flex(1));
        return box;
    }
    View input(JSONObject f){
        int id=f.optInt("id");String name=f.optString("title"),kind=f.optString("input"),value=f.optString("value");
        LinearLayout box=column();
        if(kind.equals("checkbox")){
            CheckBox b=new CheckBox(host);b.setText(name);b.setTextColor(ink);b.setTextSize(14);b.setChecked(f.optBoolean("on"));
            b.setOnCheckedChangeListener((v,checked)->field(id,checked?"1":"0"));return b;
        }
        if(!name.isEmpty()&&!kind.equals("search")){TextView t=bounded(name,13,muted,false,2);pad(t,5,2);box.addView(t);}
        if(kind.equals("select")||kind.equals("date")||kind.equals("time")){
            JSONArray opts=f.optJSONArray("choices");int pos=-1;String current=value;String[] labels=new String[opts==null?0:opts.length()];
            for(int i=0;i<labels.length;i++){
                JSONObject opt=opts.optJSONObject(i);labels[i]=opt.optString("title");if(opt.optBoolean("on")){pos=i;current=labels[i];}
            }
            final int initial=pos;
            TextView sel=label(current+"   ⌄",15,ink,false,Gravity.START|Gravity.CENTER_VERTICAL);
            sel.setBackground(round(fieldBg,15,edge));pad(sel,14,13);sel.setMinHeight(dp(46));
            sel.setOnClickListener(v->{
                if(kind.equals("select")){
                    new AlertDialog.Builder(host).setTitle(name).setSingleChoiceItems(labels,initial,(d,i)->{
                        field(id,opts.optJSONObject(i).optString("value"));d.dismiss();
                    }).setNegativeButton("取消",null).show();
                }else{
                    Calendar local=Calendar.getInstance();
                    try{
                        String[] digits=value.split(kind.equals("time")?":":"-");
                        if(kind.equals("time"))local.set(2000,0,1,Integer.parseInt(digits[0]),Integer.parseInt(digits[1]));
                        else local.set(Integer.parseInt(digits[0]),Integer.parseInt(digits[1])-1,Integer.parseInt(digits[2]));
                    }catch(Exception ignored){}
                    if(kind.equals("time"))new TimePickerDialog(host,(d,h,m)->field(id,String.format(Locale.ROOT,"%02d:%02d",h,m)),local.get(Calendar.HOUR_OF_DAY),local.get(Calendar.MINUTE),true).show();
                    else new DatePickerDialog(host,(d,y,m,a)->field(id,String.format(Locale.ROOT,"%04d-%02d-%02d",y,m+1,a)),local.get(Calendar.YEAR),local.get(Calendar.MONTH),local.get(Calendar.DAY_OF_MONTH)).show();
                }
            });
            place(box,sel,3);return box;
        }
        EditText editor=new EditText(host);editor.setTag(Integer.valueOf(id));
        editor.setTextSize(15);editor.setTextColor(ink);editor.setHintTextColor(muted);editor.setText(value);
        editor.setHint(f.optString("sub"));editor.setBackground(round(fieldBg,16,edge));pad(editor,14,12);editor.setMinHeight(dp(46));
        editor.setFilters(new InputFilter[]{new InputFilter.LengthFilter(Math.max(1,Math.min(1000000,f.optInt("limit",6000))))});
        if(kind.equals("number"))editor.setInputType(InputType.TYPE_CLASS_NUMBER);
        else if(kind.equals("textarea")){editor.setMinLines(3);editor.setMaxLines(7);editor.setGravity(Gravity.START);}
        else editor.setSingleLine(true);
        editor.setContentDescription(name);
        editor.setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI|EditorInfo.IME_ACTION_DONE);
        editor.addTextChangedListener(new TextWatcher(){
            public void afterTextChanged(Editable s){if(editor.isAttachedToWindow())field(id,s.toString());}
            public void beforeTextChanged(CharSequence s,int i,int n,int count){}
            public void onTextChanged(CharSequence s,int i,int old,int n){}
        });
        place(box,editor,3);return box;
    }
    private void hideKeyboard(){InputMethodManager im=(InputMethodManager)host.getSystemService(Context.INPUT_METHOD_SERVICE);if(im!=null)im.hideSoftInputFromWindow(getWindowToken(),0);}
    void showPanel(JSONObject panel,boolean theme){
        String key=panel.optString("key");String data=panel.toString();
        if(!theme&&data.equals(panelSignature))return;
        panelSignature=data;
        boolean fresh=sheet==null,replace=!key.equals(panelKey);
        int previous=sheetScroll!=null&&!replace?sheetScroll.getScrollY():0;
        View focused=findFocus();Object focus=focused instanceof EditText?focused.getTag():null;
        int cursor=focused instanceof EditText?((EditText)focused).getSelectionStart():-1;
        if(fresh){
            View backdrop=new View(host);backdrop.setBackgroundColor(0x560c1f39);
            mask=backdrop;addView(backdrop,new FrameLayout.LayoutParams(-1,-1));
            if(motion()){mask.setAlpha(0);mask.animate().alpha(1).setDuration(230).start();}
            LinearLayout panelBox=column();sheet=panelBox;panelBox.setElevation(dp(9));panelBox.setClickable(true);
            addView(panelBox);
            bar.animate().alpha(0).translationY(dp(33)).setDuration(motion()?155:0).withEndAction(()->{if(sheet!=null)bar.setVisibility(INVISIBLE);}).start();
        }
        if(replace&&focus!=null)hideKeyboard();
        mask.setOnClickListener(v->{if(!panel.optBoolean("form"))host.event("back","","");});
        LinearLayout panelBox=(LinearLayout)sheet;panelBox.removeAllViews();
        boolean tablet=getWidth()>dp(660);int bottom=tablet?0:dp(7);
        int measuredWidth=Math.min(getWidth()-dp(14),dp(565));
        FrameLayout.LayoutParams frame=new FrameLayout.LayoutParams(measuredWidth,-2,(tablet?Gravity.CENTER_VERTICAL:Gravity.BOTTOM)|Gravity.CENTER_HORIZONTAL);
        frame.bottomMargin=bottom;panelBox.setLayoutParams(frame);
        panelBox.setBackground(round(dark?0xff16243a:0xfff6f9ff,27,edge));
        LinearLayout head=row();head.setPadding(dp(19),dp(10),dp(12),dp(7));
        if(panel.optBoolean("back"))head.addView(pill("‹","partsBack",false),lp(dp(42),dp(42)));
        TextView title=bounded(panel.optString("title"),19,ink,true,2);pad(title,4,1);
        head.addView(title,flex(-2));TextView close=pill("×","close",false);close.setTextSize(22);pad(close,1,1);
        close.setContentDescription("关闭");head.addView(close,lp(dp(44),dp(44)));panelBox.addView(head,lp(-1,-2));
        if(!panel.optBoolean("form"))head.setOnTouchListener(new OnTouchListener(){
            float start;
            public boolean onTouch(View v,MotionEvent e){
                if(e.getActionMasked()==MotionEvent.ACTION_DOWN)start=e.getRawY();
                float move=Math.max(0,e.getRawY()-start);
                if(e.getActionMasked()==MotionEvent.ACTION_MOVE)panelBox.setTranslationY(move*.78f);
                if(e.getActionMasked()==MotionEvent.ACTION_UP||e.getActionMasked()==MotionEvent.ACTION_CANCEL){
                    if(move>dp(85)&&e.getActionMasked()==MotionEvent.ACTION_UP)host.event("back","","");
                    else panelBox.animate().translationY(0).setDuration(motion()?260:0).setInterpolator(settle).start();
                }
                return true;
            }
        });
        sheetScroll=new ScrollView(host){
            @Override protected void onMeasure(int ws,int hs){
                int h=Math.max(dp(80),Math.min(getHeightLimit(),MeasureSpec.getSize(hs)));
                super.onMeasure(ws,MeasureSpec.makeMeasureSpec(h,MeasureSpec.AT_MOST));
            }
        };
        body=column();body.setPadding(dp(15),0,dp(15),dp(22));
        addRows(body,panel.optJSONArray("rows"));sheetScroll.addView(body,new ScrollView.LayoutParams(-1,-2));
        panelBox.addView(sheetScroll,lp(-1,-2));
        if(previous>0){ScrollView scroll=sheetScroll;scroll.post(()->scroll.scrollTo(0,previous));}
        if(focus!=null&&!replace){
            View edit=body.findViewWithTag(focus);
            if(edit instanceof EditText){
                EditText et=(EditText)edit;et.requestFocus();et.setSelection(Math.max(0,Math.min(cursor,et.length())));
            }
        }
        if(fresh)animateIn(sheet,0,tablet?35:115,.952f,360);
        else if(replace)animateIn(body,panel.optBoolean("back")?32:-16,8,.988f,270);
        panelKey=key;
    }
    int getHeightLimit(){return Math.round(getHeight()*.92f)-dp(62);}
    void hidePanel(){
        if(sheet==null){bar.setVisibility(VISIBLE);return;}
        hideKeyboard();
        final View old=sheet,shade=mask;
        sheet=null;mask=null;panelKey="";panelSignature="";sheetScroll=null;body=null;
        bar.animate().cancel();bar.setVisibility(VISIBLE);bar.animate().alpha(1f).translationY(0).setDuration(motion()?260:0).setInterpolator(settle).start();
        old.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);shade.setOnClickListener(null);
        if(motion()){
            old.animate().cancel();
            old.animate().translationY(dp(130)).alpha(0).scaleX(.96f).scaleY(.96f).setInterpolator(smooth).setDuration(178).withEndAction(()->removeView(old)).start();
            shade.animate().alpha(0).setDuration(170).withEndAction(()->removeView(shade)).start();
        }else{removeView(old);removeView(shade);}
        requestFocus();
    }
    void notice(String msg){
        if(toaster!=null)removeView(toaster);
        TextView v=label(msg,14,Color.WHITE,false,Gravity.CENTER);toaster=v;pad(v,18,12);
        v.setBackground(round(0xf2203049,24,0));v.setElevation(dp(11));v.setMaxWidth(Math.min(getWidth()-dp(36),dp(450)));
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        p.bottomMargin=dp(94);addView(v,p);animateIn(v,0,12,.95f,215);v.announceForAccessibility(msg);
        v.postDelayed(()->{if(v==toaster){v.animate().alpha(0).translationY(dp(9)).setDuration(180).withEndAction(()->removeView(v)).start();toaster=null;}},2750);
    }
    @Override protected void onSizeChanged(int w,int h,int ow,int oh){
        super.onSizeChanged(w,h,ow,oh);
        if(last!=null&&w!=ow&&w>0){signature="";panelSignature="";post(()->{if(!destroyed)apply(last);});}
    }
    void dispose(){destroyed=true;bar.release();last=null;}
}
