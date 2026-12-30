'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
const kotlin=name=>read('android/app/src/main/kotlin/app/guanke/campus/'+name+'.kt')
const pair=kotlin('ServiceRowsGrades'),rows=kotlin('CampusRows'),cells=kotlin('ServiceRows')
const rules=path.resolve(__dirname,'../android/app/src/main/java/app/guanke/campus/ServiceRowRules.java')

test('Android 成绩 · 文字成绩、跨期提示、换行属性和独立勾选各有位置',()=>{
 assert.match(read('web/native.js'),/termHint:/)
 for(const key of ['title','value','credit','point','term','termHint','creditPoint','category','courseAttribute','attribute','flag']){
  assert.ok(pair.includes('row.serviceText("'+key+'")'),key)
 }
 for(const slot of ['TITLE','TERM','SCORE','BADGE','META'])assert.ok(pair.includes(slot+' ->'))
 assert.match(pair,/grade\.hint\.ifBlank \{ grade\.term \}/)
 assert.match(pair,/grade\.preview -> Box[\s\S]*?else -> ServiceButton\(ui, grade\.row/)
 assert.match(pair,/val touch = 48\.dp\.roundToPx\(\)/)
 assert.match(pair,/if \(band == SCORE && grade\.selectable\) touch else 0/)
 assert.match(pair,/SCORE -> IwText\(grade\.score, ui\.statusInk\(grade\.row, ui\.ink\), 25, true, numeric = true\)/)
 assert.doesNotMatch(pair,/grade\.score\.length|maxLines|Ellipsis/)
 assert.match(pair,/ServiceRowRules\.textWidth\(width, inset, reserve\)/)
 assert.match(pair,/bands\[band\]\.baseline - baselines\[i\]\[band\]/)
 assert.match(pair,/if \(grade.selectable\) GradeCheck\(ui, grade\)/)
 assert.match(pair,/val on = grade\.row\.optBoolean\("on"\)[\s\S]*?\.toggleable\(value = on,[\s\S]*?onValueChange = \{ checked -> ui\.field\(grade.id, if \(checked\) "1" else "0"\)/)
 assert.doesNotMatch(pair,/rememberSaveable|onSizeChanged|LaunchedEffect|\.animateContentSize/)
 assert.match(rows,/serviceGradeColumns\(width, scale\)/)
 assert.match(rows,/columns == 2 && nextType == "grade"/)
 assert.match(rows,/"grade" -> ServiceGradePair\(ui, entries\)/)
 const identity=rows.slice(rows.indexOf('val base ='),rows.indexOf('cells.add('))
 assert.ok(identity.includes('ordinal'))
 assert.doesNotMatch(identity,/"on"|\.toString\(\)/)
 assert.match(kotlin('CampusPanels'),/items\(cards, key = \{ it\.id \}/)
})

test('Android 学业概览与分析 · 同组等宽数字，长文字自动换行',()=>{
 const school=kotlin('DashboardCenters'),analysis=kotlin('DashboardCharts'),design=kotlin('CampusDesign')
 assert.match(design,/fontFeatureSettings = if \(numeric\) "tnum" else null/)
 assert.match(school,/metrics\.take\(2\)\.forEach[\s\S]*?SchoolMeasure\(ui,/)
 assert.match(school,/Modifier\.weight\(1f\)\.alignBy\(LastBaseline\)\) \{ SchoolMeasure/)
 for(const side of ['first','second'])assert.ok(school.includes('Box(Modifier.alignByBaseline()) { '+side+'() }'))
 const measure=school.slice(school.indexOf('private fun SchoolMeasure('),school.indexOf('internal fun DashboardSemester('))
 assert.equal((measure.match(/IwText\(amount, -1, 22, true, numeric = true\)/g)||[]).length,1)
 assert.match(measure,/second = number[\s\S]*caption\(\)\s+number\(\)/)
 assert.match(school,/width\(a, leftSize\) \+ width\(b, rightSize\) \+ space <= constraints\.maxWidth/)
 assert.match(school,/else Column\(verticalArrangement = Arrangement\.spacedBy\(4.dp\)\)/)
 assert.match(analysis,/ServiceStats\(ui, item\)/)
 assert.match(school,/ServiceStatsBand\(ui, group, columns, false, false\)/)
 const stats=cells.slice(cells.indexOf('internal fun ServiceStats('),cells.indexOf('private fun ServiceCredit'))
 assert.ok(stats.includes('internal fun ServiceStatsBand('))
 assert.ok(stats.includes('if (fields.isEmpty()) return'))
 assert.match(stats,/private fun statSize\(lead: Boolean\) = if \(lead\) 21 else 18/)
 assert.match(stats,/val size = statSize\(lead\)\s+Layout\(/)
 assert.match(stats,/if \(entries\.size == 3\) ServiceStatsTriple\(ui, entries, lead, pixels\)/)
 assert.match(stats,/ServiceRowRules\.statWidths\(width - spacing \* \(fields\.size - 1\), minimum, ideal\)/)
 assert.match(stats,/Modifier\.width\(valueWidth\)\.alignByBaseline\(\)/)
 assert.match(stats,/IwText\(value, accent, size, true, visual, align = TextAlign\.Center, numeric = true\)/)
 assert.match(stats,/bands\[0\]\.place\(inset, 0\)[\s\S]*?bands\[1\]\.place\(valuesEnd, 3\.dp\.roundToPx\(\)\)/)
 assert.match(stats,/text\.placeRelative\([^\n]*bands\[band\]\.baseline - baselines\[i\]\[band\]/)
 assert.match(stats,/val units = maxWidth\.value \/ LocalDensity\.current\.fontScale/)
})

test('Android 成绩行 JVM · 两列共享标题和首行基线，长分数和勾选不挤占学分',t=>{
 const bin=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name+(process.platform==='win32'?'.exe':'')):name
 const run=(name,args)=>spawnSync(bin(name),args,{encoding:'utf8',timeout:30000})
 if(run('javac',['-version']).error?.code==='ENOENT')return t.skip('需要 JDK 或 JAVA_HOME')
 const source=`package app.guanke.campus;
import app.guanke.campus.ServiceRowRules.Band;
public class GradeFixture {
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 public static void main(String[] args){
   check(ServiceRowRules.gradeColumns(248f,1f)==2);
   check(ServiceRowRules.gradeColumns(340f,1.6f)==2);
   check(ServiceRowRules.gradeColumns(240f,1.5f)==2);
   check(ServiceRowRules.gradeColumns(275f,2f)==1);
   check(ServiceRowRules.gradeColumns(500f,2f)==2);
   // 420 dpi, 1.4x system type, 794px panel content width. Give the
   // longer label enough room by using spare width in the last column.
   int[] numbers={181,181,126},titles={275,187,187};
   int[] large=ServiceRowRules.statWidths(794-2*13,numbers,titles);
   check(large.length==3 && large[0]>=275 && large[1]>=187 && large[2]>=187);
   for(int room=355;room<1220;room++){
     int[] widths=ServiceRowRules.statWidths(room,numbers,titles);
     if(room<488){check(widths.length==0);continue;}
     check(widths.length==3 && widths[0]+widths[1]+widths[2]==room);
     for(int i=0;i<3;i++)check(widths[i]>=(room<649?numbers[i]:titles[i]));
   }
   check(ServiceRowRules.paired(794,16,24,207));
   check(ServiceRowRules.paired(526,16,24,207));
   check(!ServiceRowRules.paired(525,16,24,207));
   Band values=new Band(),labels=new Band();
   int[] ascent={47,41,41},caption={25,24,25};
   for(int i=0;i<3;i++){values.include(i==1?89:61,ascent[i]);labels.include(33,caption[i]);}
   int valueEnd=values.place(10,0),labelEnd=labels.place(valueEnd,6);
   for(int i=0;i<3;i++){
     int valueTop=values.baseline-ascent[i],labelTop=labels.baseline-caption[i];
     check(valueTop+ascent[i]==57&&labelTop+caption[i]==valueEnd+31);
     check(valueTop+(i==1?89:61)+6<=labelTop&&labelTop+33<=labelEnd);
   }
   for(int w=115;w<=440;w++){
     check(ServiceRowRules.textWidth(w,11,0)==w-22);
     check(ServiceRowRules.textWidth(w,11,48)==w-59);
   }
   Band touch=new Band();
   touch.include(20,15);touch.minimum(48);
   check(touch.place(60,3)==111 && touch.center(48)==63);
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
  const compile=run('javac',['--release','8','-encoding','UTF-8','-d',dir,rules,file])
  assert.equal(compile.status,0,compile.error?.message||compile.stderr)
  const result=run('java',['-cp',dir,'app.guanke.campus.GradeFixture'])
  assert.equal(result.status,0,result.error?.message||result.stderr)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})

test('成绩类别 · 六组配色在浅色与深色模式均有 4.5 以上的文字对比度，列表与详情共用标签',()=>{
 const chip=pair.slice(pair.indexOf('fun ServiceCourseBadge('),pair.indexOf('private class GradeData'))
 const palette=[...chip.matchAll(/(?:"(\w+)"|else) -> if \(night\) 0xff(\w{6}) to 0xff(\w{6}) else 0xff(\w{6}) to 0xff(\w{6})/g)]
 assert.deepEqual(palette.map(row=>row[1]||'other'),['required','major','general','limited','elective','other'])
 const luminance=rgb=>rgb.match(/../g).map(a=>Number.parseInt(a,16)/255)
 .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 for(const offset of [2,4]){
  const colors=new Set()
  for(const pair of palette){
   const [a,b]=[luminance(pair[offset]),luminance(pair[offset+1])].sort((a,b)=>a-b)
   assert.ok((b+.05)/(a+.05)>=4.5,pair[1])
   colors.add(pair[offset+1])
  }
  assert.equal(colors.size,6)
 }
 assert.match(pair,/ServiceCourseBadge\(ui, grade\.badge, grade\.row\.serviceText\("gradeKind"\)\)/)
 assert.match(cells,/ServiceCourseBadge\(ui, category, item\.serviceText\("gradeKind"\)\)/)
 assert.match(pair,/\.measure\(Constraints\(maxWidth = limit\)\)/)
 assert.doesNotMatch(chip,/maxLines|Ellipsis/)
})
