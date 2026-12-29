package app.guanke.campus;

import android.graphics.*;
import android.os.*;
import android.text.*;
import android.text.style.*;
import android.util.SparseIntArray;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;
import java.util.*;
import java.util.regex.*;

/** Virtual native rows with shared horizontal scroll positions per table. */
final class OutlineText extends OutlineSheet {
    private final OutlineWord word;
    private final ListView list;
    private final LinearLayout finder;
    private final EditText query;
    private final TextView matches;
    private final ImageButton toggle;
    private final Rows adapter=new Rows();
    private final SparseIntArray offsets=new SparseIntArray();
    private final Map<Integer,int[]> columns=new HashMap<>();
    private final ArrayList<Integer> hits=new ArrayList<>();
    private final Runnable findLater=this::find;
    private Pattern search;
    private int selected=-1,font=16,available;
    private boolean linked;
    private OutlinePdf gallery;
    OutlineText(MainActivity app,OutlineWord doc,String title,String ext,Runnable original,java.io.File file,java.util.concurrent.ExecutorService queue){
        super(app,title,ext.toUpperCase(Locale.ROOT)+" · 正文与表格");
        word=doc;
        toggle=action(bar,"search","查找正文",v->toggleSearch());
        action(bar,"external-link","用其他应用打开文件",v->original.run());

        finder=row();finder.setPadding(dp(12),0,dp(8),dp(6));
        finder.setBackground(WindowGlass.bar(finder,dark));
        query=new EditText(app);query.setHint("查找正文");query.setSingleLine(true);
        query.setTextColor(ink);query.setHintTextColor(secondary);query.setTextSize(15);
        query.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH|EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        query.setFilters(new InputFilter[]{new InputFilter.LengthFilter(64)});
        query.setBackground(surface(wash,14));query.setPadding(dp(13),dp(8),dp(8),dp(8));
        query.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        query.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int a,int b,int c){}
            public void onTextChanged(CharSequence s,int a,int b,int c){}
            public void afterTextChanged(Editable s){
                query.removeCallbacks(findLater);query.postDelayed(findLater,180);
            }
        });
        query.setOnEditorActionListener((v,code,key)->{
            if(code!=EditorInfo.IME_ACTION_SEARCH)return false;
            query.removeCallbacks(findLater);find();hideKeyboard();return true;
        });
        finder.addView(query,fr(dp(43)));
        matches=line("",12,secondary,false);matches.setPadding(dp(6),0,dp(6),0);
        finder.addView(matches,lp(-2,-2));
        action(finder,"chevron-up","上一处",v->step(-1));action(finder,"chevron-down","下一处",v->step(1));
        finder.setVisibility(View.GONE);root.addView(finder,lp(-1,-2));

        list=new ListView(app);
        list.setDivider(null);list.setSelector(android.R.color.transparent);
        list.setItemsCanFocus(true);list.setClipToPadding(false);
        list.setPadding(dp(14),dp(8),dp(14),dp(26));
        list.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
        list.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            int width=r-l-list.getPaddingLeft()-list.getPaddingRight();
            if(width>0&&width!=available){available=width;measureColumns();list.post(adapter::notifyDataSetChanged);}
        });
        available=Math.max(dp(230),app.getResources().getDisplayMetrics().widthPixels-dp(28));
        measureColumns();list.setAdapter(adapter);fill(list);

        LinearLayout footer=row();footer.setPadding(dp(14),dp(5),dp(8),dp(6));
        footer.setBackground(WindowGlass.bar(footer,dark));
        TextView guide=line(doc.images.isEmpty()?"左右滑动查看表格，插图请在完整文档中查看":"表格可横滑",12,secondary,false);
        Glyph.prefix(guide,"book-text",dp(15),dp(5));guide.setMaxLines(2);
        footer.addView(guide,fr(-2));
        if(!word.images.isEmpty()){
            TextView photos=line("插图 "+doc.images.size(),13,blue,true);
            photos.setGravity(Gravity.CENTER);photos.setPadding(dp(10),0,dp(10),0);
            photos.setBackground(new WindowActionGlass(photos,dark,false,host.allowMotion()));
            host.windowUI().touchFeedback(photos);
            Glyph.prefix(photos,"scan-line",dp(18),dp(5));
            photos.setOnClickListener(v->{
                if(gallery!=null&&gallery.isShowing())return;
                gallery=new OutlinePdf(host,file,title,queue,original,()->{
                    if(gallery!=null)gallery.dismiss();
                    host.note("这张插图暂时无法读取，请下载文件后查看。");
                },doc);
                gallery.show();
            });
            footer.addView(photos,lp(-2,dp(42)));
        }
        action(footer,"minus","缩小字号",v->resize(-2));
        action(footer,"plus","放大字号",v->resize(2));
        root.addView(footer,lp(-1,-2));
    }
    @Override protected void onStop(){query.removeCallbacks(findLater);if(gallery!=null)gallery.dismiss();gallery=null;super.onStop();}
    private void hideKeyboard(){host.getSystemService(InputMethodManager.class).hideSoftInputFromWindow(query.getWindowToken(),0);}
    private void toggleSearch(){
        boolean open=finder.getVisibility()!=View.VISIBLE;
        finder.setVisibility(open?View.VISIBLE:View.GONE);
        toggle.setSelected(open);
        toggle.setColorFilter(open?Color.WHITE:blue);
        toggle.setBackground(new WindowActionGlass(toggle,dark,open,host.allowMotion()));
        if(open){
            WindowGlass.enter(finder,host.allowMotion());
            query.requestFocus();query.post(()->{if(isShowing())host.getSystemService(InputMethodManager.class).showSoftInput(query,InputMethodManager.SHOW_IMPLICIT);});
        }else{
            hideKeyboard();query.setText("");query.removeCallbacks(findLater);find();list.requestFocus();
        }
    }
    private void resize(int delta){
        int size=Math.min(28,Math.max(12,font+delta));
        if(size==font)return;
        int pos=list.getFirstVisiblePosition();
        font=size;measureColumns();adapter.notifyDataSetChanged();list.setSelection(pos);
        subtitle.setText("正文与表格 · 字号 "+font);
    }
    private void find(){
        String key=query.getText().toString().trim();
        search=key.isEmpty()?null:Pattern.compile(Pattern.quote(key),Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE);
        hits.clear();selected=-1;
        if(search!=null)for(int i=0;i<word.blocks.size();i++){
            for(String s:word.blocks.get(i).text)if(search.matcher(s).find()){hits.add(i);break;}
        }
        step(1);
    }
    private void step(int delta){
        if(hits.isEmpty()){
            matches.setText(search==null?"":"未找到");adapter.notifyDataSetChanged();return;
        }
        selected=selected<0?0:Math.floorMod(selected+delta,hits.size());
        matches.setText((selected+1)+" / "+hits.size());
        int pos=hits.get(selected);
        OutlineWord.Block b=word.blocks.get(pos);
        if(b.table!=0){
            int scroll=0,index=0;
            for(int k=0;k<b.text.length;k++){
                if(search.matcher(b.text[k]).find())break;
                for(int j=0;j<b.spans[k];j++)scroll+=columns.get(b.table)[index++];
            }
            offsets.put(b.table,Math.max(0,scroll-dp(4)));
        }
        adapter.notifyDataSetChanged();list.setSelectionFromTop(pos,dp(8));
    }
    private CharSequence highlight(String text,boolean current){
        if(search==null)return text;
        Matcher match=search.matcher(text);
        SpannableString result=null;
        int count=0;
        while(count++<120&&match.find()){
            if(result==null)result=new SpannableString(text);
            result.setSpan(new BackgroundColorSpan(current?0xffffce56:0xffffeca8),match.start(),match.end(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            result.setSpan(new ForegroundColorSpan(0xff251703),match.start(),match.end(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return result==null?text:result;
    }
    private void measureColumns(){
        offsets.clear();columns.clear();
        float scale=host.getResources().getDisplayMetrics().scaledDensity;
        for(OutlineWord.Block b:word.blocks)if(b.table!=0){
            int[] widths=columns.get(b.table);
            if(widths==null){widths=new int[64];columns.put(b.table,widths);}
            int k=0;
            for(int i=0;i<b.text.length;i++){
                int len=b.text[i].length();
                int units=Math.min(15,Math.max(3,(int)Math.ceil(Math.sqrt(len*3.0))));
                int width=(int)Math.ceil((units*font*scale+dp(22))/b.spans[i]);
                for(int n=0;n<b.spans[i];n++){widths[k]=Math.max(widths[k],width);k++;}
            }
        }
        for(int[] widths:columns.values()){
            int total=0,n=0;
            for(int size:widths){if(size>0)n++;total+=size;}
            if(n>0&&total<available)for(int i=0;i<n;i++)widths[i]+=(available-total)/n;
        }
    }
    private final class TableRow extends HorizontalScrollView {
        int group;
        final LinearLayout cells;
        TableRow(){
            super(host);setFillViewport(false);setHorizontalScrollBarEnabled(false);
            setOverScrollMode(OVER_SCROLL_NEVER);cells=row();
            addView(cells,new FrameLayout.LayoutParams(-2,-2));
        }
        @Override protected void onLayout(boolean changed,int l,int t,int r,int b){
            super.onLayout(changed,l,t,r,b);
            int x=offsets.get(group);if(x!=getScrollX())scrollTo(x,0);
        }
        @Override protected void onScrollChanged(int x,int y,int oldX,int oldY){
            super.onScrollChanged(x,y,oldX,oldY);
            if(group==0||linked||isInLayout()||getParent()!=list)return;
            linked=true;
            offsets.put(group,x);
            for(int j=0;j<list.getChildCount();j++){
                View v=list.getChildAt(j);
                if(v!=this&&v instanceof TableRow&&((TableRow)v).group==group)v.scrollTo(x,0);
            }
            linked=false;
        }
    }
    private final class Rows extends BaseAdapter {
        public int getCount(){return word.blocks.size();}
        public OutlineWord.Block getItem(int i){return word.blocks.get(i);}
        public long getItemId(int i){return i;}
        public int getViewTypeCount(){return 2;}
        public int getItemViewType(int i){return getItem(i).table==0?0:1;}
        public boolean areAllItemsEnabled(){return false;}
        public boolean isEnabled(int position){return false;}
        public View getView(int pos,View old,ViewGroup container){
            OutlineWord.Block b=getItem(pos);
            boolean active=selected>=0&&hits.get(selected)==pos;
            if(b.table==0){
                TextView p=old instanceof TextView?(TextView)old:line("",font,ink,false);
                p.setTextSize(b.heading?font+2:font);
                p.setTypeface(b.heading?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
                p.setPadding(dp(4),dp(b.heading?13:5),dp(4),dp(6));p.setLineSpacing(dp(3),1.22f);
                p.setTextIsSelectable(true);p.setText(highlight(b.text[0],active));
                return p;
            }
            TableRow view=old instanceof TableRow?(TableRow)old:new TableRow();
            view.group=b.table;
            int[] widths=columns.get(b.table);
            LinearLayout line=view.cells;
            while(line.getChildCount()>b.text.length)line.removeViewAt(line.getChildCount()-1);
            int k=0,used=0;
            for(int c=0;c<b.text.length;c++){
                int width=0;
                for(int j=0;j<b.spans[c];j++)width+=widths[k++];
                used+=width;
                TextView cell=(TextView)line.getChildAt(c);
                if(cell==null){
                    cell=line("",font-1,ink,false);cell.setTextIsSelectable(true);
                    cell.setGravity(Gravity.START|Gravity.TOP);
                    cell.setPadding(dp(9),dp(10),dp(9),dp(10));cell.setLineSpacing(dp(3),1.12f);
                    line.addView(cell);
                }
                cell.setTypeface(b.heading?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
                cell.setTextSize(Math.max(12,font-1));cell.setText(highlight(b.text[c],active));
                cell.setTextColor(b.heading?blue:ink);
                cell.setBackgroundColor(b.heading?accent:((pos+c)%2==0?wash:paper));
                cell.setLayoutParams(lp(width,-1));
            }
            while(k<widths.length)used+=widths[k++];
            line.setMinimumWidth(used);
            return view;
        }
    }
}
