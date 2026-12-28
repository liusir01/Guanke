package app.guanke.campus;

import android.app.AlertDialog;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.Build;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.*;

/** Compact controls, grade cards, and a preview shared with the live grid. */
final class Panels {
    final NativeUI ui;
    final MainActivity host;
    Panels(NativeUI model){ui=model;host=ui.host;}
    int dp(float n){return ui.dp(n);}
    int available(){return Math.min(dp(565),ui.safeWidth()-dp(14))-dp(30);}
    static String caption(JSONObject item){
        return "versions".equals(item.optString("action"))?"打开官网":item.optString("title");
    }
    TextView button(JSONObject r,String label){
        TextView t=ui.pill(label,r.optString("action"),false);
        t.setTextSize(13);ui.pad(t,12,7);
        Glyph.prefix(t,r.optString("glyph","grid-2x2"),dp(17),dp(6));
        t.setContentDescription(label);return t;
    }
    // Compact standalone buttons and balanced pairs share the same touch targets.
    View actions(JSONArray items){
        if(items==null||items.length()==0)return null;
        LinearLayout out=ui.column();
        out.setGravity(Gravity.CENTER_HORIZONTAL);
        for(int i=0;i<items.length();i+=2){
            int count=Math.min(2,items.length()-i);
            LinearLayout pair=ui.row();pair.setGravity(Gravity.CENTER);pair.setBaselineAligned(false);
            LinearLayout.LayoutParams box=ui.lp(count==1?-2:Math.min(available(),dp(362)),-2);
            if(i>0)box.topMargin=dp(8);out.addView(pair,box);
            for(int k=0;k<count;k++){
                JSONObject item=items.optJSONObject(i+k);if(item==null)continue;
                String type=item.optString("type"),code=item.optString("action");
                boolean primary=type.equals("primary"),danger=type.equals("danger");
                String title=caption(item);
                TextView button=ui.pill(title,code,primary);
                button.setMinHeight(dp(48));button.setMinWidth(dp(108));button.setMaxWidth(dp(240));
                if(danger){
                    int red=ui.night()?0xffffaba6:0xffa61d36;
                    button.setTextColor(red);button.setBackground(GlassMaterial.Shell.action(ui,24,false));
                }
                String glyph=item.optString("glyph","");
                if("pinWidget".equals(code)||"refreshWidget".equals(code)||"shareSemester".equals(code)){
                    button.setMaxLines(Integer.MAX_VALUE);button.setEllipsize(null);
                    button.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
                    button.setContentDescription(title);
                    if("pinWidget".equals(code))glyph="plus";
                    else if("refreshWidget".equals(code))glyph="refresh-cw";
                    else glyph="share-2";
                }
                if(code.equals("versions"))glyph="external-link";
                if(code.equals("cancelDelete"))glyph="x";
                else if(danger&&glyph.equals("x"))glyph="calendar-minus-2";
                if(glyph.isEmpty()||glyph.equals("grid-2x2"))glyph=danger?"calendar-minus-2":primary?"check":"x";
                Glyph.prefix(button,glyph,dp(18),dp(6));ui.pad(button,count==1?20:9,9);
                LinearLayout.LayoutParams p=count==1?ui.lp(-2,-2):ui.flex(-1);
                if(k>0)p.leftMargin=dp(10);
                pair.addView(button,p);
            }
        }
        return out;
    }
    // The calendar supplies an action only for weeks in the current term.
    // Keep a single accessibility target and make its visible button tappable.
    View teachingWeek(JSONObject item){
        String title=item.optString("title"),dates=item.optString("sub"),action=item.optString("action");
        LinearLayout row=ui.row();
        row.setBackground(ui.round(ui.card,18,0));ui.pad(row,13,9);
        LinearLayout text=ui.column();
        ui.place(text,ui.label(title,15,ui.ink,true,Gravity.START),0);
        if(!dates.isEmpty())ui.place(text,ui.label(dates,12.5f,ui.muted,false,Gravity.START),5);
        row.addView(text,ui.flex(-2));
        TextView button=ui.pill(item.optString("value","看课表"),action,false);
        Glyph.prefix(button,"calendar-days",dp(16),dp(5));ui.pad(button,10,7);
        button.setMinHeight(dp(48));button.setMaxWidth(Math.max(dp(88),available()/2-dp(10)));
        button.setContentDescription(title+"，"+dates+"，"+button.getText());
        text.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        text.setOnClickListener(v->button.performClick());
        ui.addSpace(row,button,7);
        return row;
    }
    // Keep both pairs of actions together, including in a tablet sheet.
    // Links are passed unchanged through the same dispatcher as other tiles.
    View linkGrid(JSONArray items){
        LinearLayout group=ui.column();group.setGravity(Gravity.CENTER_HORIZONTAL);
        int width=Math.min(dp(374),available()),cellWidth=(width-dp(10))/2;
        for(int start=0;start<items.length();start+=2){
            LinearLayout pair=ui.row();pair.setBaselineAligned(false);
            LinearLayout.LayoutParams p=ui.lp(width,-2);if(start>0)p.topMargin=dp(9);
            group.addView(pair,p);
            for(int i=0;i<2;i++){
                LinearLayout.LayoutParams slot=ui.flex(-1);if(i>0)slot.leftMargin=dp(10);
                JSONObject item=items.optJSONObject(start+i);
                if(item==null){pair.addView(new Space(host),slot);continue;}
                String title=caption(item),code=item.optString("action");
                int tone=item.optInt("tone");
                String glyph=item.optString("glyph","external-link");
                TextView label=ui.label(title,14,ui.front(tone),true,Gravity.CENTER);
                boolean above=label.getPaint().measureText(title)+dp(44)>cellWidth;
                LinearLayout button=above?ui.column():ui.row();button.setGravity(Gravity.CENTER);
                button.setMinimumHeight(dp(50));ui.pad(button,8,9);
                button.setBackground(new GlassMaterial.Shell(ui,22,false));
                button.addView(Glyph.icon(ui,glyph,ui.front(tone),18),ui.lp(dp(18),dp(18)));
                if(above)ui.place(button,label,5);else ui.addSpace(button,label,6);
                button.setContentDescription(title);ui.tap(button,code);
                pair.addView(button,slot);
            }
        }
        return group;
    }
    View inline(JSONObject r){
        String name=r.optString("title"),action=r.optString("action");
        if(action.equals("grid:open")){
            LinearLayout style=ui.row();style.setBackground(new GlassMaterial.Shell(ui,21,false));
            ui.pad(style,14,12);style.setMinimumHeight(dp(68));
            style.addView(Glyph.tile(ui,r,3,40),ui.lp(dp(40),dp(40)));
            LinearLayout.LayoutParams p=ui.flex(-2);p.leftMargin=dp(11);
            style.addView(ui.titleBlock(name,r.optString("value"),17),p);
            ui.addSpace(style,Glyph.icon(ui,"chevron-right",ui.blue,19),8);
            ui.tap(style,action);return style;
        }
        LinearLayout line=ui.row();ui.pad(line,3,1);
        TextView key=ui.bounded(name,action.equals("allServices")?16:13,action.equals("allServices")?ui.ink:ui.muted,action.equals("allServices"),2);
        line.addView(key,ui.flex(-2));
        TextView t=button(r,r.optString("value"));t.setMaxWidth(Math.round(available()*.52f));
        ui.addSpace(line,t,7);
        // Both the current value and the title should open the same control.
        if(!action.isEmpty()){
            key.setMinHeight(dp(44));
            key.setOnClickListener(v->t.performClick());
            key.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            t.setContentDescription(name+"，"+r.optString("value"));
        }
        return line;
    }
    private View queryFilters(JSONArray fields){
        FilterRow row=new FilterRow(host,dp(6));
        for(int i=0;fields!=null&&i<fields.length();i++){
            JSONObject f=fields.optJSONObject(i);if(f==null)continue;
            JSONArray options=f.optJSONArray("choices");
            String value=f.optString("value");
            for(int j=0;options!=null&&j<options.length();j++){
                JSONObject option=options.optJSONObject(j);
                if(option.optBoolean("on")){value=option.optString("title");break;}
            }
            boolean active=f.optBoolean("applied");
            LinearLayout cell=ui.column();cell.setGravity(Gravity.CENTER);
            cell.setMinimumWidth(dp(48));cell.setMinimumHeight(dp(50));ui.pad(cell,6,6);
            cell.setBackground(new GlassMaterial.Shell(ui,16,false));
            TextView caption=ui.label(f.optString("caption",f.optString("title")),12,ui.muted,false,Gravity.CENTER);
            Glyph.prefix(caption,f.optString("glyph","list-filter"),dp(14),dp(3));
            cell.addView(caption,ui.lp(-2,-2));
            TextView current=ui.label(f.optString("display",value),13.5f,active?ui.blue:ui.ink,true,Gravity.CENTER);
            current.setFontFeatureSettings("tnum");current.setLineSpacing(dp(2),1);
            LinearLayout.LayoutParams text=ui.lp(-2,-2);text.topMargin=dp(3);
            cell.addView(current,text);
            cell.setContentDescription(f.optString("title")+"，"+value);
            cell.setFocusable(true);cell.setSelected(active);
            cell.setOnClickListener(v->select(v,f));
            cell.setForeground(new RippleDrawable(android.content.res.ColorStateList.valueOf(NativeUI.alpha(ui.blue,36)),null,ui.round(0xffffffff,16,0)));
            row.addView(cell,new ViewGroup.LayoutParams(-2,-2));
        }
        return row;
    }
    View filters(JSONObject data){
        if(data.optBoolean("queryTools"))return queryFilters(data.optJSONArray("choices"));
        LinearLayout group=ui.row();group.setBaselineAligned(false);
        JSONArray fields=data.optJSONArray("choices");
        if(fields==null)return group;
        for(int i=0;i<fields.length();i++){
            JSONObject f=fields.optJSONObject(i);
            String title=f.optString("title");JSONArray opts=f.optJSONArray("choices");
            String value=f.optString("value");
            if(opts==null)continue;
            for(int j=0;j<opts.length();j++)if(opts.optJSONObject(j).optBoolean("on"))value=opts.optJSONObject(j).optString("title");
            LinearLayout cell=ui.column();cell.setGravity(Gravity.CENTER);ui.pad(cell,4,9);
            cell.setBackground(new GlassMaterial.Shell(ui,18,false));
            TextView heading=ui.bounded(title,11.5f,ui.muted,false,1);
            Glyph.prefix(heading,f.optString("glyph","list-filter"),dp(14),dp(4));
            cell.addView(heading,ui.lp(-2,-2));
            String brief=value.replace("成绩从高到低","按成绩").replace("绩点从高到低","按绩点").replace("学分从高到低","按学分");
            TextView selected=ui.bounded(brief,13,ui.ink,true,1);selected.setGravity(Gravity.CENTER);
            selected.setAutoSizeTextTypeUniformWithConfiguration(dp(10),dp(13),1,android.util.TypedValue.COMPLEX_UNIT_PX);
            LinearLayout.LayoutParams lp=ui.lp(-1,dp(20));lp.topMargin=dp(3);cell.addView(selected,lp);
            cell.setContentDescription(title+"，"+value);cell.setFocusable(true);
            cell.setOnClickListener(v->select(v,f));
            LinearLayout.LayoutParams metric=ui.flex(-2);
            if(i>0)metric.leftMargin=dp(7);
            group.addView(cell,metric);
        }
        return group;
    }
    void select(View trigger,JSONObject f){
        JSONArray items=f.optJSONArray("choices");if(items==null||items.length()==0)return;
        int mode=ui.night()?android.R.style.Theme_Material:android.R.style.Theme_Material_Light;
        boolean popup=Build.VERSION.SDK_INT>=29&&items.length()<=24;
        if(popup&&f.has("caption")){
            // A platform popup can ellipsize long department names. The
            // existing full-width dialog supports wrapping and large fonts.
            Paint measure=new Paint();
            measure.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,16,host.getResources().getDisplayMetrics()));
            float safe=Math.min(dp(175),ui.safeWidth()-dp(122));
            for(int j=0;j<items.length()&&popup;j++)
                popup=measure.measureText(items.optJSONObject(j).optString("title"))<=safe;
        }
        BaseAdapter adapter=new BaseAdapter(){
            public int getCount(){return items.length();}
            public long getItemId(int position){return position;}
            public JSONObject getItem(int position){return items.optJSONObject(position);}
            public View getView(int position,View old,ViewGroup parent){
                JSONObject r=getItem(position);boolean on=r.optBoolean("on");
                TextView text=ui.label(r.optString("title"),15,on?ui.blue:ui.ink,on,Gravity.CENTER_VERTICAL);
                ui.pad(text,14,11);text.setMinHeight(dp(48));
                text.setSelected(on);
                if(on)text.setBackground(ui.round(NativeUI.alpha(ui.blue,ui.night()?39:22),15,0));
                Glyph.prefix(text,on?"check":r.optString("glyph","list"),dp(19),dp(10));
                return text;
            }
        };
        if(popup){
            // Let the platform place, scroll and dismiss the list. Its actual
            // backdrop follows the same optical surface as larger selectors.
            ListPopupWindow menu=new ListPopupWindow(new ContextThemeWrapper(host,mode));
            menu.setAnchorView(trigger);menu.setModal(true);
            menu.setAdapter(adapter);
            menu.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            menu.setAnimationStyle(0);
            Paint metric=new Paint(Paint.ANTI_ALIAS_FLAG);
            metric.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP,15,host.getResources().getDisplayMetrics()));
            int width=dp(172),selected=0;
            for(int i=0;i<items.length();i++){
                JSONObject item=items.optJSONObject(i);
                if(item.optBoolean("on"))selected=i;
                width=Math.max(width,(int)Math.ceil(metric.measureText(item.optString("title")))+dp(84));
            }
            width=Math.max(1,Math.min(width,Math.min(dp(324),ui.safeWidth()-dp(20))));
            menu.setWidth(width);
            menu.setHorizontalOffset((trigger.getWidth()-width)/2);
            menu.setVerticalOffset(dp(3));
            menu.setOnItemClickListener((parent,v,index,id)->{
                menu.dismiss();choose(f,items.optJSONObject(index));
            });
            View.OnAttachStateChangeListener anchorLife=new View.OnAttachStateChangeListener(){
                public void onViewAttachedToWindow(View v){}
                public void onViewDetachedFromWindow(View v){menu.dismiss();}
            };
            trigger.addOnAttachStateChangeListener(anchorLife);
            menu.setOnDismissListener(()->trigger.removeOnAttachStateChangeListener(anchorLife));
            menu.show();
            ListView list=menu.getListView();
            if(list!=null){
                list.setDivider(null);list.setDividerHeight(0);
                list.setSelector(ui.round(NativeUI.alpha(ui.blue,35),15,0));
                list.setPadding(dp(6),dp(5),dp(6),dp(5));
                list.setBackground(new GlassMaterial.Shell(ui,22,true));
                list.setClipToOutline(true);list.setOutlineProvider(ViewOutlineProvider.BACKGROUND);
                if(selected>0)menu.setSelection(selected);
                if(ui.motion()){
                    list.setAlpha(.4f);list.setScaleX(.95f);list.setScaleY(.93f);
                    list.animate().alpha(1f).scaleX(1f).scaleY(1f)
                            .setDuration(238).setInterpolator(SheetHeader.OPEN).start();
                    GlassRoute.move(list,0);
                }
            }
        }else{
            ListView list=new ListView(host);
            list.setAdapter(adapter);
            AlertDialog sheet=new AlertDialog.Builder(host,ui.night()?android.R.style.Theme_Material_Dialog_Alert:android.R.style.Theme_Material_Light_Dialog_Alert)
                .setTitle(f.optString("title")).setView(list).create();
            list.setOnItemClickListener((parent,v,index,id)->{sheet.dismiss();choose(f,items.optJSONObject(index));});
            GlassRoute.present(ui,sheet);
        }
    }
    void choose(JSONObject field,JSONObject item){
        if(item==null||item.optBoolean("on"))return;
        if(!item.optString("action").isEmpty())ui.send(item.optString("action"));
        else ui.field(field.optInt("id"),item.optString("value"));
    }
    /** Keep reset and completion reachable while long style options scroll. */
    View gridActions(JSONArray rows){
        JSONObject tail=rows==null?null:rows.optJSONObject(rows.length()-1);
        JSONArray pair=tail==null?null:tail.optJSONArray("choices");
        if(pair==null||pair.length()!=2||pair.optJSONObject(0)==null||pair.optJSONObject(1)==null)return null;
        String left=pair.optJSONObject(0).optString("action"),right=pair.optJSONObject(1).optString("action");
        if(!("grid:reset".equals(left)&&"close".equals(right))&&
                !("grid:paperCancel".equals(left)&&"grid:paperApply".equals(right)))return null;
        LinearLayout line=ui.row();line.setBaselineAligned(false);line.setGravity(Gravity.CENTER);
        line.setPadding(dp(15),dp(5),dp(15),dp(1));
        for(int i=0;i<2;i++){
            JSONObject item=pair.optJSONObject(i);
            boolean primary=i==1;
            int ink=primary?Color.WHITE:ui.blue;
            LinearLayout control=ui.row();control.setGravity(Gravity.CENTER);control.setMinimumHeight(dp(48));
            control.setBackground(GlassMaterial.Shell.action(ui,24,primary));
            ui.pad(control,7,7);
            control.addView(Glyph.icon(ui,item.optString("glyph"),ink,18),ui.lp(dp(18),dp(18)));
            TextView caption=ui.label(caption(item),14,ink,true,Gravity.CENTER);
            LinearLayout.LayoutParams label=ui.lp(-2,-2);label.setMarginStart(dp(6));control.addView(caption,label);
            caption.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            control.setContentDescription(caption(item));ui.tap(control,item.optString("action"));
            LinearLayout.LayoutParams p=ui.flex(-1);if(primary)p.setMarginStart(dp(10));
            line.addView(control,p);
        }
        return line;
    }
    View gradeActions(JSONArray choices){
        LinearLayout line=ui.row();line.setGravity(Gravity.CENTER);line.setBaselineAligned(false);
        int max=Math.max(1,(available()-dp(10))/2);
        float scale=host.getResources().getConfiguration().fontScale;
        boolean stack=max<dp(50+57*scale);
        if(stack)line.setOrientation(LinearLayout.VERTICAL);
        for(int i=0;i<choices.length();i++){
            JSONObject item=choices.optJSONObject(i);
            TextView label=ui.label(item.optString("title"),14,ui.blue,true,Gravity.CENTER);
            label.setMinHeight(dp(48));label.setMinWidth(Math.min(dp(122),max));
            ui.pad(label,12,8);
            label.setBackground(ui.round(ui.card,22,0));
            Glyph.prefix(label,item.optString("glyph",i==0?"chart-column":"list-filter"),dp(18),dp(6));
            ui.tap(label,item.optString("action"));
            LinearLayout.LayoutParams p=ui.lp(-2,-2);
            if(i>0){if(stack)p.topMargin=dp(5);else p.leftMargin=dp(10);}
            line.addView(label,p);
        }
        return line;
    }
    void bindCheck(CheckBox pick,JSONObject r){
        // A response to select-all or restore must not submit another edit.
        pick.setOnCheckedChangeListener(null);
        pick.setChecked(r.optBoolean("on"));
        pick.setOnCheckedChangeListener((v,on)->ui.field(r.optInt("id"),on?"1":"0"));
    }
    /** The checkbox only changes the local metric; opening a score never changes it. */
    // Background and type are a pair. These chips encode course type, while
    // the score keeps its independent result colour, even on a failed course.
    TextView courseBadge(String title,String kind){
        boolean dark=ui.night();int fg,bg;
        switch(kind){
            case "required":fg=dark?0xffb9d7ff:0xff1550a4;bg=dark?0xff203f67:0xffe3efff;break;
            case "major":fg=dark?0xffe1cbff:0xff672ca5;bg=dark?0xff483364:0xfff0e7ff;break;
            case "general":fg=dark?0xffa1edda:0xff006653;bg=dark?0xff164c47:0xffd9f6ed;break;
            case "limited":fg=dark?0xffffd4a0:0xff8d4605;bg=dark?0xff57391d:0xffffecd4;break;
            case "elective":fg=dark?0xffffc2dd:0xff982b60;bg=dark?0xff592e47:0xfffce4ef;break;
            default:fg=dark?0xffd1dae8:0xff47596e;bg=dark?0xff344459:0xffecf0f6;
        }
        TextView label=ui.label(title,11.5f,fg,true,Gravity.CENTER);
        label.setBackground(ui.round(bg,8,0));ui.pad(label,7,3);
        label.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        return label;
    }
    View grade(JSONObject r,int width){
        String name=r.optString("title"),score=r.optString("value"),credit=r.optString("credit"),point=r.optString("point");
        int signal=ui.statusInk(r,ui.ink);
        if(r.optBoolean("placeholder")){
            LinearLayout card=ui.column();
            card.setBackground(ui.round(ui.night()?0xec24364e:0xeaffffff,18,0));ui.pad(card,12,11);
            // No example marks or fake buttons in the accessibility tree.
            card.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            View placeholder=new View(host){
                final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
                @Override protected void onDraw(Canvas c){
                    float w=getWidth(),radius=dp(5);
                    paint.setColor(NativeUI.alpha(ui.muted,ui.night()?53:34));
                    c.drawRoundRect(0,dp(3),w*.91f,dp(16),radius,radius,paint);
                    c.drawRoundRect(0,dp(22),w*.54f,dp(35),radius,radius,paint);
                    c.drawRoundRect(0,dp(46),w*.35f,dp(69),radius,radius,paint);
                    paint.setAlpha(ui.night()?39:26);
                    c.drawRoundRect(0,dp(80),w*.82f,dp(92),radius,radius,paint);
                }
            };
            card.addView(placeholder,ui.lp(-1,dp(95)));
            return card;
        }
        boolean preview=r.optBoolean("preview")||r.optString("action").isEmpty();
        boolean selectable=!preview&&r.optBoolean("selectable")&&r.has("id");
        GradePair.Card card=new GradePair.Card(host);
        card.setBackground(ui.round(ui.night()?0xec24364e:0xeaffffff,18,0));
        TextView title=ui.label(name,14.5f,ui.ink,true,Gravity.START);
        title.setLineSpacing(dp(1),1.03f);
        title.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        if(!preview){
            title.setCompoundDrawablesRelative(null,null,Glyph.from(host,"chevron-right",ui.muted,15),null);
            title.setCompoundDrawablePadding(dp(3));
        }
        card.line(GradePair.TITLE,title);
        String hint=r.optString("termHint"),term=r.optString("term");
        // Announce the original school term, keeping the optional attempt or
        // course code that distinguishes two records within the same term.
        String spokenTerm=term.isEmpty()?hint:term;
        int suffix=hint.lastIndexOf(" · ");
        if(!term.isEmpty()&&!hint.equals(term)&&suffix>0&&!hint.endsWith("学期"))
            spokenTerm+="，"+hint.substring(suffix+3);
        if(!hint.isEmpty()){
            TextView termText=ui.label(hint,11.5f,ui.muted,false,Gravity.START);
            termText.setFontFeatureSettings("tnum");
            termText.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
            // Keep the term number and its label together in narrow columns.
            termText.setText(hint.replace("第 ","第\u00a0").replace(" 学期","\u00a0学期"));
            card.line(GradePair.TERM,termText);
        }
        TextView value=ui.label(score,26,signal,true,Gravity.START);
        value.setFontFeatureSettings("tnum");
        int budget=width-dp(selectable?74:26);
        for(int size:new int[]{23,20,17}){
            if(value.getPaint().measureText(score)<=budget)break;
            value.setTextSize(size);
        }
        card.line(GradePair.SCORE,value);
        if(selectable){
            CheckBox pick=new CheckBox(host);
            pick.setContentDescription("绩点试算计入"+name+(spokenTerm.isEmpty()?"":"，"+spokenTerm)+"，成绩 "+score);
            pick.setButtonTintList(new android.content.res.ColorStateList(
                    new int[][]{{android.R.attr.state_checked},{}},new int[]{ui.blue,ui.muted}));
            bindCheck(pick,r);card.pick=pick;card.addView(pick);
        }
        String remark=r.optString("flag");
        if(remark.equals(score))remark="";
        String category=r.optString("attribute");
        if(category.isEmpty())category=r.optString("category");
        if(category.isEmpty())category=r.optString("courseAttribute");
        String tag=preview&&category.isEmpty()?"核对中":category;
        String detail=(credit.isEmpty()?"":credit+" 学分")+(point.isEmpty()?"":(credit.isEmpty()?"":" · ")+"绩点 "+point);
        if(!remark.isEmpty()&&!remark.equals(category)&&!hint.endsWith(remark))
            detail+=(detail.isEmpty()?"":" · ")+remark;
        // The checkbox owns its 48dp hit area. A long badge uses the next
        // shared band rather than compressing the score or widening the card.
        if(!tag.isEmpty()){
            TextView badge=courseBadge(tag,r.optString("gradeKind"));
            float needed=value.getPaint().measureText(score)+badge.getPaint().measureText(tag)
                    +badge.getPaddingLeft()+badge.getPaddingRight()+dp(34);
            if(!selectable&&needed<=width){card.badge=badge;card.addView(badge);}
            else card.line(GradePair.TAG,badge);
        }
        if(!detail.isEmpty()){
            TextView meta=ui.label(detail,12,ui.muted,false,Gravity.START);
            meta.setFontFeatureSettings("tnum");card.line(GradePair.META,meta);
        }
        StringBuilder description=new StringBuilder(name);
        String total=r.optString("creditPoint");
        for(String part:new String[]{spokenTerm,"成绩 "+score,category,detail,
                total.isEmpty()?"":"学分绩点 "+total,preview?"正在核对":"查看分项得分"}){
            if(!part.isEmpty())description.append("，").append(part);
        }
        card.setContentDescription(description);
        card.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        if(!preview)ui.tap(card,r.optString("action"));
        return card;
    }
    static int gradeColumns(float widthDp,float scale){
        return widthDp>=Math.max(248f,236f*Math.max(1f,scale))?2:1;
    }
    int gradeColumns(){
        return gradeColumns(available()/ui.density,host.getResources().getConfiguration().fontScale);
    }
    GradePair gradePair(JSONArray rows,int start,int end,int columns){
        int cellWidth=(available()-(columns-1)*dp(10))/columns;
        GradePair pair=new GradePair(ui,columns);
        for(int i=start;i<end;i++)pair.addView(grade(rows.optJSONObject(i),cellWidth));
        pair.alignBadges();
        return pair;
    }
    void grades(LinearLayout parent,JSONArray rows,int start,int end){
        int columns=gradeColumns();
        for(int i=start;i<end;i+=columns)
            ui.place(parent,gradePair(rows,i,Math.min(i+columns,end),columns),10);
    }
    static int courseSpan(int first,int last){
        return first>=1&&last>=first&&last<=11?last-first+1:2;
    }
    static boolean teacherVisible(int mode,int span,boolean wide,boolean compact){
        return mode==1||mode==0&&(span>=3||wide&&span>=2&&!compact);
    }
    static int detailHeight(JSONObject style,boolean wide,boolean compact,int span){
        int count=(teacherVisible(style.optInt("teacher"),span,wide,compact)?1:0)+
                style.optInt("time")+(style.optInt("room",1)==1?1:0);
        return count*((wide?18:16)+Math.max(0,style.optInt("meta"))*2);
    }
    View slider(JSONObject data){
        int min=data.optInt("min"),max=data.optInt("max"),value=data.optInt("value");
        String label=data.optString("title");
        LinearLayout tray=ui.row();ui.pad(tray,6,0);
        TextView title=ui.bounded(label,15,ui.ink,true,2);
        Glyph.prefix(title,data.optString("glyph"),dp(16),dp(6));
        TextView result=ui.label(Integer.toString(value),14,ui.blue,true,Gravity.CENTER);
        int readout=Math.max(dp(34),dp(6)+(int)Math.ceil(result.getPaint().measureText(Integer.toString(max))));
        int labelWidth=Math.max(dp(103),dp(26)+(int)Math.ceil(title.getPaint().measureText(label)));
        boolean stacked=available()<labelWidth+readout+dp(135);
        tray.addView(title,stacked?ui.flex(-2):ui.lp(labelWidth,-2));
        SeekBar slider=new SeekBar(host);slider.setMin(min);slider.setMax(max);slider.setProgress(value);slider.setContentDescription(label);
        android.content.res.ColorStateList tint=android.content.res.ColorStateList.valueOf(ui.blue);
        slider.setThumbTintList(tint);slider.setProgressTintList(tint);
        slider.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(NativeUI.alpha(ui.muted,60)));
        slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            boolean dragging;
            int saved=value;
            public void onProgressChanged(SeekBar bar,int n,boolean touch){
                result.setText(Integer.toString(n));
                String action=data.optString("action");
                if(touch&&("grid:veil:".equals(action)||"grid:fill:".equals(action)))
                    PaperPreview.adjust(bar.getRootView(),action.substring(5,9),n);
                if(touch&&!dragging){saved=n;ui.send(action+n);}
            }
            public void onStartTrackingTouch(SeekBar bar){dragging=true;}
            public void onStopTrackingTouch(SeekBar bar){
                dragging=false;
                if(bar.getProgress()!=saved){saved=bar.getProgress();ui.send(data.optString("action")+saved);}
            }
        });
        if(!stacked)tray.addView(slider,ui.flex(dp(50)));
        tray.addView(result,ui.lp(readout,-2));
        if(!stacked)return tray;
        LinearLayout group=ui.column();ui.place(group,tray,2);group.addView(slider,ui.lp(-1,dp(48)));
        return group;
    }

    // Short room identifiers need their final digits. Keep the original
    // height where possible, with bounded optical compression on narrow cells.
    static float roomScale(float width,int space){
        return width<=space||width<=0?1f:Math.max(.85f,(space-1)/width);
    }
    static float roomSize(float size,float density,float width,int space){
        if(width<=space)return size;
        float floor=Math.max(size*.92f,9.5f*density);
        return Math.min(size,Math.max(floor,size*(space-1)/(.85f*width)));
    }
    static int roomBreak(String label){
        int length=label.length();
        if(length<2||length>6)return -1;
        // Keep the usual building code and three-digit room on separate lines.
        if(length>=5&&Character.isDigit(label.charAt(length-1))&&
                Character.isDigit(label.charAt(length-2))&&Character.isDigit(label.charAt(length-3)))
            return length-3;
        int split=(length+1)/2;
        return Character.isLowSurrogate(label.charAt(split))?-1:split;
    }
    private void fitRoom(TextView place,String room,int inner){
        float width=place.getPaint().measureText(room);
        if(width<=inner)return;
        if(width*.85f>inner-1){
            place.setLetterSpacing(-.025f);
            width=place.getPaint().measureText(room);
            float size=place.getTextSize();
            float adjusted=roomSize(size,ui.density,width,inner);
            if(width*adjusted/size*.85f>inner){
                // Compression cannot help. Keep the full type for two lines.
                place.setLetterSpacing(0);return;
            }
            if(adjusted<size){
                place.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX,adjusted);
                width=place.getPaint().measureText(room);
            }
        }
        place.setTextScaleX(roomScale(width,inner));
    }
    // The sample and the live board use the same layout. Reserve one line
    // for each requested detail before measuring a long course title.
    LinearLayout course(JSONObject c,JSONObject style,boolean wide,boolean thin,
                        boolean compact,int cellWidth,int cellHeight,int span){
        boolean past=GridTheme.faded(style,c);
        int tone=c.optInt("tone"),ink=GridTheme.ink(ui,style,tone,past);
        String title=c.optString("title"),room=c.optString("sub"),teacher=c.optString("teacher"),flag=c.optString("flag");
        boolean single=span==1;
        int align=style.optInt("align"),anchor=style.optInt("anchor");
        int horizontal=align==1?Gravity.CENTER_HORIZONTAL:align==2?Gravity.END:Gravity.START;
        int vertical=anchor==2?Gravity.CENTER_VERTICAL:anchor==3?Gravity.BOTTOM:Gravity.TOP;
        LinearLayout card=ui.column();card.setGravity(horizontal|vertical);
        card.setBackground(GridTheme.paint(ui,style,tone,c.optBoolean("live"),past,Math.min(cellHeight,cellWidth)/ui.density*.5f));
        int inset=style.optInt("inset",5);
        int px=Math.max(0,Math.min(dp(wide?inset*1.6f:thin?inset*.65f:inset),Math.max(0,(cellWidth-dp(23))/2)));
        int py=dp(single?Math.min(2,inset):Math.min(wide?13:10,inset+(wide?4:2)));
        boolean showRoom=style.optInt("room",1)!=0&&!room.isEmpty();
        boolean showTeacher=!teacher.isEmpty()&&teacherVisible(style.optInt("teacher"),span,wide,compact);
        boolean showTime=style.optInt("time")!=0&&!c.optString("time").isEmpty();
        boolean showFlag=!flag.isEmpty();
        float font=(wide?15:thin?11.6f:12.8f)+style.optInt("font");
        float caption=(single?10:wide?12:thin?10:10.8f)+style.optInt("meta");
        int color=single&&!flag.isEmpty()?ui.statusInk(c,ink):NativeUI.mix(ink,ui.ink,ui.night()?.46f:.42f);
        TextView heading=courseText(title,font,color,style.optBoolean("bold",style.optInt("bold",1)>0),6,horizontal);
        heading.setLineSpacing(ui.dp(.7f),1.0f);
        heading.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED);
        heading.setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE);
        // Avoid losing a whole character to padding when seven days share
        // a narrow screen. The preferred inset still applies on wider cells.
        int two=(int)Math.ceil(heading.getPaint().measureText("课程"));
        px=Math.min(px,Math.max(0,(cellWidth-two)/2));
        TextView place=showRoom?courseText(room,caption,ink,wide,1,horizontal):null;
        boolean shortRoom=place!=null&&!wide&&room.length()<=6;
        if(shortRoom){
            int desired=(int)Math.ceil(place.getPaint().measureText(room));
            px=Math.min(px,Math.max(dp(1),(cellWidth-desired)/2));
        }
        int inner=Math.max(1,cellWidth-2*px);
        if(two>inner)heading.setTextScaleX(Math.max(.65f,(inner-1f)/two));
        if(shortRoom)fitRoom(place,room,inner);
        if(!wide){
            JSONArray balanced=c.optJSONArray("balanced");
            int limit=(int)(inner/heading.getPaint().measureText("课"));
            if(balanced!=null&&limit>=2&&limit<=5)heading.setText(balanced.optString(limit-2,title));
        }
        int exact=View.MeasureSpec.makeMeasureSpec(inner,View.MeasureSpec.EXACTLY);
        int natural=View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED);
        int gap=single?0:dp(2),reserved=0;
        if(showFlag){
            int signal=ui.statusInk(c,ink);
            TextView tag=courseText(flag,wide?11:10,signal,true,1,Gravity.CENTER_HORIZONTAL);
            tag.setBackground(ui.round(NativeUI.mix(ui.card,signal,ui.night()?.11f:.07f),9,0));
            if(tag.getPaint().measureText(flag)+dp(6)>inner&&flag.endsWith("冲突"))tag.setText("冲突");
            ui.pad(tag,inner<dp(34)?1:3,1);tag.setMaxWidth(inner);
            tag.measure(View.MeasureSpec.makeMeasureSpec(inner,View.MeasureSpec.AT_MOST),natural);
            card.addView(tag,ui.lp(-2,-2));reserved+=tag.getMeasuredHeight()+gap;
        }
        TextView tutor=showTeacher?courseText(teacher,caption,ink,false,1,horizontal):null;
        ArrayList<TextView> extra=new ArrayList<>(3);
        if(showTime){
            String[] times=c.optString("time").split(" – ",2);
            TextView clock=courseText(times[0],caption,ink,false,1,horizontal);
            clock.setFontFeatureSettings("tnum");
            if(style.optInt("time")==2&&times.length==2){
                String range=times[0]+"–"+times[1];
                if(clock.getPaint().measureText(range)<=inner)clock.setText(range);
                else{clock.setMaxLines(2);clock.setText(times[0]+"\n"+times[1]);}
            }
            float clockWidth=clock.getPaint().measureText(times[0]);
            if(clockWidth>inner)clock.setTextScaleX(Math.max(.65f,(inner-1)/clockWidth));
            extra.add(clock);
        }
        if(tutor!=null)extra.add(tutor);
        if(place!=null){
            if(wide&&!single&&align==0&&place.getPaint().measureText(room)+dp(17)<inner)
                Glyph.prefix(place,"map-pin",dp(13),dp(3));
            extra.add(place);
        }
        for(TextView detail:extra){
            detail.measure(exact,natural);reserved+=detail.getMeasuredHeight()+gap;
        }
        heading.measure(exact,natural);
        android.text.Layout text=heading.getLayout();
        int lines=Math.min(6,text.getLineCount());
        // Some fallback fonts use taller metrics than the period estimate.
        // Always retain a full title line; accessibility keeps every detail.
        if(tutor!=null&&reserved+text.getLineBottom(0)>cellHeight){
            reserved-=tutor.getMeasuredHeight()+gap;extra.remove(tutor);tutor=null;
        }
        while(!extra.isEmpty()&&reserved+text.getLineBottom(0)>cellHeight){
            TextView omitted=extra.remove(0);
            reserved-=omitted.getMeasuredHeight()+gap;
            if(omitted==place)shortRoom=false;
        }
        py=Math.min(py,Math.max(0,(cellHeight-reserved-text.getLineBottom(0))/2));
        int budget=cellHeight-2*py-reserved;
        while(lines>1&&text.getLineBottom(lines-1)>budget)lines--;
        if(shortRoom&&(place.getLayout().getEllipsisCount(0)>0||place.getPaint().measureText(room)>inner)){
            int split=roomBreak(room);
            if(split>0){
                int before=place.getMeasuredHeight();
                // TextView.checkForRelayout expects LayoutParams after measure,
                // even though the room label has not joined its card yet.
                place.setLayoutParams(ui.lp(-1,-2));
                place.setMaxLines(2);place.setText(room.substring(0,split)+"\n"+room.substring(split));
                place.measure(exact,natural);
                int added=place.getMeasuredHeight()-before;
                int left=cellHeight-reserved-text.getLineBottom(lines-1)-added;
                if(left>=0&&place.getLayout().getLineCount()==2&&place.getLayout().getEllipsisCount(1)==0
                        &&place.getLayout().getLineWidth(0)<=inner&&place.getLayout().getLineWidth(1)<=inner){
                    py=Math.min(py,left/2);
                    budget=cellHeight-2*py-reserved-added;
                }else{
                    place.setMaxLines(1);place.setText(room);
                }
            }
        }
        if(tutor!=null&&lines==text.getLineCount()&&tutor.getPaint().measureText(teacher)>inner){
            int before=tutor.getMeasuredHeight();tutor.setMaxLines(2);tutor.measure(exact,natural);
            if(tutor.getMeasuredHeight()-before+text.getLineBottom(lines-1)>budget)tutor.setMaxLines(1);
        }
        card.setPadding(px,py,px,py);heading.setMaxLines(lines);
        LinearLayout.LayoutParams main=anchor==0?new LinearLayout.LayoutParams(-1,0,1):ui.lp(-1,-2);
        main.topMargin=showFlag?gap:0;card.addView(heading,main);
        for(TextView detail:extra){
            LinearLayout.LayoutParams next=ui.lp(-1,-2);next.topMargin=gap;card.addView(detail,next);
        }
        String location=c.optString("place");
        if(location.isEmpty())location=room;
        card.setContentDescription(title+" "+flag+" "+c.optString("time")+(showRoom?" "+location:"")+(showTeacher?" "+teacher:""));
        ui.tap(card,c.optString("action"));return card;
    }
    TextView courseText(String value,float font,int ink,boolean bold,int lines,int align){
        TextView v=ui.bounded(value,font,ink,bold,lines);
        float scale=ui.getResources().getConfiguration().fontScale;
        float cap=ui.safeWidth()>=dp(650)?1.38f:1.24f;
        v.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP,font*Math.min(cap,Math.max(1,scale)));v.setGravity(align|Gravity.TOP);
        v.setLineSpacing(0,1f);return v;
    }
    private final GlassSwitch.Transition toggling=new GlassSwitch.Transition();
    View settingSwitch(JSONObject data){
        return new GlassSwitch(ui,data,true,toggling,value->{
            if(value!=data.optBoolean("on"))ui.send(data.optString("action"));
        });
    }
    View formSwitch(JSONObject data){
        return new GlassSwitch(ui,data,false,toggling,value->ui.field(data.optInt("id"),value?"1":"0"));
    }
    View preview(JSONObject data){
        JSONObject style=data.optJSONObject("style");JSONArray rows=data.optJSONArray("choices");
        if(style==null||rows==null||rows.length()==0)return ui.column();
        int count=rows.length();
        GridTheme theme=new GridTheme(ui,style);
        int gap=dp(style.optInt("gap",5)),gapV=dp(style.optInt("vertical",5));
        int width=Math.max(1,(available()-dp(18)-(count-1)*gap)/count);
        boolean wide=ui.safeWidth()>=dp(650),compact=style.optInt("stretch")==-1;
        float scale=Math.min(wide?1.38f:1.24f,Math.max(1,ui.getResources().getConfiguration().fontScale));
        int[] spans=new int[count],heights=new int[count];
        int tallest=0;
        for(int i=0;i<count;i++){
            JSONObject lesson=rows.optJSONObject(i);
            int span=spans[i]=courseSpan(lesson.optInt("first"),lesson.optInt("last"));
            int minimum=dp(((span==1?28:48)+detailHeight(style,wide,compact,span))*scale);
            int preferred=dp((compact?48:58)*Math.min(2,span))-gapV/2;
            heights[i]=GridTheme.stretched(Math.max(minimum,preferred),style.optInt("stretch"));
            tallest=Math.max(tallest,heights[i]);
        }
        final int height=tallest;
        LinearLayout box=new LinearLayout(host){
            @Override protected void onDraw(Canvas canvas){
                super.onDraw(canvas);
                theme.background(canvas,getWidth(),getHeight(),false);
                float step=(getWidth()-dp(18)+gap)/(float)count;
                for(int i=1;i<count;i++){
                    float x=dp(9)+i*step-gap*.5f;
                    theme.divider(canvas,false,x,dp(5),getHeight()-dp(5),false);
                }
                theme.divider(canvas,true,dp(5),dp(9)+height+gapV*.5f,getWidth()-dp(5),false);
            }
        };
        box.setOrientation(LinearLayout.VERTICAL);box.setWillNotDraw(false);box.setClipToOutline(true);
        ui.surface(box,22);ui.pad(box,9,9);
        LinearLayout strip=ui.row();strip.setGravity(Gravity.TOP);box.addView(strip,ui.lp(-1,height));
        for(int i=0;i<rows.length();i++){
            LinearLayout.LayoutParams param=ui.flex(heights[i]);if(i>0)param.leftMargin=gap;
            strip.addView(course(rows.optJSONObject(i),style,wide,false,compact,width,heights[i],spans[i]),param);
        }
        LinearLayout markers=ui.row();
        for(int i=0;i<rows.length();i++){
            JSONObject next=rows.optJSONObject((i+2)%count);
            View hint=new View(host);hint.setBackground(GridTheme.paint(ui,style,next.optInt("tone"),false,GridTheme.faded(style,next),5));
            LinearLayout.LayoutParams param=ui.flex(dp(9));if(i>0)param.leftMargin=gap;markers.addView(hint,param);
        }
        LinearLayout.LayoutParams params=ui.lp(-1,dp(9));params.topMargin=gapV;box.addView(markers,params);
        box.setContentDescription("课表格子预览");return box;
    }
}
