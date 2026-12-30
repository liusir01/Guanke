'use strict'
// Exercise the exact JSON command format used by Campus.dispatch. This has
// no remote login, cookies, real timetable or dependency on a school server.
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {readFileSync}=require('node:fs')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const {webkit}=require('playwright-core')
const home=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href

test('SwiftUI exposes one view selector, separate edit targets and a WidgetKit guide',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const reader=readFileSync(path.resolve(__dirname,'../ios/OutlineReader.h'),'utf8')
  assert.equal(swift.match(/perspective\.wrappedValue = !daily/g)?.length,1)
  const options=swift.split('手动同步课表和调停课')[1].split('Label("更多课表操作"')[0]
  assert.deepEqual([...options.matchAll(/\bitem\(([^\n]+?)\)/g)].map(x=>x[1].split(',')[0]),['添加安排','查空闲','调停课','分享课表','课表样式'].map(s=>JSON.stringify(s)))
  assert.match(options,/if !split \{ item\("添加安排"/)
  assert.match(swift,/accessibilityLabel\("添加安排"\)/)
  assert.match(swift,/EditEventButton\(item:row\)/)
  assert.match(swift,/EditEventButton\(item:item\)/)
  assert.match(swift,/if cancel \{ Text\("取消"\) \}/)
  assert.match(swift,/ActionRow\(entries:panel.actions\)/)
  assert.match(swift,/case "stats" where row.flag\("emphasis"\):GradeOverview/)
  assert.match(swift,/case "part":GradePart/)
  assert.match(swift,/WidgetGuide\(window:\$windowSize\)/)
  assert.doesNotMatch(swift,/课表图片|学校原站|prefs:|App-Prefs:/i)
  assert.match(reader,/QLPreviewController canPreviewItem:/)
  assert.doesNotMatch(reader,/原页|goToNextPage|goToPreviousPage/)
})

test('SwiftUI preserves native tabs and uses the glass contour for touch and lifted previews',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const root=swift.slice(swift.indexOf('private struct Home:'),swift.indexOf('private struct WidgetGuide:'))
  assert.match(root,/TabView\(selection:selected\)/)
  assert.deepEqual([...root.matchAll(/\.tag\("([^"]+)"\)/g)].map(x=>x[1]),['agenda','table','school','me'])
  assert.match(root,/\.adaptTabs\(\)\s+\.campusBackdrop\(\)/)
  assert.doesNotMatch(root,/\.stroke|\.border\(|\.shadow\(|\.toolbar\(\.hidden,for:\.tabBar\)/)
  assert.match(swift,/controller\.view\.backgroundColor = \.systemGroupedBackground/)
  assert.match(swift,/contentShape\(\[\.interaction,\.contextMenuPreview,\.dragPreview,\.hoverEffect\],shape\)/)
  assert.match(swift,/interactionContour\(shape\)\.modifier\(CampusControl\(shape:shape,tint:tint\)\)/)
  assert.match(swift,/\.interactionContour\(Capsule\(\)\)\s+control\.modifier\(CampusControl\(shape:Capsule\(\)\)\)/)
  assert.doesNotMatch(swift,/\.contentShape\(Rectangle\(\)\)/)
})

test('SwiftUI 弹层与内部控件各自使用轻薄材质，降低透明度与增强对比度都回退',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const control=swift.slice(swift.indexOf('private struct CampusControl<'),swift.indexOf('private struct ReadingSurface:'))
  const sheet=swift.slice(swift.indexOf('private struct CampusSheetMaterial:'),swift.indexOf('private struct WidgetGuide:'))
  const form=swift.slice(swift.indexOf('private struct FormPanel:'),swift.indexOf('private struct PairedInputs:'))
  const choices=swift.slice(swift.indexOf('private struct FieldChoices:'),swift.indexOf('private struct FieldControl'))
  assert.match(swift,/var campusOpaque:Bool \{ accessibilityReduceTransparency \|\| colorSchemeContrast == \.increased \}/)
  for(const view of [sheet,control])assert.match(view,/@Environment\(\\\.campusOpaque\)[\s\S]*if opaque \{/)
  assert.match(sheet,/\.presentationBackground\(Color\(uiColor:\.systemGroupedBackground\)\)[\s\S]*\.presentationBackground\(\.thinMaterial\)/)
  assert.match(control,/secondarySystemGroupedBackground[\s\S]*#available\(iOS 26\.0, \*\)[\s\S]*\.glassEffect\(\.clear\.interactive\(\),in:shape\)[\s\S]*\.background\(\.thinMaterial,in:shape\)/)
  assert.doesNotMatch(form+choices,/\.systemGroupedBackground|\.secondarySystemGroupedBackground/)
})

test('SwiftUI 导航栏和标签栏沿用同一系统材质，原生返回和关闭保留系统样式',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const toolbar=swift.slice(swift.indexOf('private struct ScreenToolbar:'),swift.indexOf('func gridLabelContrast('))
  const form=swift.slice(swift.indexOf('private struct FormPanel:'),swift.indexOf('private struct PairedInputs:'))
  assert.match(swift,/func campusBars\(\)[^{]*\{\s+if #available\(iOS 26\.0, \*\) \{ self \}\s+else \{ self\.toolbarBackground\(\.regularMaterial,for:\.navigationBar,\.tabBar\)/)
  assert.equal(swift.match(/\.campusBars\(\)/g)?.length,swift.match(/\.navigationTitle\(/g)?.length)
  assert.match(toolbar,/ToolbarItem\(placement:\.navigationBarLeading\)[\s\S]*app\.tap\("weeks"\)/)
  assert.doesNotMatch(toolbar,/\.buttonStyle\(|\.glassEffect\(|\.actionMaterial\(/)
  assert.match(form,/ActionRow\(entries:panel\.actions\)[\s\S]*\.sheetActionBar\(\)/)
  assert.match(form,/ToolbarItem\(placement:\.cancellationAction\)[\s\S]*app\.back\(\)[\s\S]*ToolbarItem\(placement:\.confirmationAction\)[\s\S]*app\.tap\("close"\)/)
  assert.doesNotMatch(form,/\.background\(\.bar\)|\.buttonStyle\(/)
})

test('UIKit 启动失败时使用系统玻璃重试按钮，旧系统保留着色按钮和同一个操作',()=>{
  const host=readFileSync(path.resolve(__dirname,'../ios/Guanke.m'),'utf8')
  const retry=host.slice(host.indexOf('static UIButton *button('),host.indexOf('return b;',host.indexOf('static UIButton *button(')))
  assert.match(retry,/#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 260000\s+if \(@available\(iOS 26\.0, \*\)\)[\s\S]*glassButtonConfiguration[\s\S]*#endif/)
  assert.match(retry,/if \(!configuration\) configuration=\[UIButtonConfiguration tintedButtonConfiguration\]/)
  assert.match(retry,/configuration\.title=title;\s+b\.configuration=configuration;\s+\[b addTarget:target action:action forControlEvents:UIControlEventTouchUpInside\]/)
  assert.match(host,/self\.retryLocal=button\(self,@selector\(retryBoot\),@"重新加载"\)/)
  assert.match(host,/self\.retryLocal\.frame=CGRectMake\([^\n]*,184,48\)/)
})

test('SwiftUI 交互卡片、彩色课表、选项列表与设置分组各用一层材质',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const choices=swift.slice(swift.indexOf('private struct FieldChoices:'),swift.indexOf('private struct FieldControl'))
  const calendar=swift.slice(swift.indexOf('private struct TermCalendar:'),swift.indexOf('private struct ClassHero:'))
  const preferences=swift.slice(swift.indexOf('private struct PreferenceGroup:'),swift.indexOf('private struct PanelLayout'))
  assert.match(swift,/func glassPanel\([\s\S]*?if !controlsOnly \{ self\.surface\(radius\) \}[\s\S]*?CampusControl\(shape:shape,interactive:false\)/)
  assert.match(swift,/func colorControl[^{]+\{\s+if active \{ self\.modifier\(CampusControl\(shape:shape,colored:true\)\)/)
  assert.match(swift,/\.colorControl\(shape,active:!hero\["action"\]\.isEmpty\)\s+\.background\(LinearGradient/)
  assert.match(swift,/\.gridLabelContrast\(style\.hasGridWall\)\s+\.colorControl\(shape\)/)
  assert.match(swift,/CenterShortcuts\(group:services\)/)
  assert.match(calendar,/app\.tap\("terms"\)[\s\S]*\.glassCard\(16\)[\s\S]*\.glassCard\(17,tint:on \? fill:nil\)/)
  assert.match(choices,/LazyVStack[\s\S]*Button \{choose\(option\)\}[\s\S]*\.lineLimit\(nil\)[\s\S]*\.glassCard\([\s\S]*\.isSelected/)
  assert.doesNotMatch(choices,/\.surface\(|\.glassPanel\(/)
  assert.match(preferences,/\.glassPanel\([\s\S]*Toggle\(isOn:[\s\S]*Menu \{/)
  assert.match(swift,/if clearable \{\s+Button \{ binding\.wrappedValue = "" \}[\s\S]*?\.frame\(minWidth:44,minHeight:44\)\.interactionContour\(Circle\(\)\)[\s\S]*?\.accessibilityLabel\("清除搜索"\)/)
  assert.doesNotMatch(swift,/\.surface\([^)]*\)\.glassCard\(|\.glassCard\([^)]*\)\.surface\(/)
})

test('SwiftUI 纯标题、状态、通知提示和只读统计使用普通内容层，保留真正的按钮',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const view=name=>{
    const start=swift.indexOf('private struct '+name+':')
    assert.notEqual(start,-1,name)
    return swift.slice(start,swift.indexOf('\nprivate ',start+1))
  }
  for(const name of ['Announcement','TodayDate','TodayLesson','ClassHero','GradeDetailHeading']){
    assert.doesNotMatch(view(name),/\.glass(?:Effect|Card|Panel)\(|\.bubble\(|in:Capsule\(/,name)
  }
  for(const name of ['TodayFocus','AgendaRow','EventText','CourseText','TermCalendar','CreditRow','LineItem']){
    assert.doesNotMatch(view(name),/\.background\([^\n]*in:Capsule\(/,name)
  }
  assert.match(view('TabletTimeline'),/app\.tap\("homeTable"\)[\s\S]*?\.bubble\(\)[\s\S]*?\.surface\(24\)/)
  assert.match(view('TodaySchedule'),/TodayLesson\(item:[\s\S]*?\.surface\(19\)/)
  const overview=view('SchoolOverview')
  assert.doesNotMatch(overview,/\.bubble\(|\.glass|data\["actionLabel"\]|app\.tap\(data\["action"\]\)/)
  assert.match(overview,/@ViewBuilder private func entry\([\s\S]*if item\["action"\]\.isEmpty[\s\S]*Button \{ app\.tap\(item\["action"\]\) \}/)
  assert.doesNotMatch(overview.slice(overview.indexOf('@ViewBuilder private func creditProgress(')),/Button \{|\.glass|\.bubble|app\.tap|Material|CampusControl|\.surface\(/)
  assert.doesNotMatch(view('ReadingSurface'),/\.glass|Material|CampusControl/)
  assert.match(view('CenterList'),/controlsOnly:!rows\.isEmpty && rows\.allSatisfy \{ !\$0\["action"\]\.isEmpty \}/)
  assert.match(view('CenterMetrics'),/if !interactive \|\| key\.isEmpty \{ label\(metric,accent:[^)]+\) \}[\s\S]*Button \{ app\.tap\(key\) \}[\s\S]*\.glassCard\(12\)/)
  assert.match(view('ListRows'),/CenterMetrics\(entries:row\.items\("choices"\)\)\.padding\(14\)\.surface\(19\)/)
  assert.match(view('PaperCanvas'),/Text\(board\["sub"\]\)[\s\S]*?\.gridLabelContrast\(style\.hasGridWall\)\s+Spacer/)
})

test('SwiftUI uses the profile model and keeps both grade actions independently reachable',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const profile=swift.slice(swift.indexOf('private struct ProfileContent {'),swift.indexOf('private struct Landing:'))
  for(const key of ['profile-account','profile-term','profile-stats'])assert.ok(profile.includes(key))
  assert.match(profile,/ProfileIdentity\(account:profile.account\)\.privacySensitive\(\)/)
  assert.match(profile,/CampusAvatar\(account:account\)/)
  assert.match(profile,/account.flag\("customAvatar"\)/)
  assert.match(profile,/app\.tap\(account\["editAction"\]\)/)
  assert.match(profile,/app\.tap\(account\["action"\]\)/)
  assert.match(profile,/account\["stamp"\]/)
  assert.match(profile,/account\["status"\]/)
  assert.match(profile,/app\.input\(field,choice\["value"\]\)/)
  assert.match(profile,/iconID != "0" \|\| toneID != "0"/)
  assert.match(swift,/row\["rowKey"\]=="avatar-tone"[\s\S]+?merged\[last\]\["rowKey"\]=="avatar-icon"/)
  assert.match(swift,/case "avatarEditor": AvatarEditor/)
  assert.match(profile,/ScreenToolbar\(screen:screen\)/)
  assert.match(profile,/\.isAccessibilitySize/)
  assert.doesNotMatch(profile,/UserDefaults|URLSession|WKWebView|studentId|password/)
  const cards=swift.slice(swift.indexOf('private struct Marks:'),swift.indexOf('private struct SettingSwitch:'))
  assert.match(cards,/cards\(count:columns\)[\s\S]*?\.onGeometryChange\(for:CGFloat\.self\).*contentWidth=\$0/)
  assert.match(cards,/typeSize >= \.accessibility3 \|\| \(contentWidth>0 && contentWidth<minimum\) \{ return 1 \}\s+return 2/)
  const widths=cards.match(/typeSize >= \.accessibility2 \? (\d+):\(typeSize >= \.xxxLarge \? (\d+):(\d+)\)/)
  assert.ok(widths)
  const [,large,scaled,normal]=widths.map(Number)
  assert.deepEqual([normal,scaled,large],[234,240,320])
  assert.ok(360-2*16>=scaled&&340-2*16>=scaled)
  assert.match(cards,/LazyVGrid\(columns:columns/)
  assert.doesNotMatch(cards,/\.adaptive\(/)
  assert.doesNotMatch(cards.split('private struct GradeCard:')[0],/ZStack\(/)
  assert.match(cards,/ZStack\(alignment:\.topLeading\) \{\s+Text\(item\["title"\]\)[\s\S]*?Text\(adjacent\["title"\]\)[\s\S]*?\.hidden\(\)\.accessibilityHidden\(true\)/)
  assert.match(cards,/if grades\[index\]\.flag\("placeholder"\)/)
  assert.match(cards,/if preview \{[^}]+caption\.accessibilityElement/)
  assert.match(cards,/!preview && item.flag\("selectable"\) && item.raw\["id"\] != nil/)
  assert.match(cards,/app\.tap\(item\["action"\]\)/)
  assert.match(cards,/app\.input\(item,selected \? "0":"1"\)/)
  assert.match(cards,/\.accessibilityAddTraits\(selected \? \.isSelected:\[\]\)/)
  assert.match(swift,/row\["rowKey"\]=="analysis-meta"[\s\S]+?merged\[last\]\["rowKey"\]=="analysis-summary"/)
  assert.match(swift,/Text\(data\["meta"\]\)/)
  assert.match(swift,/hasPrefix\("analysis-"\)[^\n]+hasPrefix\("nativeExpand:"\):\s+SmallAction/)
})

test('Apple timetable keeps holiday badges out of the date width and aligns each weekly load chart',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const header=swift.slice(swift.indexOf('func dayLabel('),swift.indexOf('func axis('))
  assert.match(header,/Text\(day\["date"\]\)[\s\S]*\.monospacedDigit\(\)[\s\S]*\.frame\(width:slot\)\s+\.overlay\(alignment:\.trailing\)[\s\S]*Text\(day\["badge"\]\)/)
  assert.match(header,/\.accessibilityIdentifier\("gk-day-"\+String\(index\)\)/)
  assert.match(swift,/\.frame\(height:compact \? 13:48,alignment:\.bottom\)/)
  const picker=swift.slice(swift.indexOf('private struct TermCalendar:'),swift.indexOf('private struct ClassHero:'))
  assert.match(picker,/let longest=weeks\.map[\s\S]*Text\(longest\)\.hidden\(\)\s+\.overlay\(alignment:\.leading\)/)
  assert.match(picker,/textSize\.isAccessibilitySize \? 1:/)
  const detail=swift.slice(swift.indexOf('private struct ClassHero:'),swift.indexOf('private struct Caption:'))
  assert.match(detail,/ViewThatFits\(in:\.horizontal\)[\s\S]*firstTextBaseline[\s\S]*VStack\(alignment:\.leading,spacing:5\) \{ period; location \}/)
  assert.match(detail,/\.frame\(width:stacked \? nil:labelWidth/)
  assert.doesNotMatch(detail,/\.lineLimit\(1\)/)
})

test('Apple week paging settles an interrupted deceleration only when idle and still on the same drag',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const pager=swift.slice(swift.indexOf('private final class WeekController:'),swift.indexOf('private struct CourseSurface:'))
  assert.match(pager,/if decelerate \{ checkForIdle\(generation\) \}/)
  assert.match(pager,/self\.generation==token, self\.tracking,[\s\S]*!self\.settling, self\.waiting==nil/)
  assert.match(pager,/self\.pager\.isTracking \|\| self\.pager\.isDragging \|\| self\.pager\.isDecelerating \{\s+self\.checkForIdle\(token\)\s+\} else \{ self\.finish\(\) \}/)
  assert.match(pager,/state == \.cancelled \{returnToPage\(\);return\}[\s\S]*pager\.setContentOffset\([^\n]+animated:false\)/)
  const sidebar=swift.slice(swift.indexOf('private struct Landing:'),swift.indexOf('private struct SwipeWeek:'))
  assert.match(sidebar,/let split = regular && !type\.isAccessibilitySize/)
  assert.match(sidebar,/app\.tap\("sideDay:"\+String\(day\)\)/)
  assert.match(sidebar,/Picker\("选择星期",selection:weekday\)[\s\S]*pickerStyle\(\.menu\)[\s\S]*pickerStyle\(\.segmented\)/)
})

test('Apple grade category chips retain the full label in both views and distinct legible colours',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const chip=swift.slice(swift.indexOf('private struct GradeAttribute:'),swift.indexOf('private struct GradeDetailHeading:'))
  assert.match(chip,/switch item\["gradeKind"\]/)
  assert.match(chip,/Text\(item\["attribute"\]\)[\s\S]*\.lineLimit\(nil\)[\s\S]*\.fixedSize\(horizontal:false,vertical:true\)/)
  assert.match(chip,/default: return Color\(white:/)
  assert.match(swift,/private struct GradeDetailHeading:[\s\S]*?if !item\["gradeKind"\]\.isEmpty && !item\["attribute"\]\.isEmpty \{\s+GradeAttribute\(item:item\)/)
  assert.match(swift,/private struct GradeCard:[\s\S]*?if !item\["attribute"\]\.isEmpty \{\s+GradeAttribute\(item:item\)/)
  assert.doesNotMatch(chip,/item\.signal|item\["value"\]/)
  // Check text contrast against the actual badge tint over representative
  // white and dark elevated card surfaces, in both contrast settings.
  const opacity=chip.match(/ink\.opacity\(contrast == \.increased \? ([\d.]+):([\d.]+)\)/).slice(1).map(Number)
  const palette=[...chip.matchAll(/case "(\w+)": return dark \? Color\(red:([\d.]+),green:([\d.]+),blue:([\d.]+)\):Color\(red:([\d.]+),green:([\d.]+),blue:([\d.]+)\)/g)]
  assert.deepEqual(palette.map(p=>p[1]).sort(),['elective','general','limited','major','required'])
  const luminance=rgb=>rgb.reduce((sum,c,i)=>sum+[0.2126,0.7152,0.0722][i]*(c<=0.04045 ? c/12.92:((c+0.055)/1.055)**2.4),0)
  for (const [start,base] of [[2,0.18],[5,1]]) {
    const colors=palette.map(p=>p.slice(start,start+3).map(Number))
    assert.equal(new Set(colors.map(String)).size,5)
    for (const rgb of colors) for (const alpha of opacity) {
      const ink=luminance(rgb),bg=luminance(rgb.map(c=>alpha*c+(1-alpha)*base))
      assert.ok((Math.max(ink,bg)+0.05)/(Math.min(ink,bg)+0.05)>=4.5,String(rgb))
    }
  }
})

test('Apple grade pairs choose the same score size, label repeated courses and keep trial actions at the bottom',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const cards=swift.slice(swift.indexOf('private struct Marks:'),swift.indexOf('private struct SettingSwitch:'))
  assert.match(cards,/grades\.indices\.contains\(peer\) \? grades\[peer\]:Entry\(\)/)
  assert.doesNotMatch(cards,/scoreUnit|grades\.map|Text\(details\)\.fixedSize/)
  assert.match(cards,/VStack\(alignment:\.leading,spacing:3\)[\s\S]*?Text\(item\["credit"\]\+" 学分"\)[\s\S]*?Text\("绩点 "\+item\["point"\]\)[\s\S]*?Text\("学分绩点 "\+item\["creditPoint"\]\)/)
  assert.match(cards,/let peer=count==1 \? index:\(index \^ 1\)/)
  assert.match(cards,/private var score:some View[\s\S]*?\.monospacedDigit\(\)\s*\.lineLimit\(nil\)\.fixedSize\(horizontal:false,vertical:true\)/)
  assert.doesNotMatch(cards,/minimumScaleFactor|reservesSpace:/)
  assert.match(cards,/Text\(visible \? item\["termHint"\]:adjacent\["termHint"\]\)[\s\S]*\.opacity\(visible \? 1:0\)\.accessibilityHidden\(!visible\)/)
  assert.match(cards,/app\.tap\(item\["action"\]\)[\s\S]*\.buttonStyle\(\.plain\)\.glassCard\(20\)/)
  assert.match(cards,/Text\("计入试算"\)[\s\S]*\.buttonStyle\(\.plain\)\.bubble\(\)/)
  assert.match(cards,/if selectable \{\s+Spacer\(minLength:0\)\s+Divider\(\)[\s\S]*app\.input\(item,selected \? "0":"1"\)/)
  const smoke=readFileSync(path.resolve(__dirname,'../ios/SimulatorSmoke.h'),'utf8')
  const script=readFileSync(path.resolve(__dirname,'../ios/smoke.sh'),'utf8')
  assert.match(smoke,/GKLink\.queryStudy=offline[\s\S]*GKStudyUI\.partBack\(\)[\s\S]*'grades','课程成绩'[\s\S]*selected\.click\(\)[\s\S]*'trial','课程成绩'[\s\S]*'parts','成绩明细'[\s\S]*GKLink\.queryStudy=query/)
  assert.match(smoke,/marks\.map\(r=>r\.termHint\)[\s\S]*new Set\(hints\)\.size!==2/)
  assert.match(smoke,/marks\.filter\(r=>!r\.on\)\.length!==1/)
  assert.match(smoke,/sheet\.rows\.filter\(r=>r\.type==='part'\)\.length!==2/)
  assert.match(smoke,/count\]!=9/)
  assert.match(script,/for view in accessible plan board guest me report school plans analysis grades trial parts prefs paint wall paper paperday;/)
})

test('iPad dashboard keeps one scrolling header and aligned columns with a compact and large type fallback',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const dashboard=swift.slice(swift.indexOf('private struct Dashboard:'),swift.indexOf('private struct AgendaPage:'))
  const wide=dashboard.slice(dashboard.indexOf('private struct TabletDashboard:'),dashboard.indexOf('private struct TodayNotice:'))
  assert.match(dashboard,/tablet=UIDevice\.current\.userInterfaceIdiom == \.pad\s+let split=tablet && size == \.regular/)
  assert.match(dashboard,/geo\.size\.width>=minimumWidth && type < \.xxxLarge/)
  assert.match(dashboard,/TodaySummary\(home:home,tablet:tablet\)\s+TodaySchedule\(home:home,screen:screen\)/)
  assert.equal(wide.match(/\bScrollView\s*\{/g)?.length,1)
  assert.match(wide,/TodayControls\(home:home,tablet:true\)[\s\S]*TodayNotice\(notice:notice,tablet:true\)/)
  assert.match(wide,/header\s+HStack\(alignment:\.top,[\s\S]*overview\.frame[\s\S]*TabletTimeline\(home:[\s\S]*if expanded \{\s+AgendaPage/)
  assert.match(wide,/TodayFocus\(hero:hero,tabletGap:gap\)[\s\S]*MetricGrid\(columns:type >= \.xxLarge \? 1:2,gap:inset\)[\s\S]*TodayMetric\(metric:metrics\[index\],hintsOnly:hintsOnly,tabletGap:gap\)/)
  assert.match(wide,/app\.tap\("homeTable"\)[\s\S]*accessibilityLabel\("完整课表"\)/)
  assert.match(wide,/TodayLesson\(item:[^\n]*tabletGap:gap\)[\s\S]*\.surface\(24\)\s+TodayActions\(home:home,screen:screen,tablet:true\)/)
  assert.match(swift,/func surface\([^{]+\{\s+self\.background \{ ReadingSurface\(radius:radius\) \}/)
  assert.match(wide,/\.scrollDismissesKeyboard\(\.interactively\)/)
  assert.match(wide,/\.animation\(reduced \? nil:/)
  const notice=dashboard.slice(dashboard.indexOf('private struct TodayNotice:'),dashboard.indexOf('private struct TodayControls:'))
  assert.match(notice,/ViewThatFits\(in:\.horizontal\)[\s\S]*?HStack\(alignment:\.firstTextBaseline,[^\n]*category; stamp[\s\S]*?VStack\([^\n]*category; stamp[\s\S]*?Text\(title\)[\s\S]*?\.lineLimit\(nil\)/)
  assert.match(notice,/accessibilityLabel\(\[source,date,title\]/)
  assert.doesNotMatch(notice,/\.lineLimit\(\d|\.truncationMode\(/)
  assert.match(dashboard,/MetricGrid\(columns:type >= \.xxLarge \? 1:2\)[\s\S]*?ForEach\(metrics\.indices[\s\S]*?TodayMetric\(metric:metrics\[index\],hintsOnly:hintsOnly\)/)
  assert.equal(dashboard.match(/if !home\.flag\("demo"\) && home\.group\("hero"\)\["action"\] != "homeTable" \{\s*Button \{ app\.tap\("homeTable"\)/g)?.length,2)
  const date=dashboard.slice(dashboard.indexOf('private struct TodayDate:'),dashboard.indexOf('private struct TabletDashboard:'))
  assert.match(date,/Text\(home\["dateLabel"\]\)/)
  assert.match(date,/Text\(home\["weekLabel"\]\)/)
  assert.match(date,/ViewThatFits\(in:\.horizontal\)[\s\S]*?HStack\([^\n]*\) \{ day; week \}[\s\S]*?VStack\([^\n]*\) \{ day; week \}/)
  assert.match(date,/Text\(home\["term"\]\).+\.foregroundStyle\(\.secondary\)/)
  assert.doesNotMatch(date,/joined\(|components\(|\.lineLimit\(\d/)
  assert.match(dashboard,/TodayDate\(home:home,tablet:true\)[\s\S]*?TodayDate\(home:home\)/)
  assert.match(dashboard,/home\["syncAction"\] != home\.group\("hero"\)\["action"\]/)
  assert.equal(dashboard.match(/let hintsOnly=TodayMetric\.allHints\(metrics\)/g)?.length,2)
  assert.match(dashboard,/metrics\.allSatisfy \{[\s\S]*?\$0\["value"\]=="—"\) && !\$0\["detail"\]\.isEmpty[\s\S]*?if !hintsOnly \{\s+Text\(value\)\.font\(valueFont\.bold\(\)\)\.monospacedDigit\(\)[\s\S]*?\.accessibilityLabel\(value=="—" \? "暂无数据":value\)/)
  assert.match(dashboard,/app\.tap\("homePlans"\)[\s\S]*app\.tap\(add\)/)
})

test('Apple fresh simulator checks full-window sunset in both timetable modes and resets before notifications',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const smoke=readFileSync(path.resolve(__dirname,'../ios/SimulatorSmoke.h'),'utf8')
  const script=readFileSync(path.resolve(__dirname,'../ios/smoke.sh'),'utf8')
  const isolated=smoke.slice(smoke.indexOf('- (void)gkSmokeOnlyPlan:'),smoke.indexOf('- (void)gkSmokeCloseCenter:'))
  assert.match(isolated,/gkSmokeFresh[\s\S]*agendaSelection[\s\S]*apply:frame[\s\S]*self.nativeUI.homeReady/)
  assert.match(isolated,/if\(attempt<26\)[\s\S]*failed home with a personal activity[\s\S]*gk-plan\.png/)
  assert.doesNotMatch(isolated,/nativeUI smoke:|window\.gkNativeEvent/)
  const simulator=swift.split('#if targetEnvironment(simulator)')[1].split('#endif')[0]
  assert.match(simulator,/smokeGridWall:Int.*group\("week"\).group\("style"\).int\("wall"\)/)
  assert.match(simulator,/smokeGridVeil:Int.*group\("week"\).group\("style"\).int\("veil"\)/)
  assert.match(simulator,/smokeDaily:Bool.*group\("week"\).flag\("daily"\)/)
  const rotation=readFileSync(path.resolve(__dirname,'RotationTests.swift'),'utf8')
  assert.match(rotation,/label == %@ AND value == %@[\s\S]*"gk-notification-preview","本机通知","发送测试"/)
  assert.match(rotation,/Guanke-iPad-upright[\s\S]*gk-wall-sunset[\s\S]*apply\.tap\(\)[\s\S]*done\.tap\(\)[\s\S]*Guanke-iPad-wallpaper/)
  assert.match(simulator,/smokePaperDraftReady:Bool[\s\S]*paperPreview[\s\S]*int\("wall"\)==3 && style.int\("veil"\)==12/)
  const steps=smoke.slice(smoke.indexOf('- (void)gkSmokeAwaitPaper:'),smoke.indexOf('- (void)gkSmokeReminders'))
  assert.match(steps,/!\[self gkSmokeFresh\]\|\|self.inSync\|\|self.site/)
  assert.match(steps,/smokeDaily==daily[\s\S]*smokeGridWall==\(reset\?0:3\)[\s\S]*smokeGridVeil==\(reset\?50:12\)[\s\S]*attempt>=88[\s\S]*attempt:attempt\+1/)
  assert.match(steps,/grid:wall:3[\s\S]*grid:veil:12[\s\S]*smokePaperDraftReady[\s\S]*gk-wall\.png[\s\S]*grid:paperApply[\s\S]*gkSmokeAwaitPaper:NO reset:NO[\s\S]*smoke:@"close"[\s\S]*gkSmokeAwaitRow:@"" then:@selector\(gkSmokePaperWeek\)/)
  assert.match(steps,/gk-paper\.png[\s\S]*view:day[\s\S]*gkSmokeAwaitPaper:YES reset:NO[\s\S]*gk-paperday\.png[\s\S]*view:week[\s\S]*grid:open[\s\S]*gkSmokeAwaitRow:@"preview"[\s\S]*grid:reset[\s\S]*gkSmokeAwaitPaper:NO reset:YES then:@selector\(gkSmokeDismissGrid\)[\s\S]*@selector\(gkSmokeReminders\)/)
  assert.match(smoke,/BOOL paper=.*gk-paper\.png.*gk-paperday\.png[\s\S]*\|\|board\|\|paper\)\?self.view.window:self.view/)
  assert.match(script,/for kind in iPhone iPad;[\s\S]*if \[\[ "\$run" == fresh \]\]; then\s+for view in .*wall paper paperday; do[\s\S]*test -s "\$frame"[\s\S]*cp "\$frame" "\$out\/\$kind-\$run-\$view.png"/)
  assert.match(script,/finish_smoke\(\)[\s\S]*wall paper paperday weeks course agenda style alerts calendar free image;/)
})

test('rotated iPad captures both appearances of the same offline fixture before restoring the dashboard',()=>{
  const smoke=readFileSync(path.resolve(__dirname,'../ios/SimulatorSmoke.h'),'utf8')
  const script=readFileSync(path.resolve(__dirname,'../ios/smoke.sh'),'utf8')
  const wide=smoke.slice(smoke.indexOf('- (void)gkCaptureWideScene'),smoke.indexOf('- (void)gkSmokePicker'))
  assert.match(wide,/GUANKE_ROTATION[\s\S]*__gkSmokeTerm\?\.\('dashboard'\)/)
  assert.match(wide,/previous=child\.overrideUserInterfaceStyle[\s\S]*gk-window-board\.png[\s\S]*overrideUserInterfaceStyle=UIUserInterfaceStyleDark/)
  assert.match(wide,/smokeToday"\]&&\s*child\.traitCollection\.userInterfaceStyle==UIUserInterfaceStyleDark\)\s*\[self gkSmokeCapture:@"gk-window-board-dark\.png"\]/)
  assert.match(wide,/overrideUserInterfaceStyle=previous;[\s\S]*'restore'[\s\S]*GKNative\?\.schedule\(\)/)
  assert.match(script,/for view in home board board-dark wide weeks;[\s\S]*iPad-window-\$view\.png/)
})

test('The iPhone and iPad selectors prefer supported hardware, even with renamed simulators',()=>{
  const script=readFileSync(path.resolve(__dirname,'../ios/smoke.sh'),'utf8').replace(/\r/g,'')
  const choose=script.split('for kind in iPhone iPad; do')[1].split("<<'PY'\n")[1].split('\nPY\n')[0]
  const exercise=String.raw`
import io, sys, json
from contextlib import redirect_stdout
from unittest.mock import mock_open, patch
body=compile(sys.stdin.read(),'choose-device','exec')
def simulator(model, name, available=True):
    return dict(name=name,isAvailable=available,udid=model,deviceTypeIdentifier='com.apple.CoreSimulator.SimDeviceType.'+model)
def run(kind, available, expected):
    devices={'com.apple.CoreSimulator.SimRuntime.iOS-26-5':available,
             'com.apple.CoreSimulator.SimRuntime.iOS-26-4':[simulator('iPhone-18','old'),simulator('iPad-Pro-11-inch-M9','old')],
             'com.apple.CoreSimulator.SimRuntime.tvOS-26-6':[simulator('iPhone-19','wrong OS')]}
    sys.argv=['choose',kind,'devices.json']
    with patch('builtins.open', mock_open(read_data=json.dumps(dict(devices=devices)))), redirect_stdout(io.StringIO()) as out:
        exec(body,{})
        assert out.getvalue().strip()==expected, out.getvalue()
pool=[simulator('iPad-Pro-13-inch-M5','large'),simulator('iPad-Air-11-inch-M3','iPhone misleading name'),
      simulator('iPhone-17-Pro-Max','iPad fake'),simulator('iPhone-17','short'),simulator('iPhone-18','not available',False)]
for rows in (pool, list(reversed(pool))):
    run('iPhone',rows,'iPhone-17')
    run('iPad',rows,'iPad-Air-11-inch-M3')
run('iPad',[simulator('iPad-Pro-12.9-inch','renamed')],'iPad-Pro-12.9-inch')
run('iPhone',[dict(name='iPhone 16',isAvailable=True,udid='fallback')],'fallback')
`
  const result=require('node:child_process').spawnSync(process.platform==='win32'?'python':'python3',
    ['-B','-c',exercise],{encoding:'utf8',input:choose,timeout:15000})
  assert.equal(result.status,0,result.error?.message||result.stderr)
})

test('Only the independent iPad screenshot launch injects fixtures or captures native windows',()=>{
  const rotation=readFileSync(path.resolve(__dirname,'RotationTests.swift'),'utf8')
  const script=readFileSync(path.resolve(__dirname,'../ios/smoke.sh'),'utf8')
  const smoke=readFileSync(path.resolve(__dirname,'../ios/SimulatorSmoke.h'),'utf8')
  assert.match(rotation,/launch\(capture: Bool = false, alerts: Bool = false\)[\s\S]*"GUANKE_ROTATION":capture \? "1":"0"[\s\S]*"GUANKE_ALERT_QA":alerts \? "1":"0"/)
  assert.match(rotation,/testCaptureWideWindows\(\)[\s\S]*launch\(capture:true\)[\s\S]*labeled\("上课时间"\)[\s\S]*testNotificationDelivery\(\)[\s\S]*launch\(alerts:true\)/)
  assert.match(rotation,/app.windows.firstMatch[\s\S]*window.frame[\s\S]*timeout:45/)
  const gestures=rotation.split('func testRotateAndInspectSchedule()')[1]
  assert.match(gestures,/launch\(\)[\s\S]*checkSwipes\(\)[\s\S]*tappable\(close\)[\s\S]*tappable\(sync\)/)
  assert.doesNotMatch(gestures,/Thread.sleep|capture:true/)
  const wide=smoke.split('- (void)gkCaptureWideScene')[1].split('- (void)gkSmokePicker')[0]
  assert.match(wide,/static BOOL started=NO[\s\S]*started=YES[\s\S]*gk-window-home.png[\s\S]*gk-window-board.png[\s\S]*gk-window-board-dark.png[\s\S]*'restore'[\s\S]*gk-window-wide.png[\s\S]*gk-window-weeks.png[\s\S]*nativeUI smoke:@"bells"/)
  assert.match(script,/cp "\$frame" "\$out\/iPad-window-\$view.png"[\s\S]*if \[\[ "\$rc" != 0 \]\][\s\S]*Missing iPad window capture/)
})

test('Apple offline capture preserves the launch verdict and only releases a complete nonblank frame',()=>{
  const smoke=readFileSync(path.resolve(__dirname,'../ios/SimulatorSmoke.h'),'utf8')
  const script=readFileSync(path.resolve(__dirname,'../ios/smoke.sh'),'utf8').replace(/\r/g,'')
  const probe=smoke.slice(smoke.indexOf('- (void)gkSmokeProbeFailure:'),smoke.indexOf('- (void)gkSmokeNetwork:'))
  assert.doesNotMatch(probe,/gkSmokeWrite:|gk-launch\.txt/)
  assert.match(probe,/gk-probe-error\.txt[\s\S]*gkSmokeProbeFailure:@"failed offline screenshot handshake"/)
  assert.match(smoke,/failed final offline timetable[\s\S]*passed SwiftUI/)
  assert.match(script,/grep -q 'embedded memory' "\$result"; else grep -q 'embedded shell' "\$result"; fi\s+mv "\$result"[\s\S]*\n        capture_offline\n[\s\S]*sips -Z 1150 "\$original"/)
  assert.match(script,/if \[\[ -s "\$probe_error" \]\]; then cat "\$probe_error"; exit 1; fi/)
  const capture=script.split('capture_offline() {')[1].split("<<'PY'\n")[1].split('\nPY\n')[0]
  const attempts=Number(probe.match(/attempt.integerValue<(\d+)/)[1])
  const interval=Number(probe.match(/afterDelay:([\d.]+)/)[1])
  const timeout=Number(capture.match(/timeout=(\d+)/)[1])
  assert.ok(timeout>30 && attempts*interval>=timeout+10)
  // Exercise the shipped host check with an in-memory camera and filesystem.
  const exercise=String.raw`
import sys, zlib, struct, subprocess
from pathlib import Path
from unittest.mock import patch
body = compile(sys.stdin.read(), 'capture_offline', 'exec')
def chunk(t,b):
    return struct.pack('>I',len(b))+t+b+struct.pack('>I',zlib.crc32(t+b))
def png(row):
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',300,300,8,2,0,0,0))
            +chunk(b'IDAT',zlib.compress((b'\0'+row)*300))+chunk(b'IEND',b''))
valid = png(bytes(range(225))*4)
def camera(cmd,check,timeout):
    assert check and cmd[1:3]==['simctl','io'] and cmd[-1]=='frame'
    if mode=='timeout': raise subprocess.TimeoutExpired(cmd,timeout)
    if mode=='expired': files['error']=b'failed'
    if mode!='absent': files['frame']=image
def signal(p,exist_ok):
    assert not exist_ok and 'frame' in files and str(p)=='ready'
    signals.append(p)
for mode in ('fresh','relaunch','blank','absent','corrupt','truncated','expired','stale','timeout'):
    sys.argv = ['check','device','frame','error','ready','0' if mode=='fresh' else '1']
    image = {'blank':png(bytes(900)),'corrupt':valid[:32]+b'X'+valid[33:],'truncated':valid[:-12]}.get(mode,valid)
    files = {'ready':b''} if mode=='stale' else {}
    signals = []
    with patch.object(subprocess,'run',camera), patch.object(Path,'exists',lambda p:str(p) in files), \
         patch.object(Path,'read_bytes',lambda p:files[str(p)]), patch.object(Path,'touch',signal):
        try: exec(body,{})
        except (SystemExit,KeyError): assert mode not in ('fresh','relaunch'), mode
        else: assert mode in ('fresh','relaunch'), mode
    assert len(signals)==int(mode=='relaunch'), mode
`
  const result=require('node:child_process').spawnSync(process.platform==='win32'?'python':'python3',
    ['-B','-c',exercise],{encoding:'utf8',input:capture,timeout:15000})
  assert.equal(result.status,0,result.error?.message||result.stderr)
})

test('SwiftUI supports the two centers, metric actions, report axes and accessible heatmaps',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const centers=swift.slice(swift.indexOf('private struct ProfileContent {'),swift.indexOf('private struct Landing:'))
  for(const key of ['profile-tools','profile-report','profile-settings','profile-links','profile-brand',
                     'school-overview','school-tasks','school-major','school-services']){
    assert.ok(centers.includes('"'+key+'"'),key)
  }
  assert.equal((centers.match(/CenterColumns\(screen:screen\)/g)||[]).length,2)
  assert.match(centers,/size == \.regular && geo\.size\.width>=810 && !type\.isAccessibilitySize/)
  assert.match(centers,/CenterMetrics\(entries:stats,interactive:false\)/)
  assert.match(centers,/按课表计划统计，不代表实际出勤/)
  assert.match(centers,/if amount>=0 && amount<=1 \{\s+ProgressView\(value:amount\)/)
  assert.match(centers,/Button \{ app.tap\(item\["action"\]\) \} label: \{ content \}/)
  assert.match(centers,/if rows.isEmpty \{\s+CenterListLine\(item:group,empty:true\)/)
  assert.match(centers,/if item\["action"\]\.isEmpty \{ content\.accessibilityElement/)
  const report=swift.slice(swift.indexOf('private struct ReportHeading:'),swift.indexOf('private struct StudyFigure:'))
  assert.match(swift,/case "figure" where \["report-heat","report-free"\]\.contains/)
  assert.match(swift,/case "figure" where \["academic-gpa","academic-average"\]\.contains/)
  assert.match(swift,/\.keyboardType\(kind=="number" \? \.decimalPad:\.default\)/)
  assert.match(report,/report-weeks","report-days/)
  assert.match(report,/raw\["load"\] as\? \[Int\]/)
  assert.match(report,/days=\["一","二","三","四","五","六","日"\]/)
  assert.match(report,/Text\(description\(rows\[index\],loads\[index\]\)\)/)
  assert.match(report,/accessibilityLabel\(description\(row,counts\)\)/)
  assert.doesNotMatch(centers+report,/URLSession|PHPhotoLibrary|UIPasteboard|UserDefaults|random\(/)
})

test('SwiftUI 学期统计仅展示，唯一学期报告紧跟统计，成绩指标保留点击',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const profile=swift.slice(swift.indexOf('private struct ProfileContent {'),swift.indexOf('private struct SchoolContent {'))
  assert.match(profile,/report=rows\.first \{ \$0\["rowKey"\]=="profile-report" && !\$0\["action"\]\.isEmpty \}/)
  assert.match(profile,/"profile-stats","profile-report"\]\.contains\(row\["rowKey"\]\) \{return nil\}/)
  assert.match(profile,/SemesterCard\(term:profile\.term,stats:profile\.stats\)\s+if let report=profile\.report \{ SemesterReportLink\(item:report\) \}/)
  assert.equal(profile.match(/SemesterReportLink\(item:/g)?.length,1)
  assert.doesNotMatch(profile,/term\["reportAction"\]/)
  assert.match(profile,/var interactive=true[\s\S]*?if !interactive \|\| key\.isEmpty \{ label\(metric,accent:[^)]+\) \}[\s\S]*?Button \{ app\.tap\(key\) \}/)
  assert.match(swift,/CenterMetrics\(entries:row\.items\("choices"\)\)/)
})

test('SwiftUI 访客欢迎和状态条使用同一判定，分栏无登录条时保留工具栏入口',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const week=swift.slice(swift.indexOf('func showsWeekStatus('),swift.indexOf('private struct SwipeWeek:'))
  assert.match(week,/\(flag\("demo"\) && !split\) \|\| flag\("busy"\) \|\| flag\("problem"\)/)
  assert.match(week,/flag\("welcome"\) \|\| \(flag\("demo"\) && showsWeekStatus\(split:split\)\)/)
  assert.match(week,/if !week\.showsWeekLogin\(split:split\) && !week\.flag\("busy"\) \{\s+Button \{ app\.tap\("syncMain"\)/)
  assert.match(week,/if week\.flag\("demo"\) \{ Label\("登录教务",systemImage:"person\.crop\.circle"\) \}/)
  assert.match(week,/if busy \{\s+ProgressView\(\)\.controlSize\(\.small\)[\s\S]*?\.accessibilityLabel\(busy \? "查看同步进度"/)
  assert.match(swift,/var hasChangeBanner:Bool \{\s+let boards=items\("boards"\)\s+return boards.count==3 && !boards\[1\]\["change"\]\.isEmpty/)
  assert.match(week,/if !week\.hasChangeBanner \{ item\("调停课"[^\n]*"changes"\) \}/)
  assert.match(week,/if week\.hasChangeBanner \{\s+Button \{ app\.tap\("changes"\) \}/)
  assert.match(week,/if week\.flag\("welcome"\) \{[\s\S]*?app\.tap\("syncMain"\)[\s\S]*?app\.tap\("dismissWelcome"\)/)
  assert.match(week,/else if week\.showsWeekStatus\(split:split\)[\s\S]*?app\.tap\(demo \? "syncMain" : "syncPanel"\)/)
})

test('SwiftUI 教务 · 三项学业指标、可选绩点折线、两组服务宫格和工具栏搜索',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const school=swift.slice(swift.indexOf('private struct SchoolContent {'),swift.indexOf('private struct SchoolOverview:'))
  const toolbar=swift.slice(swift.indexOf('private struct ScreenToolbar:'),swift.indexOf('func gridLabelContrast('))
  assert.equal(school.match(/CenterShortcuts\(/g)?.length,2)
  assert.match(school,/CenterShortcuts\(group:school\.major\)/)
  assert.doesNotMatch(school,/school-(?:plans|common|business)/)
  assert.match(school,/SchoolOverview\(data:school\.overview,school:screen\["sub"\]\)\.privacySensitive\(\)/)
  const overview=swift.slice(swift.indexOf('private struct SchoolOverview:'),swift.indexOf('private struct SchoolTrend:'))
  const trend=swift.slice(swift.indexOf('private struct SchoolTrend:'),swift.indexOf('private struct Landing:'))
  assert.match(overview,/ViewThatFits\(in:\.horizontal\)[\s\S]*?VStack\(alignment:\.leading,spacing:5\)/)
  assert.match(overview,/MetricGrid\(columns:type\.isAccessibilitySize \? 1:3,gap:8\)[\s\S]*entry\(values\[index\]\)[\s\S]*creditProgress\(values\[2\]\)/)
  assert.match(overview,/data\["sub"\][\s\S]*item\["required"\][\s\S]*!required.isEmpty && required != "—"[\s\S]*if showTarget \{\s+Text\("毕业要求 "\+required/)
  assert.match(school,/"school-trend" && \$0\.items\("choices"\)\.count>=2[\s\S]*SchoolTrend\(data:trend\)\.privacySensitive\(\)/)
  assert.match(trend,/scores\.count>=2 && scores\.count==terms\.count[\s\S]*app.tap\(data\["action"\]\)[\s\S]*Canvas[\s\S]*high>low[\s\S]*line.addLine[\s\S]*dots.addEllipse[\s\S]*context.stroke[\s\S]*context.fill/)
  assert.match(trend,/term\["value"\][\s\S]*term\["sub"\]\.isEmpty \? term\["title"\]/)
  assert.doesNotMatch(overview,/\.system\(credit \?|minimumScaleFactor/)
  assert.match(overview,/\.monospacedDigit\(\)\.lineLimit\(nil\)\.fixedSize\(horizontal:false,vertical:true\)/)
  assert.match(school,/"school-tasks" && !\$0\.items\("choices"\)\.isEmpty/)
  assert.match(school,/if let tasks=school\.tasks \{\s+CenterList\(group:tasks\)\.privacySensitive\(\)/)
  assert.match(school,/if let services=school\.services \{\s+CenterShortcuts\(group:services\)/)
  assert.doesNotMatch(toolbar,/hasDirectory/)
  assert.match(toolbar,/else if !screen\["action"\]\.isEmpty[\s\S]*screen\["actionLabel"\][\s\S]*app\.tap\(screen\["action"\]\)[\s\S]*key=="school" \? "magnifyingglass"/)
})

test('SwiftUI keeps calendar and compact two-column actions on the existing command channel',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const week=swift.slice(swift.indexOf('private struct TeachingWeekLink:'),swift.indexOf('private struct LineItem:'))
  assert.match(swift,/case "item" where row\["action"\]\.hasPrefix\("studyWeek:"\):\s+TeachingWeekLink/)
  assert.match(week,/Button \{ app.tap\(item\["action"\]\) \}/)
  assert.match(week,/HStackLayout/)
  assert.match(week,/Label\(item\["value"\],systemImage:item.icon\)/)
  assert.match(week,/\.frame\(minHeight:44\)\.bubble\(\)/)
  const options=swift.slice(swift.indexOf('private struct Options:'),swift.indexOf('private struct PanelLayout'))
  assert.match(options,/\["sync-actions","about-links"\]\.contains\(data\["rowKey"\]\)/)
  assert.match(options,/let count=max\(1,data\.items\("choices"\)\.count\)/)
  assert.match(options,/ForEach\(entries\.indices,id:\\\.self\)[\s\S]*?if compactTools \{\s+compactTool\(entry\)/)
  assert.match(options,/if compactTools \{ return typeSize.isAccessibilitySize \? 1:min\(count,2\) \}/)
  assert.match(options,/func compactTool\([\s\S]*?app\.tap\(action\)[\s\S]*?Image\(systemName:entry\.icon\)[\s\S]*?\.glassCard\(17\)/)
  const channel=swift.slice(swift.indexOf('func tap(_ key:'),swift.indexOf('func restore(_ url:'))
  for(const action of ['aboutSite','aboutGitHub','aboutGitee','aboutFeedback']){
    assert.ok(swift.includes('"'+action+'"'))
    assert.equal(channel.includes(action),false)
  }
  assert.match(channel,/dispatch\("do",key\)/)
  assert.match(swift,/var actionTitle:String \{ self\["title"\] \}/)
  assert.doesNotMatch(swift,/self\["action"\]=="versions"/)
  assert.match(readFileSync(path.resolve(__dirname,'../ios/Guanke.m'),'utf8'),/@"aboutSite":@"https:\/\/spark-official701\.github\.io\/Guanke\/"/)
  assert.match(swift,/Label\(entry.actionTitle,systemImage:entry.icon\)/)
  assert.match(options,/Text\(entry.actionTitle\)/)
})

test('SwiftUI peer statistics share font, weight, column decision and baseline without individual scaling',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const region=(a,b)=>swift.slice(swift.indexOf('private struct '+a+':'),swift.indexOf('private struct '+b+':'))
  const grid=region('MetricGrid','TodayMetric')
  assert.match(grid,/sizeThatFits\(\.unspecified\)\.width/)
  assert.match(grid,/while count>1 && widest\*CGFloat\(count\)/)
  assert.match(grid,/triple=children\.count==3 && maximum==3[\s\S]*?if spare<0 \{ count=1 \}[\s\S]*?widths=intrinsic\.map \{ \$0\+spare\/3 \}/)
  assert.match(grid,/dimensions\(in:ProposedViewSize\(width:widths\[index-start\][\s\S]*?x\+=widths\[index\]\+gap/)
  assert.match(grid,/VerticalAlignment\.firstTextBaseline[\s\S]*?baseline-baselines\[index\]/)
  const grades=region('GradeOverview','GradeAttribute')
  assert.match(grades,/CenterMetrics\(entries:values,interactive:false,emphasizeFirst:true\)/)
  assert.doesNotMatch(grades,/\.largeTitle|minimumScaleFactor|values\.first/)
  const metrics=region('CenterMetrics','ProfileGroups')
  assert.match(metrics,/if type\.isAccessibilitySize \{ return 1 \}\s*if entries\.count==3 \{ return 3 \}/)
  assert.match(metrics,/MetricGrid\(columns:count,gap:8\)/)
  assert.match(metrics,/\.font\(\.campusMetric\)[\s\S]*?\.font\(\.campusMetricLabel\)/)
  assert.match(metrics,/accent \? \.accentColor:/)
  const home=region('TodayMetric','TodayActions')
  assert.doesNotMatch(home,/exam" \? \.title/)
  const credit=region('CreditRow','AboutBrand')
  assert.match(credit,/MetricGrid\(columns:columns,gap:6\)/)
  for(const part of [metrics,home,credit,region('GradeDetailHeading','ReportHeading'),region('ReportFacts','TermCalendar')]){
    assert.ok(part.length>0)
    assert.doesNotMatch(part,/minimumScaleFactor/)
  }
  const chart=region('ReportChart','ReportHeatmap')
  assert.match(chart,/reserveSubtitle:subtitle/)
  assert.match(swift,/private struct MetricRows<Rows:View>[\s\S]*?rows\(false\)\s*rows\(true\)/)
})

test('SwiftUI 学业对比只合并顺序一致且完整的编辑选项，普通资料保留文本选择',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const facts=swift.slice(swift.indexOf('private struct FactList:'),swift.indexOf('private struct Caption:'))
  assert.match(swift,/FactList\.matches\(merged\[last\],row\) \{\s+merged\[last\]\.raw\["comparisonEdits"\]=row\.items\("choices"\)\.map \{ \$0\.raw \}\s+continue/)
  assert.match(facts,/facts\["type"\]=="facts", strip\["type"\]=="strip"/)
  assert.match(facts,/\(1\.\.\.3\)\.contains\(fields\.count\), fields\.count==edits\.count[\s\S]*fields\.indices\.allSatisfy[\s\S]*!edits\[index\]\.flag\("disabled"\)[\s\S]*edits\[index\]\["action"\]=="compareEdit:"\+String\(index\)/)
  assert.match(facts,/type > \.xLarge[\s\S]*if edits\.indices\.contains\(index\)[\s\S]*Button \{ app\.tap\(edit\["action"\]\)[\s\S]*?\.glassCard\(16\)[\s\S]*?\.accessibilityValue\(field\["value"\]\)/)
  const plain=facts.split('.accessibilityValue(field["value"])')[1]
  assert.match(plain,/Text\(field\["value"\]\)[^\n]*\.textSelection\(\.enabled\)/)
  assert.doesNotMatch(plain,/\.glass|Button \{/)
})

test('Apple expands large course labels and keeps accessible form actions scrollable',()=>{
  const swift=readFileSync(path.resolve(__dirname,'../ios/NativeUI.swift'),'utf8')
  const grade=swift.slice(swift.indexOf('private struct GradeDetailHeading:'),swift.indexOf('private struct ReportHeading:'))
  assert.match(swift,/gradePage=data\.flag\("query"\) && \["课程成绩","成绩明细","成绩分析"\]\.contains\(data\["title"\]\)/)
  assert.match(swift,/case "metric" where gradePage && row\["action"\]\.isEmpty && !row\.flag\("course"\):\s+GradeDetailHeading/)
  assert.match(swift,/case "figure" where gradePage: ReportChart\(data:row\)/)
  assert.match(swift,/case "stats" where \(academic \|\| gradePage\) && !row\.flag\("emphasis"\):\s+CenterMetrics/)
  assert.doesNotMatch(grade,/\.system\(size:|\.lineLimit\(\d/)
  assert.match(grade,/type > \.xLarge \? AnyLayout\(VStackLayout/)
  assert.match(grade,/score=stacked \? AnyLayout\(VStackLayout[\s\S]*weight=stacked \? AnyLayout\(VStackLayout/)
  const card=swift.slice(swift.indexOf('private struct GradeCard:'),swift.indexOf('private struct SettingSwitch:'))
  assert.match(card,/Text\(item\["title"\]\)\.font\(type\.isAccessibilitySize \? \.headline:\.subheadline\.weight\(\.semibold\)\)\s+\.lineLimit\(nil\)\.fixedSize\(horizontal:false,vertical:true\)/)
  assert.doesNotMatch(card,/\.lineLimit\(2,reservesSpace:true\)/)
  const actions=swift.slice(swift.indexOf('private struct ActionRow:'),swift.indexOf('private struct TeachingWeekLink:'))
  assert.match(actions,/type\.isAccessibilitySize \? 1:min\(2,max\(1,entries\.count\)\)/)
  assert.match(actions,/lineLimit\(type > \.large \? nil:2\)/)
  const panel=swift.slice(swift.indexOf('private struct FormPanel:'),swift.indexOf('private struct PairedInputs:'))
  assert.match(panel,/let scrollActions=type\.isAccessibilitySize \|\| vertical == \.compact/)
  assert.match(panel,/ScrollView \{[\s\S]*?if scrollActions && !panel\.actions\.isEmpty \{\s+ActionRow/)
  assert.match(panel,/\.safeAreaInset\(edge:\.bottom[\s\S]*?if !scrollActions && !panel\.actions\.isEmpty \{\s+ActionRow/)
})

test('Only backgrounding masks the Apple scene, leaving transient prompts and sharing alone',()=>{
  const source=readFileSync(path.resolve(__dirname,'../ios/Guanke.m'),'utf8')
  const scene=source.split('@implementation GKScene')[1].split('@end')[0]
  const background=scene.split('sceneDidEnterBackground:')[1].split('- (void)removeSnapshotCover')[0]
  assert.match(background,/window\.windowScene!=scene/)
  assert.match(background,/cover\.backgroundColor=UIColor\.systemBackgroundColor/)
  assert.match(background,/cover\.opaque=YES/)
  assert.match(background,/cover\.userInteractionEnabled=NO/)
  assert.match(background,/UIViewAutoresizingFlexibleWidth\|UIViewAutoresizingFlexibleHeight/)
  assert.match(background,/\[window addSubview:cover\]/)
  assert.match(scene,/sceneWillResignActive:[^{]+\{\[self\.home pause\];\}/)
  assert.match(scene,/sceneWillEnterForeground:[^{]+\{\[self removeSnapshotCover\];\}/)
  assert.match(scene,/sceneDidBecomeActive:[^{]+\{\[self removeSnapshotCover\];\[self\.home resume\];\}/)
  assert.match(scene,/\[self\.snapshotCover removeFromSuperview\];\s+self\.snapshotCover=nil;/)
  assert.doesNotMatch(background,/dismissViewController|presentViewController|makeKey|resignFirstResponder|endEditing/)
})

test('iOS acknowledges only the fallback write and keeps the warning after other toasts',async t=>{
  const source=readFileSync(path.resolve(__dirname,'../ios/Guanke.m'),'utf8')
  const handler=source.split('if([name isEqualToString:@"cache"]){')[1].split('if([name isEqualToString:@"sync"])')[0]
  assert.equal(handler.match(/writeToURL:/g)?.length,1)
  assert.match(handler,/NSDataWritingAtomic\|NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication/)
  assert.match(handler,/send:@"gkCacheResult" args:@\[revision,@\(written\)\]/)
  assert.doesNotMatch(handler,/NSLog|removeItem|deleteFile/)
  const browser=await webkit.launch({headless:true})
  t.after(()=>browser.close())
  const page=await browser.newPage({serviceWorkers:'block'})
  await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
  await page.addInitScript(()=>{
    window.writes=[]
    const messageHandlers={
      layout:{postMessage:s=>{window.model=JSON.parse(s)}},
      cache:{postMessage:data=>window.writes.push(data)}
    }
    Object.defineProperty(window,'webkit',{value:{messageHandlers}})
  })
  await page.goto(home)
  const result=await page.evaluate(async()=>{
    const flush=async()=>{await Promise.resolve();await Promise.resolve()}
    const results={}
    const term=K.blank()
    db.terms=[term];db.current=term.id;selectData();render()
    writes.length=0
    save()
    results.normal=writes.length===1&&typeof writes[0]==='string'&&writes[0]===localStorage.getItem(DB)&&!iosSavePending
    const old=localStorage.getItem(DB),set=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(key===DB)throw new Error('no space')
      return set.call(this,key,value)
    }
    save();save()
    const first=writes[1],last=writes[2]
    results.single=writes.length===3&&JSON.parse(last.raw).revision===last.revision&&first.revision<last.revision
    gkCacheResult(first.revision,false)
    await flush()
    results.stale=!modal&&iosSavePending.revision===last.revision
    gkCacheResult(last.revision,true)
    results.ack=!iosSavePending&&!modal
    save()
    gkCacheResult(writes[3].revision,false)
    toast('保存操作完成')
    await flush()
    results.failure=model.modal?.title==='本次改动未保存'&&model.modal.rows.some(x=>x.type==='actions'&&
      x.choices.some(c=>c.action==='backup')&&x.choices.some(c=>c.action==='close'))&&
      model.modal.rows.some(x=>x.title.includes('暂时不要重启'))&&localStorage.getItem(DB)===old
    close()
    show('编辑测试','<form><input name="title" value="未提交的草稿"></form>','testDraft')
    save()
    gkCacheResult(writes[4].revision,false)
    await flush()
    results.draft=modal==='testDraft'&&SHEET.querySelector('input')?.value==='未提交的草稿'&&!!SHEET.querySelector('.note.warn')
    close();await flush()
    results.afterClose=model.modal?.title==='本次改动未保存'
    close()
    const timeout=window.setTimeout
    let expire
    window.setTimeout=(fn,ms,...args)=>{if(ms===8000){expire=fn;return 0}return timeout(fn,ms,...args)}
    save()
    window.setTimeout=timeout
    expire();await flush()
    results.timeout=model.modal?.title==='未能确认保存结果'
    gkCacheResult(writes[5].revision,true)
    await flush()
    results.late=!iosSavePending&&!modal
    save()
    Storage.prototype.setItem=set
    save()
    gkCacheResult(writes[6].revision,false)
    await flush()
    results.recovery=writes.length===8&&typeof writes[7]==='string'&&!modal&&!iosSavePending
    Storage.prototype.setItem=()=>{throw new Error('no space')}
    window.webkit.messageHandlers.cache.postMessage=()=>{throw new Error('bridge unavailable')}
    const prior=db.theme
    const accepted=update(s=>{s.theme='dark'})
    await flush()
    results.rejected=!accepted&&db.theme===prior&&model.modal?.title==='本次改动未保存'
    Storage.prototype.setItem=set
    return results
  })
  for(const [key,value] of Object.entries(result))assert.equal(value,true,key)
})

test('WebKit follows displayed controls from saved agenda → edit → confirm or cancel',async()=>{
  const browser=await webkit.launch({headless:true})
  try {
    const page=await browser.newPage({viewport:{width:320,height:690},hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block'})
    await page.route('**/*',r=>r.request().url().startsWith(home.slice(0,-10))?r.continue():r.abort())
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(()=>{
      const noop=()=>{},layout=s=>{window.model=JSON.parse(s)}
      Object.defineProperty(window,'webkit',{value:{messageHandlers:{
        layout:{postMessage:layout},sync:{postMessage:noop},school:{postMessage:noop},dock:{postMessage:noop}
      }}})
    })
    await page.goto(home)
    await require('./fixtures.cjs').enterTable(page,'model')
    const demoProfile=await page.evaluate(async()=>{
      window.gkNativeEvent(JSON.stringify(['do','tab:me','']))
      await Promise.resolve()
      return window.model
    })
    assert.equal(demoProfile.tab,'me')
    const login=demoProfile.rows.find(row=>row.rowKey==='profile-account')
    assert.equal(login.action,'syncNow')
    assert.equal(login.value,'登录教务')
    assert.equal(demoProfile.rows.find(row=>row.rowKey==='profile-term').action,'terms')
    assert.equal(demoProfile.rows.some(row=>row.rowKey==='profile-stats'),false)
    assert.equal(demoProfile.rows.some(row=>row.rowKey==='profile-report'),false)
    assert.equal(login.editAction,'centerEdit')
    const editorModel=await page.evaluate(async action=>{
      window.gkNativeEvent(JSON.stringify(['do',action,'']))
      await Promise.resolve()
      return window.model.modal
    },login.editAction)
    const avatar=editorModel.rows.filter(x=>x.type==='field')
    assert.deepEqual(avatar.map(x=>x.rowKey),['avatar-icon','avatar-tone'])
    assert.ok(avatar[0].choices.length>=2 && avatar[0].choices.every(x=>x.symbol))
    assert.ok(avatar[1].choices.length>=2 && avatar[1].choices.every(x=>Number.isInteger(x.tone)))
    await page.evaluate(()=>window.gkNativeEvent(JSON.stringify(['do','close',''])))
    await page.evaluate(()=>window.gkNativeEvent(JSON.stringify(['do','tab:table',''])))
    await page.evaluate(()=>{
      const term=K.blank()
      term.start='2026-08-31';term.count=18
      db.terms=[term];db.current=term.id;save();selectData();w=3;d=2;render()
    })
    let state
    async function send(cmd,key,value=''){
      assert.ok(key!==undefined,'Control missing from the published screen')
      state=await page.evaluate(async args=>{
        window.gkNativeEvent(JSON.stringify(args))
        await Promise.resolve()
        return window.model
      },[cmd,key,value])
      assert.ok(!state.fault)
      return state.modal||state
    }
    const tap=key=>send('do',key)
    const field=name=>state.modal.rows.find(x=>x.type==='field'&&x.name===name)
    const set=(name,value)=>send('field',String(field(name).id),value)
    const buttons=panel=>panel.rows.flatMap(x=>x.choices||[x]).filter(x=>x.action)
    const submit=()=>tap(buttons(state.modal).find(x=>x.action==='nativeSubmit')?.action)
    const slot=()=>state.rows.find(x=>x.type==='agendaSlot')
    const data=()=>page.evaluate(()=>t.events)
    // Deleting the last past item must reveal the remaining upcoming items.
    const afterRemoval=await page.evaluate(()=>{
      const saved=[items,agendaFilter,agendaPast]
      try {
        agendaFilter='plans';agendaPast=true
        items=['2026-09-08','2026-09-12'].map(date=>({event:true,kind:'活动',date,end:'11:00'}))
        const at={date:'2026-09-10',time:'12:00'}
        const before=agendaItems(at)
        items=items.slice(1)
        const after=agendaItems(at)
        return [before.history,before.canSwitch,after.history,after.canSwitch,after.rows[0]?.date]
      } finally {
        [items,agendaFilter,agendaPast]=saved
      }
    })
    assert.deepEqual(afterRemoval,[true,true,false,false,'2026-09-12'])
    const dashboard=await tap('tab:agenda')
    assert.equal(dashboard.home.expanded,false)
    const screen=await tap('homePlans')
    assert.equal(screen.home.expanded,true)
    const filters=screen.rows.find(r=>r.choices?.some(x=>x.action==='filter:courses'))
    assert.deepEqual(filters.choices.map(x=>x.action),['filter:courses','filter:exams','filter:tasks','filter:plans'])
    assert.equal(screen.filter,'courses')
    await tap(filters.choices[3].action)
    assert.equal(state.actionLabel,'添加活动')
    assert.equal(buttons(state).some(x=>x.action===state.action),false)
    await tap(state.action)
    assert.equal(field('kind').value,'活动')
    // In earlier builds a user-created name could select a reserved panel.
    await set('name','freeTime')
    await set('room','示例教室')
    await submit()
    assert.equal(state.tab,'agenda')
    assert.equal(state.filter,'plans')
    const original=(await data())[0]
    assert.equal(slot().editAction,'editEvent:'+original.id)
    const detail=await tap(slot().action)
    assert.equal(detail.rows[0].type,'classHero')
    const edit=buttons(detail).find(x=>x.action==='editEvent:'+original.id)
    assert.ok(edit)
    assert.equal(buttons(detail).some(x=>x.action.startsWith('delEvent:')),false)
    await tap(edit.action)
    assert.equal(field('name').value,'freeTime')
    assert.equal(field('room').value,'示例教室')
    await set('name','写作练习')
    await set('kind','作业')
    await set('begin','09:15')
    await submit()
    const events=await data()
    assert.equal(events.length,1)
    assert.equal(events[0].id,original.id)
    assert.equal(events[0].begin,'09:15')
    assert.equal(state.filter,'tasks')
    assert.equal(slot().title,'写作练习')
    const editor=await tap(slot().editAction)
    assert.equal(field('name').value,'写作练习')
    const pair=editor.rows.find(x=>x.type==='actions')?.choices
    assert.deepEqual(pair?.map(x=>x.action),['nativeSubmit','delEvent:'+original.id])
    await set('name','还没保存的写作练习')
    const confirm=await tap(pair[1].action)
    const choices=confirm.rows.find(x=>x.type==='actions')?.choices
    assert.deepEqual(choices?.map(x=>x.action),['cancelDelete','remove:delEvent:'+original.id])
    await tap(choices[0].action)
    assert.deepEqual(await data(),events)
    assert.ok(state.modal)
    assert.equal(field('name').value,'还没保存的写作练习')
    await tap('close')
    await tap('tab:table')
    const day=await tap('view:day')
    const saved=day.rows.find(x=>x.title==='写作练习')
    assert.equal(saved?.editAction,'editEvent:'+original.id)
    await tap(saved.editAction)
    assert.equal(field('begin').value,'09:15')
    await tap(pair[1].action)
    await tap(choices[1].action)
    assert.deepEqual(await data(),[])
    const school=await tap('tab:school')
    const actions=(model,key)=>model.rows.find(x=>x.rowKey===key).choices.map(x=>x.action)
    assert.equal(school.title,'教务')
    assert.equal(school.sub,'东莞理工学院')
    assert.deepEqual(actions(school,'school-major'),['study:grade','study:level','outline','study:completion'])
    assert.deepEqual(school.rows.find(x=>x.rowKey==='school-major').choices.map(x=>x.title),['课程成绩','等级考试','教学大纲','学业进度'])
    assert.ok(!school.rows.some(x=>['school-common','school-business','school-plans'].includes(x.rowKey)))
    assert.deepEqual(actions(school,'school-overview'),['study:grade','study:grade','study:completion'])
    assert.deepEqual(school.rows.find(x=>x.rowKey==='school-overview').choices.map(x=>x.title),['平均学分绩点','加权平均分','已修学分'])
    const todo=school.rows.find(x=>x.rowKey==='school-tasks')
    assert.ok(!todo || todo.choices.length>0)
    assert.equal(school.action,'allServices')
    assert.equal(school.actionLabel,'搜索教务服务')
    const services=actions(school,'school-services')
    assert.deepEqual(services,['study:classroom','study:exam','study:attendance','calendarInfo','schoolGroup:enrollment','schoolGroup:graduation','allServices'])
    assert.equal(services.at(-1),school.action)
    for(const key of ['school-major','school-services']){
      const row=school.rows.find(x=>x.rowKey===key)
      assert.equal(row.type,'tiles')
      assert.ok(row.choices.every(x=>x.symbol&&x.title&&x.action))
    }
    const catalog=await tap(school.action)
    assert.ok(catalog.rows.some(x=>x.type==='field'&&x.input==='search'))
    assert.ok(buttons(catalog).some(x=>x.action.startsWith('schoolGroup:')))
    await tap('close')
    const fromGrid=await tap(services.at(-1))
    assert.equal(fromGrid.title,catalog.title)
    assert.deepEqual(buttons(fromGrid).map(x=>x.action),buttons(catalog).map(x=>x.action))
    await tap('close')
    const outline=await tap('outline')
    assert.equal(buttons(outline).some(x=>x.action==='outline'),false)
    assert.equal(buttons(outline).filter(x=>x.action==='outlineResults').length,1)
    await tap('close')
    const profile=await tap('tab:me')
    assert.equal(profile.title,'个人中心')
    assert.equal(profile.action,'')
    assert.deepEqual(actions(profile,'profile-tools'),['syncPanel','widget','alerts','campusLinks'])
    assert.deepEqual(actions(profile,'profile-settings'),['settings','dataTools','centerPrivacy'])
    assert.deepEqual(actions(profile,'profile-links'),['version','about'])
    assert.equal(buttons(profile).filter(x=>x.action==='settings').length,1)
    assert.equal(profile.rows.filter(row=>row.rowKey==='profile-account').length,1)
    assert.equal(profile.rows.find(row=>row.rowKey==='profile-term').action,'terms')
    for(const key of ['alerts','dataTools','version','about','campusLinks','syncPanel']){
      assert.equal(buttons(profile).filter(x=>x.action===key).length,1,key)
    }
    assert.equal(buttons(profile).filter(x=>x.action==='widget').length,1)
    assert.equal(buttons(profile).some(x=>['grid:open','export','centerData','bells'].includes(x.action)),false)
    const transfers=await tap(buttons(profile).find(x=>x.action==='dataTools').action)
    assert.deepEqual(buttons(transfers).map(b=>b.action),['pick','paste','backup','export'])
    await tap('close')
    const termRow=profile.rows.find(x=>x.rowKey==='profile-term')
    assert.equal(termRow.reportAction,'semesterReport')
    assert.ok(termRow.week && termRow.remaining && termRow.progress>=0 && termRow.progress<=1)
    const summary=profile.rows.find(x=>x.rowKey==='profile-stats').choices
    assert.deepEqual(summary.map(x=>x.title),['课程门数','计划课次','已过去','剩余课次'])
    assert.equal(Number(summary[1].value),Number(summary[2].value)+Number(summary[3].value))
    const report=await tap(profile.rows.find(x=>x.rowKey==='profile-report').action)
    assert.equal(report.rows.find(x=>x.rowKey==='report-select').input,'select')
    assert.equal(report.rows.find(x=>x.rowKey==='report-summary').title,termRow.title)
    for(const [key,height] of [['report-heat',11],['report-free',3]]){
      const grid=report.rows.find(x=>x.rowKey===key).choices
      assert.equal(grid.length,height)
      assert.ok(grid.every(r=>r.load.length===7&&r.load.every(n=>Number.isInteger(n)&&n>=0)))
    }
    assert.equal(buttons(report).filter(x=>x.action==='shareSemester').length,1)
    await tap('close')
    const settings=await tap(buttons(profile).find(x=>x.action==='settings').action)
    assert.equal(buttons(settings).filter(x=>x.action==='grid:open').length,0)
    assert.equal(buttons(settings).filter(x=>x.action==='bells').length,1)
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})
