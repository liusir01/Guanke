'use strict'
// The presentation checks are portable. macOS CI additionally exercises the
// Foundation-only clock implementation, with no need for simulator or signing.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {readFileSync}=require('node:fs')
const path=require('node:path')
const {TIMES,mins}=require('../web/core.js')
const source=readFileSync(path.resolve(__dirname,'../ios/GuankeWidget.swift'),'utf8')

test('Apple widget matches all public school bells, with no personal placeholders',()=>{
  const hours=[...source.matchAll(/"(\d{2}:\d{2})-(\d{2}:\d{2})"/g)].map(m=>m.slice(1))
  assert.deepEqual(hours,TIMES)
  const checkpoints=hours.flat().map(mins)
  assert.ok(checkpoints.every((minute,i)=>!i||minute-checkpoints[i-1]>=5))
  assert.equal(checkpoints.length,22)
  assert.match(source,/context\.isPreview \? \[\]:readRows\(\)/)
  assert.match(source,/TodaySnapshot\(now,CampusDay\(date:now,rows:\[\]\)\)/)
  assert.match(source,/\.privacySensitive\(entry\.personal\)/)
  assert.doesNotMatch(source,/URLSession|UserDefaults|openURL|UIApplication|widgetURL|https?:\/\//)
})

test('Signed group ID, bounded reads, family and refresh contracts',()=>{
  assert.match(source,/Bundle\.main\.bundleIdentifier/)
  assert.match(source,/let group="group\."\+String\(identifier\[\.\.<last\]\)/)
  assert.match(source,/containerURL\(forSecurityApplicationGroupIdentifier:group\)/)
  assert.match(source,/appendingPathComponent\("Today\.json"\)/)
  assert.match(source,/read\(upToCount:limit\+1\), data\.count<=limit/)
  assert.match(source,/kind:"app\.guanke\.campus\.today"/)
  assert.match(source,/\.configurationDisplayName\("i莞大 · 今日安排"\)/)
  assert.match(source,/\.containerBackground\(for:\.widget\)/)
  assert.match(source,/\.supportedFamilies\(\[\.systemSmall,\.systemMedium,\.systemLarge\]\)/)
  assert.match(source,/points\.sorted\(\)\.prefix\(25\)/)
  assert.match(source,/policy:\.atEnd/)
})

test('Run the widget clock at Beijing boundaries and on malformed or dense days',t=>{
  const available=spawnSync('swift',['--version'],{encoding:'utf8',timeout:20000})
  if(available.error?.code==='ENOENT')return t.skip('Swift toolchain unavailable')
  assert.equal(available.status,0,available.stderr)
  const model=source.slice(source.indexOf('private struct CampusDay'),source.indexOf('private struct TodaySnapshot'))
  assert.ok(model.length>0)
  const cases=String.raw`
func verify() {
    let midnight=ISO8601DateFormatter().date(from:"2026-12-27T16:00:00Z")!
    func at(_ minute:Int)->Date { midnight.addingTimeInterval(Double(minute*60)) }
    let today="2026-12-28"
    let rows=[
        ["2026-12-29","07:00","08:00","隔日课程","","二"],
        [today,"09:25","10:10","第二节","教室甲","一"],
        [today,"08:30","09:15","第一节","教室乙","一"],
        [today,"08:45","09:25","活动","","一"],
        [today,"09:60","10:01","无效分钟","","一"],
        [today,"-1:02","10:01","无效小时","","一"],
        [today,"09:25","09:25","等长","","一"],
        [today,"08:00","08:30","  ","","一"], [today]
    ]
    let day=CampusDay(date:midnight,rows:rows)
    precondition(day.dateLabel=="12月28日 周一")
    precondition(day.personal && day.slots.count==3)
    precondition(day.remaining(at:at(524)).first?.title=="第一节")
    precondition(day.remaining(at:at(555)).first?.title=="活动")
    precondition(day.remaining(at:at(565)).first?.title=="第二节")
    precondition(day.remaining(at:at(610)).isEmpty)
    precondition(day.timeline(from:at(510))==[510,525,555,565,610,1440].map(at))
    let tomorrow=CampusDay(date:day.tomorrow,rows:rows)
    precondition(tomorrow.slots.first?.title=="隔日课程")
    let empty=CampusDay(date:midnight,rows:[])
    precondition(!empty.personal && empty.timeline(from:midnight).count==24)
    precondition(empty.remaining(at:at(1320)).isEmpty)
    let invalid=CampusDay(date:midnight,rows:Array(rows.dropFirst(4)))
    precondition(!invalid.personal && invalid.slots.count==11)
    var dense=[[String]]()
    for i in 0..<60 {
        dense.append([today,String(format:"08:%02d",i),"10:00","活动","","一"])
    }
    let slots=CampusDay(date:midnight,rows:dense)
    let times=slots.timeline(from:midnight)
    precondition(times.count==26 && Set(times).count==26)
    precondition(slots.timeline(from:times.last!)[1]>times.last!)
    print("Clock OK")
}
verify()
`
  const result=spawnSync('swift',['-'],{encoding:'utf8',input:'import Foundation\n'+model+cases,timeout:90000})
  assert.equal(result.status,0,result.stderr||String(result.error))
  assert.match(result.stdout,/Clock OK/)
})
