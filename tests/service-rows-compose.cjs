'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const kt=name=>read('android/app/src/main/kotlin/app/guanke/campus/ServiceRows'+name+'.kt')
const [base,choice,grade]=['','Choices','Grades'].map(kt)
const source=read('web/native.js')
const segment=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)))
// Exercise the real native.js serializers without loading a browser, a user
// profile or any assets belonging to school services.
function serializer(){
  return vm.runInNewContext([
    segment(' const plain=', ' let nextFrame'),
    source.split('\n').find(line=>line.startsWith(' const block=')),
    segment(' const courseIcons=', ' function weekPicker('),
    '({describe,fields})'
  ].join('\n'),{GKStatus:{grade:()=>1,enrollment:value=>value==='已修'?1:7}})
}
function node(cls,dataset={},selectors={}){
  const get=key=>typeof selectors[key]==='string'?{textContent:selectors[key]}:selectors[key]
  return {nodeType:1,tagName:'DIV',classList:{contains:name=>name===cls},dataset,
    matches:()=>false,hasAttribute:()=>false,querySelector:get,querySelectorAll:key=>get(key)||[]}
}
test('Service rows are Compose-only, with glass restricted to actionable rows',()=>{
  const all=[base,choice,grade].join('\n')
  assert.doesNotMatch(all,/AndroidView|ComposeView|GlassSegments|android\.(?:widget|view)|\b(?:Panels|StudyRows|GradePair)\b/)
  for(const name of ['Cell','Comparison','Choices','Grades','GradePair']){
    assert.match(all,new RegExp('@Composable\\s+internal fun Service'+name+'\\('))
  }
  assert.match(base,/if \(action\.isBlank\(\)\)[\s\S]*?return\s+}\s+val style = MochiButtonStyle\.Glass/)
  assert.match(base,/DashboardSummary\(ui, item, null\)/)
  assert.match(base,/ServiceRowRules\.validEdits\(fields\.length\(\), List\(edits\.length\(\)\)/)
  assert.match(base,/if \(serviceComparisonMatch\(item, edits\)\) ServiceFacts\(ui, item, edits\)/)
  assert.match(base,/ServiceChoices\(ui, JSONObject\(\)\.put\("type", "strip"\)/)
})
test('Grade preview cannot allocate an inclusion field or dispatch a score action',()=>{
  const {describe,fields}=serializer()
  const rows=[]
  const check={checked:false}
  const selectors={b:'模拟写作',small:'模拟学期',strong:'0','[data-include]':check}
  const card=node('gradeRow',{attr:'专业必修',gradeKind:'major',credit:'3',point:'0',termHint:'第 2 学期'},selectors)
  describe({...node('',{gradePending:'1'},{'.gradeRow':[card]}),id:'studyResults'},rows)
  assert.equal(rows.length,6)
  assert.equal(rows[0].preview,true)
  assert.equal(fields.length,0)
  assert.ok(rows.slice(1).every(row=>row.placeholder && !row.action))
  selectors['[data-a^="parts:"]']={dataset:{a:'parts:6'}}
  describe(card,rows)
  const real=rows.at(-1)
  assert.deepEqual([real.action,real.attribute,real.gradeKind,real.value,real.point,real.selectable,real.on],
    ['parts:6','专业必修','major','0','0',true,false])
  assert.equal(fields[real.id],check)
  assert.match(grade,/!preview && row\.optBoolean\("selectable"\) && id >= 0/)
  assert.match(grade,/ui\.field\(grade\.id, if \(checked\) "1" else "0"\)/)
  assert.match(grade,/text\[FirstBaseline\]/)
  assert.doesNotMatch(grade,/onGloballyPositioned|onSizeChanged|LaunchedEffect/)
  for(const kind of ['required','major','general','limited','elective'])assert.ok(grade.includes('"'+kind+'" ->'))
})
test('An unmatched comparison group preserves disclosure and courses without inventing credit totals',()=>{
  const {describe,fields}=serializer()
  const title=node('',{},{b:'模拟类别',small:'明细', '.tag':'无汇总'})
  const course=node('',{courseId:'8'},{b:'模拟课程',small:'模拟学期', '.tag':'已修'})
  const module={...node('creditBox',{moduleId:'9'},{'.studyTop':title,'.moduleLine':[course]}),tagName:'DETAILS',open:true}
  const out=[]
  describe(module,out)
  assert.deepEqual([out[0].credit,out[0].action,out[0].progress,out[0].choices.length],[true,'nativeExpand:0',-1,0])
  assert.equal(fields[0],module)
  assert.deepEqual([out[1].course,out[1].rowKey,out[1].value],[true,'module-9-course-8','已修'])
  assert.match(base,/DashPair\(title, amount[\s\S]*?ServiceMeter\(ui, item, 1, 4\)\s*CreditBalance\(ui, taking, left, 13\)/)
  assert.doesNotMatch(base.slice(base.indexOf('fun ServiceCredit('),base.indexOf('fun ServiceEntry(')),/ServiceButton\(|MochiGlassSurface\(/)
})
test('Only eligible mutually exclusive groups use the Mochi segmented selector',()=>{
  assert.match(choice,/MochiSegmentedControl\(/)
  assert.match(choice,/entries\.indices\.singleOrNull/)
  assert.match(choice,/ServiceRowRules\.group\(entries\.map \{ it\.serviceText\("action"\) \}\)/)
  assert.match(choice,/ServiceRowRules\.fits\(count, checked, width, longest \+ 18f, scale\)/)
  assert.match(choice,/ui\.send\(actions\[index\]\)/)
  assert.match(choice,/if \(!gesture\.allowed\(\)\) reset\+\+/)
})
