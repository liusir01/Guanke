'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const load=file=>readFileSync(path.resolve(__dirname,'..',file),'utf8')
const swift=load('ios/NativeUI.swift')
const section=(start,end)=>{
  const first=swift.indexOf(start),last=swift.indexOf(end,first+1)
  assert.ok(first>=0&&last>first,start)
  return swift.slice(first,last)
}
const model={window:{}}
vm.runInNewContext(load('web/grid.js'),model)
const grid=model.window.GKGrid

test('Native palette exposes all eight RGB slots and the grid keeps their exact indices',()=>{
  const pick=section('private struct TonePicker:','private struct StylePreview:')
  assert.match(pick,/ColorPicker\([\s\S]*supportsOpacity:false/)
  assert.match(pick,/ForEach\(0\.\.<8,/)
  assert.match(pick,/%02X%02X%02X/)
  assert.match(pick,/pending\?\.cancel\(\)[\s\S]*Task\.sleep[\s\S]*guard !Task\.isCancelled[\s\S]*grid:color:\\\(index\):\\\(code\)/)
  assert.match(swift,/self\["palette"\]=="custom"[\s\S]*swatch\(item.int\("tone"\)\)/)
  let style=grid.normalize(null)
  for(let i=0;i<8;i++){
    style=grid.change(style,'color',String(i),'fa0b1'+i)
    const row=grid.rows(style,true,'paint').find(x=>x.rowKey==='grid-colors')
    assert.equal(row.type,'courseColors')
    assert.equal(row.style.colors[i],'FA0B1'+i)
    assert.equal(grid.tone(row.style,i),i)
  }
  assert.match(swift,/case "courseColors": CourseColors\(style:row.group\("style"\)\)/)
})

test('Variable preview and timetable use the same surface, clock, wallpaper and grid controls',()=>{
  const preview=section('private struct StylePreview:','private struct SpacingControl:')
  const board=section('private struct Board:','private struct CourseText:')
  const surface=section('private struct CourseSurface:','private struct CalendarGrid:')
  const lines=section('private struct CalendarGrid:','private struct EmptySlotPress:')
  for(const code of [board,preview]){
    for(const needle of ['GridBackdrop(style:style)','CourseText(row:','CourseSurface(item:'])assert.ok(code.includes(needle))
  }
  for(const code of [lines,preview]){
    assert.match(code,/style\.verticalRules/)
    assert.match(code,/style\.horizontalRules/)
  }
  assert.match(swift,/flag\("frame"\) && int\("axis"\) != 2/)
  assert.match(swift,/flag\("frame"\) && int\("axis"\) != 1/)
  assert.match(surface,/style.int\("past"\)==1 && item.flag\("past"\)/)
  assert.match(surface,/content.background \{[\s\S]*opacity\(style.courseOpacity\)\s*\}/)
  assert.match(preview,/max\(1,items.count\)/)
  assert.match(swift,/style.int\("time"\)==2[\s\S]*suffix\(5\)/)
  assert.match(swift,/case 1:return 1.12; case 2:return 1.25; default:return 1/)
  for(let count=1;count<=4;count++){
    const rows=grid.rows(grid.normalize({wall:4,stretch:-1,meta:-1,veil:0,fill:60,time:2}),true,'wall',
      Array.from({length:count},(_,tone)=>({title:'示例',tone})))
    const preview=rows.find(x=>x.type==='preview'),photo=rows.find(x=>x.rowKey==='grid-photo')
    assert.equal(photo.type,'wallpaper')
    assert.equal(preview.choices.length,count)
    assert.deepEqual(preview.style,photo.style)
  }
})

test('Picker validates before decoding and commits a single private raster before changing JS style',()=>{
  const file=section('private struct WallpaperFile:','@MainActor private final class WallpaperStore:')
  const store=section('@MainActor private final class WallpaperStore:','private struct WallpaperRow:')
  const picker=section('private struct WallpaperRow:','private struct TonePicker:')
  assert.match(file,/fileSize[\s\S]*33_554_432[\s\S]*Data\(contentsOf:url\)/)
  assert.match(file,/width\*height<=100_000_000[\s\S]*kCGImageSourceCreateThumbnailWithTransform:true[\s\S]*kCGImageSourceThumbnailMaxPixelSize:2048/)
  assert.match(file,/UIImage\(cgImage:pixels\)[\s\S]*applicationSupportDirectory[\s\S]*isExcludedFromBackup=true[\s\S]*jpegData[\s\S]*\.atomic,.completeFileProtection/)
  assert.match(store,/Task.detached[\s\S]*try file.save\(\)[\s\S]*image=replacement[\s\S]*app.tap\("grid:wall:4"\)/)
  assert.match(store,/try WallpaperFile.remove\(\)[\s\S]*image=nil[\s\S]*app.tap\("grid:wall:0"\)/)
  assert.match(picker,/PhotosPicker\(selection:\$selection,matching:\.images\)/)
  assert.match(picker,/confirmationDialog[\s\S]*role:\.destructive[\s\S]*store.change\(nil,app:app\)/)
  assert.match(picker,/guard let item else \{return\}[\s\S]*store.change\(item,app:app\)/)
  assert.doesNotMatch(file+store+picker,/requestAuthorization|base64Encoded|app\.dispatch|URLSession|containerURL/)
  assert.deepEqual(Array.from((store+picker).matchAll(/app.tap\((.+?)\)/g),m=>m[1]),['"grid:wall:4"','"grid:wall:0"','"grid:wall:4"'])
  assert.doesNotMatch(load('ios/GuankeWidget.swift')+section('private struct WeekImagePreview:','private struct CreditRow:'),/GridBackdrop|WallpaperStore|GridBackground/)
  assert.equal(swift.match(/GridBackdrop\(style:/g).length,2)
})

test('The in-app motion switch cannot override system Reduce Motion',()=>{
  assert.match(swift,/accessibilityReduceMotion \|\| self\[CampusMotionKey.self\]/)
  assert.match(swift,/\.environment\(\\\.campusReducedMotion,app.scene.flag\("reduceMotion"\)\)/)
  assert.match(swift,/struct Arrival:[\s\S]*@Environment\(\\\.campusReducedMotion\)[\s\S]*if reduced \{ visible = true \}/)
  assert.doesNotMatch(section('private struct PreviewScroll:','private struct WeekImagePreview:'),/animated:true/)
})
