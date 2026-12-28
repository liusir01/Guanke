'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
const java=name=>read('android/app/src/main/java/app/guanke/campus/'+name+'.java')
const pair=java('GradePair'),panels=java('Panels'),study=java('StudyRows')

test('Android 成绩 · 文字成绩、跨期提示、换行属性和独立勾选各有位置',()=>{
 assert.match(read('web/native.js'),/termHint:/)
 for(const key of ['title','value','credit','point','term','termHint','creditPoint','category','courseAttribute','attribute','flag']){
  assert.ok(panels.includes('r.optString("'+key+'")'),key)
 }
 for(const slot of ['TITLE','TERM','SCORE','TAG','META'])assert.ok(panels.includes('card.line(GradePair.'+slot+','))
 assert.match(panels,/if\(!hint\.isEmpty\(\)\)/)
 assert.match(panels,/if\(!preview\)ui\.tap\(card,r\.optString\("action"\)\)/)
 assert.match(pair,/touchSize=ui\.dp\(48\)/)
 assert.match(pair,/limit-=pick\.getMeasuredWidth\(\)/)
 assert.match(pair,/baseline-text\.getBaseline\(\)/)
 assert.match(study,/name\.equals\("on"\)\)continue/)
 assert.match(study,/i\+1<start\+columns/)
 assert.match(study,/updateChecks\(ui\.components,rows,start\)/)
 assert.match(panels,/setOnCheckedChangeListener\(null\);[\s\S]*?setChecked\(r\.optBoolean\("on"\)\);[\s\S]*?ui\.field\(r\.optInt\("id"\)/)
})

test('Android 学业概览与分析 · 同组数字同字号，共用基线和等宽数字',()=>{
 const school=java('SchoolPane'),term=java('TermViews')
 assert.match(school,/mark\(measure,stack\?26:size\)/)
 assert.match(school,/group\.setBaselineAlignedChildIndex\(1\)/)
 assert.match(school,/pair\.setBaselineAligned\(!stack\)/)
 assert.match(term,/pair\.setGravity\(Gravity\.TOP\);pair\.setBaselineAligned\(true\)/)
 for(const name of ['title','value','hint'])assert.ok(term.includes(name+'.setFontFeatureSettings("tnum")'))
 assert.match(study,/line\.setGravity\(Gravity\.TOP\);line\.setBaselineAligned\(true\)/)
})

test('Android 成绩行 JVM · 两列共享标题和首行基线，长分数和勾选不挤占学分',t=>{
 const bin=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const run=(name,args)=>spawnSync(bin(name),args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const band=pair.slice(pair.indexOf('static final class Band {'),pair.indexOf('    final Band[] bands'))
 assert.ok(band.includes('int place('))
 const source='public class GradeFixture {\n'+band+`
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 public static void main(String[] args){
   Band title=new Band(),term=new Band(),score=new Band(),tag=new Band(),meta=new Band();
   title.include(19,14);title.include(57,15);
   int y=title.place(11,0);
   check(y==68&&title.baseline==26);
   check(term.place(y,3)==y);
   term.include(16,12);y=term.place(y,3);check(y==87);
   score.include(30,23);score.include(37,26);
   int end=score.place(y,7);
   check(score.baseline-26==94&&score.baseline-23==97&&end==131);
   score.include(48,32);score.include(68,28);
   end=score.place(y,7);
   check(score.baseline-32>=y+7&&score.baseline-28+68<=end);
   check(score.baseline-23+30<=end&&score.baseline-26+37<=end);
   tag.include(32,12);end=tag.place(end,3);
   meta.include(14,9);meta.include(28,11);
   check(meta.place(end,6)==end+34);
   check(meta.baseline-9>=end+6&&meta.baseline-11>=end+6);
 }
}`
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'guanke-grade-'))
 try{
  const file=path.join(dir,'GradeFixture.java')
  fs.writeFileSync(file,source)
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',dir,file])
  assert.equal(compile.status,0,compile.error?.message||compile.stderr)
  const result=run('java',['-cp',dir,'GradeFixture'])
  assert.equal(result.status,0,result.error?.message||result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('成绩类别 · 六组配色在浅色与深色模式均有 4.5 以上的文字对比度，列表与详情共用标签',()=>{
 const chip=panels.slice(panels.indexOf('TextView courseBadge('),panels.indexOf('View grade('))
 const palette=[...chip.matchAll(/(?:case "(\w+)"|default):fg=dark\?0xff(\w{6}):0xff(\w{6});bg=dark\?0xff(\w{6}):0xff(\w{6})/g)]
 assert.deepEqual(palette.map(row=>row[1]||'other'),['required','major','general','limited','elective','other'])
 const luminance=rgb=>rgb.match(/../g).map(a=>Number.parseInt(a,16)/255)
 .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 for(const offset of [2,3]){
  const colors=new Set()
  for(const pair of palette){
   const [a,b]=[luminance(pair[offset]),luminance(pair[offset+2])].sort((a,b)=>a-b)
   assert.ok((b+.05)/(a+.05)>=4.5,pair[1])
   colors.add(pair[offset+2])
  }
  assert.equal(colors.size,6)
 }
 assert.match(panels,/courseBadge\(tag,r.optString\("gradeKind"\)\)/)
 assert.match(java('NativeUI'),/components.courseBadge\(data.optString\("attribute"\),data.optString\("gradeKind"\)\)/)
 assert.match(pair,/i==TAG\?MeasureSpec.AT_MOST/)
})
