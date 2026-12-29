'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const read=name=>fs.readFileSync(path.join(__dirname,'../android/app/src/main/java/app/guanke/campus',name+'.java'),'utf8')
const ui=read('NativeUI'),study=read('StudyRows'),activity=read('MainActivity'),header=read('SheetHeader')
const panel=ui.slice(ui.indexOf('void showPanel('),ui.indexOf('private static final class SheetBlur'))

test('原生二级页 · 查询和普通面板按内容测量，输入法上方保留可滚动正文',()=>{
 const measure=panel.slice(panel.indexOf('sheetScroll=new ScrollView'),panel.indexOf('sheetScroll.setClipToPadding'))
 assert.match(measure,/panelBodyLimit\(window,head.getMeasuredHeight\(\),footer==null\?0:footer.getMeasuredHeight\(\)/)
 assert.match(measure,/NativeUI.this.getHeight\(\)-NativeUI.this.getPaddingTop\(\)-sheetBottom\(\)/)
 assert.match(measure,/super.onMeasure\(ws,MeasureSpec.makeMeasureSpec\(h,MeasureSpec.AT_MOST\)\)/)
 assert.doesNotMatch(measure,/EXACTLY|postDelayed|requestLayout/)
 assert.match(panel,/sheetScroll.addView\(body,new ScrollView.LayoutParams\(-1,-2\)\)/)
 assert.match(panel,/if\(query&&!fresh&&!replace&&!theme[\s\S]*studyRows.update\(body,[^\n]+false\);[\s\S]*return;[\s\S]*studyRows.clear\(\)/)
 assert.match(ui,/keyboard<=bottomSafe\?Gravity.CENTER_VERTICAL:Gravity.BOTTOM/)
 assert.match(ui,/p.gravity=panelGravity\(\);p.bottomMargin=sheetBottom\(\)/)
 assert.match(panel,/new GlassMaterial.Shell\(this,30,true\)/)
})

test('安卓选项 · 奇数专业、单一搜索结果和学期统计的空位与可点项高度一致',()=>{
 const options=ui.slice(ui.indexOf('View choices(JSONObject'),ui.indexOf('private Long fieldDate'))
 assert.match(options,/group\.addView\(cell,choiceSlot\(large\|\|commands,i%columns\)\)/)
 assert.match(options,/new Space\(host\),choiceSlot\(large\|\|commands,group\.getChildCount\(\)\)/)
 assert.match(options,/flex\(equalHeight\?LayoutParams\.MATCH_PARENT:LayoutParams\.WRAP_CONTENT\)/)
 assert.match(options,/if\(equalHeight&&index>0\)slot\.leftMargin=dp\(10\)/)
 const profile=read('ProfilePane')
 assert.match(profile,/if\(metric==null\)\{line\.addView\(new Space\(ui\.host\),ui\.flex\(-1\)\)[\s\S]*line\.addView\(cell,ui\.flex\(-1\)\)/)
})

test('嵌套面板只有一个返回，点击遮罩、下拉和系统返回均交给路由处理',()=>{
 assert.match(panel,/boolean nested=panel.optBoolean\("back"\)/)
 assert.match(panel,/if\(nested\)head.addView\(roundControl\("chevron-left","nativeBack"/)
 assert.match(panel,/if\(!nested\)head.addView\(roundControl\("x","close"/)
 assert.match(panel,/mask.setOnClickListener\([^\n]*!panel.optBoolean\("form"\)[^\n]*host.event\("back"/)
 assert.match(header,/if \(leave && !ui.applyingPaper\(\)\) ui.host.event\("back"/)
 assert.match(activity,/registerBack\(this::back\)[\s\S]*onBackPressed\(\)\{back\(\);\}[\s\S]*window.gkBack && window.gkBack\(\)/)
 assert.match(panel,/restoreOffset\(sheetScroll,previous\)/)
 assert.match(ui,/void hidePanel\(\)[\s\S]*panelOffsets.clear\(\)/)
})

test('纯文字 · 长段落占整栏，保留标题层级、选取和警告提示',()=>{
 const passage=study.slice(study.indexOf('private View passage('),study.indexOf('View note('))
 assert.match(passage,/setAccessibilityHeading\(true\)/)
 assert.match(passage,/setLineSpacing\(dp\(4\),1.12f\)/)
 assert.match(passage,/setTextIsSelectable\(true\)/)
 assert.doesNotMatch(passage,/setMaxLines|setEllipsize|Glyph.icon/)
 assert.match(study,/if\(!warn&&reading\(title,sub\)\)return passage\(title,sub\)/)
 assert.match(ui,/"aboutBrand".equals\(r.optString\("type"\)\)[\s\S]*\.aboutBrand\(layout,r\)/)
})

test('JVM · 小屏、大字、键盘和固定操作区的高度上限，三级导航回退和同页更新',t=>{
 const run=(cmd,args)=>spawnSync(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',cmd+(process.platform==='win32'?'.exe':'')):cmd,args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gk-panel-'))
 try{
  const file=path.join(dir,'Panel.java')
  fs.writeFileSync(file,`import java.util.HashMap;
  public class Panel {
    ${ui.slice(ui.indexOf('static final class PanelOffsets'),ui.indexOf('void showPanel('))}
    ${study.slice(study.indexOf('static boolean reading('),study.indexOf('private View passage('))}
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args){
        for(int window:new int[]{0,90,225,360,780,1100,2400})
        for(int header:new int[]{64,82,120,196})
        for(int footer:new int[]{0,56,114}){
            int padding=11,room=Math.max(0,window-header-padding);
            int available=panelBodyLimit(window,header,footer,padding,room);
            check(available>=0&&available<=room);
            if(available>0)check(available+footer+padding+header<=Math.round(window*.96f));
            check(panelBodyLimit(window,header,footer,padding,room/2)<=available);
        }
        check(panelBodyLimit(800,64,0,11,725)==693);
        check(panelBodyLimit(800,64,58,11,220)==162);
        PanelOffsets p=new PanelOffsets();
        check(p.change("","settings|选项|1",0,0)==0);
        check(p.change("settings|选项|1","about|关于|2",181,1)==0);
        check(p.change("about|关于|2","version|版本|3",327,1)==0);
        check(p.change("version|版本|3","version|版本|3",28,1)==28);
        check(p.change("version|版本|3","about|关于|4",28,-1)==327);
        check(p.change("about|关于|4","settings|选项|5",499,-1)==181);
        check(p.change("study|成绩|list|6","study|成绩|details|7",981,1)==0);
        check(p.change("study|成绩|details|7","study|成绩|list|8",6,-1)==981);
        p.change("study|成绩|list|8","study|成绩|details|9",119,1);
        p.clear();
        check(p.change("study|成绩|details|9","study|成绩|list|10",0,-1)==0);
        check(!reading("短提示","")&&reading("公告","第1段\\n第2段"));
    }
  }`)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',dir,file])
  assert.equal(compile.status,0,compile.stderr)
  const result=run('java',['-cp',dir,'Panel'])
  assert.equal(result.status,0,result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
